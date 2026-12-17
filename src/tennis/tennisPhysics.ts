import { BallState, CourtSurface, HitQuality, Player, ShotType } from './types';
import { COURT, getNetHeightAt, isInSinglesCourt, isInServiceBox } from './isoMath';

export const GRAVITY = 0.38;

/**
 * Creates a fresh default ball
 */
export function createBall(): BallState {
    return {
        x: 0,
        y: 0,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        spin: 'flat',
        spinIntensity: 0,
        active: false,
        bounces: 0,
        firstBouncePos: null,
        lastHitter: null,
        isServe: false,
        servedBy: null,
        serveTargetSide: null,
        trail: [],
        speedMph: 0,
        hitQuality: 'GOOD',
    };
}

/**
 * Updates 3D physics of the tennis ball for one frame
 */
export function updateBallPhysics(
    ball: BallState,
    surface: CourtSurface,
    onBounce: (x: number, y: number, isFirst: boolean, inBounds: boolean) => void,
    onNetHit: (type: 'mesh' | 'cord') => void,
    onDoubleBounce: (x: number, y: number) => void
) {
    if (!ball.active) return;

    // Record trail
    ball.trail.push({ x: ball.x, y: ball.y, z: ball.z, alpha: 1.0 });
    if (ball.trail.length > 8) {
        ball.trail.shift();
    }
    for (const p of ball.trail) {
        p.alpha *= 0.82;
    }

    const prevX = ball.x;
    const prevY = ball.y;
    const prevZ = ball.z;

    // Apply spin aerodynamics
    if (ball.spin === 'topspin') {
        ball.vz -= 0.08 * ball.spinIntensity; // Topspin dips downward faster
    } else if (ball.spin === 'slice') {
        ball.vz += 0.04 * ball.spinIntensity; // Slice floats in the air
        ball.vx *= 0.992;
        ball.vy *= 0.992;
    }

    // Apply gravity
    ball.vz -= GRAVITY;

    // Integrate position
    ball.x += ball.vx;
    ball.y += ball.vy;
    ball.z += ball.vz;

    // NET COLLISION CHECK
    // Did ball cross the net plane x = 0?
    if ((prevX < COURT.NET_X && ball.x >= COURT.NET_X) || (prevX > COURT.NET_X && ball.x <= COURT.NET_X)) {
        // Linear interpolation to find (y, z) at x = 0
        const t = (COURT.NET_X - prevX) / (ball.x - prevX);
        const netCrossY = prevY + t * (ball.y - prevY);
        const netCrossZ = prevZ + t * (ball.z - prevZ);

        if (Math.abs(netCrossY) <= COURT.NET_POST_Y + 15) {
            const netH = getNetHeightAt(netCrossY);
            if (netCrossZ < netH) {
                // Ball struck net!
                if (netCrossZ >= netH - 4) {
                    // Net cord let / trickle over
                    ball.vx *= 0.4;
                    ball.vz = Math.max(1.0, ball.vz * 0.4);
                    ball.z = netH;
                    onNetHit('cord');
                } else {
                    // Solid net strike
                    ball.x = prevX < 0 ? -2 : 2;
                    ball.vx = -ball.vx * 0.12;
                    ball.vy *= 0.3;
                    ball.vz = Math.min(-0.5, ball.vz * 0.5);
                    onNetHit('mesh');
                }
            }
        }
    }

    // GROUND COLLISION CHECK (z <= 0)
    if (ball.z <= 0) {
        ball.z = 0;
        ball.bounces++;

        // Surface-dependent bounce characteristics
        let restitution = 0.76;
        let friction = 0.96;
        if (surface === 'grass') {
            restitution = 0.70;
            friction = 0.98;
        } else if (surface === 'clay') {
            restitution = 0.82;
            friction = 0.93;
        }

        // Spin bounce modifiers
        if (ball.spin === 'topspin') {
            restitution *= 1.08;
            friction *= 1.05;
        } else if (ball.spin === 'slice') {
            restitution *= 0.65;
            friction *= 0.92;
        }

        ball.vz = -ball.vz * restitution;
        ball.vx *= friction;
        ball.vy *= friction;

        // Determine if bounce is in bounds
        let inBounds = true;
        if (ball.bounces === 1) {
            ball.firstBouncePos = { x: ball.x, y: ball.y };

            if (ball.isServe && ball.servedBy && ball.serveTargetSide) {
                // Serve must land in designated diagonal service box
                inBounds = isInServiceBox(
                    ball.x,
                    ball.y,
                    ball.serveTargetSide,
                    ball.servedBy === 'player'
                );
            } else {
                // Standard rally must land in singles court
                // Also check that it landed on the opponent's side of the net from whoever hit it
                const correctSide = ball.lastHitter === 'player' ? ball.x > 0 : ball.x < 0;
                inBounds = correctSide && isInSinglesCourt(ball.x, ball.y, 5);
            }

            onBounce(ball.x, ball.y, true, inBounds);
        } else if (ball.bounces === 2) {
            onBounce(ball.x, ball.y, false, inBounds);
            onDoubleBounce(ball.x, ball.y);
        }

        // Ball rolling on court
        if (Math.abs(ball.vz) < 0.8) {
            ball.vz = 0;
            ball.vx *= 0.92;
            ball.vy *= 0.92;
        }
    }
}

