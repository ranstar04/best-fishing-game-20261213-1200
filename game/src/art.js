// Last Light Lagoon — the painter.
//
// Everything is drawn with canvas paths at run time: no image files.
// The scene is a cross-section of the lagoon at dusk — sky and hills
// above the waterline, a lit underwater world below it — so the player
// can watch fish cruise, circle the lure and finally take it.

export const W = 1280, H = 480, WATER_Y = 214;

export function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
export function lerp(a, b, t) { return a + (b - a) * t; }
export function smooth(t) { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }

// Deterministic pseudo-random from an integer seed (stable scenery).
export function seeded(seed) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

function hexRgb(hex) {
  return [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
}
export function mixColor(a, b, t) {
  const ca = hexRgb(a), cb = hexRgb(b);
  return `rgb(${ca.map((v, i) => Math.round(lerp(v, cb[i], t))).join(',')})`;
}
export function alpha(hex, a) {
  const c = hexRgb(hex);
  return `rgba(${c[0]},${c[1]},${c[2]},${a})`;
}

export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// Sky keyframes across one evening: golden hour -> ember -> indigo night.
const SKY = [
  { top: '#3a4a8f', mid: '#c65d7b', low: '#ffb36b', sun: '#ffd98a', hill1: '#5b4a7a', hill2: '#3c3358', waterTop: '#2e7f96', waterDeep: '#123a5e' },
  { top: '#232a5e', mid: '#8f4470', low: '#ff8c5a', sun: '#ffb36b', hill1: '#463a66', hill2: '#2c2547', waterTop: '#256b84', waterDeep: '#0d2c4c' },
  { top: '#0b1026', mid: '#2c2a5e', low: '#6b4470', sun: '#e8ecff', hill1: '#241f42', hill2: '#171331', waterTop: '#174a66', waterDeep: '#071e38' },
];
export function palette(evening) {
  const t = clamp(evening, 0, 1) * (SKY.length - 1);
  const i = Math.min(SKY.length - 2, Math.floor(t)), f = t - i;
  const out = {};
  for (const k of Object.keys(SKY[0])) out[k] = mixColor(SKY[i][k], SKY[i + 1][k], f);
  return out;
}

export function drawSky(ctx, evening, t, weather) {
  const p = palette(evening);
  const g = ctx.createLinearGradient(0, 0, 0, WATER_Y + 30);
  g.addColorStop(0, p.top); g.addColorStop(0.55, p.mid); g.addColorStop(1, p.low);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, WATER_Y + 2);

  // Stars fade in as the light goes.
  const starA = smooth((evening - 0.35) / 0.6);
  if (starA > 0.02) {
    const rnd = seeded(4242);
    for (let i = 0; i < 130; i++) {
      const x = rnd() * W, y = rnd() * 150, r = rnd() * 1.4 + 0.4;
      const tw = 0.55 + 0.45 * Math.sin(t * (1 + rnd() * 2) + i);
      ctx.fillStyle = `rgba(255,250,230,${(starA * tw * (1 - y / 190)).toFixed(3)})`;
      ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
    }
  }

  // The sun sinks into the lagoon; the moon takes its shift.
  const sunX = 905, sunY = lerp(96, WATER_Y + 26, smooth(evening * 1.25));
  if (evening < 0.92) {
    const glow = ctx.createRadialGradient(sunX, sunY, 4, sunX, sunY, 190);
    glow.addColorStop(0, alpha('#ffd98a', 0.85)); glow.addColorStop(0.25, alpha('#ffab63', 0.35)); glow.addColorStop(1, 'rgba(255,140,80,0)');
    ctx.fillStyle = glow; ctx.fillRect(sunX - 200, sunY - 200, 400, 400);
    ctx.fillStyle = p.sun;
    ctx.beginPath(); ctx.arc(sunX, sunY, 34, 0, 7); ctx.fill();
    ctx.fillStyle = alpha('#fff6dd', 0.9);
    ctx.beginPath(); ctx.arc(sunX, sunY, 27, 0, 7); ctx.fill();
  }
  const moonA = smooth((evening - 0.45) / 0.5);
  if (moonA > 0.02) {
    ctx.save(); ctx.globalAlpha = moonA;
    const mx = 1095, my = lerp(120, 58, moonA);
    const mg = ctx.createRadialGradient(mx, my, 4, mx, my, 80);
    mg.addColorStop(0, 'rgba(220,230,255,0.5)'); mg.addColorStop(1, 'rgba(220,230,255,0)');
    ctx.fillStyle = mg; ctx.fillRect(mx - 85, my - 85, 170, 170);
    ctx.fillStyle = '#eef2ff';
    ctx.beginPath(); ctx.arc(mx, my, 21, 0, 7); ctx.fill();
    ctx.fillStyle = p.top;
    ctx.beginPath(); ctx.arc(mx + 10, my - 5, 18, 0, 7); ctx.fill();
    ctx.restore();
  }

  // Drifting dusk clouds, lit from underneath.
  const rnd = seeded(777);
  for (let i = 0; i < 9; i++) {
    const baseX = rnd() * 1400 - 60, y = 22 + rnd() * 105, s = 0.7 + rnd() * 1.1;
    const x = ((baseX + t * (4 + i)) % 1420) - 70;
    ctx.fillStyle = alpha('#2c2450', 0.32 + evening * 0.2);
    cloudPuff(ctx, x, y, s);
    ctx.fillStyle = alpha('#ffb36b', 0.20 * (1 - evening));
    cloudPuff(ctx, x, y + 7 * s, s * 0.92);
  }

  // Birds heading home, early in the evening.
  if (evening < 0.65) {
    ctx.strokeStyle = 'rgba(30,24,54,0.75)'; ctx.lineWidth = 2; ctx.lineCap = 'round';
    for (let i = 0; i < 6; i++) {
      const bx = ((i * 260 + t * 26) % 1500) - 110;
      const by = 52 + (i % 3) * 26 + Math.sin(t * 1.4 + i * 2) * 5;
      const flap = Math.sin(t * 7 + i * 1.7) * 4;
      ctx.beginPath();
      ctx.moveTo(bx - 9, by + flap); ctx.quadraticCurveTo(bx - 3, by - 3, bx, by);
      ctx.quadraticCurveTo(bx + 3, by - 3, bx + 9, by + flap);
      ctx.stroke();
    }
  }
  if (weather === 'mist') {
    ctx.fillStyle = 'rgba(220,228,245,0.10)';
    for (let i = 0; i < 4; i++) {
      const y = 130 + i * 26 + Math.sin(t * 0.3 + i) * 4;
      ctx.beginPath(); ctx.ellipse(640 + Math.sin(t * 0.12 + i * 2) * 90, y, 760, 17, 0, 0, 7); ctx.fill();
    }
  }
  return p;
}

