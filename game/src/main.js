// Last Light Lagoon — a twilight fishing game.
//
// One evening, one pier, one cat. Aim with the mouse, hold to charge the
// cast, let the lure sink to the depth where your quarry lives, ignore
// the nibbles, strike on the bite, then fight the run: reel while it
// rests, ease off while it surges, lean against it to spare the line.
// Every catch is weighed, priced, chalked into the logbook and sold at
// the dockside shop, where coins become a better rod, silk line, a
// brighter lantern and stranger bait. When the light is gone the day
// is tallied — and tomorrow evening, the lagoon resets its mysteries.

import { SPECIES, BAITS, SHOP, WEATHERS, QUESTS, TIPS, RARITY } from './data.js';
import {
  W, H, WATER_Y, DOCK, clamp, lerp, smooth, seeded, alpha, roundRect,
  drawSky, drawHills, drawUnderwater, drawSurface, drawFish,
  drawDock, drawAngler, drawCat, drawMotes,
} from './art.js';
import { initAudio, toggleMute, isMuted, updateMusic, sfx } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const params = new URLSearchParams(location.search);
const SHOT = params.get('shot');
const SEED = Number(params.get('seed') || 7);
let rng = seeded(SEED * 7919 + 13);
const rand = (a = 1, b) => (b === undefined ? rng() * a : a + rng() * (b - a));
const pick = (arr) => arr[Math.floor(rng() * arr.length)];

const EVENING_LEN = 240; // seconds of playable dusk
const G = {
  state: 'title', returnState: 'aim', t: 0, evening: 0.08, day: 1,
  coins: 30, caughtToday: 0, earnedToday: 0, totalCaught: 0,
  weather: WEATHERS[0], questIdx: 0, questProgress: 0, questDone: false,
  perfectToday: 0, bestToday: null, log: [], seen: new Set(),
  upgrades: { rod: 0, line: 0, lantern: 0, bucket: 0 },
  bait: 'worm', baitCount: { crumb: Infinity, worm: 6, corn: 4, shrimp: 3, fly: 2 },
  aimAngle: -0.72, power: 0, charging: false,
  lure: null, target: null, biteTimer: 0, nibbleTimer: 0, interest: 0,
  fight: null, caught: null, lean: 0, message: '', messageT: 0,
  tip: TIPS[0], paused: false, panel: null, shake: 0,
  ambient: [], particles: [], rings: [], floats: [], bubbles: [],
  clickZones: [], reelClickT: 0, strainT: 0, dayEnded: false,
};
const mouse = { x: 820, y: 150, down: false };
const keys = new Set();

// ---------------------------------------------------------------- setup
function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.floor(innerWidth * dpr);
  canvas.height = Math.floor(innerHeight * dpr);
}
addEventListener('resize', resize);
resize();

function toWorld(e) {
  const s = Math.min(canvas.width / W, canvas.height / H);
  return {
    x: (e.clientX * (canvas.width / innerWidth) - (canvas.width - W * s) / 2) / s,
    y: (e.clientY * (canvas.height / innerHeight) - (canvas.height - H * s) / 2) / s,
  };
}

function spawnAmbient() {
  G.ambient = [];
  for (let i = 0; i < 16; i++) {
    const sp = weightedSpecies(0.3, 'crumb', true);
    G.ambient.push({
      sp, x: rand(360, 1240), depth: clamp(sp.depth + rand(-0.14, 0.14), 0.05, 0.95),
      dir: rng() < 0.5 ? -1 : 1, speed: rand(9, 26), phase: rand(9),
      scale: sp.size * rand(0.5, 0.78), wander: rand(9),
    });
  }
}

function newEvening(keepProgress) {
  G.evening = 0.06; G.caughtToday = 0; G.earnedToday = 0;
  G.perfectToday = 0; G.bestToday = null; G.dayEnded = false;
  G.weather = pick(WEATHERS);
  G.lure = null; G.target = null; G.fight = null; G.caught = null;
  G.state = keepProgress ? 'aim' : 'title';
  G.tip = pick(TIPS);
  spawnAmbient();
  say(`${G.weather.name} over the lagoon. The fish are waking up.`, 4);
}

// ------------------------------------------------------------- fish brain
// Weight a species by rarity, depth match, bait, hour, weather, lantern.
function speciesWeight(sp, depth, baitId, ambientOnly) {
  const rarityW = { common: 100, uncommon: 42, rare: 15, epic: 4.5, legendary: 0.9 }[sp.rarity];
  if (ambientOnly) return rarityW * (sp.rarity === 'legendary' ? 0.15 : 1);
  const depthMatch = Math.exp(-Math.pow((depth - sp.depth) / 0.24, 2));
  const baitMatch = sp.bait === baitId ? 3.4 : 0.55;
  const hourMatch = 0.35 + Math.exp(-Math.pow((G.evening - sp.hour) / 0.42, 2));
  const rareBoost = RARITY[sp.rarity].stars >= 3
    ? G.weather.rare * (1 + G.upgrades.lantern * 0.35) : 1;
  return rarityW * (0.12 + depthMatch) * baitMatch * hourMatch * rareBoost;
}
function weightedSpecies(depth, baitId, ambientOnly = false) {
  let total = 0;
  const weights = SPECIES.map((sp) => { const w = speciesWeight(sp, depth, baitId, ambientOnly); total += w; return w; });
  let roll = rng() * total;
  for (let i = 0; i < SPECIES.length; i++) { roll -= weights[i]; if (roll <= 0) return SPECIES[i]; }
  return SPECIES[0];
}
const depthToY = (d) => WATER_Y + 26 + d * (H - WATER_Y - 78);
const yToDepth = (y) => clamp((y - WATER_Y - 26) / (H - WATER_Y - 78), 0, 1);

// ---------------------------------------------------------------- helpers
function say(text, seconds = 3) {
  G.message = text; G.messageT = seconds;
  statusEl.textContent = text;
}
function floatText(x, y, text, color = '#ffe9b8', size = 19) {
  G.floats.push({ x, y, text, color, size, t: 0 });
}
function splash(x, y, n = 16, power = 1, color = 'rgba(215,240,255,') {
  for (let i = 0; i < n; i++) {
    G.particles.push({
      x, y, vx: rand(-70, 70) * power, vy: rand(-190, -40) * power,
      r: rand(1.4, 3.6), t: 0, life: rand(0.35, 0.8), color,
    });
  }
  G.rings.push({ x, y: WATER_Y + 3, r: 4, t: 0 });
}
function sparkle(x, y, n = 14, color = 'rgba(255,217,130,') {
  for (let i = 0; i < n; i++) {
    const a = rand(Math.PI * 2), v = rand(18, 95);
    G.particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 26, r: rand(1.2, 3), t: 0, life: rand(0.5, 1.1), color, star: true });
  }
}
function gripPoint() {
  return { x: DOCK.anglerX + 28 + G.lean * 13, y: DOCK.deckY - 58 };
}
function rodTip() {
  const g = gripPoint();
  let angle = G.aimAngle;
  if (G.state === 'charge') angle += G.power * 0.34; // drawn back
  if (G.state === 'fight' && G.fight) angle = lerp(angle, -0.32, 0.75);
  if (G.state === 'wait' || G.state === 'bite') angle = -0.58;
  const bend = G.state === 'fight' && G.fight ? G.fight.tension / 100 : G.state === 'bite' ? 0.55 : 0.12;
  const len = 168;
  return {
    x: g.x + Math.cos(angle) * len,
    y: g.y + Math.sin(angle) * len + bend * 34,
    grip: g, angle, bend,
  };
}

// ---------------------------------------------------------------- casting
function beginCharge() {
  if (G.state !== 'aim') return;
  G.state = 'charge'; G.power = 0; G.charging = true;
  sfx.castCharge();
}
function releaseCast() {
  if (G.state !== 'charge') return;
  G.charging = false;
  const tip = rodTip();
  const speed = 330 + G.power * 640;
  G.lure = {
    x: tip.x, y: tip.y,
    vx: Math.cos(G.aimAngle) * speed, vy: Math.sin(G.aimAngle) * speed,
    landed: false, depth: 0.05, bob: 0,
  };
  G.state = 'cast';
  sfx.cast();
  if (G.baitCount[G.bait] !== Infinity) G.baitCount[G.bait] = Math.max(0, G.baitCount[G.bait] - 1);
}
function lureLands() {
  const lure = G.lure;
  lure.landed = true; lure.y = WATER_Y + 8; lure.depth = 0.04;
  splash(lure.x, WATER_Y, 18, 0.9);
  sfx.plop();
  G.state = 'wait';
  G.interest = 0; G.nibbleTimer = rand(1.2, 2.6);
  G.target = null;
  const far = lure.x > 980;
  say(far ? 'A long cast, out past the ruins. Let it sink…' : 'The lure settles. W/S to raise and sink it.', 3);
}

