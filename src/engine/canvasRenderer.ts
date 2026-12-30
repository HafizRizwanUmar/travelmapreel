import { ReelSettings, ResolvedLeg } from '../types';

export const CANVAS_W = 1080;
export const CANVAS_H = 1920;
export const FPS = 30;
const TILE_SIZE = 256;
const VERTICAL_BIAS = 0.56;

export interface CameraState {
  lat: number;
  lng: number;
  zoom: number;
}

interface CameraKeyframe {
  frame: number;
  lat: number;
  lng: number;
  zoom: number;
}

const tileCache = new Map<string, HTMLImageElement | 'loading' | 'error'>();

export function requestTile(z: number, x: number, y: number, onLoad?: () => void): HTMLImageElement | null {
  const key = `${z}/${x}/${y}`;
  const existing = tileCache.get(key);
  if (existing instanceof HTMLImageElement) return existing;
  if (existing === 'loading' || existing === 'error') return null;

  tileCache.set(key, 'loading');
  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.onload = () => {
    tileCache.set(key, img);
    onLoad?.();
  };
  img.onerror = () => {
    tileCache.set(key, 'error');
  };
  img.src = `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${y}/${x}`;
  return null;
}

export function latLngToWorld(lat: number, lng: number): [number, number] {
  const x = (lng + 180) / 360;
  const sinLat = Math.sin((lat * Math.PI) / 180);
  const clamped = Math.max(-0.9999, Math.min(0.9999, sinLat));
  const y = 0.5 - Math.log((1 + clamped) / (1 - clamped)) / (4 * Math.PI);
  return [x, y];
}

function latLngToScreen(
  lat: number,
  lng: number,
  cam: CameraState
): [number, number] {
  const [wx, wy] = latLngToWorld(lat, lng);
  const [cwx, cwy] = latLngToWorld(cam.lat, cam.lng);
  const scale = TILE_SIZE * Math.pow(2, cam.zoom);
  return [
    CANVAS_W * 0.5 + (wx - cwx) * scale,
    CANVAS_H * VERTICAL_BIAS + (wy - cwy) * scale,
  ];
}