function cloudPuff(ctx, x, y, s) {
  ctx.beginPath();
  ctx.ellipse(x, y, 62 * s, 15 * s, 0, 0, 7);
  ctx.ellipse(x - 34 * s, y + 4 * s, 38 * s, 11 * s, 0, 0, 7);
  ctx.ellipse(x + 38 * s, y + 3 * s, 42 * s, 12 * s, 0, 0, 7);
  ctx.ellipse(x + 4 * s, y - 9 * s, 36 * s, 13 * s, 0, 0, 7);
  ctx.fill();
}

// Two ridges of hills with pine silhouettes and a tiny lighthouse.
export function drawHills(ctx, p, evening, t) {
  ridge(ctx, p.hill1, 168, 46, 11);
  // Lighthouse on the far point, lamp sweeping once it is dark.
  const lx = 1178, ly = 118;
  ctx.fillStyle = p.hill2;
  ctx.beginPath(); ctx.moveTo(lx - 7, ly + 62); ctx.lineTo(lx - 4, ly); ctx.lineTo(lx + 4, ly); ctx.lineTo(lx + 7, ly + 62); ctx.closePath(); ctx.fill();
  ctx.fillRect(lx - 6, ly - 9, 12, 9);
  const lamp = smooth((evening - 0.3) / 0.5);
  if (lamp > 0.03) {
    const ang = Math.sin(t * 0.45) * 0.5 + 2.75;
    const beam = ctx.createLinearGradient(lx, ly - 5, lx + Math.cos(ang) * 300, ly - 5 + Math.sin(ang) * 300);
    beam.addColorStop(0, `rgba(255,240,190,${0.30 * lamp})`); beam.addColorStop(1, 'rgba(255,240,190,0)');
    ctx.fillStyle = beam;
    ctx.beginPath(); ctx.moveTo(lx, ly - 5);
    ctx.lineTo(lx + Math.cos(ang - 0.07) * 310, ly - 5 + Math.sin(ang - 0.07) * 310);
    ctx.lineTo(lx + Math.cos(ang + 0.07) * 310, ly - 5 + Math.sin(ang + 0.07) * 310);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = `rgba(255,244,200,${lamp})`;
    ctx.beginPath(); ctx.arc(lx, ly - 5, 4, 0, 7); ctx.fill();
  }
  ridge(ctx, p.hill2, 196, 30, 23);
  // Pines along the near ridge.
  const rnd = seeded(99);
  ctx.fillStyle = p.hill2;
  for (let i = 0; i < 46; i++) {
    const x = rnd() * W;
    if (x < 330) continue; // keep the dock clearing open
    const base = ridgeY(x, 196, 30, 23) + 4;
    const h = 16 + rnd() * 26;
    pine(ctx, x, base, h);
  }
}

function ridgeY(x, base, amp, seed) {
  return base - (Math.sin(x * 0.004 + seed) * 0.6 + Math.sin(x * 0.011 + seed * 2.7) * 0.4 + 1) * amp * 0.5;
}
function ridge(ctx, color, base, amp, seed) {
  ctx.fillStyle = color;
  ctx.beginPath(); ctx.moveTo(0, WATER_Y + 2);
  for (let x = 0; x <= W; x += 16) ctx.lineTo(x, ridgeY(x, base, amp, seed));
  ctx.lineTo(W, WATER_Y + 2); ctx.closePath(); ctx.fill();
}
function pine(ctx, x, base, h) {
  ctx.beginPath();
  ctx.moveTo(x, base - h);
  ctx.lineTo(x - h * 0.24, base - h * 0.45); ctx.lineTo(x - h * 0.1, base - h * 0.45);
  ctx.lineTo(x - h * 0.3, base); ctx.lineTo(x + h * 0.3, base);
  ctx.lineTo(x + h * 0.1, base - h * 0.45); ctx.lineTo(x + h * 0.24, base - h * 0.45);
  ctx.closePath(); ctx.fill();
}

