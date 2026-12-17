import { CameraConfig, CameraPreset } from './types';

// Court standard proportions (units)
export const COURT = {
    HALF_LENGTH: 390,      // Baseline to baseline = 780
    HALF_WIDTH_SINGLES: 135,// Singles width = 270
    HALF_WIDTH_DOUBLES: 175,// Doubles width = 350
    SERVICE_LINE: 210,      // Service line distance from net (both sides)
    NET_X: 0,
    NET_HEIGHT_CENTER: 38,
    NET_HEIGHT_POST: 46,
    NET_POST_Y: 195,
    SURROUND_EXTRA_X: 180,  // Run-off area behind baseline
    SURROUND_EXTRA_Y: 120,  // Run-off area to sides
};

export const CAMERA_PRESETS: Record<CameraPreset, CameraConfig> = {
    iso: {
        azimuth: -Math.PI * 0.33,   // ~ -60 degrees
        elevation: 0.55,           // ~ 31.5 degrees
        zoom: 1.0,
        offsetX: 0,
        offsetY: -20,
    },
    broadcast: {
        azimuth: -Math.PI * 0.5,    // -90 degrees (facing straight up the court)
        elevation: 0.48,           // ~ 27.5 degrees
        zoom: 1.05,
        offsetX: 0,
        offsetY: -30,
    },
    classic: {
        azimuth: -Math.PI * 0.25,   // -45 degrees
        elevation: 0.61,           // ~ 35 degrees
        zoom: 0.95,
        offsetX: 0,
        offsetY: -10,
    },
};

/**
 * Projects a 3D point (world coordinates) to 2D canvas screen pixels
 */
export function worldToScreen(
    x: number,
    y: number,
    z: number,
    camera: CameraConfig,
    canvasWidth: number,
    canvasHeight: number
): { x: number; y: number; depth: number } {
    const cx = canvasWidth / 2 + camera.offsetX;
    const cy = canvasHeight / 2 + camera.offsetY;

    const cosA = Math.cos(camera.azimuth);
    const sinA = Math.sin(camera.azimuth);
    const sinE = Math.sin(camera.elevation);
    const cosE = Math.cos(camera.elevation);

    // Rotate azimuth around Z
    const rx = x * cosA - y * sinA;
    const ry = x * sinA + y * cosA;

    // Project with elevation and height
    const sx = cx + rx * camera.zoom;
    const sy = cy + (ry * sinE - z * cosE) * camera.zoom;

    // Depth for z-sorting (objects further away have smaller depth)
    const depth = ry * cosE + z * sinE;

    return { x: sx, y: sy, depth };
}

/**
 * Converts 2D screen coordinates back to 3D world coordinates on the ground plane (z = 0)
 */
export function screenToWorldGround(
    screenX: number,
    screenY: number,
    camera: CameraConfig,
    canvasWidth: number,
    canvasHeight: number
): { x: number; y: number } {
    const cx = canvasWidth / 2 + camera.offsetX;
    const cy = canvasHeight / 2 + camera.offsetY;

    const cosA = Math.cos(camera.azimuth);
    const sinA = Math.sin(camera.azimuth);
    const sinE = Math.sin(camera.elevation);

    const rx = (screenX - cx) / camera.zoom;
    const ry = (screenY - cy) / (camera.zoom * sinE);

    // Inverse rotation
    const x = rx * cosA + ry * sinA;
    const y = -rx * sinA + ry * cosA;

    return { x, y };
}

/**
 * Calculates net height at a given Y lateral coordinate (droops slightly in the center)
 */
export function getNetHeightAt(y: number): number {
    const norm = Math.min(1, Math.abs(y) / COURT.NET_POST_Y);
    // Parabolic sag towards center
    return COURT.NET_HEIGHT_CENTER + (COURT.NET_HEIGHT_POST - COURT.NET_HEIGHT_CENTER) * (norm * norm);
}

/**
 * Checks if coordinates are within the singles tennis lines (including line width tolerance)
 */
export function isInSinglesCourt(x: number, y: number, tolerance = 3): boolean {
    return (
        Math.abs(x) <= COURT.HALF_LENGTH + tolerance &&
        Math.abs(y) <= COURT.HALF_WIDTH_SINGLES + tolerance
    );
}

/**
 * Checks if a serve landed in the designated service box
 * @param x World X
 * @param y World Y
 * @param targetSide 'deuce' or 'ad'
 * @param isNearServer true if player is serving to opponent (opponent box: x in [0, 210])
 */
export function isInServiceBox(
    x: number,
    y: number,
    targetSide: 'deuce' | 'ad',
    isNearServer: boolean,
    tolerance = 4
): boolean {
    // If near server served, ball lands on far side (x > 0)
    const minX = isNearServer ? -tolerance : -COURT.SERVICE_LINE - tolerance;
    const maxX = isNearServer ? COURT.SERVICE_LINE + tolerance : tolerance;

    if (x < minX || x > maxX) return false;

    if (isNearServer) {
        // Near server serving:
        // Deuce court serve aims at opponent's deuce box: y in [-135, 0]
        // Ad court serve aims at opponent's ad box: y in [0, 135]
        if (targetSide === 'deuce') {
            return y >= -COURT.HALF_WIDTH_SINGLES - tolerance && y <= tolerance;
        } else {
            return y >= -tolerance && y <= COURT.HALF_WIDTH_SINGLES + tolerance;
        }
    } else {
        // Far server serving:
        // Deuce court serve aims at player's deuce box: y in [0, 135]
        // Ad court serve aims at player's ad box: y in [-135, 0]
        if (targetSide === 'deuce') {
            return y >= -tolerance && y <= COURT.HALF_WIDTH_SINGLES + tolerance;
        } else {
            return y >= -COURT.HALF_WIDTH_SINGLES - tolerance && y <= tolerance;
        }
    }
}
