import { BallState, CameraConfig, CourtSurface, FloatingText, Particle, Player, TargetItem } from './types';
import { COURT, worldToScreen } from './isoMath';

export class IsometricTennisRenderer {
    private canvas: HTMLCanvasElement;
    private ctx: CanvasRenderingContext2D;

    constructor(canvas: HTMLCanvasElement) {
        this.canvas = canvas;
        const context = canvas.getContext('2d');
        if (!context) throw new Error('Could not get 2D context');
        this.ctx = context;
    }

    public resize(width: number, height: number) {
        const dpr = window.devicePixelRatio || 1;
        this.canvas.width = width * dpr;
        this.canvas.height = height * dpr;
        this.canvas.style.width = `${width}px`;
        this.canvas.style.height = `${height}px`;
        this.ctx.setTransform(1, 0, 0, 1, 0, 0);
        this.ctx.scale(dpr, dpr);
    }

    public render(
        camera: CameraConfig,
        surface: CourtSurface,
        players: Player[],
        ball: BallState,
        particles: Particle[],
        floatingTexts: FloatingText[],
        targets: TargetItem[],
        serveMeter: { active: boolean; progress: number; sweetSpot: number } | null,
        rallyCount: number
    ) {
        const width = parseFloat(this.canvas.style.width) || this.canvas.width;
        const height = parseFloat(this.canvas.style.height) || this.canvas.height;
        const ctx = this.ctx;

        ctx.clearRect(0, 0, width, height);

        // 1. Draw Stadium Atmosphere / Grandstands
        this.drawStadiumBackground(ctx, width, height, surface);

        // 2. Draw Court Surrounds & Outer Floor
        this.drawCourtSurround(ctx, camera, width, height, surface);

        // 3. Draw Court Playing Surface (Grass stripes / Hard court / Clay)
        this.drawCourtSurface(ctx, camera, width, height, surface);

        // 4. Draw White Tennis Lines
        this.drawCourtLines(ctx, camera, width, height);

        // 5. Draw Net Shadow
        this.drawNetShadow(ctx, camera, width, height);

        // 6. Draw Arcade Target Items (if any)
        if (targets.length > 0) {
            this.drawTargets(ctx, camera, width, height, targets);
        }

        // 7. Depth-sort & draw dynamic objects (Ball, Shadow, Players, Net, Umpire Chair)
        this.drawDepthSortedWorld(ctx, camera, width, height, players, ball);

        // 8. Draw Ball Motion Trail & Chalk/Spark Particles
        this.drawParticles(ctx, camera, width, height, particles);

        // 9. Floating Text & Scores
        this.drawFloatingTexts(ctx, camera, width, height, floatingTexts);

        // 10. Serve Meter Overlay
        if (serveMeter && serveMeter.active) {
            this.drawServeMeter(ctx, camera, width, height, players[0], serveMeter);
        }

        // 11. Subtle Vignette
        this.drawVignette(ctx, width, height);
    }

    private drawStadiumBackground(
        ctx: CanvasRenderingContext2D,
        width: number,
        height: number,
        surface: CourtSurface
    ) {
        // Deep ambient stadium gradient
        const bgGrad = ctx.createLinearGradient(0, 0, 0, height);
        if (surface === 'grass') {
            bgGrad.addColorStop(0, '#102214');
            bgGrad.addColorStop(1, '#08120a');
        } else if (surface === 'clay') {
            bgGrad.addColorStop(0, '#221510');
            bgGrad.addColorStop(1, '#0e0806');
        } else {
            bgGrad.addColorStop(0, '#11172a');
            bgGrad.addColorStop(1, '#080c14');
        }
        ctx.fillStyle = bgGrad;
        ctx.fillRect(0, 0, width, height);

        // Stadium ambient lights / floodlights in top corners
        const drawFloodlight = (x: number, y: number) => {
            const glow = ctx.createRadialGradient(x, y, 10, x, y, 240);
            glow.addColorStop(0, 'rgba(230, 245, 255, 0.22)');
            glow.addColorStop(0.5, 'rgba(180, 220, 255, 0.08)');
            glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
            ctx.fillStyle = glow;
            ctx.beginPath();
            ctx.arc(x, y, 240, 0, Math.PI * 2);
            ctx.fill();
        };

        drawFloodlight(width * 0.15, height * 0.1);
        drawFloodlight(width * 0.85, height * 0.1);
    }