// The underwater half: gradient depth, god-rays, ruins, kelp, coral.
export function drawUnderwater(ctx, p, evening, t) {
  const g = ctx.createLinearGradient(0, WATER_Y, 0, H);
  g.addColorStop(0, p.waterTop); g.addColorStop(0.45, mixColor('#1d5f7e', '#0a2c4c', evening)); g.addColorStop(1, p.waterDeep);
  ctx.fillStyle = g;
  ctx.fillRect(0, WATER_Y, W, H - WATER_Y);

  // Sunset glitter path under the sun.
  const sunX = 905;
  const glitter = ctx.createLinearGradient(sunX - 90, 0, sunX + 90, 0);
  glitter.addColorStop(0, 'rgba(255,170,90,0)');
  glitter.addColorStop(0.5, `rgba(255,170,90,${0.20 * (1 - evening)})`);
  glitter.addColorStop(1, 'rgba(255,170,90,0)');
  ctx.fillStyle = glitter;
  ctx.fillRect(sunX - 90, WATER_Y, 180, H - WATER_Y);

  // Slanted light rays swaying.
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 7; i++) {
    const x = 180 + i * 165 + Math.sin(t * 0.25 + i * 1.9) * 26;
    const ray = ctx.createLinearGradient(x, WATER_Y, x + 90, H);
    ray.addColorStop(0, `rgba(160,225,255,${0.10 * (1 - evening * 0.7)})`); ray.addColorStop(1, 'rgba(160,225,255,0)');
    ctx.fillStyle = ray;
    ctx.beginPath();
    ctx.moveTo(x, WATER_Y); ctx.lineTo(x + 44, WATER_Y); ctx.lineTo(x + 150, H); ctx.lineTo(x + 40, H);
    ctx.closePath(); ctx.fill();
  }
  ctx.restore();

  // Drowned temple ruins on the lagoon floor.
  ctx.fillStyle = alpha('#0d2f4a', 0.85);
  ruinColumn(ctx, 1010, 352, 26, 128); ruinColumn(ctx, 1078, 378, 22, 102); ruinColumn(ctx, 1144, 344, 28, 136);
  ctx.fillRect(992, 332, 196, 18);
  ctx.beginPath(); ctx.moveTo(986, 332); ctx.lineTo(1090, 298); ctx.lineTo(1194, 332); ctx.closePath(); ctx.fill();
  ruinColumn(ctx, 470, 404, 20, 76); ruinColumn(ctx, 528, 418, 17, 62);
  ctx.save(); ctx.translate(560, 452); ctx.rotate(0.5); ctx.fillRect(-52, -9, 104, 18); ctx.restore();

  // Sandy floor with ripples and scattered shells.
  const floor = ctx.createLinearGradient(0, 442, 0, H);
  floor.addColorStop(0, mixColor('#7a6a4e', '#2c3350', evening)); floor.addColorStop(1, mixColor('#54462f', '#1a2038', evening));
  ctx.fillStyle = floor;
  ctx.beginPath(); ctx.moveTo(0, H);
  for (let x = 0; x <= W; x += 20) ctx.lineTo(x, 452 + Math.sin(x * 0.02) * 5 + Math.sin(x * 0.005 + 2) * 6);
  ctx.lineTo(W, H); ctx.closePath(); ctx.fill();
  const rnd = seeded(31337);
  ctx.fillStyle = alpha('#ffe9c9', 0.5);
  for (let i = 0; i < 40; i++) { ctx.beginPath(); ctx.ellipse(rnd() * W, 456 + rnd() * 20, 3 + rnd() * 4, 1.6, 0, 0, 7); ctx.fill(); }

  // Kelp forests and coral fans, swaying with the current.
  for (let i = 0; i < 26; i++) {
    const x = 30 + i * 50 + Math.sin(i * 7.3) * 16;
    if (x > 950 && x < 1210) continue;
    kelp(ctx, x, 462, 60 + ((i * 37) % 70), t, i, evening);
  }
  coral(ctx, 700, 462, '#ff8fa3', t, 1); coral(ctx, 760, 466, '#ffb36b', t, 2);
  coral(ctx, 250, 464, '#c792ff', t, 3); coral(ctx, 1230, 460, '#7fe0a8', t, 4);
  // Anemone dots that glow after dark.
  const glowA = smooth((evening - 0.4) / 0.6);
  if (glowA > 0.03) {
    const r2 = seeded(5150);
    for (let i = 0; i < 34; i++) {
      const x = r2() * W, y = 420 + r2() * 44;
      ctx.fillStyle = `rgba(140,255,220,${(glowA * (0.35 + 0.3 * Math.sin(t * 2 + i))).toFixed(3)})`;
      ctx.beginPath(); ctx.arc(x, y, 2.2, 0, 7); ctx.fill();
    }
  }
}

function ruinColumn(ctx, x, y, w, h) {
  ctx.fillRect(x, y, w, h);
  ctx.fillRect(x - 4, y - 8, w + 8, 10);
  ctx.fillRect(x - 4, y + h - 4, w + 8, 8);
}

function kelp(ctx, x, baseY, h, t, i, evening) {
  const sway = Math.sin(t * 0.9 + i * 1.7) * 9;
  ctx.strokeStyle = mixColor('#2e7d5b', '#14402f', evening);
  ctx.lineWidth = 5; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x, baseY);
  ctx.quadraticCurveTo(x + sway * 0.4, baseY - h * 0.55, x + sway, baseY - h);
  ctx.stroke();
  ctx.fillStyle = mixColor('#3fae74', '#1b5c40', evening);
  for (let j = 1; j <= 4; j++) {
    const f = j / 5, lx = x + sway * f * f, ly = baseY - h * f;
    ctx.beginPath(); ctx.ellipse(lx + (j % 2 ? 8 : -8), ly, 10, 4, (j % 2 ? -0.6 : 0.6), 0, 7); ctx.fill();
  }
}