// A fish commits: it circles the lure, nibbles, then truly bites.
function summonTarget() {
  const sp = weightedSpecies(G.lure.depth, G.bait);
  G.target = {
    sp, x: G.lure.x + (rng() < 0.5 ? -190 : 190), y: depthToY(sp.depth),
    dir: 1, phase: rand(9), mood: 'approach', moodT: 0,
    scale: sp.size * 0.82,
  };
}
function startBite() {
  G.state = 'bite';
  G.biteTimer = 0.95;
  splash(G.lure.x, WATER_Y, 22, 1.15);
  sfx.bite();
  say('BITE! Strike — Space or click!', 1.2);
}
function strike() {
  if (G.state !== 'bite' || !G.target) return;
  const perfect = G.biteTimer > 0.62;
  const sp = G.target.sp;
  const weight = +(sp.weight[0] + Math.pow(rng(), 1.6) * (sp.weight[1] - sp.weight[0])).toFixed(2);
  G.fight = {
    sp, weight, perfect,
    x: G.lure.x, y: G.lure.y,
    distance: clamp((G.lure.x - 340) / 8.4, 34, 100),
    stamina: 42 + sp.fight * 46 + weight * 4,
    tension: 26, strain: 0, mood: 'run', moodT: rand(0.7, 1.4),
    runDir: rng() < 0.5 ? -1 : 1, phase: rand(9), scale: sp.size * 0.92,
    reeling: false, surges: 0,
  };
  G.state = 'fight';
  G.shake = perfect ? 5 : 3;
  splash(G.lure.x, WATER_Y, 30, 1.5);
  sfx.hook(perfect);
  if (perfect) { G.perfectToday++; floatText(G.lure.x, WATER_Y - 56, 'PERFECT HOOK!', '#ffd166', 24); }
  else floatText(G.lure.x, WATER_Y - 56, 'Hooked!', '#bfe6f2', 21);
  say(perfect ? 'Perfect hook! Now keep the tension in the green.' : 'Hooked! Hold Space to reel, ease off on the run.', 3.4);
  updateQuest('perfect', G.perfectToday);
}
function loseFish(reason) {
  const sp = G.fight?.sp || G.target?.sp;
  if (reason === 'snap') { sfx.snap(); say('The line sings… and snaps. It keeps the lure as a trophy.', 3.6); }
  else if (reason === 'spit') { sfx.escape(); say('It spits the hook and vanishes into the blue.', 3.2); }
  else { sfx.escape(); say('Too slow — the ripple closes over nothing.', 3); }
  if (sp) floatText(G.lure?.x || 800, WATER_Y - 44, sp.name + ' got away', '#9fb6cc', 17);
  G.fight = null; G.target = null; G.lure = null;
  G.state = 'aim';
  checkBait();
}
function landFish() {
  const f = G.fight;
  const bucketBonus = 1 + G.upgrades.bucket * 0.15;
  const perfectBonus = f.perfect ? 1.25 : 1;
  const value = Math.max(1, Math.round(f.sp.value * (0.55 + f.weight / Math.max(0.4, f.sp.weight[1])) * bucketBonus * perfectBonus));
  G.caught = { sp: f.sp, weight: f.weight, value, perfect: f.perfect, t: 0 };
  G.coins += value; G.caughtToday++; G.totalCaught++; G.earnedToday += value;
  G.seen.add(f.sp.id);
  G.log.unshift({ sp: f.sp, weight: f.weight, value, day: G.day, perfect: f.perfect });
  if (!G.bestToday || value > G.bestToday.value) G.bestToday = G.caught;
  G.fight = null; G.target = null; G.lure = null;
  G.state = 'caught';
  splash(DOCK.endX + 26, WATER_Y, 34, 1.4);
  sparkle(DOCK.anglerX + 44, DOCK.deckY - 92, 10 + RARITY[f.sp.rarity].stars * 5);
  sfx.catchFish(RARITY[f.sp.rarity].stars);
  if (RARITY[f.sp.rarity].stars >= 4) sfx.cat();
  say(`${f.sp.name}, ${f.weight.toFixed(2)} kg — sold for ${value} coins.`, 4);
  updateQuest('catch', G.caughtToday);
  updateQuest('weight', f.weight);
  updateQuest('stars', RARITY[f.sp.rarity].stars);
  updateQuest('earn', G.earnedToday);
  checkBait();
}
function checkBait() {
  if (G.baitCount[G.bait] === 0) {
    say(`Out of ${BAITS.find((b) => b.id === G.bait).name}. Back to Sun Crumb — the shop (B) sells more.`, 4);
    G.bait = 'crumb';
  }
}
function updateQuest(kind, value) {
  const q = QUESTS[G.questIdx % QUESTS.length];
  if (G.questDone || q.kind !== kind) return;
  G.questProgress = kind === 'weight' || kind === 'stars' ? Math.max(G.questProgress, value) : value;
  if (G.questProgress >= q.goal) {
    G.questDone = true;
    G.coins += q.reward; G.earnedToday += q.reward;
    floatText(640, 92, `Quest complete  +${q.reward} coins`, '#ffd166', 23);
    sparkle(640, 84, 22);
    sfx.quest();
    say(`Dock-board quest done: ${q.text}. +${q.reward} coins.`, 4);
  }
}

// ------------------------------------------------------------------ update
function update(dt) {
  G.t += dt;
  if (G.messageT > 0) G.messageT -= dt;
  G.shake = Math.max(0, G.shake - dt * 14);
  updateMusic(dt, G.evening, G.state !== 'title');

  const playing = ['aim', 'charge', 'cast', 'wait', 'bite', 'fight', 'caught'].includes(G.state);
  if (playing && !G.dayEnded) {
    G.evening += dt / EVENING_LEN;
    if (G.evening >= 1 && G.state !== 'fight' && G.state !== 'caught') endDay();
  }

  // Ambient fish cruise, turn at the edges, avoid the pier.
  for (const f of G.ambient) {
    f.wander += dt;
    f.x += f.dir * f.speed * dt;
    if (f.x > 1252) f.dir = -1;
    if (f.x < 372) f.dir = 1;
    if (Math.sin(f.wander * 0.23 + f.phase) > 0.998) f.dir *= -1;
  }
  // Bubbles rise from the ruins and kelp.
  if (rng() < dt * 7) G.bubbles.push({ x: rand(380, 1240), y: rand(400, 462), r: rand(1.2, 3.4), v: rand(16, 38), wob: rand(9) });
  G.bubbles = G.bubbles.filter((b) => { b.y -= b.v * dt; b.x += Math.sin(G.t * 3 + b.wob) * 12 * dt; return b.y > WATER_Y + 8; });
  G.particles = G.particles.filter((p) => {
    p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += (p.star ? 60 : 520) * dt;
    return p.t < p.life;
  });
  G.rings = G.rings.filter((r) => { r.t += dt; r.r += dt * 52; return r.t < 1.15; });
  G.floats = G.floats.filter((f) => { f.t += dt; f.y -= dt * 30; return f.t < 2.1; });

  // Lean follows A/D or arrow keys.
  const leanTarget = (keys.has('a') || keys.has('arrowleft') ? -1 : 0) + (keys.has('d') || keys.has('arrowright') ? 1 : 0);
  G.lean = lerp(G.lean, leanTarget, 1 - Math.pow(0.001, dt));

  switch (G.state) {
    case 'aim': {
      const g = gripPoint();
      G.aimAngle = clamp(Math.atan2(mouse.y - g.y, mouse.x - g.x), -1.18, -0.22);
      break;
    }
    case 'charge':
      G.power = clamp(G.power + dt * 0.85, 0, 1);
      if (G.power >= 1) releaseCast();
      break;
    case 'cast': {
      const l = G.lure;
      l.vy += 620 * dt; l.x += l.vx * dt; l.y += l.vy * dt;
      if (l.x > 1262) { l.x = 1262; l.vx = 0; }
      if (l.y >= WATER_Y + 6 && l.vy > 0) lureLands();
      break;
    }
    case 'wait': updateWait(dt); break;
    case 'bite':
      G.biteTimer -= dt;
      if (G.target) { G.target.x = lerp(G.target.x, G.lure.x, dt * 9); G.target.y = lerp(G.target.y, G.lure.y, dt * 9); }
      if (G.biteTimer <= 0) loseFish('slow');
      break;
    case 'fight': updateFight(dt); break;
    case 'caught':
      if (G.caught) G.caught.t += dt;
      break;
  }
}

