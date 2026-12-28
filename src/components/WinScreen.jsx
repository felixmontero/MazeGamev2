import { useRef, useState } from 'react';
import { addScore, getRanking } from '../game/rankingService.js';

function formatTime(ms) {
    const totalSecs = Math.floor(ms / 1000);
    const mins = Math.floor(totalSecs / 60);
    const secs = totalSecs % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
}

const MEDALS = ['🥇', '🥈', '🥉'];

export default function WinScreen({ elapsedTime, mapKey, mapLabel, onRestart }) {
    const [playerName, setPlayerName] = useState('');
    const [ranking, setRanking] = useState(null);
    const [submitted, setSubmitted] = useState(false);
    const [loading, setLoading] = useState(false);
    const [savingError, setSavingError] = useState(false);
    const [rankingLoading, setRankingLoading] = useState(false);
    const [rankingError, setRankingError] = useState(false);
    const submitting = useRef(false);

    async function loadRanking() {
        setRankingLoading(true);
        setRankingError(false);
        try {
            setRanking(await getRanking(mapKey));
        } catch (error) {
            console.error('Error fetching ranking:', error);
            setRankingError(true);
        } finally {
            setRankingLoading(false);
        }
    }

    async function handleSubmit(e) {
        e.preventDefault();
        if (!playerName.trim() || submitted || submitting.current) return;

        submitting.current = true;
        setLoading(true);
        setSavingError(false);
        try {
            await addScore(mapKey, playerName.trim(), elapsedTime);
            // A successful submission is final even if fetching the ranking fails.
            setSubmitted(true);
            await loadRanking();
        } catch (error) {
            console.error('Error adding score:', error);
            setSavingError(true);
        } finally {
            setLoading(false);
            submitting.current = false;
        }
    }

    return (
        <div className="win-screen">
            <div className="win-card win-card--ranking">
                <div className="win-card-glow" />
                <div className="win-trophy">🏆</div>
                <h1 className="win-title">Has guanyat!</h1>
                <p className="win-subtitle">Has aconseguit escapar del laberint!</p>

                <div className="win-stats">
                    <div className="win-stat">
                        <span className="win-stat-icon">⏱️</span>
                        <span className="win-stat-value">{formatTime(elapsedTime)}</span>
                        <span className="win-stat-label">Temps</span>
                    </div>
                    <div className="win-stat">
                        <span className="win-stat-icon">🗺️</span>
                        <span className="win-stat-value" style={{ fontSize: '1.2rem' }}>{mapLabel}</span>
                        <span className="win-stat-label">Mapa</span>
                    </div>
                </div>

                {!submitted ? (
                    <form className="ranking-form" onSubmit={handleSubmit}>
                        <label htmlFor="player-name">El teu nom per al rànking:</label>
                        <div className="ranking-form-row">
                            <input
                                id="player-name"
                                type="text"
                                maxLength={20}
                                placeholder="Escriu el teu nom..."
                                value={playerName}
                                onChange={(e) => setPlayerName(e.target.value)}
                                autoFocus
                                disabled={loading}
                            />
                            <button type="submit" disabled={!playerName.trim() || loading}>
                                {loading ? '...' : '📤 Enviar'}
                            </button>
                        </div>
                        {savingError && (
                            <p role="alert" style={{ color: 'var(--text-muted)' }}>
                                No s'ha pogut desar la puntuació. Torna-ho a intentar.
                            </p>
                        )}
                    </form>
                ) : (
                    <div className="ranking-table-wrapper">
                        <h3 className="ranking-table-title">🏆 Rànking — {mapLabel}</h3>
                        {rankingLoading ? (
                            <p style={{ color: 'var(--text-muted)' }}>Carregant...</p>
                        ) : rankingError ? (
                            <>
                                <p role="alert" style={{ color: 'var(--text-muted)' }}>
                                    Puntuació desada! No s'ha pogut carregar el rànking.
                                </p>
                                <button className="btn-ranking" onClick={loadRanking}>Tornar a carregar</button>
                            </>
                        ) : ranking && ranking.length > 0 ? (
                            <table className="ranking-table">
                                <thead>
                                    <tr>
                                        <th>#</th>
                                        <th>Jugador</th>
                                        <th>Temps</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {ranking.map((entry, i) => (
                                        <tr key={entry.id || i} className={
                                            entry.name === playerName.trim() && entry.time === elapsedTime
                                                ? 'ranking-highlight'
                                                : ''
                                        }>
                                            <td>{MEDALS[i] || i + 1}</td>
                                            <td>{entry.name}</td>
                                            <td>{formatTime(entry.time)}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        ) : (
                            <p style={{ color: 'var(--text-muted)' }}>Encara no hi ha puntuacions.</p>
                        )}
                    </div>
                )}

                <button className="btn-play" onClick={onRestart} style={{ marginTop: '1.5rem' }}>
                    <span className="btn-play-text">🔄 Tornar a jugar</span>
                </button>
            </div>
        </div>
    );
}
