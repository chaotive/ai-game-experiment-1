export type CourtSurface = 'grass' | 'hard' | 'clay';
export type GameDifficulty = 'easy' | 'medium' | 'hard';
export type GameMode = 'match' | 'arcade' | 'twoPlayer';
export type CameraPreset = 'iso' | 'broadcast' | 'classic';
export type ShotType = 'flat' | 'topspin' | 'slice' | 'lob';
export type HitQuality = 'PERFECT' | 'GOOD' | 'EARLY' | 'LATE' | 'MISSED';

export interface CameraConfig {
    azimuth: number;    // radians (e.g. -Math.PI / 3 for iso)
    elevation: number;  // radians (e.g. 0.55 for ~31 deg)
    zoom: number;       // base scale
    offsetX: number;    // center offset X
    offsetY: number;    // center offset Y
}

export interface Vector3D {
    x: number;
    y: number;
    z: number;
}

export interface BallState {
    x: number;
    y: number;
    z: number;
    vx: number;
    vy: number;
    vz: number;
    spin: ShotType;
    spinIntensity: number;
    active: boolean;
    bounces: number;
    firstBouncePos: { x: number; y: number } | null;
    lastHitter: 'player' | 'opponent' | null;
    isServe: boolean;
    servedBy: 'player' | 'opponent' | null;
    serveTargetSide: 'deuce' | 'ad' | null; // which service box it must land in
    trail: Array<{ x: number; y: number; z: number; alpha: number }>;
    speedMph: number;
    hitQuality: HitQuality;
}

export type PlayerState = 
    | 'idle' 
    | 'running' 
    | 'prepare' 
    | 'swing_forehand' 
    | 'swing_backhand' 
    | 'serve_toss' 
    | 'serve_swing' 
    | 'celebrate' 
    | 'disappointed';

export interface Player {
    id: 'player' | 'opponent';
    name: string;
    x: number;
    y: number;
    z: number;
    vx: number;
    vy: number;
    targetX: number;
    targetY: number;
    state: PlayerState;
    stateTimer: number;
    facing: number; // 1 facing positive X (towards opponent), -1 facing negative X
    runAnimFrame: number;
    swingProgress: number; // 0 to 1
    swingType: ShotType;
    isServing: boolean;
    serveTossZ: number;
    speed: number;
    stamina: number;
    color: {
        shirt: string;
        shorts: string;
        hair: string;
        skin: string;
        racket: string;
        headband?: string;
    };
}

export interface ScoreState {
    playerPoints: number;     // 0, 1, 2, 3, 4 (Game or Adv)
    opponentPoints: number;
    playerGames: number;
    opponentGames: number;
    playerSets: number;
    opponentSets: number;
    currentServer: 'player' | 'opponent';
    serveBox: 'deuce' | 'ad';
    isSecondServe: boolean;
    deuceState: 'none' | 'deuce' | 'ad_player' | 'ad_opponent';
    winner: 'player' | 'opponent' | null;
    rallyCount: number;
    maxRally: number;
}

export interface FloatingText {
    id: number;
    text: string;
    x: number;
    y: number;
    z: number;
    color: string;
    scale: number;
    alpha: number;
    vy: number;
    life: number;
    maxLife: number;
}

export interface Particle {
    x: number;
    y: number;
    z: number;
    vx: number;
    vy: number;
    vz: number;
    color: string;
    size: number;
    alpha: number;
    life: number;
    maxLife: number;
    type: 'chalk' | 'spark' | 'confetti';
}

export interface TargetItem {
    id: number;
    x: number;
    y: number;
    radius: number;
    points: number;
    label: string;
    color: string;
    pulse: number;
    active: boolean;
}

export interface MatchStats {
    playerAces: number;
    opponentAces: number;
    playerWinners: number;
    opponentWinners: number;
    playerUnforcedErrors: number;
    opponentUnforcedErrors: number;
    playerFastestServe: number;
    opponentFastestServe: number;
    totalShots: number;
}