function updateWait(dt) {
  const l = G.lure;
  // Depth control: the lure is a little glass shrimp on a thread.
  const sink = (keys.has('s') || keys.has('arrowdown') ? 1 : 0) - (keys.has('w') || keys.has('arrowup') ? 1 : 0);
  l.depth = clamp(l.depth + (sink === 0 ? 0.016 : sink * 0.34) * dt, 0.02, 0.97);
  l.bob += dt;
  l.y = depthToY(l.depth) + Math.sin(l.bob * 2.2) * 2.5;
  l.x += Math.sin(G.t * 0.7) * 3.5 * dt + (G.weather.id === 'breeze' ? 4.5 * dt : 0);
  l.x = clamp(l.x, 356, 1256);

  if (!G.target) {
    // Interest builds faster when depth and bait suit the locals.
    const probe = weightedSpecies(l.depth, G.bait);
    const suit = Math.exp(-Math.pow((l.depth - probe.depth) / 0.3, 2)) * (probe.bait === G.bait ? 1.5 : 0.8);
    G.interest += dt * 0.16 * G.weather.bite * (0.55 + suit);
    if (G.interest > rand(0.75, 1.05)) { summonTarget(); G.interest = 0; }
    return;
  }
  const f = G.target;
  f.moodT += dt;
  const lureY = l.y;
  if (f.mood === 'approach') {
    const dx = l.x - f.x, dy = lureY - f.y;
    f.dir = dx >= 0 ? 1 : -1;
    f.x += clamp(dx, -1, 1) * Math.min(Math.abs(dx), 105 * dt);
    f.y += clamp(dy, -1, 1) * Math.min(Math.abs(dy), 62 * dt);
    if (Math.abs(dx) < 56 && Math.abs(dy) < 26) { f.mood = 'circle'; f.moodT = 0; }
  } else if (f.mood === 'circle') {
    const a = G.t * 1.9 + f.phase;
    f.x = lerp(f.x, l.x + Math.cos(a) * 52, dt * 3.2);
    f.y = lerp(f.y, lureY + Math.sin(a * 1.3) * 15, dt * 3.2);
    f.dir = Math.cos(a + 0.4) >= 0 ? 1 : -1;
    G.nibbleTimer -= dt;
    if (G.nibbleTimer <= 0) {
      G.nibbleTimer = rand(0.9, 2.0);
      splash(l.x, WATER_Y, 5, 0.45);
      sfx.nibble();
      floatText(l.x, WATER_Y - 30, 'nibble…', '#a8c8dd', 15);
      G.shake = Math.max(G.shake, 1.2);
    }
    if (f.moodT > rand(2.2, 4.6)) startBite();
  }
}

function updateFight(dt) {
  const f = G.fight;
  f.moodT -= dt;
  if (f.moodT <= 0) {
    const tired = f.stamina < 26;
    f.mood = f.mood === 'run' ? 'rest' : (rng() < (tired ? 0.35 : 0.72) ? 'run' : 'rest');
    if (f.mood === 'run') { f.runDir = rng() < 0.5 ? -1 : 1; f.surges++; splash(f.x, WATER_Y, 12, 0.9); }
    f.moodT = f.mood === 'run' ? rand(0.8, 1.7) * (0.6 + f.sp.fight * 0.5) : rand(0.9, 1.9);
  }
  const reeling = keys.has(' ') || mouse.down;
  f.reeling = reeling;
  const rodPower = 1 + G.upgrades.rod * 0.28;
  const safeBand = 58 + G.upgrades.line * 9; // tension below this is safe

  if (f.mood === 'run') {
    f.distance += dt * (4.6 + f.sp.fight * 4.4) * (reeling ? 0.35 : 1);
    f.tension += dt * (reeling ? 30 + f.sp.fight * 17 : 7);
    f.stamina -= dt * (reeling ? 7.5 : 3.2);
  } else {
    f.tension -= dt * (reeling ? 9 : 30);
    f.stamina -= dt * (reeling ? 4.2 : -1.6);
  }
  if (reeling) {
    const gain = (f.mood === 'rest' ? 13.5 : 3.2) * rodPower * (f.stamina < 20 ? 1.45 : 1);
    f.distance -= dt * gain;
    f.tension += dt * (f.mood === 'rest' ? 6.5 : 4);
    G.reelClickT -= dt;
    if (G.reelClickT <= 0) { G.reelClickT = clamp(0.16 - f.tension / 900, 0.045, 0.16); sfx.reelClick(f.tension / 100); }
  }
  // Leaning against the run spares the line; leaning with it loads it.
  if (f.mood === 'run') f.tension += dt * G.lean * f.runDir * -13;
  f.tension = clamp(f.tension, 0, 112);
  f.stamina = clamp(f.stamina, 0, 120);
  f.distance = clamp(f.distance, 0, 112);

  if (f.tension > safeBand + 26) {
    f.strain += dt;
    G.strainT -= dt;
    if (G.strainT <= 0) { G.strainT = 0.22; sfx.strain(); }
    G.shake = Math.max(G.shake, 2.2);
    if (f.strain > 1.15) { loseFish('snap'); return; }
  } else f.strain = Math.max(0, f.strain - dt * 1.6);
  if (f.distance >= 111) { loseFish('spit'); return; }
  if (f.distance <= 0.5) { landFish(); return; }

  // The fish's place in the lagoon follows the distance meter.
  const targetX = 352 + f.distance * 8.6 + (f.mood === 'run' ? f.runDir * 26 : 0);
  f.x = lerp(f.x, clamp(targetX, 356, 1250), dt * 2.6);
  const surfacePull = clamp(1 - f.distance / 46, 0, 1);
  const targetY = lerp(depthToY(f.sp.depth * 0.8), WATER_Y + 30, surfacePull) + Math.sin(G.t * (f.mood === 'run' ? 9 : 4) + f.phase) * (f.mood === 'run' ? 9 : 4);
  f.y = lerp(f.y, targetY, dt * 3);
  if (f.y < WATER_Y + 44 && rng() < dt * (f.mood === 'run' ? 9 : 3)) splash(f.x, WATER_Y, 7, 0.8);
  if (rng() < dt * 5) G.bubbles.push({ x: f.x - 20, y: f.y, r: rand(1.4, 3), v: rand(24, 44), wob: rand(9) });
}

function endDay() {
  G.dayEnded = true;
  G.state = 'dayend';
  G.lure = null; G.target = null;
  sfx.quest();
  say('The last light goes. Miso inspects the bucket.', 5);
}
function nextDay() {
  G.day++;
  G.questIdx++; G.questProgress = 0; G.questDone = false;
  newEvening(true);
  say(`Evening ${G.day}. ${G.weather.name}. A new quest is chalked on the board.`, 4.5);
}

