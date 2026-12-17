import React, { useEffect, useRef, useState, useCallback } from 'react';
import {
    BallState,
    CameraConfig,
    CameraPreset,
    CourtSurface,
    FloatingText,
    GameDifficulty,
    GameMode,
    MatchStats,
    Particle,
    Player,
    ScoreState,
    ShotType,
    TargetItem
} from './types';
import { CAMERA_PRESETS, COURT } from './isoMath';
import { createBall, executeServe, executeShot, updateBallPhysics } from './tennisPhysics';
import { updateAIOpponent } from './aiOpponent';
import { IsometricTennisRenderer } from './isoRenderer';
import { tennisAudio } from './audio';

interface TennisGameProps {
    surface: CourtSurface;
    difficulty: GameDifficulty;
    mode: GameMode;
    cameraPreset: CameraPreset;
    onMatchEnd?: (winner: 'player' | 'opponent', stats: MatchStats) => void;
}

export const TennisGame: React.FC<TennisGameProps> = ({
    surface,
    difficulty,
    mode,
    cameraPreset,
    onMatchEnd,
}) => {
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const rendererRef = useRef<IsometricTennisRenderer | null>(null);
    const animFrameRef = useRef<number | null>(null);

    // Dynamic Camera
    const cameraRef = useRef<CameraConfig>({ ...CAMERA_PRESETS[cameraPreset] });

    // Game Objects Refs
    const ballRef = useRef<BallState>(createBall());
    const playersRef = useRef<Player[]>([
        {
            id: 'player',
            name: 'PLAYER 1',
            x: -COURT.HALF_LENGTH - 10,
            y: 0,
            z: 0,
            vx: 0,
            vy: 0,
            targetX: -COURT.HALF_LENGTH - 10,
            targetY: 0,
            state: 'idle',
            stateTimer: 0,
            facing: 1,
            runAnimFrame: 0,
            swingProgress: 0,
            swingType: 'flat',
            isServing: true,
            serveTossZ: 0,
            speed: 5.6,
            stamina: 100,
            color: {
                shirt: '#0984e3',
                shorts: '#ffffff',
                hair: '#2d3436',
                skin: '#f5cd79',
                racket: '#d63031',
                headband: '#ffffff',
            },
        },
        {
            id: 'opponent',
            name: mode === 'twoPlayer' ? 'PLAYER 2' : 'AI CHAMPION',
            x: COURT.HALF_LENGTH + 10,
            y: 0,
            z: 0,
            vx: 0,
            vy: 0,
            targetX: COURT.HALF_LENGTH + 10,
            targetY: 0,
            state: 'idle',
            stateTimer: 0,
            facing: -1,
            runAnimFrame: 0,
            swingProgress: 0,
            swingType: 'flat',
            isServing: false,
            serveTossZ: 0,
            speed: 5.4,
            stamina: 100,
            color: {
                shirt: '#e84393',
                shorts: '#2d3436',
                hair: '#e17055',
                skin: '#f3a683',
                racket: '#00cec9',
                headband: '#fdcb6e',
            },
        },
    ]);

    const particlesRef = useRef<Particle[]>([]);
    const floatingTextsRef = useRef<FloatingText[]>([]);
    const targetsRef = useRef<TargetItem[]>([]);
    const nextIdRef = useRef(1);

    // Score & Match State
    const [score, setScore] = useState<ScoreState>({
        playerPoints: 0,
        opponentPoints: 0,
        playerGames: 0,
        opponentGames: 0,
        playerSets: 0,
        opponentSets: 0,
        currentServer: 'player',
        serveBox: 'deuce',
        isSecondServe: false,
        deuceState: 'none',
        winner: null,
        rallyCount: 0,
        maxRally: 0,
    });
    const scoreRef = useRef(score);
    scoreRef.current = score;

    // Arcade Score & Combo
    const [arcadeScore, setArcadeScore] = useState(0);
    const [combo, setCombo] = useState(1);
    const arcadeScoreRef = useRef(arcadeScore);
    arcadeScoreRef.current = arcadeScore;

    // Match Statistics
    const statsRef = useRef<MatchStats>({
        playerAces: 0,
        opponentAces: 0,
        playerWinners: 0,
        opponentWinners: 0,
        playerUnforcedErrors: 0,
        opponentUnforcedErrors: 0,
        playerFastestServe: 0,
        opponentFastestServe: 0,
        totalShots: 0,
    });

    // Serve Meter State
    const serveMeterRef = useRef<{
        active: boolean;
        progress: number;
        rising: boolean;
        sweetSpot: number;
    }>({
        active: false,
        progress: 0,
        rising: true,
        sweetSpot: 0.75,
    });

    // Input States
    const keysDownRef = useRef<{ [key: string]: boolean }>({});
    const [radarSpeed, setRadarSpeed] = useState<number | null>(null);
    const [lastHitQuality, setLastHitQuality] = useState<string | null>(null);

    // Spawn Particles
    const spawnParticles = useCallback((x: number, y: number, z: number, count: number, type: 'chalk' | 'spark' | 'confetti', color?: string) => {
        for (let i = 0; i < count; i++) {
            const angle = Math.random() * Math.PI * 2;
            const spd = Math.random() * 4 + 1;
            particlesRef.current.push({
                x,
                y,
                z: Math.max(1, z),
                vx: Math.cos(angle) * spd,
                vy: Math.sin(angle) * spd,
                vz: Math.random() * 5 + 1,
                color: color || (type === 'chalk' ? '#ffffff' : type === 'spark' ? '#ffd700' : '#e74c3c'),
                size: Math.random() * 3 + 2,
                alpha: 1.0,
                life: 30,
                maxLife: 30,
                type,
            });
        }
    }, []);

    // Add Floating Text
    const addFloatingText = useCallback((text: string, x: number, y: number, z: number, color: string = '#ffd700', scale: number = 1.0) => {
        floatingTextsRef.current.push({
            id: nextIdRef.current++,
            text,
            x,
            y,
            z: z + 20,
            color,
            scale,
            alpha: 1.0,
            vy: 0.8,
            life: 45,
            maxLife: 45,
        });
    }, []);

    // Setup Arcade Targets
    const refreshTargets = useCallback(() => {
        if (mode !== 'arcade') return;
        const newTargets: TargetItem[] = [
            { id: 1, x: 160, y: -80, radius: 24, points: 100, label: '+100', color: '#f39c12', pulse: 0, active: true },
            { id: 2, x: 280, y: 70, radius: 20, points: 250, label: '+250', color: '#e74c3c', pulse: 1, active: true },
            { id: 3, x: 340, y: -60, radius: 18, points: 500, label: '★ 500', color: '#9b59b6', pulse: 2, active: true },
        ];
        targetsRef.current = newTargets;
    }, [mode]);

    // Update Camera when preset changes
    useEffect(() => {
        cameraRef.current = { ...CAMERA_PRESETS[cameraPreset] };
    }, [cameraPreset]);

    // Format Point for Tennis (0, 15, 30, 40, AD)
    const formatTennisPoint = (pts: number, otherPts: number, hasAd: boolean): string => {
        if (pts >= 3 && otherPts >= 3) {
            if (pts === otherPts) return '40';
            if (hasAd) return 'AD';
            return '40';
        }
        switch (pts) {
            case 0: return '0';
            case 1: return '15';
            case 2: return '30';
            case 3: return '40';
            default: return '40';
        }
    };

    const resetServePositions = (server: 'player' | 'opponent', serveBox: 'deuce' | 'ad') => {
        const p1 = playersRef.current[0];
        const p2 = playersRef.current[1];
        const ball = ballRef.current;

        ball.active = false;
        ball.vx = 0;
        ball.vy = 0;
        ball.vz = 0;
        ball.z = 0;
        ball.bounces = 0;
        ball.firstBouncePos = null;
        ball.lastHitter = null;
        ball.isServe = true;
        ball.servedBy = server;
        ball.serveTargetSide = serveBox;

        serveMeterRef.current.active = false;
        serveMeterRef.current.progress = 0;

        if (server === 'player') {
            p1.isServing = true;
            p2.isServing = false;
            p1.x = -COURT.HALF_LENGTH - 15;
            p1.y = serveBox === 'deuce' ? COURT.HALF_WIDTH_SINGLES * 0.45 : -COURT.HALF_WIDTH_SINGLES * 0.45;
            p1.targetX = p1.x;
            p1.targetY = p1.y;
            p1.state = 'idle';

            p2.x = COURT.HALF_LENGTH + 20;
            p2.y = serveBox === 'deuce' ? -COURT.HALF_WIDTH_SINGLES * 0.5 : COURT.HALF_WIDTH_SINGLES * 0.5;
            p2.targetX = p2.x;
            p2.targetY = p2.y;
            p2.state = 'idle';

            ball.x = p1.x + 10;
            ball.y = p1.y;
            ball.z = 15;
        } else {
            p1.isServing = false;
            p2.isServing = true;
            p2.x = COURT.HALF_LENGTH + 15;
            p2.y = serveBox === 'deuce' ? COURT.HALF_WIDTH_SINGLES * 0.45 : -COURT.HALF_WIDTH_SINGLES * 0.45;
            p2.targetX = p2.x;
            p2.targetY = p2.y;
            p2.state = 'idle';

            p1.x = -COURT.HALF_LENGTH - 20;
            p1.y = serveBox === 'deuce' ? -COURT.HALF_WIDTH_SINGLES * 0.5 : COURT.HALF_WIDTH_SINGLES * 0.5;
            p1.targetX = p1.x;
            p1.targetY = p1.y;
            p1.state = 'idle';

            ball.x = p2.x - 10;
            ball.y = p2.y;
            ball.z = 15;
        }
    };

    const winGame = useCallback((winnerId: 'player' | 'opponent') => {
        const sc = { ...scoreRef.current };
        if (winnerId === 'player') {
            sc.playerGames++;
        } else {
            sc.opponentGames++;
        }

        sc.playerPoints = 0;
        sc.opponentPoints = 0;
        sc.deuceState = 'none';
        sc.isSecondServe = false;
        sc.rallyCount = 0;

        tennisAudio.playCheer('big');
        tennisAudio.speakCall(`Game, ${winnerId === 'player' ? 'Player 1' : 'Opponent'}`);
        addFloatingText(`GAME ${winnerId === 'player' ? 'PLAYER 1' : 'OPPONENT'}!`, 0, 0, 50, '#ffd700', 1.5);

        const targetGames = 3;
        if (sc.playerGames >= targetGames && sc.playerGames - sc.opponentGames >= 1) {
            sc.winner = 'player';
            sc.playerSets++;
            tennisAudio.speakCall('Game, Set, and Match! Player 1 wins!');
            spawnParticles(0, 0, 30, 40, 'confetti');
            if (onMatchEnd) onMatchEnd('player', statsRef.current);
        } else if (sc.opponentGames >= targetGames && sc.opponentGames - sc.playerGames >= 1) {
            sc.winner = 'opponent';
            sc.opponentSets++;
            tennisAudio.speakCall('Game, Set, and Match! Opponent wins!');
            if (onMatchEnd) onMatchEnd('opponent', statsRef.current);
        } else {
            sc.currentServer = sc.currentServer === 'player' ? 'opponent' : 'player';
            sc.serveBox = 'deuce';
        }

        setScore(sc);
        resetServePositions(sc.currentServer, sc.serveBox);
    }, [addFloatingText, onMatchEnd, spawnParticles]);

    // End of Point Logic
    const awardPoint = useCallback((winnerId: 'player' | 'opponent', reason: string) => {
        const sc = { ...scoreRef.current };
        if (sc.winner) return;

        tennisAudio.playCheer(sc.rallyCount > 6 ? 'big' : 'medium');
        addFloatingText(winnerId === 'player' ? 'POINT PLAYER 1!' : 'POINT OPPONENT!', 0, 0, 40, winnerId === 'player' ? '#2ecc71' : '#e74c3c', 1.2);

        if (reason === 'ACE') {
            if (winnerId === 'player') statsRef.current.playerAces++;
            else statsRef.current.opponentAces++;
        } else if (reason === 'WINNER') {
            if (winnerId === 'player') statsRef.current.playerWinners++;
            else statsRef.current.opponentWinners++;
        } else {
            if (winnerId === 'player') statsRef.current.opponentUnforcedErrors++;
            else statsRef.current.playerUnforcedErrors++;
        }

        let pPts = sc.playerPoints;
        let oPts = sc.opponentPoints;

        if (winnerId === 'player') {
            if (pPts >= 3 && oPts >= 3) {
                if (sc.deuceState === 'ad_player') {
                    winGame('player');
                    return;
                } else if (sc.deuceState === 'ad_opponent') {
                    sc.deuceState = 'deuce';
                    tennisAudio.speakCall('Deuce');
                } else {
                    sc.deuceState = 'ad_player';
                    tennisAudio.speakCall('Advantage Player 1');
                }
            } else if (pPts === 3) {
                winGame('player');
                return;
            } else {
                pPts++;
            }
        } else {
            if (pPts >= 3 && oPts >= 3) {
                if (sc.deuceState === 'ad_opponent') {
                    winGame('opponent');
                    return;
                } else if (sc.deuceState === 'ad_player') {
                    sc.deuceState = 'deuce';
                    tennisAudio.speakCall('Deuce');
                } else {
                    sc.deuceState = 'ad_opponent';
                    tennisAudio.speakCall('Advantage Opponent');
                }
            } else if (oPts === 3) {
                winGame('opponent');
                return;
            } else {
                oPts++;
            }
        }

        sc.playerPoints = pPts;
        sc.opponentPoints = oPts;

        if (pPts >= 3 && oPts >= 3 && pPts === oPts) {
            sc.deuceState = 'deuce';
            tennisAudio.speakCall('Deuce');
        } else if (sc.deuceState === 'none') {
            const call = `${formatTennisPoint(pPts, oPts, false)} - ${formatTennisPoint(oPts, pPts, false)}`;
            tennisAudio.speakCall(call);
        }

        sc.serveBox = sc.serveBox === 'deuce' ? 'ad' : 'deuce';
        sc.isSecondServe = false;
        sc.rallyCount = 0;

        setScore(sc);
        resetServePositions(sc.currentServer, sc.serveBox);
    }, [addFloatingText, winGame]);

    // User Hit Action
    const triggerPlayerHit = useCallback((shotType: ShotType) => {
        const p1 = playersRef.current[0];
        const ball = ballRef.current;

        // SERVE TOSS / SERVE HIT
        if (p1.isServing) {
            if (p1.state === 'idle') {
                p1.state = 'serve_toss';
                p1.stateTimer = 0;
                ball.x = p1.x + 10;
                ball.y = p1.y;
                ball.z = 20;
                ball.vx = 0;
                ball.vy = 0;
                ball.vz = 8.0;
                ball.active = true;

                serveMeterRef.current.active = true;
                serveMeterRef.current.progress = 0;
                serveMeterRef.current.rising = true;
                return;
            } else if (p1.state === 'serve_toss') {
                const meterAcc = 1 - Math.abs(serveMeterRef.current.progress - serveMeterRef.current.sweetSpot) * 2;
                const result = executeServe(p1, ball, scoreRef.current.serveBox, Math.max(0.1, meterAcc));
                serveMeterRef.current.active = false;
                p1.isServing = false;

                tennisAudio.playRacketHit('smash', 1.0);
                setRadarSpeed(result.speedMph);
                setLastHitQuality(result.quality);
                statsRef.current.totalShots++;
                if (result.speedMph > statsRef.current.playerFastestServe) {
                    statsRef.current.playerFastestServe = result.speedMph;
                }

                if (result.quality === 'PERFECT') {
                    addFloatingText('ACE SERVE! 125 MPH', p1.x, p1.y, 40, '#ffd700', 1.2);
                    spawnParticles(ball.x, ball.y, ball.z, 15, 'spark', '#ffd700');
                }
                return;
            }
        }

        // IN-PLAY GROUNDSTROKE
        if (ball.active) {
            let aimX = 0;
            let aimDepth = 0;
            const keys = keysDownRef.current;
            if (keys['ArrowLeft'] || keys['KeyA']) aimX = -1;
            if (keys['ArrowRight'] || keys['KeyD']) aimX = 1;
            if (keys['ArrowUp'] || keys['KeyW']) aimDepth = 1;
            if (keys['ArrowDown'] || keys['KeyS']) aimDepth = -1;

            const result = executeShot(p1, ball, shotType, aimX, aimDepth, 0.9);
            if (result.success) {
                tennisAudio.playRacketHit(shotType, result.quality === 'PERFECT' ? 1.0 : 0.8);
                setRadarSpeed(result.speedMph);
                setLastHitQuality(result.quality);
                statsRef.current.totalShots++;

                if (result.quality === 'PERFECT') {
                    addFloatingText('SWEET SPOT!', p1.x, p1.y, 40, '#ffd700', 1.3);
                    spawnParticles(ball.x, ball.y, ball.z, 14, 'spark', '#ffd700');
                } else if (result.quality === 'EARLY') {
                    addFloatingText('EARLY', p1.x, p1.y, 40, '#e67e22', 0.9);
                } else if (result.quality === 'LATE') {
                    addFloatingText('LATE', p1.x, p1.y, 40, '#e67e22', 0.9);
                }
            }
        }
    }, [addFloatingText, spawnParticles]);

    // Keyboard Listeners
    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            keysDownRef.current[e.code] = true;

            if (e.code === 'Space' || e.code === 'KeyJ') {
                e.preventDefault();
                triggerPlayerHit('flat');
            } else if (e.code === 'KeyK') {
                e.preventDefault();
                triggerPlayerHit('topspin');
            } else if (e.code === 'KeyL') {
                e.preventDefault();
                triggerPlayerHit('slice');
            } else if (e.code === 'KeyI') {
                e.preventDefault();
                triggerPlayerHit('lob');
            }
        };

        const handleKeyUp = (e: KeyboardEvent) => {
            keysDownRef.current[e.code] = false;
        };

        window.addEventListener('keydown', handleKeyDown);
        window.addEventListener('keyup', handleKeyUp);
        return () => {
            window.removeEventListener('keydown', handleKeyDown);
            window.removeEventListener('keyup', handleKeyUp);
        };
    }, [triggerPlayerHit]);

    // Main 60 FPS Game Loop
    useEffect(() => {
        if (!canvasRef.current) return;
        const renderer = new IsometricTennisRenderer(canvasRef.current);
        rendererRef.current = renderer;

        const handleResize = () => {
            if (!canvasRef.current) return;
            const parent = canvasRef.current.parentElement;
            if (parent) {
                renderer.resize(parent.clientWidth, parent.clientHeight);
            }
        };
        handleResize();
        window.addEventListener('resize', handleResize);

        refreshTargets();
        resetServePositions(scoreRef.current.currentServer, scoreRef.current.serveBox);

        const gameLoop = () => {
            const ball = ballRef.current;
            const p1 = playersRef.current[0];
            const p2 = playersRef.current[1];
            const keys = keysDownRef.current;

            // 1. UPDATE PLAYER 1 MOVEMENT
            if (!p1.isServing || p1.state !== 'serve_toss') {
                let dx = 0;
                let dy = 0;
                if (keys['KeyW'] || keys['ArrowUp']) dx += 1;
                if (keys['KeyS'] || keys['ArrowDown']) dx -= 1;
                if (keys['KeyA'] || keys['ArrowLeft']) dy -= 1;
                if (keys['KeyD'] || keys['ArrowRight']) dy += 1;

                if (dx !== 0 || dy !== 0) {
                    const mag = Math.hypot(dx, dy);
                    p1.vx = (dx / mag) * p1.speed;
                    p1.vy = (dy / mag) * p1.speed;
                    p1.x += p1.vx;
                    p1.y += p1.vy;
                    p1.state = 'running';
                    p1.runAnimFrame += 0.25;
                } else {
                    p1.vx = 0;
                    p1.vy = 0;
                    if (p1.state === 'running') p1.state = 'idle';
                }

                p1.x = Math.max(-COURT.HALF_LENGTH - COURT.SURROUND_EXTRA_X + 40, Math.min(-15, p1.x));
                p1.y = Math.max(-COURT.HALF_WIDTH_SINGLES - 50, Math.min(COURT.HALF_WIDTH_SINGLES + 50, p1.y));
            }

            // 2. UPDATE OPPONENT (AI OR PLAYER 2)
            if (mode === 'twoPlayer') {
                // Two player movement
                let p2dx = 0;
                let p2dy = 0;
                if (keys['Numpad8']) p2dx -= 1;
                if (keys['Numpad5'] || keys['Numpad2']) p2dx += 1;
                if (keys['Numpad4']) p2dy += 1;
                if (keys['Numpad6']) p2dy -= 1;

                if (p2dx !== 0 || p2dy !== 0) {
                    const mag = Math.hypot(p2dx, p2dy);
                    p2.vx = (p2dx / mag) * p2.speed;
                    p2.vy = (p2dy / mag) * p2.speed;
                    p2.x += p2.vx;
                    p2.y += p2.vy;
                    p2.state = 'running';
                    p2.runAnimFrame += 0.25;
                }
            } else {
                updateAIOpponent(
                    p2,
                    p1,
                    ball,
                    difficulty,
                    scoreRef.current.serveBox,
                    (quality, speedMph) => {
                        tennisAudio.playRacketHit('flat', 0.85);
                        setRadarSpeed(speedMph);
                        setLastHitQuality(quality);
                        statsRef.current.totalShots++;
                    }
                );
            }

            // 3. ANIMATION TIMERS
            for (const p of [p1, p2]) {
                if (p.state.startsWith('swing') || p.state.startsWith('serve')) {
                    p.stateTimer++;
                    if (p.stateTimer > 18) {
                        p.state = 'idle';
                        p.stateTimer = 0;
                    }
                }
            }

            // 4. SERVE METER
            if (serveMeterRef.current.active) {
                const sm = serveMeterRef.current;
                if (sm.rising) {
                    sm.progress += 0.035;
                    if (sm.progress >= 1) sm.rising = false;
                } else {
                    sm.progress -= 0.035;
                    if (sm.progress <= 0) sm.rising = true;
                }
            }

            // 5. BALL PHYSICS
            updateBallPhysics(
                ball,
                surface,
                (bx, by, isFirst, inBounds) => {
                    tennisAudio.playBounce(surface, Math.hypot(ball.vx, ball.vy, ball.vz) * 0.1);
                    spawnParticles(bx, by, 0, 8, 'chalk', '#ffffff');

                    if (isFirst) {
                        if (!inBounds) {
                            tennisAudio.playFaultBuzzer();
                            if (ball.isServe) {
                                addFloatingText('FAULT!', bx, by, 30, '#e74c3c');
                                tennisAudio.speakCall('Fault');
                                if (!scoreRef.current.isSecondServe) {
                                    setScore(prev => ({ ...prev, isSecondServe: true }));
                                    resetServePositions(scoreRef.current.currentServer, scoreRef.current.serveBox);
                                } else {
                                    addFloatingText('DOUBLE FAULT', bx, by, 30, '#e74c3c');
                                    tennisAudio.speakCall('Double Fault');
                                    const winner = scoreRef.current.currentServer === 'player' ? 'opponent' : 'player';
                                    awardPoint(winner, 'DOUBLE_FAULT');
                                }
                            } else {
                                addFloatingText('OUT!', bx, by, 30, '#e74c3c');
                                tennisAudio.speakCall('Out');
                                const winner = ball.lastHitter === 'player' ? 'opponent' : 'player';
                                awardPoint(winner, 'OUT');
                            }
                        } else {
                            setScore(prev => {
                                const newRally = prev.rallyCount + 1;
                                return {
                                    ...prev,
                                    rallyCount: newRally,
                                    maxRally: Math.max(prev.maxRally, newRally),
                                };
                            });

                            if (mode === 'arcade' && targetsRef.current.length > 0) {
                                for (const t of targetsRef.current) {
                                    if (t.active && Math.hypot(bx - t.x, by - t.y) < t.radius) {
                                        t.active = false;
                                        const pts = t.points * combo;
                                        setArcadeScore(prev => prev + pts);
                                        setCombo(prev => Math.min(10, prev + 1));
                                        tennisAudio.playTargetHit(combo);
                                        addFloatingText(`+${pts}!`, bx, by, 40, t.color, 1.4);
                                        spawnParticles(bx, by, 10, 20, 'spark', t.color);
                                        setTimeout(refreshTargets, 1500);
                                    }
                                }
                            }
                        }
                    }
                },
                (netType) => {
                    tennisAudio.playNetCord();
                    if (netType === 'mesh') {
                        addFloatingText('NET!', ball.x, ball.y, COURT.NET_HEIGHT_CENTER + 15, '#e74c3c');
                        const winner = ball.lastHitter === 'player' ? 'opponent' : 'player';
                        awardPoint(winner, 'NET');
                    } else {
                        addFloatingText('NET CORD', ball.x, ball.y, COURT.NET_HEIGHT_CENTER + 15, '#f39c12');
                    }
                },
                (bx, by) => {
                    const winner = ball.lastHitter === 'player' ? 'player' : 'opponent';
                    const isAce = ball.isServe;
                    awardPoint(winner, isAce ? 'ACE' : 'WINNER');
                    addFloatingText(isAce ? 'ACE!' : 'WINNER!', bx, by, 35, '#2ecc71', 1.3);
                }
            );

            // 6. UPDATE PARTICLES & FLOATING TEXTS
            particlesRef.current = particlesRef.current.filter(p => {
                p.x += p.vx;
                p.y += p.vy;
                p.z += p.vz;
                p.vz -= 0.25;
                p.life--;
                return p.life > 0 && p.z >= 0;
            });

            floatingTextsRef.current = floatingTextsRef.current.filter(ft => {
                ft.z += ft.vy;
                ft.life--;
                return ft.life > 0;
            });

            for (const t of targetsRef.current) {
                t.pulse += 0.08;
            }

            // 7. RENDER
            renderer.render(
                cameraRef.current,
                surface,
                playersRef.current,
                ball,
                particlesRef.current,
                floatingTextsRef.current,
                targetsRef.current,
                serveMeterRef.current,
                scoreRef.current.rallyCount
            );

            animFrameRef.current = requestAnimationFrame(gameLoop);
        };

        animFrameRef.current = requestAnimationFrame(gameLoop);

        return () => {
            window.removeEventListener('resize', handleResize);
            if (animFrameRef.current) {
                cancelAnimationFrame(animFrameRef.current);
            }
        };
    }, [surface, difficulty, mode, refreshTargets, awardPoint, spawnParticles, addFloatingText, combo]);

    return (
        <div className="game-viewport">
            <canvas ref={canvasRef} className="game-canvas" />

            {/* Scoreboard */}
            <div className="scoreboard-overlay">
                <div className="score-surface-info">
                    <span className="surface-tag">{surface} COURT</span>
                    <span className="mode-tag">
                        {mode === 'arcade' ? 'ARCADE' : mode === 'twoPlayer' ? '2-PLAYER' : 'MATCH'}
                    </span>
                </div>

                <div className="player-score-card">
                    <span className="player-dot p1"></span>
                    <span className="player-name">PLAYER 1</span>
                    {score.currentServer === 'player' && (
                        <span className="serve-indicator">{score.isSecondServe ? '2ND' : 'SRV'}</span>
                    )}
                    <div className="score-digits">
                        <span className="digit-games">{score.playerGames}</span>
                        <span className="digit-points p1">
                            {formatTennisPoint(score.playerPoints, score.opponentPoints, score.deuceState === 'ad_player')}
                        </span>
                    </div>
                </div>

                <div className="score-divider">VS</div>

                <div className="player-score-card">
                    <span className="player-dot p2"></span>
                    <span className="player-name">{mode === 'twoPlayer' ? 'PLAYER 2' : 'AI'}</span>
                    {score.currentServer === 'opponent' && (
                        <span className="serve-indicator">{score.isSecondServe ? '2ND' : 'SRV'}</span>
                    )}
                    <div className="score-digits">
                        <span className="digit-games">{score.opponentGames}</span>
                        <span className="digit-points p2">
                            {formatTennisPoint(score.opponentPoints, score.playerPoints, score.deuceState === 'ad_opponent')}
                        </span>
                    </div>
                </div>

                <div className="rally-box">
                    <span className="rally-label">Rally</span>
                    <span className="rally-val">{score.rallyCount}</span>
                </div>
            </div>

            {/* Radar Speed */}
            {radarSpeed !== null && (
                <div className="radar-overlay">
                    <div className="radar-header">
                        <span className="radar-title">RADAR</span>
                        {lastHitQuality && (
                            <span className={`hit-badge ${lastHitQuality.toLowerCase()}`}>
                                {lastHitQuality}
                            </span>
                        )}
                    </div>
                    <div className="radar-value">
                        {radarSpeed}<span className="radar-unit">MPH</span>
                    </div>
                </div>
            )}

            {/* Arcade Score */}
            {mode === 'arcade' && (
                <div className="arcade-banner">
                    <span>SCORE: {arcadeScore}</span>
                    {combo > 1 && <span className="combo-pill">x{combo} COMBO!</span>}
                </div>
            )}

            {/* Bottom Controls Overlay */}
            <div className="bottom-controls">
                <div className="hints-box">
                    <div className="hints-title">
                        <span>⌨️ CONTROLS</span>
                    </div>
                    <div className="hints-row">
                        <span><span className="key-tag">WASD</span> Move</span>
                        <span><span className="key-tag">Space/J</span> Hit/Serve</span>
                        <span><span className="key-tag">K</span> Topspin</span>
                        <span><span className="key-tag">L</span> Slice</span>
                        <span><span className="key-tag">I</span> Lob</span>
                    </div>
                </div>

                <div className="touch-actions">
                    <button onClick={() => triggerPlayerHit('slice')} className="action-btn slice">
                        SLICE
                    </button>
                    <button onClick={() => triggerPlayerHit('topspin')} className="action-btn topspin">
                        TOPSPIN
                    </button>
                    <button onClick={() => triggerPlayerHit('flat')} className="action-btn hit">
                        HIT / SERVE
                    </button>
                </div>
            </div>
        </div>
    );
};