function coral(ctx, x, y, color, t, seed) {
  ctx.strokeStyle = alpha(color, 0.85); ctx.lineWidth = 4; ctx.lineCap = 'round';
  const branch = (bx, by, ang, len, depth) => {
    if (depth === 0 || len < 5) { ctx.fillStyle = alpha(color, 0.9); ctx.beginPath(); ctx.arc(bx, by, 3.4, 0, 7); ctx.fill(); return; }
    const nx = bx + Math.cos(ang) * len, ny = by + Math.sin(ang) * len;
    ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(nx, ny); ctx.stroke();
    branch(nx, ny, ang - 0.45, len * 0.72, depth - 1);
    branch(nx, ny, ang + 0.4, len * 0.72, depth - 1);
  };
  branch(x, y, -Math.PI / 2 + Math.sin(t * 0.6 + seed) * 0.04, 24, 4);
}

// Surface skin: bright line, moving sparkles, rain rings when it rains.
export function drawSurface(ctx, evening, t, weather) {
  ctx.strokeStyle = `rgba(255,235,200,${0.55 - evening * 0.25})`;
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let x = 0; x <= W; x += 14) {
    const y = WATER_Y + Math.sin(x * 0.045 + t * 2.2) * 1.8 + Math.sin(x * 0.013 - t * 1.3) * 1.4;
    x === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
  }
  ctx.stroke();
  const rnd = seeded(2024);
  ctx.fillStyle = `rgba(255,240,210,${0.5 * (1 - evening * 0.6)})`;
  for (let i = 0; i < 70; i++) {
    const x = (rnd() * W + t * (10 + rnd() * 22)) % W;
    const y = WATER_Y + 3 + rnd() * 26;
    const wdt = 4 + rnd() * 16 * (0.4 + Math.abs(x - 905) / 700);
    ctx.globalAlpha = 0.25 + 0.5 * Math.abs(Math.sin(t * 1.8 + i * 2.4));
    ctx.fillRect(x, y, wdt, 1.6);
  }
  ctx.globalAlpha = 1;
  if (weather === 'rain') {
    ctx.strokeStyle = 'rgba(200,225,255,0.5)'; ctx.lineWidth = 1.4;
    const r2 = seeded(888);
    for (let i = 0; i < 36; i++) {
      const x = r2() * W, phase = (t * 1.4 + r2()) % 1;
      ctx.globalAlpha = 0.55 * (1 - phase);
      ctx.beginPath(); ctx.ellipse(x, WATER_Y + 4 + r2() * 14, 3 + phase * 11, (3 + phase * 11) * 0.32, 0, 0, 7); ctx.stroke();
    }
    ctx.globalAlpha = 1;
    ctx.strokeStyle = 'rgba(190,215,255,0.4)'; ctx.lineWidth = 1.2;
    for (let i = 0; i < 90; i++) {
      const x = ((i * 173 + t * 620) % (W + 60)) - 30;
      const y = ((i * 97 + t * 780) % (WATER_Y + 30));
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - 4, y + 13); ctx.stroke();
    }
  }
}