// ------------------------------------------------------------------ render
function render() {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#0b1026';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  const s = Math.min(canvas.width / W, canvas.height / H);
  ctx.translate((canvas.width - W * s) / 2, (canvas.height - H * s) / 2);
  ctx.scale(s, s);
  if (G.shake > 0) ctx.translate(rand(-G.shake, G.shake), rand(-G.shake, G.shake) * 0.6);
  G.clickZones = [];

  const p = drawSky(ctx, G.evening, G.t, G.weather.id);
  drawHills(ctx, p, G.evening, G.t);
  drawUnderwater(ctx, p, G.evening, G.t);

  // Ambient fish: silhouettes far away, full colour near the lure.
  for (const f of G.ambient) {
    const y = depthToY(f.depth) + Math.sin(G.t * 1.6 + f.phase) * 5;
    const nearLure = G.lure && Math.abs(f.x - G.lure.x) < 240;
    drawFish(ctx, f.sp, f.x, y, f.scale, f.dir, G.t, {
      phase: f.phase, silhouette: !nearLure && f.scale < 0.5, alpha: nearLure ? 1 : 0.92,
    });
  }
  // The interested fish, then the hooked one.
  if (G.target && (G.state === 'wait' || G.state === 'bite')) {
    const f = G.target;
    drawFish(ctx, f.sp, f.x, f.y, f.scale, f.dir, G.t, { phase: f.phase, wiggle: G.state === 'bite' ? 1.8 : 1.1 });
  }
  if (G.fight) {
    const f = G.fight;
    const dir = f.mood === 'run' ? f.runDir : -1;
    drawFish(ctx, f.sp, f.x, f.y, f.scale, dir, G.t, { phase: f.phase, wiggle: f.mood === 'run' ? 2.1 : 1.15 });
  }
  // Bubbles.
  ctx.strokeStyle = 'rgba(205,238,255,0.55)'; ctx.lineWidth = 1.2;
  for (const b of G.bubbles) { ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, 7); ctx.stroke(); }

  drawSurface(ctx, G.evening, G.t, G.weather.id);
  drawDock(ctx, G.evening, G.t, G.caughtToday, G.upgrades.lantern);
  drawCat(ctx, G.evening, G.t, G.state === 'bite' || G.state === 'fight' || G.state === 'caught');
  const angler = drawAngler(ctx, G.evening, G.t, G.lean, 0, G.state === 'caught');
  drawRodAndLine(angler);
  drawMotes(ctx, G.evening, G.t);

  // Particles, rings, floating words.
  for (const r of G.rings) {
    ctx.strokeStyle = `rgba(220,242,255,${(0.55 * (1 - r.t / 1.15)).toFixed(3)})`;
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(r.x, r.y, r.r, r.r * 0.3, 0, 0, 7); ctx.stroke();
  }
  for (const pt of G.particles) {
    const a = 1 - pt.t / pt.life;
    ctx.fillStyle = pt.color + (a * 0.9).toFixed(3) + ')';
    ctx.beginPath(); ctx.arc(pt.x, pt.y, pt.r, 0, 7); ctx.fill();
    if (pt.star) { ctx.fillRect(pt.x - pt.r * 2.4, pt.y - 0.7, pt.r * 4.8, 1.4); ctx.fillRect(pt.x - 0.7, pt.y - pt.r * 2.4, 1.4, pt.r * 4.8); }
  }
  ctx.textAlign = 'center';
  for (const f of G.floats) {
    ctx.globalAlpha = clamp(1.6 - f.t, 0, 1);
    ctx.font = `700 ${f.size}px Georgia, serif`;
    ctx.fillStyle = 'rgba(10,16,34,0.65)';
    ctx.fillText(f.text, f.x + 2, f.y + 2);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x, f.y);
  }
  ctx.globalAlpha = 1;

  if (G.state === 'bite') drawBiteMark();
  drawHUD();
  if (G.state === 'aim' || G.state === 'charge') drawAimGuide();
  if (G.state === 'fight') drawFightUI();
  if (G.state === 'caught' && G.caught) drawCatchCard();
  if (G.state === 'title') drawTitle();
  if (G.state === 'dayend') drawDayEnd();
  if (G.panel) drawPanel();
  if (G.paused) drawPaused();
}

function drawRodAndLine(angler) {
  const tip = rodTip();
  const g = tip.grip;
  // Rod: a tapered curve from grip through a bowed middle to the tip.
  const midX = lerp(g.x, tip.x, 0.55), midY = lerp(g.y, tip.y, 0.55) - 12 + tip.bend * 20;
  ctx.strokeStyle = '#5a3d28'; ctx.lineCap = 'round';
  for (let i = 0; i < 5; i++) {
    const f0 = i / 5, f1 = (i + 1) / 5;
    const pt = (f) => ({
      x: (1 - f) * (1 - f) * g.x + 2 * (1 - f) * f * midX + f * f * tip.x,
      y: (1 - f) * (1 - f) * g.y + 2 * (1 - f) * f * midY + f * f * tip.y,
    });
    const a = pt(f0), b = pt(f1);
    ctx.lineWidth = 5.2 - i * 0.85;
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
  }
  // Reel.
  ctx.fillStyle = '#c9a876';
  ctx.beginPath(); ctx.arc(g.x + 4, g.y + 11, 7, 0, 7); ctx.fill();
  ctx.fillStyle = '#7a5c36';
  ctx.beginPath(); ctx.arc(g.x + 4, g.y + 11, 3.4, 0, 7); ctx.fill();
  if (G.state === 'fight' && G.fight?.reeling) {
    const a = G.t * 22;
    ctx.strokeStyle = '#e8d5ae'; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.moveTo(g.x + 4, g.y + 11); ctx.lineTo(g.x + 4 + Math.cos(a) * 10, g.y + 11 + Math.sin(a) * 10); ctx.stroke();
  }

  // Line to lure / fish, with sag that tightens under tension.
  let end = null;
  if (G.lure) end = { x: G.lure.x, y: G.lure.y };
  if (G.fight) end = { x: G.fight.x + (G.fight.mood === 'run' ? G.fight.runDir * 30 : -30) * G.fight.scale, y: G.fight.y - 4 };
  if (G.state === 'caught' && G.caught) end = { x: angler.gripX + 40, y: angler.gripY - 34 };
  if (end) {
    const tension = G.fight ? G.fight.tension / 100 : 0.25;
    const sag = lerp(46, 4, tension) + Math.abs(end.x - tip.x) * 0.045 * (1 - tension);
    ctx.strokeStyle = G.fight && G.fight.tension > 84 ? 'rgba(255,120,110,0.95)' : 'rgba(240,248,255,0.88)';
    ctx.lineWidth = 1.7;
    ctx.beginPath();
    ctx.moveTo(tip.x, tip.y);
    ctx.quadraticCurveTo((tip.x + end.x) / 2, Math.max(tip.y, end.y) + sag * 0.4, end.x, end.y);
    ctx.stroke();
    if (G.fight) { // the hook, bright in the fish's mouth
      ctx.fillStyle = '#ffd166';
      ctx.beginPath(); ctx.arc(end.x, end.y, 4.2, 0, 7); ctx.fill();
      ctx.strokeStyle = 'rgba(120,70,10,0.9)'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.arc(end.x, end.y, 4.2, 0, 7); ctx.stroke();
    }
  }
  // Bobber + lure.
  if (G.lure && G.state !== 'cast') {
    const l = G.lure;
    ctx.strokeStyle = 'rgba(240,248,255,0.5)'; ctx.lineWidth = 1.3;
    ctx.beginPath(); ctx.moveTo(l.x, WATER_Y + 2); ctx.lineTo(l.x, l.y); ctx.stroke();
    const dip = G.state === 'bite' ? 5 : Math.sin(G.t * 2.4) * 2;
    ctx.fillStyle = '#e84e4e';
    ctx.beginPath(); ctx.arc(l.x, WATER_Y + 1 + dip, 6.5, Math.PI, 0); ctx.fill();
    ctx.fillStyle = '#fff6ea';
    ctx.beginPath(); ctx.arc(l.x, WATER_Y + 1 + dip, 6.5, 0, Math.PI); ctx.fill();
    const bait = BAITS.find((b) => b.id === G.bait);
    ctx.fillStyle = bait.color;
    ctx.beginPath(); ctx.ellipse(l.x, l.y, 7, 4.6, Math.sin(G.t * 3) * 0.4, 0, 7); ctx.fill();
    ctx.strokeStyle = alpha(bait.color, 0.9); ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(l.x - 6, l.y); ctx.quadraticCurveTo(l.x - 13, l.y + 4 + Math.sin(G.t * 5) * 2, l.x - 16, l.y - 2); ctx.stroke();
    const glow = ctx.createRadialGradient(l.x, l.y, 2, l.x, l.y, 30);
    glow.addColorStop(0, alpha(bait.color, 0.4)); glow.addColorStop(1, alpha(bait.color, 0));
    ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(l.x, l.y, 30, 0, 7); ctx.fill();
  }
  if (G.lure && G.state === 'cast') {
    const bait = BAITS.find((b) => b.id === G.bait);
    ctx.fillStyle = bait.color;
    ctx.beginPath(); ctx.arc(G.lure.x, G.lure.y, 5.5, 0, 7); ctx.fill();
    ctx.fillStyle = '#e84e4e';
    ctx.beginPath(); ctx.arc(G.lure.x - 7, G.lure.y - 5, 4.6, 0, 7); ctx.fill();
  }
  // The caught fish, held up for Miso's inspection.
  if (G.state === 'caught' && G.caught) {
    const bob = Math.sin(G.t * 5) * 3;
    drawFish(ctx, G.caught.sp, angler.gripX + 52, angler.gripY - 30 + bob, G.caught.sp.size * 0.95, 1, G.t, { wiggle: 1.7 });
  }
}