    private drawCourtSurround(
        ctx: CanvasRenderingContext2D,
        camera: CameraConfig,
        w: number,
        h: number,
        surface: CourtSurface
    ) {
        // Outer runoff bounds
        const extraX = COURT.SURROUND_EXTRA_X;
        const extraY = COURT.SURROUND_EXTRA_Y;
        const minX = -COURT.HALF_LENGTH - extraX;
        const maxX = COURT.HALF_LENGTH + extraX;
        const minY = -COURT.HALF_WIDTH_DOUBLES - extraY;
        const maxY = COURT.HALF_WIDTH_DOUBLES + extraY;

        const p1 = worldToScreen(minX, minY, 0, camera, w, h);
        const p2 = worldToScreen(maxX, minY, 0, camera, w, h);
        const p3 = worldToScreen(maxX, maxY, 0, camera, w, h);
        const p4 = worldToScreen(minX, maxY, 0, camera, w, h);

        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.lineTo(p3.x, p3.y);
        ctx.lineTo(p4.x, p4.y);
        ctx.closePath();

        let surroundColor = '#1e3d2b';
        if (surface === 'clay') surroundColor = '#5e2d1f';
        if (surface === 'hard') surroundColor = '#1a4332'; // Classic US Open green surround with blue court

        ctx.fillStyle = surroundColor;
        ctx.fill();

        // Outer perimeter border line
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
        ctx.lineWidth = 3;
        ctx.stroke();

        // Isometric Grandstand Sponsor Banners along sides
        this.drawSponsorBanner(ctx, camera, w, h, minX + 20, minY, maxX - 20, minY, 'ISOTENNIS OPEN');
        this.drawSponsorBanner(ctx, camera, w, h, minX + 20, maxY, maxX - 20, maxY, 'GRAND SLAM ARENA');
    }

    private drawSponsorBanner(
        ctx: CanvasRenderingContext2D,
        camera: CameraConfig,
        w: number,
        h: number,
        x1: number,
        y1: number,
        x2: number,
        y2: number,
        text: string
    ) {
        const b1 = worldToScreen(x1, y1, 0, camera, w, h);
        const b2 = worldToScreen(x2, y2, 0, camera, w, h);
        const t2 = worldToScreen(x2, y2, 28, camera, w, h);
        const t1 = worldToScreen(x1, y1, 28, camera, w, h);

        ctx.beginPath();
        ctx.moveTo(b1.x, b1.y);
        ctx.lineTo(b2.x, b2.y);
        ctx.lineTo(t2.x, t2.y);
        ctx.lineTo(t1.x, t1.y);
        ctx.closePath();

        ctx.fillStyle = '#0c1b26';
        ctx.fill();
        ctx.strokeStyle = '#27496d';
        ctx.lineWidth = 1.5;
        ctx.stroke();

        // Banner text centered
        const midX = (b1.x + b2.x + t1.x + t2.x) / 4;
        const midY = (b1.y + b2.y + t1.y + t2.y) / 4;
        ctx.save();
        ctx.fillStyle = 'rgba(255, 255, 255, 0.4)';
        ctx.font = 'bold 11px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(text, midX, midY);
        ctx.restore();
    }