// ---- Fish ---------------------------------------------------------------
// Drawn facing +x, centered on (x, y). scale ~ body length / 64.
// opts: { wiggle, alpha, silhouette, glow }
export function drawFish(ctx, sp, x, y, scale, dir, t, opts = {}) {
  const wig = opts.wiggle ?? 1;
  const swim = Math.sin(t * 7 + (opts.phase || 0)) * wig;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(dir * scale, scale);
  if (opts.alpha !== undefined) ctx.globalAlpha = opts.alpha;
  const body = opts.silhouette ? 'rgba(10,32,54,0.75)' : sp.body;
  const belly = opts.silhouette ? 'rgba(16,44,70,0.75)' : sp.belly;
  const fin = opts.silhouette ? 'rgba(8,26,44,0.8)' : sp.fin;

  if (sp.shape === 'ray') {
    const flap = Math.sin(t * 3.4 + (opts.phase || 0)) * 9 * wig;
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.moveTo(34, 0);
    ctx.quadraticCurveTo(6, -20 - flap, -26, -8 - flap * 0.6);
    ctx.quadraticCurveTo(-14, 2, -26, 12 + flap * 0.6);
    ctx.quadraticCurveTo(8, 20 + flap, 34, 0);
    ctx.fill();
    ctx.strokeStyle = fin; ctx.lineWidth = 3; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-24, 2); ctx.quadraticCurveTo(-52, 6 + swim * 3, -74, 12 + swim * 5); ctx.stroke();
    if (!opts.silhouette) {
      ctx.fillStyle = alpha(sp.belly, 0.75);
      for (const [sx, sy] of [[8, -6], [-6, 3], [16, 6], [-14, -8]]) { ctx.beginPath(); ctx.arc(sx, sy, 3.4, 0, 7); ctx.fill(); }
    }
    eye(ctx, 24, -3, opts);
    ctx.restore(); return;
  }

  if (sp.shape === 'eel') {
    ctx.lineCap = 'round';
    const spine = (f) => ({
      x: 36 - f * 94,
      y: Math.sin(t * 6 - f * 5.6 + (opts.phase || 0)) * 10 * wig * (0.25 + f * 0.75),
    });
    // Fin fringe first, then the tapered glass body segment by segment.
    for (let i = 9; i >= 0; i--) {
      const a = spine(i / 10), b = spine((i + 1) / 10);
      const taper = 1 - (i / 10) * 0.72;
      ctx.strokeStyle = fin; ctx.lineWidth = 16.5 * taper;
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      ctx.strokeStyle = body; ctx.lineWidth = 13.5 * taper;
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      if (!opts.silhouette) {
        ctx.strokeStyle = 'rgba(255,255,255,0.26)'; ctx.lineWidth = 2.6 * taper;
        ctx.beginPath(); ctx.moveTo(a.x, a.y - 3.4 * taper); ctx.lineTo(b.x, b.y - 3.4 * taper); ctx.stroke();
      }
    }
    // Head with a proper jaw.
    ctx.fillStyle = body;
    ctx.beginPath(); ctx.ellipse(34, spine(0).y, 13, 8.5, 0.12, 0, 7); ctx.fill();
    ctx.fillStyle = belly;
    ctx.beginPath(); ctx.ellipse(36, spine(0).y + 4.5, 9, 4, 0.12, 0, 7); ctx.fill();
    if (sp.pattern === 'glow' && !opts.silhouette) {
      for (let i = 1; i <= 7; i++) {
        const p = spine(i / 9);
        const a = 0.5 + 0.45 * Math.sin(t * 3.4 + (opts.phase || 0) + i * 1.3);
        ctx.fillStyle = `rgba(190,255,240,${a.toFixed(3)})`;
        ctx.beginPath(); ctx.arc(p.x, p.y, 3.1, 0, 7); ctx.fill();
      }
    }
    eye(ctx, 38, spine(0).y - 3, opts);
    mouth(ctx, 47, spine(0).y + 2);
    ctx.restore(); return;
  }

  // Fin shapes by body plan.
  const plans = {
    sleek: { len: 36, hgt: 13, tail: 17 },
    deep:  { len: 32, hgt: 21, tail: 16 },
    round: { len: 28, hgt: 19, tail: 14 },
    long:  { len: 42, hgt: 10, tail: 15 },
  };
  const pl = plans[sp.shape] || plans.sleek;
  const tailSwing = swim * 6;

  // Tail fin.
  ctx.fillStyle = fin;
  ctx.beginPath();
  ctx.moveTo(-pl.len + 6, 0);
  ctx.quadraticCurveTo(-pl.len - pl.tail, -pl.hgt - 4 + tailSwing, -pl.len - pl.tail + 3, tailSwing);
  ctx.quadraticCurveTo(-pl.len - pl.tail, pl.hgt + 4 + tailSwing, -pl.len + 6, 0);
  ctx.fill();
  // Dorsal fin.
  ctx.beginPath();
  ctx.moveTo(-pl.len * 0.45, -pl.hgt * 0.72);
  ctx.quadraticCurveTo(-2, -pl.hgt - 11 + swim * 1.5, pl.len * 0.42, -pl.hgt * 0.66);
  ctx.quadraticCurveTo(0, -pl.hgt * 0.45, -pl.len * 0.45, -pl.hgt * 0.72);
  ctx.fill();

  // Body with a gentle swimming bend.
  const bend = swim * 2.2;
  const bodyGrad = ctx.createLinearGradient(0, -pl.hgt, 0, pl.hgt);
  bodyGrad.addColorStop(0, body); bodyGrad.addColorStop(0.62, body); bodyGrad.addColorStop(1, belly);
  ctx.fillStyle = bodyGrad;
  ctx.beginPath();
  ctx.moveTo(pl.len, bend * 0.3);
  ctx.quadraticCurveTo(pl.len * 0.35, -pl.hgt - 2, -pl.len * 0.55, -pl.hgt * 0.62 + bend);
  ctx.quadraticCurveTo(-pl.len - 2, bend, -pl.len * 0.55, pl.hgt * 0.62 + bend);
  ctx.quadraticCurveTo(pl.len * 0.35, pl.hgt + 2, pl.len, bend * 0.3);
  ctx.fill();

  if (!opts.silhouette) {
    ctx.save();
    ctx.clip();
    if (sp.pattern === 'bands') {
      ctx.fillStyle = alpha(sp.fin, 0.5);
      for (let i = 0; i < 4; i++) { ctx.save(); ctx.translate(12 - i * 15, 0); ctx.rotate(0.18); ctx.fillRect(-4, -pl.hgt - 4, 8, pl.hgt * 2 + 8); ctx.restore(); }
    } else if (sp.pattern === 'spots') {
      ctx.fillStyle = alpha(sp.fin, 0.55);
      const rnd = seeded(sp.id.length * 131 + 7);
      for (let i = 0; i < 16; i++) { ctx.beginPath(); ctx.arc(-pl.len + rnd() * pl.len * 1.8, -pl.hgt + rnd() * pl.hgt * 1.7, 1.8 + rnd() * 2.6, 0, 7); ctx.fill(); }
    } else if (sp.pattern === 'stripe') {
      ctx.fillStyle = alpha(sp.fin, 0.65);
      ctx.beginPath(); ctx.ellipse(0, bend * 0.5, pl.len * 0.92, 3.2, 0, 0, 7); ctx.fill();
    } else if (sp.pattern === 'patches') {
      ctx.fillStyle = alpha(sp.fin, 0.85);
      for (const [px, py, pr] of [[14, -8, 10], [-8, 6, 12], [-22, -7, 8], [24, 7, 7]]) { ctx.beginPath(); ctx.ellipse(px, py, pr, pr * 0.7, 0.4, 0, 7); ctx.fill(); }
    } else if (sp.pattern === 'scales') {
      ctx.strokeStyle = alpha(sp.fin, 0.45); ctx.lineWidth = 1.6;
      for (let row = -2; row <= 2; row++) for (let col = 0; col < 6; col++) {
        ctx.beginPath(); ctx.arc(20 - col * 11 + (row % 2) * 5, row * 7, 6.5, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();
      }
    } else if (sp.pattern === 'glow') {
      glowDots(ctx, t, opts.phase || 0);
    }
    // Gill curve + cheek shine.
    ctx.strokeStyle = 'rgba(20,30,50,0.35)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(pl.len * 0.52, bend * 0.3, pl.hgt * 0.72, -1.1, 1.1); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.20)';
    ctx.beginPath(); ctx.ellipse(pl.len * 0.25, -pl.hgt * 0.45, pl.len * 0.5, pl.hgt * 0.3, -0.15, 0, 7); ctx.fill();
    ctx.restore();
  }

  // Pectoral fin, rowing.
  ctx.fillStyle = alpha(sp.fin, opts.silhouette ? 0.8 : 0.9);
  ctx.save();
  ctx.translate(pl.len * 0.28, pl.hgt * 0.35);
  ctx.rotate(0.7 + swim * 0.35);
  ctx.beginPath(); ctx.ellipse(0, 8, 5, 11, 0, 0, 7); ctx.fill();
  ctx.restore();

  // The starlamp's lure.
  if (sp.id === 'angler' && !opts.silhouette) {
    ctx.strokeStyle = sp.fin; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.moveTo(18, -pl.hgt + 2); ctx.quadraticCurveTo(30, -pl.hgt - 20, 44, -pl.hgt - 12 + swim * 2); ctx.stroke();
    const lg = ctx.createRadialGradient(44, -pl.hgt - 12, 1, 44, -pl.hgt - 12, 26);
    lg.addColorStop(0, 'rgba(255,246,190,0.95)'); lg.addColorStop(1, 'rgba(255,246,190,0)');
    ctx.fillStyle = lg; ctx.beginPath(); ctx.arc(44, -pl.hgt - 12, 26, 0, 7); ctx.fill();
    ctx.fillStyle = '#fff6be'; ctx.beginPath(); ctx.arc(44, -pl.hgt - 12, 4.5, 0, 7); ctx.fill();
  }
  eye(ctx, pl.len * 0.68, -pl.hgt * 0.28 + bend * 0.3, opts);
  mouth(ctx, pl.len - 1, bend * 0.3 + 2);
  ctx.restore();
}