function drawAimGuide() {
  const tip = rodTip();
  const power = G.state === 'charge' ? G.power : 0.45 + Math.sin(G.t * 2) * 0.03;
  const speed = 330 + power * 640;
  let x = tip.x, y = tip.y, vx = Math.cos(G.aimAngle) * speed, vy = Math.sin(G.aimAngle) * speed;
  ctx.fillStyle = 'rgba(255,240,210,0.75)';
  for (let i = 0; i < 34; i++) {
    const dt = 0.055;
    vy += 620 * dt; x += vx * dt; y += vy * dt;
    if (y > WATER_Y) break;
    if (i % 2 === 0) { ctx.globalAlpha = 0.8 - i * 0.02; ctx.beginPath(); ctx.arc(x, y, 2.6, 0, 7); ctx.fill(); }
  }
  ctx.globalAlpha = 1;
  if (y >= WATER_Y - 4) {
    ctx.strokeStyle = 'rgba(255,217,130,0.9)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(clamp(x, 356, 1256), WATER_Y + 3, 17 + Math.sin(G.t * 5) * 3, 5.5, 0, 0, 7); ctx.stroke();
    const depthName = x > 980 ? 'the ruins — deep & rare' : x > 700 ? 'open water' : 'the reed shallows';
    ctx.font = '600 14px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(255,240,210,0.92)';
    ctx.fillText(depthName, clamp(x, 420, 1180), WATER_Y - 16);
  }
  if (G.state === 'charge') {
    const bx = 520, by = 428, bw = 240;
    panel(bx, by, bw, 30, 0.72);
    ctx.fillStyle = 'rgba(255,255,255,0.16)'; roundRect(ctx, bx + 12, by + 11, bw - 24, 9, 4.5); ctx.fill();
    const grad = ctx.createLinearGradient(bx, 0, bx + bw, 0);
    grad.addColorStop(0, '#7fe0a8'); grad.addColorStop(0.65, '#ffd166'); grad.addColorStop(1, '#ff7a6b');
    ctx.fillStyle = grad; roundRect(ctx, bx + 12, by + 11, (bw - 24) * G.power, 9, 4.5); ctx.fill();
    ctx.font = '700 13px system-ui, sans-serif'; ctx.fillStyle = '#ffe9b8'; ctx.textAlign = 'center';
    ctx.fillText('CAST POWER — release!', 640, by - 7);
  }
}

function drawBiteMark() {
  const x = G.lure.x, y = WATER_Y - 58 + Math.sin(G.t * 16) * 4;
  const scale = 1 + Math.sin(G.t * 16) * 0.12;
  ctx.save(); ctx.translate(x, y); ctx.scale(scale, scale);
  ctx.fillStyle = '#ffd166';
  ctx.strokeStyle = 'rgba(90,50,10,0.8)'; ctx.lineWidth = 3;
  ctx.beginPath();
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2, r = i % 2 ? 17 : 27;
    i === 0 ? ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r) : ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#7a3b12';
  ctx.font = '900 30px Georgia, serif'; ctx.textAlign = 'center';
  ctx.fillText('!', 0, 11);
  ctx.restore();
  // Shrinking strike window ring.
  ctx.strokeStyle = G.biteTimer > 0.62 ? '#ffd166' : '#ff7a6b';
  ctx.lineWidth = 4;
  ctx.beginPath(); ctx.arc(x, y, 38, -Math.PI / 2, -Math.PI / 2 + (G.biteTimer / 0.95) * Math.PI * 2); ctx.stroke();
}

// --------------------------------------------------------------------- HUD
function panel(x, y, w, h, a = 0.78) {
  ctx.fillStyle = `rgba(13,20,40,${a})`;
  roundRect(ctx, x, y, w, h, 13); ctx.fill();
  ctx.strokeStyle = 'rgba(255,217,150,0.35)'; ctx.lineWidth = 1.4;
  roundRect(ctx, x, y, w, h, 13); ctx.stroke();
}
function coinIcon(x, y, r = 8) {
  ctx.fillStyle = '#ffd166'; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
  ctx.strokeStyle = '#c98a2e'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, r - 2.4, 0, 7); ctx.stroke();
  ctx.fillStyle = '#a86f1e'; ctx.font = `900 ${r + 2}px Georgia, serif`; ctx.textAlign = 'center';
  ctx.fillText('¢', x, y + r * 0.48);
}

function drawHUD() {
  if (G.state === 'title') return;
  // Top bar.
  panel(14, 12, 1252, 46, 0.62);
  ctx.textAlign = 'left';
  ctx.font = '700 19px Georgia, serif'; ctx.fillStyle = '#ffe9b8';
  ctx.fillText('Last Light Lagoon', 30, 41);
  ctx.font = '600 13px system-ui, sans-serif'; ctx.fillStyle = '#a8c8dd';
  ctx.fillText(`Evening ${G.day} · ${G.weather.name}`, 30, 55 - 0); // sits under title inside bar
  coinIcon(322, 35);
  ctx.textAlign = 'left';
  ctx.font = '800 19px system-ui, sans-serif'; ctx.fillStyle = '#ffd166';
  ctx.fillText(String(G.coins), 338, 42);
  // Catch counter — the day's worth so far.
  ctx.font = '700 16px system-ui, sans-serif'; ctx.fillStyle = '#dff2ff';
  ctx.fillText(`🐟 caught ${G.caughtToday}`, 408, 41);
  ctx.fillStyle = '#7fe0a8';
  ctx.fillText(`+${G.earnedToday} today`, 528, 41);
  // Evening progress: sun sliding to moon.
  const ex = 700, ew = 210;
  ctx.fillStyle = 'rgba(255,255,255,0.15)'; roundRect(ctx, ex, 31, ew, 9, 4.5); ctx.fill();
  const eg = ctx.createLinearGradient(ex, 0, ex + ew, 0);
  eg.addColorStop(0, '#ffb36b'); eg.addColorStop(0.6, '#c65d7b'); eg.addColorStop(1, '#4a5aa8');
  ctx.fillStyle = eg; roundRect(ctx, ex, 31, ew * clamp(G.evening, 0, 1), 9, 4.5); ctx.fill();
  ctx.fillStyle = '#ffd98a'; ctx.beginPath(); ctx.arc(ex + ew * clamp(G.evening, 0, 1), 35.5, 7, 0, 7); ctx.fill();
  ctx.font = '600 12px system-ui, sans-serif'; ctx.fillStyle = '#a8c8dd'; ctx.textAlign = 'center';
  ctx.fillText(G.evening < 0.45 ? 'golden hour' : G.evening < 0.8 ? 'ember light' : 'last light!', ex + ew / 2, 54);
  // Quest chalk.
  const q = QUESTS[G.questIdx % QUESTS.length];
  ctx.textAlign = 'right';
  ctx.font = '700 14px system-ui, sans-serif';
  ctx.fillStyle = G.questDone ? '#7fe0a8' : '#ffe9b8';
  const prog = q.kind === 'weight' ? `${Math.min(G.questProgress, q.goal).toFixed(1)}/${q.goal} kg`
    : `${Math.min(Math.floor(G.questProgress), q.goal)}/${q.goal}`;
  ctx.fillText(G.questDone ? '✓ Quest complete' : `Quest: ${q.text}  (${prog})`, 1248, 32);
  ctx.font = '600 12.5px system-ui, sans-serif'; ctx.fillStyle = '#a8c8dd';
  ctx.fillText(`reward ${q.reward} coins · species seen ${G.seen.size}/${SPECIES.length}`, 1248, 51);

  // Bait belt, bottom-left.
  BAITS.forEach((b, i) => {
    const x = 16 + i * 86, y = 430, sel = G.bait === b.id;
    panel(x, y, 78, 40, sel ? 0.92 : 0.6);
    if (sel) { ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 2.4; roundRect(ctx, x, y, 78, 40, 13); ctx.stroke(); }
    ctx.fillStyle = b.color; ctx.beginPath(); ctx.ellipse(x + 17, y + 17, 8, 5.4, -0.3, 0, 7); ctx.fill();
    ctx.textAlign = 'left'; ctx.font = '700 12px system-ui, sans-serif'; ctx.fillStyle = '#eef6ff';
    ctx.fillText(b.name.split(' ')[1] || b.name, x + 29, y + 20);
    ctx.font = '600 11px system-ui, sans-serif'; ctx.fillStyle = '#a8c8dd';
    const count = G.baitCount[b.id] === Infinity ? '∞' : G.baitCount[b.id];
    ctx.fillText(`[${b.key}] × ${count}`, x + 12, y + 34);
    G.clickZones.push({ x, y, w: 78, h: 40, action: () => selectBait(b.id) });
  });
  // Log / shop buttons, bottom-right.
  button(1052, 430, 100, 40, '📖 Log [L]', () => openPanel('log'));
  button(1164, 430, 100, 40, '🛒 Shop [B]', () => openPanel('shop'));

  // Context hint + spoken message.
  const hints = {
    aim: 'Mouse aims · HOLD Space/click to charge the cast · 1–5 bait · L log · B shop',
    charge: 'Release to cast!',
    cast: '…',
    wait: 'W/S raise & sink the lure · nibbles are lies — wait for the !',
    bite: 'STRIKE! Space or click — fast for a Perfect hook!',
    fight: 'HOLD Space to reel · release on the run · A/D lean against it',
    caught: 'Space / click to cast again',
    dayend: '',
  };
  ctx.textAlign = 'center';
  if (hints[G.state]) {
    ctx.font = '600 14.5px system-ui, sans-serif';
    const wdt = ctx.measureText(hints[G.state]).width + 34;
    panel(640 - wdt / 2, 438, wdt, 30, 0.66);
    ctx.fillStyle = '#e8f2fb';
    ctx.fillText(hints[G.state], 640, 458);
  }
  if (G.messageT > 0 && G.message && G.state !== 'fight') {
    ctx.font = 'italic 600 17px Georgia, serif';
    const wdt = ctx.measureText(G.message).width + 40;
    panel(640 - wdt / 2, 66, wdt, 34, 0.72);
    ctx.fillStyle = '#fff3d9';
    ctx.fillText(G.message, 640, 89);
  }
}