/**
 * Executes a shot when a player swings at the ball
 */
export function executeShot(
    player: Player,
    ball: BallState,
    shotType: ShotType,
    aimX: number, // -1 to 1 (left to right)
    aimDepth: number, // -1 to 1 (short to deep)
    chargeRatio: number = 0.8
): { success: boolean; quality: HitQuality; speedMph: number } {
    // Check 3D distance between player and ball
    const dx = ball.x - player.x;
    const dy = ball.y - player.y;
    const dist2D = Math.hypot(dx, dy);

    // Hitting radius
    if (dist2D > 75 || ball.z < 6 || ball.z > 130) {
        return { success: false, quality: 'MISSED', speedMph: 0 };
    }

    // Determine shot quality based on ideal contact timing & distance
    let quality: HitQuality = 'GOOD';
    const sweetSpotDist = 38;
    const offset = Math.abs(dist2D - sweetSpotDist);
    if (offset < 12 && ball.z > 25 && ball.z < 65) {
        quality = 'PERFECT';
    } else if (offset > 24) {
        quality = dx * player.facing > 0 ? 'EARLY' : 'LATE';
    }

    // Calculate target landing position on opponent's court
    const isPlayer = player.id === 'player';
    const targetSide = isPlayer ? 1 : -1; // Opponent side is +X for player, -X for opponent

    // Base target depth: deep baseline rally
    let targetX = targetSide * (COURT.HALF_LENGTH - 80 + aimDepth * 50);

    // Shot type variations
    if (shotType === 'slice') {
        // Drops shorter
        targetX = targetSide * (COURT.SERVICE_LINE + 30 + aimDepth * 30);
    } else if (shotType === 'lob') {
        // Deep near baseline
        targetX = targetSide * (COURT.HALF_LENGTH - 40);
    }

    // Target lateral width
    const maxAimY = COURT.HALF_WIDTH_SINGLES - 30;
    let targetY = aimX * maxAimY;
    if (aimX === 0) {
        // Default cross-court or down the line variation
        targetY = -player.y * 0.55;
    }

    // Quality modifier (adds slight error for early/late hits)
    if (quality === 'EARLY') {
        targetY += isPlayer ? -25 : 25;
    } else if (quality === 'LATE') {
        targetY += isPlayer ? 25 : -25;
    }

    // Clamp within realistic court targets
    targetY = Math.max(-COURT.HALF_WIDTH_SINGLES - 20, Math.min(COURT.HALF_WIDTH_SINGLES + 20, targetY));

    // Physics flight time calculation
    let baseSpeed = 15.5; // units per frame
    if (shotType === 'topspin') baseSpeed = 17.5;
    if (shotType === 'slice') baseSpeed = 13.0;
    if (shotType === 'lob') baseSpeed = 11.0;
    if (quality === 'PERFECT') baseSpeed *= 1.15;

    const flightDist = Math.hypot(targetX - ball.x, targetY - ball.y);
    const flightFrames = Math.max(24, Math.round(flightDist / baseSpeed));

    // Horizontal velocities
    ball.vx = (targetX - ball.x) / flightFrames;
    ball.vy = (targetY - ball.y) / flightFrames;

    // Vertical launch velocity: arc to clear net and land at targetX
    // Using projectile motion: z(t) = z0 + vz*t - 0.5*g*t^2 = 0
    // vz = (0.5 * g * T^2 - z0) / T
    const netFrame = Math.abs(COURT.NET_X - ball.x) / Math.abs(ball.vx);
    let lift = 0.5 * GRAVITY * flightFrames;
    if (shotType === 'lob') {
        lift = 0.5 * GRAVITY * flightFrames + 6.0;
    } else {
        // Ensure sufficient clearance over net
        const expectedNetZ = ball.z + lift * netFrame - 0.5 * GRAVITY * netFrame * netFrame;
        const requiredNetZ = COURT.NET_HEIGHT_CENTER + 14;
        if (expectedNetZ < requiredNetZ) {
            lift += (requiredNetZ - expectedNetZ) / Math.max(1, netFrame);
        }
    }

    ball.vz = lift;
    ball.spin = shotType;
    ball.spinIntensity = (quality === 'PERFECT' ? 1.4 : 1.0) * chargeRatio;
    ball.bounces = 0;
    ball.firstBouncePos = null;
    ball.lastHitter = player.id;
    ball.isServe = false;
    ball.hitQuality = quality;

    // Speed in MPH
    const totalVel = Math.hypot(ball.vx, ball.vy, ball.vz);
    const speedMph = Math.round(totalVel * 5.6);
    ball.speedMph = speedMph;

    // Trigger player swing animation
    player.swingProgress = 0;
    player.swingType = shotType;
    // Forehand vs Backhand based on ball position relative to player
    const isForehand = isPlayer ? (ball.y >= player.y) : (ball.y <= player.y);
    player.state = isForehand ? 'swing_forehand' : 'swing_backhand';
    player.stateTimer = 0;

    return { success: true, quality, speedMph };
}