    private drawCourtSurface(
        ctx: CanvasRenderingContext2D,
        camera: CameraConfig,
        w: number,
        h: number,
        surface: CourtSurface
    ) {
        const minX = -COURT.HALF_LENGTH;
        const maxX = COURT.HALF_LENGTH;
        const minY = -COURT.HALF_WIDTH_DOUBLES;
        const maxY = COURT.HALF_WIDTH_DOUBLES;

        const c1 = worldToScreen(minX, minY, 0, camera, w, h);
        const c2 = worldToScreen(maxX, minY, 0, camera, w, h);
        const c3 = worldToScreen(maxX, maxY, 0, camera, w, h);
        const c4 = worldToScreen(minX, maxY, 0, camera, w, h);

        ctx.save();
        ctx.beginPath();
        ctx.moveTo(c1.x, c1.y);
        ctx.lineTo(c2.x, c2.y);
        ctx.lineTo(c3.x, c3.y);
        ctx.lineTo(c4.x, c4.y);
        ctx.closePath();
        ctx.clip();

        if (surface === 'grass') {
            // Alternating mowed lawn bands
            const stripeCount = 14;
            const stripeWidth = (maxX - minX) / stripeCount;
            for (let i = 0; i < stripeCount; i++) {
                const sx1 = minX + i * stripeWidth;
                const sx2 = sx1 + stripeWidth;
                const s1 = worldToScreen(sx1, minY, 0, camera, w, h);
                const s2 = worldToScreen(sx2, minY, 0, camera, w, h);
                const s3 = worldToScreen(sx2, maxY, 0, camera, w, h);
                const s4 = worldToScreen(sx1, maxY, 0, camera, w, h);

                ctx.beginPath();
                ctx.moveTo(s1.x, s1.y);
                ctx.lineTo(s2.x, s2.y);
                ctx.lineTo(s3.x, s3.y);
                ctx.lineTo(s4.x, s4.y);
                ctx.closePath();
                ctx.fillStyle = i % 2 === 0 ? '#2d6a3f' : '#275d37';
                ctx.fill();
            }

            // Worn clay patch at baselines
            const drawBaselineWear = (centerX: number) => {
                const centerScr = worldToScreen(centerX, 0, 0, camera, w, h);
                const wearGrad = ctx.createRadialGradient(centerScr.x, centerScr.y, 5, centerScr.x, centerScr.y, 60);
                wearGrad.addColorStop(0, 'rgba(180, 145, 95, 0.25)');
                wearGrad.addColorStop(1, 'rgba(180, 145, 95, 0)');
                ctx.fillStyle = wearGrad;
                ctx.beginPath();
                ctx.arc(centerScr.x, centerScr.y, 60, 0, Math.PI * 2);
                ctx.fill();
            };
            drawBaselineWear(-COURT.HALF_LENGTH + 20);
            drawBaselineWear(COURT.HALF_LENGTH - 20);

        } else if (surface === 'clay') {
            // Warm clay
            ctx.fillStyle = '#b84d28';
            ctx.fill();
            // Subtle clay dust texture gradient
            const clayGrad = ctx.createLinearGradient(c1.x, c1.y, c3.x, c3.y);
            clayGrad.addColorStop(0, 'rgba(255, 120, 50, 0.15)');
            clayGrad.addColorStop(0.5, 'rgba(0, 0, 0, 0.05)');
            clayGrad.addColorStop(1, 'rgba(120, 40, 10, 0.2)');
            ctx.fillStyle = clayGrad;
            ctx.fill();

        } else {
            // US Open Hard Court (Deep vibrant Navy Blue)
            ctx.fillStyle = '#22559c';
            ctx.fill();
            const blueGrad = ctx.createLinearGradient(c1.x, c1.y, c3.x, c3.y);
            blueGrad.addColorStop(0, 'rgba(255, 255, 255, 0.08)');
            blueGrad.addColorStop(1, 'rgba(0, 0, 0, 0.15)');
            ctx.fillStyle = blueGrad;
            ctx.fill();
        }

        ctx.restore();
    }

    private drawCourtLines(
        ctx: CanvasRenderingContext2D,
        camera: CameraConfig,
        w: number,
        h: number
    ) {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.4;
        ctx.lineJoin = 'miter';
        ctx.lineCap = 'square';

        const drawSegment = (x1: number, y1: number, x2: number, y2: number) => {
            const p1 = worldToScreen(x1, y1, 0, camera, w, h);
            const p2 = worldToScreen(x2, y2, 0, camera, w, h);
            ctx.beginPath();
            ctx.moveTo(p1.x, p1.y);
            ctx.lineTo(p2.x, p2.y);
            ctx.stroke();
        };

        const L = COURT.HALF_LENGTH;
        const WS = COURT.HALF_WIDTH_SINGLES;
        const WD = COURT.HALF_WIDTH_DOUBLES;
        const S = COURT.SERVICE_LINE;

        // Doubles Baselines
        drawSegment(-L, -WD, -L, WD);
        drawSegment(L, -WD, L, WD);

        // Doubles Sidelines
        drawSegment(-L, -WD, L, -WD);
        drawSegment(-L, WD, L, WD);

        // Singles Sidelines
        drawSegment(-L, -WS, L, -WS);
        drawSegment(-L, WS, L, WS);

        // Service Lines
        drawSegment(-S, -WS, -S, WS);
        drawSegment(S, -WS, S, WS);

        // Center Service Line (connects service lines through the net)
        drawSegment(-S, 0, S, 0);

        // Center Marks on Baselines
        drawSegment(-L, 0, -L + 18, 0);
        drawSegment(L, 0, L - 18, 0);
    }

    private drawNetShadow(
        ctx: CanvasRenderingContext2D,
        camera: CameraConfig,
        w: number,
        h: number
    ) {
        const postY = COURT.NET_POST_Y;
        const p1 = worldToScreen(0, -postY, 0, camera, w, h);
        const p2 = worldToScreen(0, postY, 0, camera, w, h);

        ctx.strokeStyle = 'rgba(0, 0, 0, 0.35)';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.stroke();
    }