function button(x, y, w, h, label, action, accent = false) {
  ctx.fillStyle = accent ? 'rgba(201,122,46,0.92)' : 'rgba(13,20,40,0.78)';
  roundRect(ctx, x, y, w, h, 12); ctx.fill();
  ctx.strokeStyle = accent ? '#ffd166' : 'rgba(255,217,150,0.4)'; ctx.lineWidth = 1.6;
  roundRect(ctx, x, y, w, h, 12); ctx.stroke();
  ctx.font = '700 15px system-ui, sans-serif'; ctx.textAlign = 'center';
  ctx.fillStyle = accent ? '#fff6e0' : '#eef6ff';
  ctx.fillText(label, x + w / 2, y + h / 2 + 5.5);
  G.clickZones.push({ x, y, w, h, action });
}

function drawFightUI() {
  const f = G.fight;
  const x = 390, y = 70, w = 500;
  panel(x, y, w, 114, 0.85);
  ctx.textAlign = 'left';
  ctx.font = '700 19px Georgia, serif';
  ctx.fillStyle = RARITY[f.sp.rarity].color;
  ctx.fillText(`${f.sp.name}`, x + 18, y + 27);
  ctx.font = '600 13px system-ui, sans-serif'; ctx.fillStyle = '#a8c8dd';
  ctx.fillText(`${RARITY[f.sp.rarity].label} · ${'★'.repeat(RARITY[f.sp.rarity].stars)} · ${f.weight.toFixed(2)} kg`, x + 18, y + 46);
  ctx.textAlign = 'right';
  ctx.font = '800 16px system-ui, sans-serif';
  ctx.fillStyle = f.mood === 'run' ? '#ff9a8a' : '#7fe0a8';
  ctx.fillText(f.mood === 'run' ? (f.runDir < 0 ? '◀◀ IT RUNS LEFT' : 'IT RUNS RIGHT ▶▶') : 'it rests — reel!', x + w - 18, y + 27);
  // Tension bar with the safe band painted in.
  const bx = x + 18, bw = w - 36, by = y + 72;
  const safe = 58 + G.upgrades.line * 9;
  ctx.fillStyle = 'rgba(255,255,255,0.14)'; roundRect(ctx, bx, by, bw, 13, 6); ctx.fill();
  ctx.fillStyle = 'rgba(127,224,168,0.5)';
  roundRect(ctx, bx + bw * 0.18, by, bw * (safe - 18) / 112, 13, 6); ctx.fill();
  const tGrad = ctx.createLinearGradient(bx, 0, bx + bw, 0);
  tGrad.addColorStop(0, '#62c7ff'); tGrad.addColorStop(0.55, '#7fe0a8'); tGrad.addColorStop(0.8, '#ffd166'); tGrad.addColorStop(1, '#ff5a4e');
  ctx.fillStyle = tGrad;
  roundRect(ctx, bx, by, bw * clamp(f.tension / 112, 0, 1), 13, 6); ctx.fill();
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 2;
  const tx = bx + bw * clamp(f.tension / 112, 0, 1);
  ctx.beginPath(); ctx.moveTo(tx, by - 3); ctx.lineTo(tx, by + 16); ctx.stroke();
  ctx.font = '700 11.5px system-ui, sans-serif'; ctx.textAlign = 'left'; ctx.fillStyle = '#dcebf7';
  ctx.fillText('LINE TENSION', bx, by - 5);
  ctx.textAlign = 'right';
  ctx.fillText(f.tension > safe + 26 ? '⚠ THE LINE IS SINGING!' : `distance ${Math.ceil(f.distance)} m`, bx + bw, by - 5);
  // Stamina pips.
  ctx.textAlign = 'left'; ctx.fillStyle = '#a8c8dd';
  ctx.fillText('fish stamina', bx, by + 30);
  for (let i = 0; i < 10; i++) {
    ctx.fillStyle = f.stamina / 12 > i ? '#62c7ff' : 'rgba(255,255,255,0.15)';
    roundRect(ctx, bx + 86 + i * 17, by + 20, 13, 8, 3); ctx.fill();
  }
}

function drawCatchCard() {
  const c = G.caught;
  const pop = smooth(clamp(c.t * 3.2, 0, 1));
  const x = 452, y = 92 + (1 - pop) * 26, w = 376, h = 196;
  ctx.save();
  ctx.globalAlpha = pop;
  panel(x, y, w, h, 0.9);
  const rar = RARITY[c.sp.rarity];
  ctx.strokeStyle = rar.color; ctx.lineWidth = 2.6; roundRect(ctx, x, y, w, h, 13); ctx.stroke();
  ctx.textAlign = 'center';
  ctx.font = '700 14px system-ui, sans-serif'; ctx.fillStyle = '#a8c8dd';
  ctx.fillText(c.perfect ? '✦ PERFECT HOOK ✦' : 'CAUGHT!', 640, y + 30);
  drawFish(ctx, c.sp, 640, y + 84, c.sp.size * 1.25, 1, G.t, { wiggle: 1.5 });
  ctx.font = '800 27px Georgia, serif'; ctx.fillStyle = rar.color;
  ctx.fillText(c.sp.name, 640, y + 140);
  ctx.font = '600 15px system-ui, sans-serif'; ctx.fillStyle = '#e8f2fb';
  ctx.fillText(`${rar.label} ${'★'.repeat(rar.stars)} · ${c.weight.toFixed(2)} kg`, 640, y + 163);
  coinIcon(586, y + 181, 8);
  ctx.textAlign = 'left'; ctx.font = '800 18px system-ui, sans-serif'; ctx.fillStyle = '#ffd166';
  ctx.fillText(`+${c.value} coins`, 600, y + 188);
  ctx.textAlign = 'right'; ctx.font = '600 13px system-ui, sans-serif'; ctx.fillStyle = '#a8c8dd';
  ctx.fillText(`catch #${G.caughtToday} today`, x + w - 18, y + 188);
  ctx.restore();
}

