import { BallState, GameDifficulty, Player, ShotType } from './types';
import { COURT } from './isoMath';
import { executeServe, executeShot, GRAVITY } from './tennisPhysics';

export interface AIDecision {
    shouldSwing: boolean;
    shotType: ShotType;
    aimX: number;
    aimDepth: number;
}

/**
 * Predicts the landing coordinates (x, y) and frames until ground impact
 */
export function predictBallLanding(ball: BallState): { x: number; y: number; frames: number } {
    if (!ball.active || ball.vz === 0 && ball.z === 0) {
        return { x: ball.x, y: ball.y, frames: 0 };
    }

    // Solve z(t) = z + vz*t - 0.5*g*t^2 = 0
    const a = -0.5 * GRAVITY;
    const b = ball.vz;
    const c = ball.z;
    const disc = b * b - 4 * a * c;

    if (disc < 0) {
        return { x: ball.x, y: ball.y, frames: 10 };
    }

    const t = (-b - Math.sqrt(disc)) / (2 * a);
    const frames = Math.max(1, Math.round(t));

    const landingX = ball.x + ball.vx * frames;
    const landingY = ball.y + ball.vy * frames;

    return { x: landingX, y: landingY, frames };
}

/**
 * Updates AI opponent decision making and movement
 */
export function updateAIOpponent(
    ai: Player,
    humanPlayer: Player,
    ball: BallState,
    difficulty: GameDifficulty,
    targetServeBox: 'deuce' | 'ad',
    onShot: (quality: string, speedMph: number) => void
) {
    // Speed according to difficulty
    let moveSpeed = 4.8;
    let aimAccuracy = 0.7;
    let shotAggression = 0.5;

    if (difficulty === 'easy') {
        moveSpeed = 3.8;
        aimAccuracy = 0.45;
        shotAggression = 0.2;
    } else if (difficulty === 'hard') {
        moveSpeed = 5.8;
        aimAccuracy = 0.92;
        shotAggression = 0.85;
    }

    // AI SERVE HANDLING
    if (ai.isServing) {
        if (ai.state === 'idle') {
            // Stand at baseline and start toss
            ai.x = COURT.HALF_LENGTH + 15;
            ai.y = targetServeBox === 'deuce' ? COURT.HALF_WIDTH_SINGLES * 0.4 : -COURT.HALF_WIDTH_SINGLES * 0.4;
            ai.state = 'serve_toss';
            ai.stateTimer = 0;
            ball.x = ai.x - 10;
            ball.y = ai.y;
            ball.z = 20;
            ball.vx = 0;
            ball.vy = 0;
            ball.vz = 7.5; // Toss upwards
            ball.active = true;
        } else if (ai.state === 'serve_toss') {
            ai.stateTimer++;
            // Hit at apex when ball reaches top (vz close to 0)
            if (ball.vz <= 0.6 && ball.z > 70) {
                const timingAcc = difficulty === 'hard' ? 0.94 : difficulty === 'medium' ? 0.84 : 0.68;
                const result = executeServe(ai, ball, targetServeBox, timingAcc);
                ai.isServing = false;
                onShot(result.quality, result.speedMph);
            }
        }
        return;
    }

    // AI IN-PLAY MOVEMENT
    const isBallApproaching = ball.vx > 0.5;

    if (isBallApproaching && ball.active) {
        // Ball is coming towards AI side (+X)
        const prediction = predictBallLanding(ball);

        // Position AI behind the predicted bounce spot for ideal striking
        let idealX = prediction.x + 28;
        let idealY = prediction.y;

        // Keep AI behind baseline unless rushing short ball
        if (prediction.x > COURT.HALF_LENGTH - 40) {
            idealX = COURT.HALF_LENGTH + 30;
        } else if (prediction.x < COURT.SERVICE_LINE + 40) {
            // Short ball: rush inside court
            idealX = prediction.x + 25;
        }

        // Clamp inside court sidelines
        idealY = Math.max(-COURT.HALF_WIDTH_SINGLES + 20, Math.min(COURT.HALF_WIDTH_SINGLES - 20, idealY));

        ai.targetX = idealX;
        ai.targetY = idealY;
    } else {
        // Recovery position: center baseline
        ai.targetX = COURT.HALF_LENGTH + 15;
        ai.targetY = 0;
    }

    // Move AI towards target coordinates
    const dx = ai.targetX - ai.x;
    const dy = ai.targetY - ai.y;
    const dist = Math.hypot(dx, dy);

    if (dist > 3) {
        const step = Math.min(moveSpeed, dist);
        ai.vx = (dx / dist) * step;
        ai.vy = (dy / dist) * step;
        ai.x += ai.vx;
        ai.y += ai.vy;
        ai.state = 'running';
        ai.runAnimFrame += 0.25;
    } else {
        ai.vx = 0;
        ai.vy = 0;
        if (ai.state === 'running') {
            ai.state = 'idle';
        }
    }

    // CLAMP AI within baseline run-off
    ai.x = Math.max(COURT.SERVICE_LINE + 10, Math.min(COURT.HALF_LENGTH + COURT.SURROUND_EXTRA_X - 40, ai.x));
    ai.y = Math.max(-COURT.HALF_WIDTH_SINGLES - 40, Math.min(COURT.HALF_WIDTH_SINGLES + 40, ai.y));

    // CHECK IF AI CAN STRIKE THE BALL
    if (ball.active && ball.lastHitter !== ai.id && ball.x > COURT.NET_X) {
        const distToBall = Math.hypot(ball.x - ai.x, ball.y - ai.y);

        // Strike zone criteria: within reach and playable height
        if (distToBall < 55 && ball.z > 10 && ball.z < 105) {
            // Determine intelligent shot target based on human player position
            let aimX = 0; // -1 (left/near) to 1 (right)

            // Hit to open court: away from where human player currently stands
            if (humanPlayer.y < -30) {
                // Human is on left side -> hit to right
                aimX = 0.85 * aimAccuracy;
            } else if (humanPlayer.y > 30) {
                // Human is on right side -> hit to left
                aimX = -0.85 * aimAccuracy;
            } else {
                // Human is center -> aim down sidelines
                aimX = (Math.random() > 0.5 ? 0.75 : -0.75) * aimAccuracy;
            }

            // Decide shot type
            let shotType: ShotType = 'flat';
            const rand = Math.random();

            if (shotAggression > 0.6 && humanPlayer.x < -COURT.HALF_LENGTH - 30 && rand < 0.3) {
                // Player is deep behind baseline -> sneaky drop shot!
                shotType = 'slice';
            } else if (rand < 0.45) {
                shotType = 'topspin';
            }

            // Execute AI shot
            const charge = difficulty === 'hard' ? 0.95 : difficulty === 'medium' ? 0.8 : 0.65;
            const result = executeShot(ai, ball, shotType, aimX, 0.2, charge);

            if (result.success) {
                onShot(result.quality, result.speedMph);
            }
        }
    }
}