function eye(ctx, x, y, opts) {
  if (opts.silhouette) return;
  ctx.fillStyle = '#fff';
  ctx.beginPath(); ctx.arc(x, y, 4.6, 0, 7); ctx.fill();
  ctx.fillStyle = '#16202e';
  ctx.beginPath(); ctx.arc(x + 1.4, y, 2.7, 0, 7); ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.beginPath(); ctx.arc(x + 2.3, y - 1.2, 1.1, 0, 7); ctx.fill();
}
function mouth(ctx, x, y) {
  ctx.strokeStyle = 'rgba(22,32,46,0.55)'; ctx.lineWidth = 2; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(x - 3, y, 4.5, -0.7, 0.9); ctx.stroke();
}
function glowDots(ctx, t, phase) {
  for (let i = 0; i < 7; i++) {
    const x = 24 - i * 11, y = Math.sin(i * 1.8) * 5;
    const a = 0.45 + 0.4 * Math.sin(t * 3 + phase + i);
    ctx.fillStyle = `rgba(170,255,235,${a.toFixed(3)})`;
    ctx.beginPath(); ctx.arc(x, y, 2.6, 0, 7); ctx.fill();
  }
}

// ---- Dock, angler, cat ---------------------------------------------------
// The pier juts from the left bank; the angler stands at its end.
export const DOCK = { deckY: 196, endX: 318, anglerX: 262 };

