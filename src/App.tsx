import { useState } from 'react';
import { CameraPreset, CourtSurface, GameDifficulty, GameMode, MatchStats } from './tennis/types';
import { TennisGame } from './tennis/TennisGame';
import { tennisAudio } from './tennis/audio';

function App() {
    const [surface, setSurface] = useState<CourtSurface>('grass');
    const [difficulty, setDifficulty] = useState<GameDifficulty>('medium');
    const [mode, setMode] = useState<GameMode>('match');
    const [cameraPreset, setCameraPreset] = useState<CameraPreset>('iso');
    const [isMuted, setIsMuted] = useState(false);
    const [speechEnabled, setSpeechEnabled] = useState(true);
    const [showHelp, setShowHelp] = useState(false);
    const [matchResult, setMatchResult] = useState<{ winner: 'player' | 'opponent'; stats: MatchStats } | null>(null);
    const [gameKey, setGameKey] = useState(1);

    const toggleMute = () => {
        const active = tennisAudio.toggleMute();
        setIsMuted(!active);
    };

    const toggleSpeech = () => {
        const next = !speechEnabled;
        setSpeechEnabled(next);
        tennisAudio.setSpeechEnabled(next);
    };

    const handleMatchEnd = (winner: 'player' | 'opponent', stats: MatchStats) => {
        setMatchResult({ winner, stats });
    };

    const restartMatch = () => {
        setMatchResult(null);
        setGameKey(k => k + 1);
    };

    return (
        <div className="tennis-app">
            {/* Top Navigation Bar */}
            <header className="tennis-header">
                <div className="brand-section">
                    <div className="brand-icon">🎾</div>
                    <div className="brand-title">ISOTENNIS</div>
                    <span className="brand-badge">3D GRAND SLAM</span>
                </div>

                <div className="header-controls">
                    {/* Court Surface */}
                    <div className="control-pill">
                        <label>Court</label>
                        <select value={surface} onChange={(e) => setSurface(e.target.value as CourtSurface)}>
                            <option value="grass">🌿 Grass (Wimbledon)</option>
                            <option value="hard">🎾 Hard (US Open)</option>
                            <option value="clay">🧱 Clay (Roland Garros)</option>
                        </select>
                    </div>

                    {/* Game Mode */}
                    <div className="control-pill">
                        <label>Mode</label>
                        <select value={mode} onChange={(e) => {
                            setMode(e.target.value as GameMode);
                            restartMatch();
                        }}>
                            <option value="match">🏆 Match vs AI</option>
                            <option value="arcade">🎯 Arcade Targets</option>
                            <option value="twoPlayer">👥 2-Player Local</option>
                        </select>
                    </div>

                    {/* Difficulty */}
                    <div className="control-pill">
                        <label>AI</label>
                        <select value={difficulty} onChange={(e) => setDifficulty(e.target.value as GameDifficulty)}>
                            <option value="easy">Novice</option>
                            <option value="medium">Pro</option>
                            <option value="hard">Master (Legend)</option>
                        </select>
                    </div>

                    {/* Camera Angle */}
                    <div className="control-pill">
                        <label>Camera</label>
                        <select value={cameraPreset} onChange={(e) => setCameraPreset(e.target.value as CameraPreset)}>
                            <option value="iso">📐 Isometric 3/4</option>
                            <option value="broadcast">📺 TV Broadcast</option>
                            <option value="classic">🕹️ Classic 45°</option>
                        </select>
                    </div>

                    {/* Audio & Speech */}
                    <button className="btn-icon" onClick={toggleMute} title="Toggle Sound">
                        {isMuted ? '🔇 Muted' : '🔊 Sound'}
                    </button>

                    <button className="btn-icon" onClick={toggleSpeech} title="Toggle Umpire Voice">
                        {speechEnabled ? '🗣️ Umpire: On' : '🤐 Umpire: Off'}
                    </button>

                    {/* Help Guide */}
                    <button className="btn-icon" onClick={() => setShowHelp(true)}>
                        ❓ Help
                    </button>
                </div>
            </header>

            {/* Isometric Game Viewport */}
            <TennisGame
                key={`${gameKey}-${surface}-${mode}-${difficulty}`}
                surface={surface}
                difficulty={difficulty}
                mode={mode}
                cameraPreset={cameraPreset}
                onMatchEnd={handleMatchEnd}
            />

            {/* Help & How to Play Modal */}
            {showHelp && (
                <div className="modal-backdrop" onClick={() => setShowHelp(false)}>
                    <div className="modal-content" onClick={(e) => e.stopPropagation()}>
                        <div className="modal-header">
                            <h3 className="modal-title">🎾 How to Play Isometric Tennis</h3>
                            <button className="modal-close" onClick={() => setShowHelp(false)}>✕</button>
                        </div>
                        <div className="modal-body">
                            <p>Experience fast-paced authentic isometric tennis with real 3D ball physics, spin aerodynamics, dynamic shadows, and court surfaces!</p>
                            
                            <div className="instruction-grid">
                                <div className="instruction-card">
                                    <h4>Movement</h4>
                                    <p><span className="key-tag">W</span><span className="key-tag">A</span><span className="key-tag">S</span><span className="key-tag">D</span> or Arrow Keys to run across the baseline and rush the net.</p>
                                </div>
                                <div className="instruction-card">
                                    <h4>Serving</h4>
                                    <p>Press <span className="key-tag">Space</span> or <span className="key-tag">J</span> to toss the ball. Press again as the meter enters the green sweet spot to unleash an Ace!</p>
                                </div>
                                <div className="instruction-card">
                                    <h4>Shot Types</h4>
                                    <p>
                                        <span className="key-tag">Space / J</span> Flat Drive (fast & deep)<br/>
                                        <span className="key-tag">K</span> Topspin (heavy dip & kick)<br/>
                                        <span className="key-tag">L</span> Slice / Drop Shot (low skid)<br/>
                                        <span className="key-tag">I</span> Lob (high defensive arc)
                                    </p>
                                </div>
                                <div className="instruction-card">
                                    <h4>Directional Aim</h4>
                                    <p>Hold Left / Right arrow or A / D while swinging to direct the ball down the line or cross-court into the corners!</p>
                                </div>
                            </div>

                            <p style={{ fontSize: '0.8rem', color: '#94a3b8' }}>
                                <b>Tennis Rules:</b> Points progress 15, 30, 40, Game. Tie at 40-40 triggers Deuce and Advantage. First to 3 games wins the match!
                            </p>
                        </div>
                    </div>
                </div>
            )}

            {/* Match Complete Modal */}
            {matchResult && (
                <div className="modal-backdrop">
                    <div className="modal-content" style={{ textAlign: 'center' }}>
                        <div style={{ fontSize: '3rem', marginBottom: '8px' }}>
                            {matchResult.winner === 'player' ? '🏆' : '🥈'}
                        </div>
                        <h2 className="modal-title" style={{ fontSize: '1.6rem', color: matchResult.winner === 'player' ? '#2ecc71' : '#f39c12' }}>
                            {matchResult.winner === 'player' ? 'VICTORY! YOU WON!' : 'MATCH OVER - AI WON'}
                        </h2>
                        <p style={{ color: '#94a3b8', margin: '8px 0 20px 0' }}>
                            {matchResult.winner === 'player' ? 'Incredible performance on the court, champion!' : 'Great rally! Refine your timing and claim revenge!'}
                        </p>

                        <div className="instruction-grid" style={{ textAlign: 'left', marginBottom: '24px' }}>
                            <div className="instruction-card">
                                <h4>Aces</h4>
                                <p style={{ fontSize: '1.1rem', fontWeight: 900, color: '#fff' }}>
                                    {matchResult.stats.playerAces} vs {matchResult.stats.opponentAces}
                                </p>
                            </div>
                            <div className="instruction-card">
                                <h4>Winners</h4>
                                <p style={{ fontSize: '1.1rem', fontWeight: 900, color: '#fff' }}>
                                    {matchResult.stats.playerWinners} vs {matchResult.stats.opponentWinners}
                                </p>
                            </div>
                            <div className="instruction-card">
                                <h4>Fastest Serve</h4>
                                <p style={{ fontSize: '1.1rem', fontWeight: 900, color: '#facc15' }}>
                                    {matchResult.stats.playerFastestServe || 112} MPH
                                </p>
                            </div>
                            <div className="instruction-card">
                                <h4>Total Shots</h4>
                                <p style={{ fontSize: '1.1rem', fontWeight: 900, color: '#fff' }}>
                                    {matchResult.stats.totalShots}
                                </p>
                            </div>
                        </div>

                        <button
                            onClick={restartMatch}
                            className="action-btn hit"
                            style={{ width: '100%', fontSize: '1.1rem', cursor: 'pointer' }}
                        >
                            PLAY AGAIN 🎾
                        </button>
                    </div>
                </div>
            )}
        </div>
    );
}

export default App;