function smoothstep(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function computeOverviewCamera(legs: ResolvedLeg[]): CameraState {
  if (legs.length === 0) return { lat: 30, lng: 70, zoom: 4.2 };
  let minLat = 90;
  let maxLat = -90;
  let minLng = 180;
  let maxLng = -180;
  for (const leg of legs) {
    for (const [lat, lng] of leg.waypoints) {
      if (lat < minLat) minLat = lat;
      if (lat > maxLat) maxLat = lat;
      if (lng < minLng) minLng = lng;
      if (lng > maxLng) maxLng = lng;
    }
  }
  const lat = (minLat + maxLat) / 2;
  const lng = (minLng + maxLng) / 2;
  const span = Math.max((maxLat - minLat) * 0.75, (maxLng - minLng) * 1.15, 0.5);
  const zoom = Math.max(2.6, Math.min(8.5, Math.log2(260 / span)));
  return { lat, lng, zoom };
}

export function buildCameraKeyframes(
  legs: ResolvedLeg[],
  introFrames: number,
  outroFrames: number
): CameraKeyframe[] {
  if (legs.length === 0) {
    return [{ frame: 0, lat: 30, lng: 70, zoom: 4.2 }];
  }
  const first = legs[0].cameraTarget;
  const overview = computeOverviewCamera(legs);
  const tripsEnd = legs[legs.length - 1].endFrame;
  const totalFrames = tripsEnd + outroFrames;

  const kf: CameraKeyframe[] = [];
  if (introFrames > 0) {
    kf.push({
      frame: 0,
      lat: first.lat + 0.3,
      lng: first.lng,
      zoom: Math.max(3.2, first.zoom - 1.2),
    });
    kf.push({ frame: introFrames, lat: first.lat, lng: first.lng, zoom: first.zoom });
  } else {
    kf.push({ frame: 0, lat: first.lat, lng: first.lng, zoom: first.zoom });
  }

  for (let i = 0; i < legs.length; i++) {
    const leg = legs[i];
    const prev = i > 0 ? legs[i - 1] : null;
    const changed =
      !prev ||
      Math.abs(prev.cameraTarget.lat - leg.cameraTarget.lat) > 0.05 ||
      Math.abs(prev.cameraTarget.lng - leg.cameraTarget.lng) > 0.05 ||
      Math.abs(prev.cameraTarget.zoom - leg.cameraTarget.zoom) > 0.15;

    if (changed) {
      const arrive = Math.min(
        leg.endFrame - 2,
        leg.startFrame + Math.max(8, Math.round(leg.durationFrames * 0.35))
      );
      kf.push({
        frame: arrive,
        lat: leg.cameraTarget.lat,
        lng: leg.cameraTarget.lng,
        zoom: leg.cameraTarget.zoom,
      });
    }

    const next = i < legs.length - 1 ? legs[i + 1] : null;
    const nextChanges =
      !next ||
      Math.abs(next.cameraTarget.lat - leg.cameraTarget.lat) > 0.05 ||
      Math.abs(next.cameraTarget.lng - leg.cameraTarget.lng) > 0.05 ||
      Math.abs(next.cameraTarget.zoom - leg.cameraTarget.zoom) > 0.15;
    if (nextChanges) {
      kf.push({
        frame: leg.endFrame,
        lat: leg.cameraTarget.lat,
        lng: leg.cameraTarget.lng,
        zoom: leg.cameraTarget.zoom,
      });
    }
  }

  if (outroFrames > 0) {
    kf.push({
      frame: tripsEnd + Math.round(outroFrames * 0.55),
      lat: overview.lat,
      lng: overview.lng,
      zoom: overview.zoom,
    });
    kf.push({
      frame: totalFrames,
      lat: overview.lat,
      lng: overview.lng,
      zoom: Math.max(2.5, overview.zoom - 0.1),
    });
  }

  const cleaned: CameraKeyframe[] = [];
  for (const item of kf) {
    if (cleaned.length > 0 && cleaned[cleaned.length - 1].frame >= item.frame) {
      cleaned[cleaned.length - 1] = item;
    } else {
      cleaned.push(item);
    }
  }
  return cleaned;
}

export function getCameraAtFrame(keyframes: CameraKeyframe[], frame: number): CameraState {
  if (keyframes.length === 0) return { lat: 30, lng: 70, zoom: 4.2 };
  if (frame <= keyframes[0].frame) return keyframes[0];
  const last = keyframes[keyframes.length - 1];
  if (frame >= last.frame) return last;

  for (let i = 0; i < keyframes.length - 1; i++) {
    const a = keyframes[i];
    const b = keyframes[i + 1];
    if (frame >= a.frame && frame <= b.frame) {
      const t = smoothstep((frame - a.frame) / Math.max(1, b.frame - a.frame));
      return {
        lat: lerp(a.lat, b.lat, t),
        lng: lerp(a.lng, b.lng, t),
        zoom: lerp(a.zoom, b.zoom, t),
      };
    }
  }
  return last;
}

function slicePolyline(
  pts: [number, number][],
  progress: number
): { points: [number, number][]; head: [number, number]; angleRad: number } | null {
  if (pts.length < 2 || progress <= 0) return null;
  const segLens: number[] = [];
  let total = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const d = Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]);
    segLens.push(d);
    total += d;
  }
  if (total < 0.001) return null;

  const target = clamp01(progress) * total;
  const out: [number, number][] = [pts[0]];
  let accum = 0;
  let head = pts[0];
  let angleRad = 0;

  for (let i = 0; i < segLens.length; i++) {
    const len = segLens[i];
    const p0 = pts[i];
    const p1 = pts[i + 1];
    if (accum + len >= target) {
      const f = len > 0 ? (target - accum) / len : 1;
      head = [lerp(p0[0], p1[0], f), lerp(p0[1], p1[1], f)];
      out.push(head);
      angleRad = Math.atan2(p1[1] - p0[1], p1[0] - p0[0]);
      return { points: out, head, angleRad };
    }
    out.push(p1);
    accum += len;
    head = p1;
    angleRad = Math.atan2(p1[1] - p0[1], p1[0] - p0[0]);
  }
  return { points: out, head, angleRad };
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