export function drawDock(ctx, evening, t, bucketFish, lanternTier) {
  const wood = mixColor('#6e4a33', '#33241e', evening);
  const woodDark = mixColor('#4c3122', '#221612', evening);
  // Bank the pier grows from.
  ctx.fillStyle = mixColor('#3c3358', '#171331', evening);
  ctx.beginPath();
  ctx.moveTo(0, WATER_Y + 2); ctx.lineTo(0, 150);
  ctx.quadraticCurveTo(90, 168, 150, 190); ctx.quadraticCurveTo(210, 204, 300, WATER_Y + 2);
  ctx.closePath(); ctx.fill();
  // Grass tufts + a leaning signpost.
  ctx.strokeStyle = mixColor('#4a7d5b', '#1d4030', evening); ctx.lineWidth = 2.4; ctx.lineCap = 'round';
  const rnd = seeded(606);
  for (let i = 0; i < 26; i++) {
    const x = rnd() * 150, y = 158 + rnd() * 42;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + 2, y - 9, x + 5 + Math.sin(t * 1.6 + i) * 2, y - 13); ctx.stroke();
  }
  // Piles into the water (drawn over the underwater layer).
  ctx.fillStyle = woodDark;
  for (const px of [120, 205, 292]) {
    ctx.fillRect(px, DOCK.deckY, 13, 120);
    ctx.fillStyle = 'rgba(190,230,255,0.18)';
    ctx.fillRect(px, WATER_Y - 2, 13, 4);
    ctx.fillStyle = woodDark;
  }
  // Deck planks.
  ctx.fillStyle = wood;
  ctx.fillRect(38, DOCK.deckY, DOCK.endX - 38 + 14, 11);
  ctx.fillStyle = woodDark;
  for (let x = 52; x < DOCK.endX + 8; x += 26) ctx.fillRect(x, DOCK.deckY, 2.5, 11);
  ctx.fillRect(38, DOCK.deckY + 11, DOCK.endX - 24, 5);
  // Rope rail + posts.
  ctx.fillStyle = woodDark;
  for (const px of [70, 150, 230]) ctx.fillRect(px, DOCK.deckY - 34, 7, 34);
  ctx.strokeStyle = alpha('#c9a876', 0.85); ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(73, DOCK.deckY - 32);
  ctx.quadraticCurveTo(113, DOCK.deckY - 20, 153, DOCK.deckY - 32);
  ctx.quadraticCurveTo(193, DOCK.deckY - 20, 233, DOCK.deckY - 32);
  ctx.stroke();
  // Lantern post at the end of the pier — brighter with each upgrade.
  const lx = DOCK.endX + 6, ly = DOCK.deckY - 66;
  ctx.fillStyle = woodDark;
  ctx.fillRect(lx - 3, ly, 6, 66);
  ctx.fillRect(lx - 12, ly - 6, 24, 5);
  const flicker = 0.9 + Math.sin(t * 11) * 0.05 + Math.sin(t * 23.7) * 0.05;
  const radius = (120 + lanternTier * 55) * flicker;
  const lg = ctx.createRadialGradient(lx, ly + 8, 4, lx, ly + 8, radius);
  lg.addColorStop(0, `rgba(255,196,110,${0.5 + evening * 0.3})`);
  lg.addColorStop(1, 'rgba(255,170,80,0)');
  ctx.fillStyle = lg; ctx.fillRect(lx - radius, ly + 8 - radius, radius * 2, radius * 2);
  ctx.fillStyle = '#2c2118'; roundRect(ctx, lx - 9, ly - 2, 18, 22, 4); ctx.fill();
  ctx.fillStyle = '#ffd98a'; roundRect(ctx, lx - 6, ly + 1, 12, 16, 3); ctx.fill();
  ctx.fillStyle = '#fff3cf'; ctx.beginPath(); ctx.arc(lx, ly + 9, 4.4 * flicker, 0, 7); ctx.fill();

  // The bucket: it fills with tails as the evening's catch grows.
  const bx = 196, by = DOCK.deckY;
  ctx.fillStyle = mixColor('#7d93a8', '#3d4c5e', evening);
  ctx.beginPath(); ctx.moveTo(bx - 17, by - 26); ctx.lineTo(bx + 17, by - 26); ctx.lineTo(bx + 13, by); ctx.lineTo(bx - 13, by); ctx.closePath(); ctx.fill();
  ctx.fillStyle = alpha('#bfe6f2', 0.9);
  ctx.beginPath(); ctx.ellipse(bx, by - 26, 17, 4.5, 0, 0, 7); ctx.fill();
  const tails = Math.min(5, bucketFish);
  for (let i = 0; i < tails; i++) {
    const tx = bx - 11 + i * 5.5, wag = Math.sin(t * 6 + i * 2.1) * 3;
    ctx.fillStyle = ['#f2a65a', '#62c7ff', '#7fe0a8', '#c792ff', '#ffd166'][i];
    ctx.beginPath();
    ctx.moveTo(tx, by - 26); ctx.lineTo(tx - 5 + wag, by - 40); ctx.lineTo(tx + 5 + wag, by - 40);
    ctx.closePath(); ctx.fill();
  }
  ctx.strokeStyle = alpha('#d8e6f0', 0.7); ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(bx, by - 26, 16, Math.PI, 0); ctx.stroke();
}