/**
 * Executes a tennis serve
 */
export function executeServe(
    player: Player,
    ball: BallState,
    targetBox: 'deuce' | 'ad',
    timingAccuracy: number // 0 to 1 (1 is peak apex)
): { success: boolean; quality: HitQuality; speedMph: number } {
    const isPlayer = player.id === 'player';
    const targetSide = isPlayer ? 1 : -1;

    let quality: HitQuality = 'GOOD';
    if (timingAccuracy > 0.88) {
        quality = 'PERFECT';
    } else if (timingAccuracy < 0.55) {
        quality = 'EARLY';
    }

    // Target inside the service box
    const targetX = targetSide * (COURT.SERVICE_LINE * 0.75);
    let targetY = 0;
    if (isPlayer) {
        // Player serves into opponent's box
        targetY = targetBox === 'deuce' ? -COURT.HALF_WIDTH_SINGLES * 0.55 : COURT.HALF_WIDTH_SINGLES * 0.55;
    } else {
        targetY = targetBox === 'deuce' ? COURT.HALF_WIDTH_SINGLES * 0.55 : -COURT.HALF_WIDTH_SINGLES * 0.55;
    }

    // Aim variation based on timing quality
    if (quality === 'EARLY') {
        targetY += isPlayer ? -20 : 20;
    }

    const flightFrames = quality === 'PERFECT' ? 22 : 27;
    ball.vx = (targetX - ball.x) / flightFrames;
    ball.vy = (targetY - ball.y) / flightFrames;

    // Flat fast trajectory
    ball.vz = (0.5 * GRAVITY * flightFrames * flightFrames - ball.z) / flightFrames + 1.5;

    ball.active = true;
    ball.bounces = 0;
    ball.firstBouncePos = null;
    ball.lastHitter = player.id;
    ball.isServe = true;
    ball.servedBy = player.id;
    ball.serveTargetSide = targetBox;
    ball.spin = 'flat';
    ball.hitQuality = quality;

    const totalVel = Math.hypot(ball.vx, ball.vy, ball.vz);
    const speedMph = Math.round(totalVel * 5.8);
    ball.speedMph = speedMph;

    player.state = 'serve_swing';
    player.swingProgress = 0;
    player.stateTimer = 0;

    return { success: true, quality, speedMph };
}