export function renderFrameToCanvas(
  ctx: CanvasRenderingContext2D,
  frame: number,
  legs: ResolvedLeg[],
  keyframes: CameraKeyframe[],
  settings: ReelSettings,
  introFrames: number,
  outroFrames: number,
  onTileLoaded?: () => void
) {
  const cam = getCameraAtFrame(keyframes, frame);
  const tripsEnd = legs.length > 0 ? legs[legs.length - 1].endFrame : introFrames;

  // 1. Background fill
  ctx.fillStyle = '#0e1410';
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

  // 2. Satellite tile pyramid (base zoom + detail zoom)
  const [cwx, cwy] = latLngToWorld(cam.lat, cam.lng);
  const worldPx = TILE_SIZE * Math.pow(2, cam.zoom);
  const detailZ = Math.max(3, Math.min(12, Math.round(cam.zoom + 0.25)));
  const baseZ = Math.max(3, Math.min(4, detailZ - 2));
  const zoomLayers = baseZ === detailZ ? [detailZ] : [baseZ, detailZ];

  ctx.save();
  ctx.filter = 'brightness(0.84) contrast(1.12) saturate(1.08)';
  for (const z of zoomLayers) {
    const n = Math.pow(2, z);
    const tileScreen = worldPx / n;
    const minWx = cwx - (CANVAS_W * 0.5) / worldPx;
    const maxWx = cwx + (CANVAS_W * 0.5) / worldPx;
    const minWy = cwy - (CANVAS_H * VERTICAL_BIAS) / worldPx;
    const maxWy = cwy + (CANVAS_H * (1 - VERTICAL_BIAS)) / worldPx;

    const xMin = Math.max(0, Math.floor(minWx * n) - 1);
    const xMax = Math.min(n - 1, Math.ceil(maxWx * n) + 1);
    const yMin = Math.max(0, Math.floor(minWy * n) - 1);
    const yMax = Math.min(n - 1, Math.ceil(maxWy * n) + 1);

    for (let x = xMin; x <= xMax; x++) {
      for (let y = yMin; y <= yMax; y++) {
        const img = requestTile(z, x, y, onTileLoaded);
        if (img) {
          const left = CANVAS_W * 0.5 + (x / n - cwx) * worldPx;
          const top = CANVAS_H * VERTICAL_BIAS + (y / n - cwy) * worldPx;
          ctx.drawImage(img, left, top, tileScreen + 1, tileScreen + 1);
        }
      }
    }
  }
  ctx.restore();

  // 3. Glowing neon routes + active arrowhead
  let activeHead: { x: number; y: number; angleRad: number; color: string } | null = null;

  if (frame >= introFrames) {
    for (const leg of legs) {
      if (frame < leg.startFrame) break;
      const progress =
        frame >= leg.endFrame
          ? 1
          : (frame - leg.startFrame) / Math.max(1, leg.endFrame - leg.startFrame);
      const isActive = frame >= leg.startFrame && frame < leg.endFrame;

      const screenPts = leg.waypoints.map(([lat, lng]) => latLngToScreen(lat, lng, cam));
      const sliced = slicePolyline(screenPts, progress);
      if (!sliced || sliced.points.length < 2) continue;

      const tracePath = () => {
        ctx.beginPath();
        ctx.moveTo(sliced.points[0][0], sliced.points[0][1]);
        for (let i = 1; i < sliced.points.length; i++) {
          ctx.lineTo(sliced.points[i][0], sliced.points[i][1]);
        }
      };

      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      // Outer neon glow
      tracePath();
      ctx.strokeStyle = leg.color;
      ctx.lineWidth = isActive ? 16 : 10;
      ctx.globalAlpha = isActive ? 0.34 : 0.16;
      ctx.stroke();

      // Main neon line
      tracePath();
      ctx.strokeStyle = leg.color;
      ctx.lineWidth = isActive ? 6.5 : 4.2;
      ctx.globalAlpha = isActive ? 1 : 0.85;
      ctx.stroke();

      // Bright white highlight core on active trip
      if (isActive) {
        tracePath();
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 2.2;
        ctx.globalAlpha = 0.75;
        ctx.stroke();
      }
      ctx.restore();

      if (isActive) {
        activeHead = {
          x: sliced.head[0],
          y: sliced.head[1],
          angleRad: sliced.angleRad,
          color: leg.color,
        };
      }
    }
  }

  if (activeHead) {
    ctx.save();
    ctx.translate(activeHead.x, activeHead.y);
    ctx.rotate(activeHead.angleRad);
    ctx.shadowColor = activeHead.color;
    ctx.shadowBlur = 14;
    ctx.beginPath();
    ctx.moveTo(15, 0);
    ctx.lineTo(-9, -9.5);
    ctx.lineTo(-3.5, 0);
    ctx.lineTo(-9, 9.5);
    ctx.closePath();
    ctx.fillStyle = activeHead.color;
    ctx.fill();
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.restore();
  }

  // 4. City pins + crisp white labels (hidden during intro, respecting top HUD safe zone)
  const markerAlpha =
    introFrames === 0
      ? 1
      : clamp01((frame - (introFrames - 2)) / 12);

  if (markerAlpha > 0.01) {
    const uniqueCities = new Map<string, [number, number]>();
    for (const leg of legs) {
      if (frame < leg.startFrame) break;
      const firstPt = leg.waypoints[0];
      const lastPt = leg.waypoints[leg.waypoints.length - 1];
      if (!uniqueCities.has(leg.fromName)) uniqueCities.set(leg.fromName, firstPt);
      if (frame >= leg.endFrame - 4 && !uniqueCities.has(leg.toName)) {
        uniqueCities.set(leg.toName, lastPt);
      }
    }

    const drawnBoxes: { x: number; y: number; w: number; h: number }[] = [];
    ctx.save();
    ctx.globalAlpha = markerAlpha;
    ctx.font = '700 28px Montserrat, sans-serif';
    ctx.textBaseline = 'middle';

    for (const [name, [lat, lng]] of uniqueCities.entries()) {
      const [sx, sy] = latLngToScreen(lat, lng, cam);
      if (sx < 40 || sx > CANVAS_W - 40 || sy < 540 || sy > CANVAS_H - 130) continue;

      const textW = ctx.measureText(name).width;
      const box = { x: sx + 10, y: sy - 24, w: textW + 14, h: 34 };
      const collides = drawnBoxes.some(
        (b) =>
          box.x < b.x + b.w &&
          box.x + box.w > b.x &&
          box.y < b.y + b.h &&
          box.y + box.h > b.y
      );

      // Dot
      ctx.beginPath();
      ctx.arc(sx, sy, 5.5, 0, Math.PI * 2);
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.75)';
      ctx.lineWidth = 2;
      ctx.stroke();

      if (!collides) {
        drawnBoxes.push(box);
        ctx.save();
        ctx.shadowColor = 'rgba(0,0,0,0.9)';
        ctx.shadowBlur = 8;
        ctx.shadowOffsetY = 2;
        ctx.fillStyle = '#FFFFFF';
        ctx.fillText(name, sx + 13, sy - 6);
        ctx.restore();
      }
    }
    ctx.restore();
  }

  // 5. Top & bottom dark vignettes
  const topGrad = ctx.createLinearGradient(0, 0, 0, 680);
  topGrad.addColorStop(0, 'rgba(0,0,0,0.8)');
  topGrad.addColorStop(0.48, 'rgba(0,0,0,0.44)');
  topGrad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = topGrad;
  ctx.fillRect(0, 0, CANVAS_W, 680);

  const botGrad = ctx.createLinearGradient(0, CANVAS_H - 280, 0, CANVAS_H);
  botGrad.addColorStop(0, 'rgba(0,0,0,0)');
  botGrad.addColorStop(1, 'rgba(0,0,0,0.65)');
  ctx.fillStyle = botGrad;
  ctx.fillRect(0, CANVAS_H - 280, CANVAS_W, 280);

  // 6. Intro Title Card
  if (introFrames > 0) {
    let introOpacity = 0;
    if (frame < 10) introOpacity = frame / 10;
    else if (frame < introFrames - 14) introOpacity = 1;
    else if (frame < introFrames) introOpacity = (introFrames - frame) / 14;

    if (introOpacity > 0.01) {
      const scale = lerp(0.96, 1.04, clamp01(frame / introFrames));
      ctx.save();
      ctx.globalAlpha = introOpacity;
      ctx.translate(CANVAS_W / 2, CANVAS_H / 2 - 40);
      ctx.scale(scale, scale);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      // Giant "2026"
      ctx.shadowColor = 'rgba(0,0,0,0.65)';
      ctx.shadowBlur = 32;
      ctx.shadowOffsetY = 10;
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '900 250px Montserrat, sans-serif';
      ctx.fillText(settings.year || '2026', 0, 10);

      // Overlapping gold italic "my year in"
      ctx.shadowColor = 'rgba(0,0,0,0.8)';
      ctx.shadowBlur = 22;
      ctx.fillStyle = '#F3DF72';
      ctx.font = 'italic 400 124px "Instrument Serif", Georgia, serif';
      ctx.fillText(settings.introTopText || 'my year in', 0, -112);

      // Gold italic "XX trips"
      ctx.font = 'italic 400 100px "Instrument Serif", Georgia, serif';
      ctx.fillText(`${legs.length} trip${legs.length === 1 ? '' : 's'}`, 0, 152);
      ctx.restore();
    }
  }

  // 7. Main Timeline HUD
  const hudOpacity =
    introFrames === 0 ? 1 : clamp01((frame - (introFrames - 8)) / 14);

  if (hudOpacity > 0.01 && legs.length > 0) {
    let cumulativeKm = 0;
    let activeLeg = legs[0];
    if (frame >= introFrames) {
      for (const leg of legs) {
        if (frame >= leg.endFrame) {
          cumulativeKm += leg.distanceKm;
          activeLeg = leg;
        } else if (frame >= leg.startFrame) {
          const p = (frame - leg.startFrame) / Math.max(1, leg.endFrame - leg.startFrame);
          cumulativeKm += leg.distanceKm * p;
          activeLeg = leg;
          break;
        } else {
          break;
        }
      }
    }

    const isFinished = frame >= tripsEnd;
    const totalKm = legs.reduce((s, l) => s + l.distanceKm, 0);

    ctx.save();
    ctx.globalAlpha = hudOpacity;
    ctx.textBaseline = 'alphabetic';

    // Header: "my travels, 2026"
    const prefix = settings.headerPrefix || 'my travels,';
    const yearStr = settings.year || '2026';
    ctx.font = 'italic 400 66px "Instrument Serif", Georgia, serif';
    const prefixW = ctx.measureText(prefix).width;
    ctx.font = '800 54px Montserrat, sans-serif';
    const yearW = ctx.measureText(yearStr).width;
    const headerStartX = (CANVAS_W - (prefixW + 14 + yearW)) / 2;

    ctx.shadowColor = 'rgba(0,0,0,0.75)';
    ctx.shadowBlur = 18;
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'italic 400 66px "Instrument Serif", Georgia, serif';
    ctx.fillText(prefix, headerStartX, 178);
    ctx.font = '800 54px Montserrat, sans-serif';
    ctx.fillText(yearStr, headerStartX + prefixW + 14, 178);

    // Live odometer + colored italic "km"
    const kmDigits = Math.round(cumulativeKm).toLocaleString('en-US');
    ctx.font = '900 144px Montserrat, sans-serif';
    const digitsW = ctx.measureText(kmDigits).width;
    ctx.font = 'italic 400 94px "Instrument Serif", Georgia, serif';
    const unitW = ctx.measureText('km').width;
    const odoStartX = (CANVAS_W - (digitsW + 12 + unitW)) / 2;

    ctx.shadowBlur = 26;
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '900 144px Montserrat, sans-serif';
    ctx.fillText(kmDigits, odoStartX, 318);

    ctx.fillStyle = activeLeg.color;
    ctx.font = 'italic 400 94px "Instrument Serif", Georgia, serif';
    ctx.fillText('km', odoStartX + digitsW + 12, 318);

    // Trip pill + route label (NO month names — trips only!)
    const pillText = isFinished
      ? `${legs.length} TRIPS`
      : `TRIP ${String(activeLeg.id).padStart(2, '0')}`;
    const routeText = isFinished
      ? `${legs[legs.length - 1].toName} • Complete`
      : activeLeg.label;

    ctx.font = '900 32px Montserrat, sans-serif';
    const pillTextW = ctx.measureText(pillText).width;
    const pillW = pillTextW + 44;
    const pillH = 54;

    ctx.font = '700 40px Montserrat, sans-serif';
    const routeTextW = ctx.measureText(routeText).width;
    const rowStartX = (CANVAS_W - (pillW + 18 + routeTextW)) / 2;
    const pillY = 344;

    ctx.save();
    ctx.shadowColor = `${activeLeg.color}66`;
    ctx.shadowBlur = 20;
    ctx.fillStyle = activeLeg.color;
    drawRoundedRect(ctx, rowStartX, pillY, pillW, pillH, 14);
    ctx.fill();
    ctx.restore();

    ctx.fillStyle = '#0A0D0B';
    ctx.font = '900 32px Montserrat, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(pillText, rowStartX + pillW / 2, pillY + pillH / 2 + 1);

    ctx.textAlign = 'left';
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '700 40px Montserrat, sans-serif';
    ctx.fillText(routeText, rowStartX + pillW + 18, pillY + pillH / 2 + 1);

    // Segmented trip progress bar
    const barW = 780;
    const barX = (CANVAS_W - barW) / 2;
    const barY = 426;
    const gap = legs.length > 24 ? 5 : 7;
    const segW = (barW - gap * (legs.length - 1)) / legs.length;

    for (let i = 0; i < legs.length; i++) {
      const leg = legs[i];
      const sx = barX + i * (segW + gap);
      const fill =
        frame >= leg.endFrame
          ? 1
          : frame <= leg.startFrame
          ? 0
          : (frame - leg.startFrame) / Math.max(1, leg.endFrame - leg.startFrame);

      ctx.fillStyle = 'rgba(255,255,255,0.24)';
      drawRoundedRect(ctx, sx, barY, segW, 9, 4.5);
      ctx.fill();

      if (fill > 0) {
        ctx.fillStyle = leg.color;
        drawRoundedRect(ctx, sx, barY, Math.max(4, segW * fill), 9, 4.5);
        ctx.fill();
      }
    }

    // Outro bottom summary pill
    if (outroFrames > 0) {
      const outroAlpha = clamp01((frame - (tripsEnd + 18)) / 22);
      if (outroAlpha > 0.01) {
        ctx.save();
        ctx.globalAlpha = outroAlpha;
        const summary = `${legs.length} TRIPS  •  ${totalKm.toLocaleString('en-US')} km`;
        ctx.font = '800 30px Montserrat, sans-serif';
        const sw = ctx.measureText(summary).width + 76;
        const sh = 66;
        const sx = (CANVAS_W - sw) / 2;
        const sy = CANVAS_H - 185;

        ctx.fillStyle = 'rgba(10, 14, 12, 0.8)';
        drawRoundedRect(ctx, sx, sy, sw, sh, 33);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.24)';
        ctx.lineWidth = 1.5;
        ctx.stroke();

        ctx.fillStyle = '#F3DF72';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(summary, CANVAS_W / 2, sy + sh / 2 + 1);
        ctx.restore();
      }
    }

    ctx.restore();
  }
}