// The angler: straw hat, scarf, rod in both hands. lean -1..1 shifts the
// whole body against a running fish; rodBend curves the rod tip down.
export function drawAngler(ctx, evening, t, lean, rodBend, holding) {
  const x = DOCK.anglerX, feet = DOCK.deckY;
  const sway = Math.sin(t * 1.5) * 1.2;
  const hipX = x + lean * 7 + sway * 0.4, hipY = feet - 44;
  const shX = x + 4 + lean * 13 + sway, shY = feet - 78;
  const headX = shX + 3 + lean * 4, headY = shY - 17;
  const coat = mixColor('#31556e', '#1a2c40', evening);
  const coatDark = mixColor('#223e52', '#121f2e', evening);
  const skin = mixColor('#e8b48c', '#b98a68', evening);

  // Legs + boots.
  ctx.strokeStyle = coatDark; ctx.lineWidth = 9; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(hipX - 2, hipY); ctx.lineTo(x - 9, feet - 4); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(hipX + 3, hipY); ctx.lineTo(x + 13, feet - 4); ctx.stroke();
  ctx.fillStyle = '#2c2118';
  ctx.fillRect(x - 16, feet - 6, 15, 6); ctx.fillRect(x + 7, feet - 6, 16, 6);
  // Coat with a belt and a swinging hem.
  ctx.fillStyle = coat;
  ctx.beginPath();
  ctx.moveTo(shX - 12, shY);
  ctx.quadraticCurveTo(shX + 13, shY - 3, shX + 12, shY + 16);
  ctx.lineTo(hipX + 14 + Math.sin(t * 2.1) * 2, hipY + 12);
  ctx.lineTo(hipX - 13, hipY + 12);
  ctx.quadraticCurveTo(shX - 14, shY + 18, shX - 12, shY);
  ctx.fill();
  ctx.fillStyle = '#c98a4b'; ctx.fillRect(hipX - 12, hipY - 4, 25, 5);
  // Scarf, tail fluttering.
  ctx.strokeStyle = '#e86a4e'; ctx.lineWidth = 6;
  ctx.beginPath(); ctx.moveTo(shX - 4, shY + 2);
  ctx.quadraticCurveTo(shX - 20, shY + 8 + Math.sin(t * 3) * 3, shX - 26, shY + 20 + Math.sin(t * 3.6) * 4);
  ctx.stroke();
  ctx.fillStyle = '#e86a4e';
  ctx.beginPath(); ctx.ellipse(shX + 1, shY + 1, 10, 5.5, 0.2, 0, 7); ctx.fill();
  // Head + straw hat.
  ctx.fillStyle = skin;
  ctx.beginPath(); ctx.arc(headX, headY, 11, 0, 7); ctx.fill();
  ctx.fillStyle = '#3a2c22';
  ctx.beginPath(); ctx.arc(headX + 6, headY + 1, 1.8, 0, 7); ctx.fill(); // eye
  ctx.strokeStyle = '#a86a4a'; ctx.lineWidth = 1.8;
  ctx.beginPath(); ctx.arc(headX + 6, headY + 5, 3.4, 0.2, 1.9); ctx.stroke(); // smile
  ctx.fillStyle = mixColor('#e3c07a', '#9c7f4a', evening);
  ctx.beginPath(); ctx.ellipse(headX, headY - 7, 19, 5, -0.06, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.ellipse(headX - 1, headY - 11, 11, 7, 0, Math.PI, 0); ctx.fill();
  ctx.fillStyle = '#c65d7b'; ctx.fillRect(headX - 12, headY - 10, 22, 4);

  // Arms to the rod grip; the rod itself is drawn by the caller so the
  // line can start exactly at the computed tip.
  const gripX = shX + 24, gripY = shY + 20;
  ctx.strokeStyle = coat; ctx.lineWidth = 8;
  ctx.beginPath(); ctx.moveTo(shX + 6, shY + 8); ctx.quadraticCurveTo(shX + 20, shY + 16, gripX, gripY); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(shX + 2, shY + 12); ctx.quadraticCurveTo(shX + 14, shY + 26, gripX - 9, gripY + 7); ctx.stroke();
  ctx.fillStyle = skin;
  ctx.beginPath(); ctx.arc(gripX, gripY, 4.6, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.arc(gripX - 9, gripY + 7, 4.4, 0, 7); ctx.fill();
  if (holding) { /* a held fish is drawn by the caller at the grip */ }
  return { gripX, gripY, headX, headY };
}

// Miso the dock cat: sits, tail curling, ears tracking the bobber.
export function drawCat(ctx, evening, t, excited) {
  const x = 150, y = DOCK.deckY;
  const fur = mixColor('#e8e2d4', '#8f8a9c', evening);
  const patch = mixColor('#e89b5a', '#8a5c3a', evening);
  const bob = excited ? Math.abs(Math.sin(t * 9)) * 3 : Math.sin(t * 1.8) * 0.8;
  // Tail.
  ctx.strokeStyle = fur; ctx.lineWidth = 5; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x - 12, y - 4);
  ctx.quadraticCurveTo(x - 26, y - 8, x - 24 + Math.sin(t * (excited ? 8 : 2)) * 4, y - 22 - bob);
  ctx.stroke();
  // Body + head.
  ctx.fillStyle = fur;
  ctx.beginPath(); ctx.ellipse(x, y - 13 - bob * 0.4, 15, 14, 0, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.arc(x + 7, y - 30 - bob, 10.5, 0, 7); ctx.fill();
  ctx.fillStyle = patch;
  ctx.beginPath(); ctx.ellipse(x - 6, y - 18 - bob * 0.4, 7, 6, 0.5, 0, 7); ctx.fill();
  // Ears.
  ctx.fillStyle = fur;
  for (const ex of [0, 13]) {
    ctx.beginPath();
    ctx.moveTo(x + ex - 2, y - 38 - bob); ctx.lineTo(x + ex + 2, y - 47 - bob); ctx.lineTo(x + ex + 6, y - 37 - bob);
    ctx.closePath(); ctx.fill();
  }
  ctx.fillStyle = '#f2a7b8';
  for (const ex of [0, 13]) {
    ctx.beginPath();
    ctx.moveTo(x + ex + 0.5, y - 38 - bob); ctx.lineTo(x + ex + 2.4, y - 43.5 - bob); ctx.lineTo(x + ex + 4.4, y - 37.5 - bob);
    ctx.closePath(); ctx.fill();
  }
  // Face: eyes on the water, whiskers, pink nose.
  ctx.fillStyle = '#26303c';
  const look = excited ? 2.4 : 1.6;
  ctx.beginPath(); ctx.arc(x + 8 + look, y - 31 - bob, excited ? 2.2 : 1.8, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.arc(x + 14 + look, y - 31 - bob, excited ? 2.2 : 1.8, 0, 7); ctx.fill();
  ctx.fillStyle = '#e87a92';
  ctx.beginPath(); ctx.arc(x + 15.5, y - 27 - bob, 1.7, 0, 7); ctx.fill();
  ctx.strokeStyle = alpha('#ffffff', 0.65); ctx.lineWidth = 1.1;
  for (let i = -1; i <= 1; i++) {
    ctx.beginPath(); ctx.moveTo(x + 14, y - 27 - bob + i * 2); ctx.lineTo(x + 25, y - 28 - bob + i * 3.4); ctx.stroke();
  }
  // Front paws.
  ctx.fillStyle = fur;
  ctx.beginPath(); ctx.ellipse(x + 9, y - 2.5, 6, 3.4, 0, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.ellipse(x - 2, y - 2.5, 6, 3.4, 0, 0, 7); ctx.fill();
}

// Fireflies / drifting motes of dusk pollen.
export function drawMotes(ctx, evening, t) {
  const rnd = seeded(1212);
  for (let i = 0; i < 42; i++) {
    const bx = rnd() * W, by = 90 + rnd() * 130;
    const x = bx + Math.sin(t * 0.4 + i * 2.3) * 22;
    const y = by + Math.cos(t * 0.55 + i * 1.7) * 10;
    const a = (0.14 + evening * 0.6) * (0.4 + 0.6 * Math.abs(Math.sin(t * 1.3 + i * 2.9)));
    ctx.fillStyle = `rgba(255,226,150,${a.toFixed(3)})`;
    ctx.beginPath(); ctx.arc(x, y, 1.9, 0, 7); ctx.fill();
  }
}