    private drawDepthSortedWorld(
        ctx: CanvasRenderingContext2D,
        camera: CameraConfig,
        w: number,
        h: number,
        players: Player[],
        ball: BallState
    ) {
        // Collect renderables with depth keys
        interface RenderItem {
            depth: number;
            draw: () => void;
        }
        const items: RenderItem[] = [];

        // 1. Net Structure
        const netCenterDepth = worldToScreen(0, 0, 0, camera, w, h).depth;
        items.push({
            depth: netCenterDepth,
            draw: () => this.drawNet(ctx, camera, w, h),
        });

        // 2. Umpire Chair (on the sideline at x = 0, y = 210)
        const chairDepth = worldToScreen(0, 215, 0, camera, w, h).depth;
        items.push({
            depth: chairDepth,
            draw: () => this.drawUmpireChair(ctx, camera, w, h),
        });

        // 3. Ball Ground Shadow
        if (ball.active) {
            const shadowScr = worldToScreen(ball.x, ball.y, 0, camera, w, h);
            items.push({
                depth: shadowScr.depth - 0.1, // Draw ground shadow just before ball/players
                draw: () => this.drawBallShadow(ctx, camera, w, h, ball),
            });
        }

        // 4. Players
        for (const p of players) {
            const pScr = worldToScreen(p.x, p.y, p.z, camera, w, h);
            items.push({
                depth: pScr.depth,
                draw: () => this.drawPlayer(ctx, camera, w, h, p),
            });
        }

        // 5. Tennis Ball in Air
        if (ball.active) {
            const bScr = worldToScreen(ball.x, ball.y, ball.z, camera, w, h);
            items.push({
                depth: bScr.depth,
                draw: () => this.drawBall(ctx, camera, w, h, ball),
            });
        }

        // Sort items back-to-front (smaller depth is drawn first)
        items.sort((a, b) => a.depth - b.depth);

        // Execute render calls
        for (const item of items) {
            item.draw();
        }
    }

    private drawNet(
        ctx: CanvasRenderingContext2D,
        camera: CameraConfig,
        w: number,
        h: number
    ) {
        const postY = COURT.NET_POST_Y;
        const steps = 18;
        const dy = (postY * 2) / steps;

        // Draw Net Mesh
        ctx.beginPath();
        for (let i = 0; i <= steps; i++) {
            const curY = -postY + i * dy;
            const norm = Math.min(1, Math.abs(curY) / postY);
            const netH = COURT.NET_HEIGHT_CENTER + (COURT.NET_HEIGHT_POST - COURT.NET_HEIGHT_CENTER) * (norm * norm);

            const bottom = worldToScreen(0, curY, 0, camera, w, h);
            const top = worldToScreen(0, curY, netH, camera, w, h);

            if (i === 0) {
                ctx.moveTo(bottom.x, bottom.y);
            } else {
                ctx.lineTo(bottom.x, bottom.y);
            }
            ctx.lineTo(top.x, top.y);
        }
        ctx.closePath();

        ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
        ctx.fill();

        // Cross-hatch mesh pattern
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.2)';
        ctx.lineWidth = 1;
        for (let i = 0; i <= steps; i += 2) {
            const curY = -postY + i * dy;
            const norm = Math.min(1, Math.abs(curY) / postY);
            const netH = COURT.NET_HEIGHT_CENTER + (COURT.NET_HEIGHT_POST - COURT.NET_HEIGHT_CENTER) * (norm * norm);
            const bottom = worldToScreen(0, curY, 0, camera, w, h);
            const top = worldToScreen(0, curY, netH, camera, w, h);

            ctx.beginPath();
            ctx.moveTo(bottom.x, bottom.y);
            ctx.lineTo(top.x, top.y);
            ctx.stroke();
        }

        // Top White Vinyl Band
        ctx.beginPath();
        for (let i = 0; i <= steps; i++) {
            const curY = -postY + i * dy;
            const norm = Math.min(1, Math.abs(curY) / postY);
            const netH = COURT.NET_HEIGHT_CENTER + (COURT.NET_HEIGHT_POST - COURT.NET_HEIGHT_CENTER) * (norm * norm);
            const top = worldToScreen(0, curY, netH, camera, w, h);
            if (i === 0) ctx.moveTo(top.x, top.y);
            else ctx.lineTo(top.x, top.y);
        }
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 3.5;
        ctx.stroke();

        // Center White Strap
        const strapBot = worldToScreen(0, 0, 0, camera, w, h);
        const strapTop = worldToScreen(0, 0, COURT.NET_HEIGHT_CENTER, camera, w, h);
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(strapBot.x, strapBot.y);
        ctx.lineTo(strapTop.x, strapTop.y);
        ctx.stroke();