export async function preloadTilesForTimeline(
  keyframes: CameraKeyframe[],
  totalFrames: number
): Promise<void> {
  const promises: Promise<void>[] = [];
  const seen = new Set<string>();

  for (let f = 0; f <= totalFrames; f += 15) {
    const cam = getCameraAtFrame(keyframes, f);
    const [cwx, cwy] = latLngToWorld(cam.lat, cam.lng);
    const worldPx = TILE_SIZE * Math.pow(2, cam.zoom);
    const detailZ = Math.max(3, Math.min(12, Math.round(cam.zoom + 0.25)));
    const baseZ = Math.max(3, Math.min(4, detailZ - 2));

    for (const z of baseZ === detailZ ? [detailZ] : [baseZ, detailZ]) {
      const n = Math.pow(2, z);
      const minWx = cwx - (CANVAS_W * 0.5) / worldPx;
      const maxWx = cwx + (CANVAS_W * 0.5) / worldPx;
      const minWy = cwy - (CANVAS_H * VERTICAL_BIAS) / worldPx;
      const maxWy = cwy + (CANVAS_H * (1 - VERTICAL_BIAS)) / worldPx;

      const xMin = Math.max(0, Math.floor(minWx * n) - 1);
      const xMax = Math.min(n - 1, Math.ceil(maxWx * n) + 1);
      const yMin = Math.max(0, Math.floor(minWy * n) - 1);
      const yMax = Math.min(n - 1, Math.ceil(maxWy * n) + 1);

      for (let x = xMin; x <= xMax; x++) {
        for (let y = yMin; y <= yMax; y++) {
          const key = `${z}/${x}/${y}`;
          if (seen.has(key) || tileCache.get(key) instanceof HTMLImageElement) continue;
          seen.add(key);
          promises.push(
            new Promise((resolve) => {
              const timeout = setTimeout(resolve, 3500);
              requestTile(z, x, y, () => {
                clearTimeout(timeout);
                resolve();
              });
            })
          );
        }
      }
    }
  }

  await Promise.all(promises);
}
