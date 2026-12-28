import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import {
    addDoc, collection, collectionGroup, deleteDoc, doc, getDoc, getDocs,
    limit, orderBy, query, serverTimestamp, setDoc, Timestamp, updateDoc
} from 'firebase/firestore';

const projectId = 'demo-maze-game-ranking';
let env;
let db;

before(async () => {
    // Refuse to run against any non-local endpoint or production project.
    assert.equal(process.env.FIRESTORE_EMULATOR_HOST, '127.0.0.1:8080');
    env = await initializeTestEnvironment({
        projectId,
        firestore: {
            host: '127.0.0.1',
            port: 8080,
            rules: await readFile(new URL('../firestore.rules', import.meta.url), 'utf8')
        }
    });
    db = env.unauthenticatedContext().firestore();
});

after(async () => { if (env) await env.cleanup(); });

const scores = (mapKey) => collection(db, 'rankings', mapKey, 'scores');
const score = (time = 12345) => ({ name: 'Jugador', time, createdAt: serverTimestamp() });

test('public portfolio leaderboard permissions', async (t) => {
    let saved;
    await t.test('create scores and return the fastest five in ascending order', async () => {
        for (const time of [7000, 1000, 6000, 4000, 3000, 2000, 5000]) {
            saved = await assertSucceeds(addDoc(scores('map_1'), score(time)));
        }
        const top = await assertSucceeds(getDocs(query(scores('map_1'), orderBy('time', 'asc'), limit(5))));
        assert.deepEqual(top.docs.map(d => d.data().time), [1000, 2000, 3000, 4000, 5000]);
        assert.equal(top.docs[0].data().name, 'Jugador');
    });
    await t.test('every map exposed by the UI permits create and query', async () => {
        for (const key of ['map_2', ...Array.from({ length: 16 }, (_, i) => `random_${i+5}x${i+5}`)]) {
            await assertSucceeds(addDoc(scores(key), score()));
            const top = await assertSucceeds(getDocs(query(scores(key), orderBy('time'), limit(5))));
            assert.equal(top.size, 1);
        }
    });
    await t.test('deny unbounded or oversized queries, direct reads and group queries', async () => {
        await assertFails(getDocs(scores('map_1')));
        await assertFails(getDocs(query(scores('map_1'), orderBy('time'), limit(6))));
        await assertFails(getDoc(saved));
        await assertFails(getDocs(query(collectionGroup(db, 'scores'), limit(5))));
    });
    await t.test('deny writes to unrelated documents, and updates or deletes', async () => {
        await assertFails(updateDoc(saved, { time: 1 }));
        await assertFails(setDoc(saved, score(1)));
        await assertFails(deleteDoc(saved));
        await assertFails(setDoc(doc(db, 'rankings', 'map_1'), score()));
        await assertFails(setDoc(doc(db, 'users', 'test'), score()));
        await assertFails(setDoc(doc(db, 'rankings', 'map_1', 'scores', 'sample', 'extra', 'test'), score()));
    });
    await t.test('reject invalid map IDs, including rectangular and out-of-range random maps', async () => {
        for (const key of ['map_3', 'random_4x4', 'random_21x21', 'random_5x6', 'other']) {
            await assertFails(addDoc(scores(key), score()));
            await assertFails(getDocs(query(scores(key), orderBy('time'), limit(5))));
        }
    });
    await t.test('reject malformed names, times, timestamps, and unexpected fields', async () => {
        const bad = [
            { name: '' }, { name: '    ' }, { name: 'x'.repeat(21) }, { name: 7 },
            { time: -1 }, { time: 0 }, { time: 1.5 }, { time: '123' }, { time: 86400001 },
            { createdAt: Timestamp.fromMillis(0) }, { admin: true }
        ];
        for (const fields of bad) await assertFails(addDoc(scores('map_1'), { ...score(), ...fields }));
        await assertFails(addDoc(scores('map_1'), { name: 'Missing time', createdAt: serverTimestamp() }));
        await assertFails(addDoc(scores('map_1'), { name: 'Missing timestamp', time: 1000 }));
    });
    await t.test('deny authenticated clients too, for paths and actions not granted', async () => {
        const authDb = env.authenticatedContext('any-player').firestore();
        await assertFails(deleteDoc(doc(authDb, saved.path)));
        await assertFails(setDoc(doc(authDb, 'users', 'test'), score()));
    });
});