function drawTitle() {
  // A painted title card over the living lagoon.
  panel(330, 58, 620, 252, 0.78);
  ctx.textAlign = 'center';
  ctx.font = '700 17px system-ui, sans-serif'; ctx.fillStyle = '#ffb36b';
  ctx.fillText('✦  O N E   E V E N I N G   ·   O N E   P I E R   ·   O N E   C A T  ✦', 640, 96);
  ctx.font = '900 64px Georgia, serif';
  const grad = ctx.createLinearGradient(0, 104, 0, 168);
  grad.addColorStop(0, '#fff3cf'); grad.addColorStop(0.6, '#ffb36b'); grad.addColorStop(1, '#e86a8a');
  ctx.fillStyle = grad;
  ctx.fillText('Last Light Lagoon', 640, 164);
  ctx.font = 'italic 600 18px Georgia, serif'; ctx.fillStyle = '#dcebf7';
  ctx.fillText('Cast into the dusk. Read the water. Fight the run.', 640, 196);
  ctx.fillText('Fill the logbook, feed the shop, impress Miso.', 640, 220);
  button(520, 238, 240, 48, '🎣  Start fishing', () => { initAudio(); G.state = 'aim'; say(G.tip, 5); }, true);
  ctx.font = '600 12.5px system-ui, sans-serif'; ctx.fillStyle = '#a8c8dd';
  ctx.fillText('Mouse aim · hold & release to cast · Space strike/reel · A/D lean · L log · B shop', 640, 304);
}

function drawDayEnd() {
  panel(370, 70, 540, 300, 0.9);
  ctx.textAlign = 'center';
  ctx.font = '900 38px Georgia, serif'; ctx.fillStyle = '#ffe9b8';
  ctx.fillText(`Evening ${G.day} — the tally`, 640, 122);
  ctx.font = '600 17px system-ui, sans-serif'; ctx.fillStyle = '#dcebf7';
  const lines = [
    `Fish landed:  ${G.caughtToday}   ·   Perfect hooks:  ${G.perfectToday}`,
    `Coins earned:  ${G.earnedToday}   ·   Purse:  ${G.coins}`,
    G.bestToday ? `Best of the evening:  ${G.bestToday.sp.name} (${G.bestToday.weight.toFixed(2)} kg, ${G.bestToday.value} coins)` : 'The lagoon kept its secrets tonight.',
    `Species in the logbook:  ${G.seen.size} of ${SPECIES.length}`,
    G.questDone ? '✓ Dock-board quest complete' : 'The quest chalk fades, unfinished…',
  ];
  lines.forEach((line, i) => ctx.fillText(line, 640, 162 + i * 30));
  if (G.bestToday) drawFish(ctx, G.bestToday.sp, 640, 320, G.bestToday.sp.size * 0.9, 1, G.t, {});
  button(500, 338, 280, 44, `🌙  Begin evening ${G.day + 1}`, () => nextDay(), true);
}

// ------------------------------------------------------------- log & shop
function openPanel(which) {
  if (G.state === 'title') return;
  if (G.panel === which) { G.panel = null; return; }
  G.panel = which;
  sfx.page();
}
function drawPanel() {
  ctx.fillStyle = 'rgba(6,10,24,0.55)';
  ctx.fillRect(0, 0, W, H);
  if (G.panel === 'both') { drawLog(70, 54, 540, 372); drawShop(670, 54, 540, 372); }
  else if (G.panel === 'log') drawLog(300, 54, 680, 372);
  else drawShop(300, 54, 680, 372);
  ctx.font = '600 13.5px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = '#a8c8dd';
  ctx.fillText('Esc / click outside to close · the evening waits for you', 640, 448);
}
function drawLog(x, y, w, h) {
  panel(x, y, w, h, 0.94);
  ctx.textAlign = 'left';
  ctx.font = '800 26px Georgia, serif'; ctx.fillStyle = '#ffe9b8';
  ctx.fillText('📖 The Logbook', x + 24, y + 40);
  ctx.font = '600 14px system-ui, sans-serif'; ctx.fillStyle = '#a8c8dd';
  ctx.fillText(`${G.totalCaught} fish all time · ${G.caughtToday} tonight · +${G.earnedToday} coins today`, x + 24, y + 63);
  // Species checklist with silhouettes for the unseen.
  const colW = (w - 48) / 2;
  SPECIES.forEach((sp, i) => {
    const cx = x + 24 + (i % 2) * colW, cy = y + 78 + Math.floor(i / 2) * 34;
    const seen = G.seen.has(sp.id);
    drawFish(ctx, sp, cx + 34, cy + 12, 0.48, 1, G.t, { silhouette: !seen, phase: i });
    ctx.font = '700 14.5px system-ui, sans-serif';
    ctx.fillStyle = seen ? RARITY[sp.rarity].color : '#5d7186';
    ctx.fillText(seen ? sp.name : '· · · unknown · · ·', cx + 78, cy + 10);
    ctx.font = '600 12px system-ui, sans-serif'; ctx.fillStyle = '#8fa9bd';
    const best = G.log.filter((e) => e.sp.id === sp.id).sort((a, b) => b.weight - a.weight)[0];
    ctx.fillText(seen ? `${RARITY[sp.rarity].label} ${'★'.repeat(RARITY[sp.rarity].stars)}${best ? ` · best ${best.weight.toFixed(2)} kg` : ''}` : `${RARITY[sp.rarity].label} ${'★'.repeat(RARITY[sp.rarity].stars)} · still out there…`, cx + 78, cy + 27);
  });
  // Recent catches strip.
  const ry = y + h - 44;
  ctx.font = '700 13px system-ui, sans-serif'; ctx.fillStyle = '#ffe9b8';
  ctx.fillText('Latest:', x + 24, ry + 16);
  ctx.font = '600 13px system-ui, sans-serif'; ctx.fillStyle = '#dcebf7';
  const latest = G.log.slice(0, 2).map((e) => `${e.sp.name} ${e.weight.toFixed(2)}kg (+${e.value}¢)`).join('   ·   ') || 'nothing yet — the water is waiting';
  ctx.fillText(latest, x + 82, ry + 16);
}
function drawShop(x, y, w, h) {
  panel(x, y, w, h, 0.94);
  ctx.textAlign = 'left';
  ctx.font = '800 26px Georgia, serif'; ctx.fillStyle = '#ffe9b8';
  ctx.fillText('🛒 Dockside Shop', x + 24, y + 40);
  coinIcon(x + w - 118, y + 32, 9);
  ctx.textAlign = 'left';
  ctx.font = '800 20px system-ui, sans-serif'; ctx.fillStyle = '#ffd166';
  ctx.fillText(String(G.coins), x + w - 100, y + 39);
  ctx.font = '600 13.5px system-ui, sans-serif'; ctx.fillStyle = '#a8c8dd';
  ctx.fillText('“Miso takes fish. I take coins.” — the shopkeeper', x + 24, y + 63);

  SHOP.forEach((item, i) => {
    ctx.textAlign = 'left';
    const ry = y + 80 + i * 49;
    const tier = G.upgrades[item.id];
    const maxed = tier >= item.prices.length;
    const price = maxed ? null : item.prices[tier];
    ctx.fillStyle = 'rgba(255,255,255,0.05)'; roundRect(ctx, x + 18, ry, w - 36, 46, 10); ctx.fill();
    ctx.font = '700 16.5px system-ui, sans-serif'; ctx.fillStyle = '#eef6ff';
    ctx.fillText(item.name, x + 34, ry + 21);
    ctx.font = '600 12.5px system-ui, sans-serif'; ctx.fillStyle = '#8fa9bd';
    ctx.fillText(item.note, x + 34, ry + 38);
    // Tier pips.
    for (let p = 0; p < 3; p++) {
      ctx.fillStyle = p < tier ? '#ffd166' : 'rgba(255,255,255,0.18)';
      ctx.beginPath(); ctx.arc(x + w - 196 + p * 20, ry + 23, 6.5, 0, 7); ctx.fill();
    }
    if (maxed) {
      ctx.font = '800 14px system-ui, sans-serif'; ctx.fillStyle = '#7fe0a8'; ctx.textAlign = 'right';
      ctx.fillText('MAXED', x + w - 34, ry + 28); ctx.textAlign = 'left';
    } else {
      button(x + w - 128, ry + 7, 94, 32, `Buy ${price}¢`, () => buyUpgrade(item), G.coins >= price);
    }
  });
  // Bait shelf.
  const by = y + 80 + SHOP.length * 49 + 6;
  ctx.font = '700 15px system-ui, sans-serif'; ctx.fillStyle = '#ffe9b8';
  ctx.fillText('Bait shelf (packs of 5)', x + 24, by + 6);
  BAITS.slice(1).forEach((b, i) => {
    ctx.textAlign = 'left';
    const bx = x + 18 + i * ((w - 36) / 4);
    const bw = (w - 36) / 4 - 8;
    ctx.fillStyle = 'rgba(255,255,255,0.05)'; roundRect(ctx, bx, by + 14, bw, 58, 10); ctx.fill();
    ctx.fillStyle = b.color; ctx.beginPath(); ctx.ellipse(bx + 18, by + 34, 9, 6, -0.3, 0, 7); ctx.fill();
    ctx.font = '700 13px system-ui, sans-serif'; ctx.fillStyle = '#eef6ff';
    ctx.fillText(b.name, bx + 32, by + 30);
    ctx.font = '600 11.5px system-ui, sans-serif'; ctx.fillStyle = '#8fa9bd';
    ctx.fillText(`you have × ${G.baitCount[b.id]}`, bx + 32, by + 46);
    button(bx + 10, by + 50, bw - 20, 20, `${b.price}¢`, () => buyBait(b), G.coins >= b.price);
  });
}
function buyUpgrade(item) {
  const tier = G.upgrades[item.id];
  if (tier >= item.prices.length) return;
  const price = item.prices[tier];
  if (G.coins < price) { sfx.deny(); say('Not enough coins. The fish are out there earning them.', 3); return; }
  G.coins -= price; G.upgrades[item.id]++;
  sfx.buy(); sparkle(640, 200, 16);
  say(`${item.name} upgraded to tier ${G.upgrades[item.id]}.`, 3);
}
function buyBait(b) {
  if (G.coins < b.price) { sfx.deny(); say('Not enough coins for that bait.', 3); return; }
  G.coins -= b.price; G.baitCount[b.id] += 5;
  sfx.buy();
  say(`Five ${b.name} in the tin. ${b.note}`, 3);
}
function selectBait(id) {
  if (G.baitCount[id] === 0) { sfx.deny(); say(`No ${BAITS.find((b) => b.id === id).name} left — shop (B) sells packs.`, 3); return; }
  G.bait = id;
  const b = BAITS.find((x) => x.id === id);
  say(`${b.name} on the hook. ${b.note}`, 2.6);
  sfx.nibble();
}
function drawPaused() {
  ctx.fillStyle = 'rgba(6,10,24,0.5)'; ctx.fillRect(0, 0, W, H);
  panel(490, 190, 300, 100, 0.92);
  ctx.textAlign = 'center';
  ctx.font = '800 30px Georgia, serif'; ctx.fillStyle = '#ffe9b8';
  ctx.fillText('Paused', 640, 236);
  ctx.font = '600 14px system-ui, sans-serif'; ctx.fillStyle = '#a8c8dd';
  ctx.fillText('P or Esc to return to the water', 640, 264);
}