        // Metal Net Posts
        const drawPost = (py: number) => {
            const b = worldToScreen(0, py, 0, camera, w, h);
            const t = worldToScreen(0, py, COURT.NET_HEIGHT_POST + 4, camera, w, h);
            ctx.strokeStyle = '#2c3e50';
            ctx.lineWidth = 5;
            ctx.beginPath();
            ctx.moveTo(b.x, b.y);
            ctx.lineTo(t.x, t.y);
            ctx.stroke();

            // Post cap brass
            ctx.fillStyle = '#f39c12';
            ctx.beginPath();
            ctx.arc(t.x, t.y, 3, 0, Math.PI * 2);
            ctx.fill();
        };

        drawPost(-postY);
        drawPost(postY);
    }

    private drawUmpireChair(
        ctx: CanvasRenderingContext2D,
        camera: CameraConfig,
        w: number,
        h: number
    ) {
        const cx = 0;
        const cy = 215;

        const b1 = worldToScreen(cx - 15, cy - 10, 0, camera, w, h);
        const b2 = worldToScreen(cx + 15, cy - 10, 0, camera, w, h);
        const b3 = worldToScreen(cx + 15, cy + 10, 0, camera, w, h);
        const b4 = worldToScreen(cx - 15, cy + 10, 0, camera, w, h);

        const seatH = 65;
        const s1 = worldToScreen(cx - 12, cy - 8, seatH, camera, w, h);
        const s2 = worldToScreen(cx + 12, cy - 8, seatH, camera, w, h);
        const s3 = worldToScreen(cx + 12, cy + 8, seatH, camera, w, h);
        const s4 = worldToScreen(cx - 12, cy + 8, seatH, camera, w, h);

        // Legs
        ctx.strokeStyle = '#34495e';
        ctx.lineWidth = 2.5;
        const drawLeg = (pb: { x: number; y: number }, ps: { x: number; y: number }) => {
            ctx.beginPath();
            ctx.moveTo(pb.x, pb.y);
            ctx.lineTo(ps.x, ps.y);
            ctx.stroke();
        };
        drawLeg(b1, s1);
        drawLeg(b2, s2);
        drawLeg(b3, s3);
        drawLeg(b4, s4);

        // Seat platform
        ctx.fillStyle = '#2980b9';
        ctx.beginPath();
        ctx.moveTo(s1.x, s1.y);
        ctx.lineTo(s2.x, s2.y);
        ctx.lineTo(s3.x, s3.y);
        ctx.lineTo(s4.x, s4.y);
        ctx.closePath();
        ctx.fill();

        // Seated Umpire
        const umpireHead = worldToScreen(cx, cy, seatH + 24, camera, w, h);
        const umpireBody = worldToScreen(cx, cy, seatH + 12, camera, w, h);

        ctx.fillStyle = '#f1c40f'; // jacket
        ctx.beginPath();
        ctx.arc(umpireBody.x, umpireBody.y, 7, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#f5cd79'; // skin
        ctx.beginPath();
        ctx.arc(umpireHead.x, umpireHead.y, 5, 0, Math.PI * 2);
        ctx.fill();

        // Canopy Shade Umbrella
        const roofH = seatH + 42;
        const rTop = worldToScreen(cx, cy, roofH + 10, camera, w, h);
        const r1 = worldToScreen(cx - 24, cy - 20, roofH, camera, w, h);
        const r2 = worldToScreen(cx + 24, cy - 20, roofH, camera, w, h);
        const r3 = worldToScreen(cx + 24, cy + 20, roofH, camera, w, h);
        const r4 = worldToScreen(cx - 24, cy + 20, roofH, camera, w, h);

        ctx.fillStyle = '#e74c3c';
        ctx.beginPath();
        ctx.moveTo(r1.x, r1.y);
        ctx.lineTo(rTop.x, rTop.y);
        ctx.lineTo(r2.x, r2.y);
        ctx.lineTo(r3.x, r3.y);
        ctx.lineTo(r4.x, r4.y);
        ctx.closePath();
        ctx.fill();
    }

    private drawBallShadow(
        ctx: CanvasRenderingContext2D,
        camera: CameraConfig,
        w: number,
        h: number,
        ball: BallState
    ) {
        const shadow = worldToScreen(ball.x, ball.y, 0, camera, w, h);
        const ballScr = worldToScreen(ball.x, ball.y, ball.z, camera, w, h);

        // Height factor (0 to 1)
        const hNorm = Math.min(1, ball.z / 120);
        const shadowRadius = 4 + hNorm * 8;
        const shadowAlpha = Math.max(0.12, 0.45 * (1 - hNorm * 0.7));

        // Dotted depth beacon line connecting shadow to ball
        if (ball.z > 8) {
            ctx.save();
            ctx.setLineDash([2, 4]);
            ctx.strokeStyle = `rgba(255, 255, 255, ${0.15 + (1 - hNorm) * 0.2})`;
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(shadow.x, shadow.y);
            ctx.lineTo(ballScr.x, ballScr.y);
            ctx.stroke();
            ctx.restore();
        }

        // Shadow ellipse
        ctx.fillStyle = `rgba(0, 0, 0, ${shadowAlpha})`;
        ctx.beginPath();
        ctx.ellipse(shadow.x, shadow.y, shadowRadius * 1.3, shadowRadius * 0.7, 0, 0, Math.PI * 2);
        ctx.fill();
    }

    private drawBall(
        ctx: CanvasRenderingContext2D,
        camera: CameraConfig,
        w: number,
        h: number,
        ball: BallState
    ) {
        const scr = worldToScreen(ball.x, ball.y, ball.z, camera, w, h);
        const ballRadius = 5.2 * camera.zoom;

        // Glowing speed halo if fast
        if (ball.speedMph > 85) {
            const glow = ctx.createRadialGradient(scr.x, scr.y, ballRadius, scr.x, scr.y, ballRadius * 2.8);
            glow.addColorStop(0, ball.hitQuality === 'PERFECT' ? 'rgba(255, 215, 0, 0.8)' : 'rgba(255, 255, 120, 0.5)');
            glow.addColorStop(1, 'rgba(255, 255, 0, 0)');
            ctx.fillStyle = glow;
            ctx.beginPath();
            ctx.arc(scr.x, scr.y, ballRadius * 2.8, 0, Math.PI * 2);
            ctx.fill();
        }

        // Tennis Ball Body (Optic Yellow)
        const ballGrad = ctx.createRadialGradient(
            scr.x - ballRadius * 0.3,
            scr.y - ballRadius * 0.3,
            ballRadius * 0.2,
            scr.x,
            scr.y,
            ballRadius
        );
        ballGrad.addColorStop(0, '#ffff55');
        ballGrad.addColorStop(0.7, '#ccff00');
        ballGrad.addColorStop(1, '#88bb00');

        ctx.fillStyle = ballGrad;
        ctx.beginPath();
        ctx.arc(scr.x, scr.y, ballRadius, 0, Math.PI * 2);
        ctx.fill();

        // White Tennis Seam Arc
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(scr.x + ballRadius * 0.2, scr.y, ballRadius * 0.65, Math.PI * 0.3, Math.PI * 1.2);
        ctx.stroke();
    }

    private drawPlayer(
        ctx: CanvasRenderingContext2D,
        camera: CameraConfig,
        w: number,
        h: number,
        p: Player
    ) {
        // Player shadow under feet
        const foot = worldToScreen(p.x, p.y, p.z, camera, w, h);
        ctx.fillStyle = 'rgba(0, 0, 0, 0.38)';
        ctx.beginPath();
        ctx.ellipse(foot.x, foot.y, 16 * camera.zoom, 8 * camera.zoom, 0, 0, Math.PI * 2);
        ctx.fill();

        // Key body landmarks (height above ground)
        const hipH = 22;
        const chestH = 36;
        const headH = 50;

        // Running cycle offset
        const runCycle = Math.sin(p.runAnimFrame * 2);
        const legSpread = p.state === 'running' ? runCycle * 8 : 4;

        // Feet / Shoes
        const leftFoot = worldToScreen(p.x - legSpread * p.facing, p.y - 7, p.z, camera, w, h);
        const rightFoot = worldToScreen(p.x + legSpread * p.facing, p.y + 7, p.z, camera, w, h);

        ctx.fillStyle = '#ffffff'; // White tennis sneakers
        ctx.beginPath();
        ctx.ellipse(leftFoot.x, leftFoot.y, 4.5, 3, 0, 0, Math.PI * 2);
        ctx.ellipse(rightFoot.x, rightFoot.y, 4.5, 3, 0, 0, Math.PI * 2);
        ctx.fill();

        // Legs (shorts to feet)
        const hips = worldToScreen(p.x, p.y, p.z + hipH, camera, w, h);
        ctx.strokeStyle = p.color.skin;
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.moveTo(hips.x, hips.y);
        ctx.lineTo(leftFoot.x, leftFoot.y);
        ctx.moveTo(hips.x, hips.y);
        ctx.lineTo(rightFoot.x, rightFoot.y);
        ctx.stroke();

        // Shorts
        ctx.fillStyle = p.color.shorts;
        ctx.beginPath();
        ctx.ellipse(hips.x, hips.y, 7, 6, 0, 0, Math.PI * 2);
        ctx.fill();

        // Torso / Jersey
        const chest = worldToScreen(p.x, p.y, p.z + chestH, camera, w, h);
        ctx.fillStyle = p.color.shirt;
        ctx.beginPath();
        ctx.ellipse(chest.x, (chest.y + hips.y) / 2, 9, 10, 0, 0, Math.PI * 2);
        ctx.fill();

        // Head & Hair
        const head = worldToScreen(p.x, p.y, p.z + headH, camera, w, h);
        ctx.fillStyle = p.color.skin;
        ctx.beginPath();
        ctx.arc(head.x, head.y, 7, 0, Math.PI * 2);
        ctx.fill();

        // Hair / Cap
        ctx.fillStyle = p.color.hair;
        ctx.beginPath();
        ctx.arc(head.x, head.y - 3, 6.5, Math.PI, Math.PI * 2);
        ctx.fill();

        // Headband
        if (p.color.headband) {
            ctx.strokeStyle = p.color.headband;
            ctx.lineWidth = 2.5;
            ctx.beginPath();
            ctx.arc(head.x, head.y - 2, 7.2, Math.PI * 0.9, Math.PI * 2.1);
            ctx.stroke();
        }

        // ARMS & RACKET
        this.drawRacketAndArms(ctx, camera, w, h, p, chest);
    }

    private drawRacketAndArms(
        ctx: CanvasRenderingContext2D,
        camera: CameraConfig,
        w: number,
        h: number,
        p: Player,
        chest: { x: number; y: number }
    ) {
        let racketWorldAngle = 0;
        let racketArmZ = 34;

        if (p.state === 'swing_forehand') {
            const swingT = p.stateTimer / 14;
            racketWorldAngle = (swingT - 0.5) * Math.PI * 1.4 * p.facing;
            racketArmZ = 30 + Math.sin(swingT * Math.PI) * 10;
        } else if (p.state === 'swing_backhand') {
            const swingT = p.stateTimer / 14;
            racketWorldAngle = -(swingT - 0.5) * Math.PI * 1.4 * p.facing;
            racketArmZ = 32 + Math.sin(swingT * Math.PI) * 10;
        } else if (p.state === 'serve_swing') {
            const swingT = p.stateTimer / 14;
            racketWorldAngle = (1 - swingT) * Math.PI * 0.8;
            racketArmZ = 55 - swingT * 25;
        } else if (p.state === 'serve_toss') {
            racketArmZ = 45;
            racketWorldAngle = -Math.PI * 0.4;
        } else {
            // Idle ready stance
            racketWorldAngle = 0.4 * p.facing;
            racketArmZ = 32;
        }

        // Racket Head Position in World
        const armLength = 26;
        const rx = p.x + Math.cos(racketWorldAngle) * armLength * p.facing;
        const ry = p.y + Math.sin(racketWorldAngle) * armLength;
        const rz = p.z + racketArmZ;

        const racketHead = worldToScreen(rx, ry, rz, camera, w, h);

        // Arm
        ctx.strokeStyle = p.color.skin;
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.moveTo(chest.x, chest.y);
        ctx.lineTo(racketHead.x, racketHead.y);
        ctx.stroke();

        // Racket Handle & Shaft
        ctx.strokeStyle = '#2c3e50';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(racketHead.x, racketHead.y);
        ctx.lineTo(racketHead.x + 8 * p.facing, racketHead.y - 12);
        ctx.stroke();

        // Racket Head Rim
        const rimX = racketHead.x + 16 * p.facing;
        const rimY = racketHead.y - 22;
        ctx.strokeStyle = p.color.racket;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.ellipse(rimX, rimY, 11, 7, p.facing * 0.4, 0, Math.PI * 2);
        ctx.stroke();

        // Racket Strings Grid
        ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
        ctx.fill();

        // Swing Trail Glow if in middle of swing
        if (p.state.startsWith('swing') && p.stateTimer >= 2 && p.stateTimer <= 10) {
            ctx.save();
            ctx.strokeStyle = p.swingType === 'topspin' ? 'rgba(255, 140, 0, 0.45)' : 
                              p.swingType === 'slice' ? 'rgba(0, 220, 255, 0.45)' : 
                              'rgba(255, 255, 255, 0.45)';
            ctx.lineWidth = 5;
            ctx.beginPath();
            ctx.arc(rimX, rimY, 16, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();
        }
    }

    private drawTargets(
        ctx: CanvasRenderingContext2D,
        camera: CameraConfig,
        w: number,
        h: number,
        targets: TargetItem[]
    ) {
        for (const t of targets) {
            if (!t.active) continue;
            const scr = worldToScreen(t.x, t.y, 0, camera, w, h);
            const pulse = 1 + 0.15 * Math.sin(t.pulse);
            const radius = t.radius * camera.zoom * pulse;

            // Target Rings on court
            ctx.save();
            ctx.strokeStyle = t.color;
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.ellipse(scr.x, scr.y, radius * 1.4, radius * 0.7, 0, 0, Math.PI * 2);
            ctx.stroke();

            ctx.fillStyle = t.color;
            ctx.globalAlpha = 0.35;
            ctx.fill();

            // Center Star / Bullseye
            ctx.globalAlpha = 1.0;
            ctx.fillStyle = '#ffffff';
            ctx.beginPath();
            ctx.arc(scr.x, scr.y, 4, 0, Math.PI * 2);
            ctx.fill();

            // Label Points
            ctx.fillStyle = '#ffffff';
            ctx.font = 'bold 12px system-ui, sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText(t.label, scr.x, scr.y - 14);
            ctx.restore();
        }
    }

    private drawParticles(
        ctx: CanvasRenderingContext2D,
        camera: CameraConfig,
        w: number,
        h: number,
        particles: Particle[]
    ) {
        for (const p of particles) {
            const scr = worldToScreen(p.x, p.y, p.z, camera, w, h);
            const alpha = (p.life / p.maxLife) * p.alpha;
            ctx.fillStyle = p.color;
            ctx.globalAlpha = Math.max(0, alpha);

            if (p.type === 'confetti') {
                ctx.fillRect(scr.x, scr.y, p.size * 2, p.size);
            } else {
                ctx.beginPath();
                ctx.arc(scr.x, scr.y, p.size, 0, Math.PI * 2);
                ctx.fill();
            }
        }
        ctx.globalAlpha = 1.0;
    }

    private drawFloatingTexts(
        ctx: CanvasRenderingContext2D,
        camera: CameraConfig,
        w: number,
        h: number,
        texts: FloatingText[]
    ) {
        for (const ft of texts) {
            const scr = worldToScreen(ft.x, ft.y, ft.z, camera, w, h);
            const alpha = (ft.life / ft.maxLife) * ft.alpha;
            ctx.save();
            ctx.globalAlpha = Math.max(0, alpha);
            ctx.font = `900 ${Math.round(20 * ft.scale)}px "Arial Black", system-ui, sans-serif`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';

            // Shadow outline
            ctx.strokeStyle = '#000000';
            ctx.lineWidth = 4;
            ctx.strokeText(ft.text, scr.x, scr.y);

            // Colored fill
            ctx.fillStyle = ft.color;
            ctx.fillText(ft.text, scr.x, scr.y);
            ctx.restore();
        }
    }

    private drawServeMeter(
        ctx: CanvasRenderingContext2D,
        camera: CameraConfig,
        w: number,
        h: number,
        player: Player,
        meter: { progress: number; sweetSpot: number }
    ) {
        const scr = worldToScreen(player.x, player.y, player.z + 75, camera, w, h);
        const barW = 70;
        const barH = 10;
        const bx = scr.x - barW / 2;
        const by = scr.y - 20;

        // Background
        ctx.fillStyle = 'rgba(0, 0, 0, 0.7)';
        ctx.fillRect(bx, by, barW, barH);
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(bx, by, barW, barH);

        // Sweet spot zone (green)
        const sweetW = barW * 0.22;
        const sweetX = bx + barW * meter.sweetSpot - sweetW / 2;
        ctx.fillStyle = '#2ecc71';
        ctx.fillRect(sweetX, by + 1, sweetW, barH - 2);

        // Rising Indicator needle
        const needleX = bx + barW * meter.progress;
        ctx.fillStyle = '#e74c3c';
        ctx.fillRect(needleX - 2, by - 3, 4, barH + 6);
    }

    private drawVignette(ctx: CanvasRenderingContext2D, w: number, h: number) {
        const vig = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.4, w / 2, h / 2, Math.max(w, h) * 0.85);
        vig.addColorStop(0, 'rgba(0, 0, 0, 0)');
        vig.addColorStop(1, 'rgba(0, 0, 0, 0.55)');
        ctx.fillStyle = vig;
        ctx.fillRect(0, 0, w, h);
    }
}