// ------------------------------------------------------------------- input
function pressAction() {
  initAudio();
  if (G.panel || G.paused) return;
  if (G.state === 'title') { G.state = 'aim'; say(G.tip, 5); }
  else if (G.state === 'aim') beginCharge();
  else if (G.state === 'bite') strike();
  else if (G.state === 'caught') { G.caught = null; G.state = G.evening >= 1 ? 'dayend' : 'aim'; if (G.state === 'dayend') endDay(); }
  else if (G.state === 'dayend') nextDay();
}
function releaseAction() {
  if (G.state === 'charge') releaseCast();
}
canvas.addEventListener('pointermove', (e) => { const p = toWorld(e); mouse.x = p.x; mouse.y = p.y; });
canvas.addEventListener('pointerdown', (e) => {
  const p = toWorld(e); mouse.x = p.x; mouse.y = p.y; mouse.down = true;
  initAudio();
  for (const z of [...G.clickZones].reverse()) {
    if (p.x >= z.x && p.x <= z.x + z.w && p.y >= z.y && p.y <= z.y + z.h) { z.action(); return; }
  }
  if (G.panel) { G.panel = null; return; }
  pressAction();
});
addEventListener('pointerup', () => { mouse.down = false; releaseAction(); });
addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) e.preventDefault();
  if (e.repeat) return;
  keys.add(k);
  initAudio();
  if (k === 'm') { say(toggleMute() ? 'Sound off. The lagoon hums anyway.' : 'Sound on.', 2); return; }
  if (k === 'p' || (k === 'escape' && !G.panel)) { G.paused = !G.paused; return; }
  if (k === 'escape' && G.panel) { G.panel = null; return; }
  if (k === 'l') { openPanel('log'); return; }
  if (k === 'b') { openPanel('shop'); return; }
  const bait = BAITS.find((b) => b.key === k);
  if (bait && !G.panel) { selectBait(bait.id); return; }
  if (k === ' ' || k === 'enter') pressAction();
});
addEventListener('keyup', (e) => {
  const k = e.key.toLowerCase();
  keys.delete(k);
  if (k === ' ') releaseAction();
});

// ------------------------------------------------------- screenshot scenes
// ?shot=fight|wait|catch|logshop&seed=1 freezes a rich, honest moment of
// real gameplay so screenshots are true renders of this exact code.
function setupShot() {
  G.t = 14.6;
  G.day = 2; G.coins = 186; G.caughtToday = 5; G.earnedToday = 142; G.totalCaught = 11;
  G.upgrades = { rod: 1, line: 1, lantern: 1, bucket: 1 };
  G.baitCount = { crumb: Infinity, worm: 4, corn: 6, shrimp: 5, fly: 3 };
  G.seen = new Set(['minnow', 'perch', 'mullet', 'bream', 'koi', 'pikelet', 'trout', 'ray']);
  G.log = [
    { sp: SPECIES.find((s) => s.id === 'trout'), weight: 2.41, value: 61, day: 2, perfect: true },
    { sp: SPECIES.find((s) => s.id === 'koi'), weight: 2.87, value: 38, day: 2, perfect: false },
    { sp: SPECIES.find((s) => s.id === 'perch'), weight: 0.94, value: 12, day: 2, perfect: false },
  ];
  G.questIdx = 2; G.questProgress = 0;
  spawnAmbient();
  if (SHOT === 'fight') {
    G.evening = 0.52; G.state = 'fight'; G.bait = 'fly';
    const sp = SPECIES.find((s) => s.id === 'serpent');
    G.fight = {
      sp, weight: 4.62, perfect: true, x: 848, y: 292, distance: 57,
      stamina: 58, tension: 63, strain: 0, mood: 'run', moodT: 1, runDir: 1,
      phase: 2.2, scale: sp.size * 0.92, reeling: true, surges: 3,
    };
    G.lean = -0.8;
    splash(848, WATER_Y, 26, 1.3);
    splash(790, WATER_Y, 12, 0.8);
    floatText(848, WATER_Y - 64, 'IT RUNS!', '#ffd166', 22);
    say('A Glass Serpent! Ease off the reel — lean against the run!', 9);
  } else if (SHOT === 'wait') {
    G.evening = 0.3; G.state = 'wait'; G.bait = 'corn';
    G.lure = { x: 742, y: depthToY(0.42), landed: true, depth: 0.42, bob: 2 };
    const sp = SPECIES.find((s) => s.id === 'koi');
    G.target = { sp, x: 690, y: depthToY(0.42) + 12, dir: 1, phase: 1.4, mood: 'circle', moodT: 1, scale: sp.size * 0.82 };
    G.rings.push({ x: 742, y: WATER_Y + 3, r: 22, t: 0.4 });
    floatText(742, WATER_Y - 34, 'nibble…', '#a8c8dd', 16);
    say('Something circles the Honey Corn. Patience…', 9);
  } else if (SHOT === 'catch') {
    G.evening = 0.68; G.state = 'caught'; G.bait = 'fly';
    const sp = SPECIES.find((s) => s.id === 'trout');
    G.caught = { sp, weight: 2.41, value: 61, perfect: true, t: 1 };
    G.caughtToday = 6;
    sparkle(DOCK.anglerX + 52, DOCK.deckY - 92, 26);
    splash(DOCK.endX + 26, WATER_Y, 20, 1.1);
    say('Moonfall Trout, 2.41 kg — sold for 61 coins. Miso approves.', 9);
  } else if (SHOT === 'logshop') {
    G.evening = 0.78; G.state = 'aim'; G.panel = 'both';
    say('', 0); G.messageT = 0;
  } else {
    G.evening = 0.34; G.state = 'title';
  }
  // Settle particles/floats into the frozen frame.
  for (let i = 0; i < 22; i++) update(0.016);
  G.t = 14.6;
}

// -------------------------------------------------------------------- loop
newEvening(false);
if (SHOT) setupShot();
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!SHOT && !G.paused && !G.panel) update(dt);
  else if (!SHOT && G.panel) { G.t += dt * 0.25; }
  render();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
