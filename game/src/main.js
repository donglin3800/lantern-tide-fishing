// Lantern Tide — a day of fishing from the old harbour pier.
// Cast with a charged throw, watch the bobber, strike on the bite, then work
// the fish in against its surges without snapping the line. Sell the catch,
// fill the log book, and spend the coins at the tackle shop before dusk.

import { SPECIES, BAITS, UPGRADES, speciesAtDepth, rollWeight, rarityStars, rarityWord } from './species.js';
import { HarbourAudio } from './audio.js';
import { roundRect, lerp, skyAt, drawFish, drawFisher } from './art.js';

const W = 1280, H = 720;
const SURFACE = 336;          // waterline
const FLOOR = 694;            // harbour floor
const DECK = 314;             // pier deck height
const FISHER_X = 232;
const DAY_SECONDS = 210;

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const audio = new HarbourAudio();

const params = new URLSearchParams(location.search);
const shotMode = params.get('shot') || '';
let seed = parseInt(params.get('seed') || '7', 10) || 7;
function rand() {
  seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const rr = (lo, hi) => lo + rand() * (hi - lo);
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

const G = {
  mode: 'title',            // title | aim | charge | fly | wait | bite | fight | caught | dayend
  panel: null,              // null | 'shop' | 'log'
  time: 0,
  dayT: 0.06,               // 0 dawn .. 1 dusk
  dayLeft: DAY_SECONDS,
  day: 1,
  coins: 24,
  catches: 0,
  todayCatches: 0,
  todayWeight: 0,
  todayCoins: 0,
  totalWeight: 0,
  baitIndex: 0,
  ownedBaits: [true, false, false, false],
  tiers: { rod: 0, line: 0, lantern: 0 },
  log: {},                  // species id -> { count, best }
  lastCatch: null,
  bestCatch: null,
  aimAngle: -0.62,
  power: 0,
  powerDir: 1,
  castSwing: 0,
  bobber: { x: 0, y: 0, vx: 0, vy: 0, dip: 0 },
  depth: 0.34,              // how deep the bait hangs, 0..1
  biteTimer: 0,
  nibbles: 0,
  biteWindow: 0,
  suitor: null,             // the fish sidling up to the bait
  hooked: null,             // { sp, kg, dist, tension, stamina, surge, surgeTimer, slack }
  message: '',
  messageTimer: 0,
  fish: [],
  particles: [],
  ripples: [],
  bubbles: [],
  gulls: [],
  clouds: [],
  clickZones: [],
  rodTip: { tipX: FISHER_X + 150, tipY: DECK - 210 },
  shake: 0,
};

function say(text, seconds = 2.6) {
  G.message = text;
  G.messageTimer = seconds;
  statusEl.textContent = text;
}

function depthY(depth) { return SURFACE + 26 + depth * (FLOOR - SURFACE - 60); }
function hookPos() { return { x: G.bobber.x, y: depthY(G.depth) }; }
function rareBoost() {
  return BAITS[G.baitIndex].rareBoost + G.tiers.lantern * 0.35;
}
function lineCap() { return 100 + G.tiers.line * 26; }
function reelRate() { return 62 + G.tiers.rod * 26; }

// ---------- the living harbour ----------

function spawnFish(species = null, x = null) {
  const sp = species || SPECIES[Math.floor(rand() * SPECIES.length)];
  const depth = rr(sp.depth[0], sp.depth[1]);
  const sizeT = rand();
  return {
    sp,
    x: x !== null ? x : rr(380, 1240),
    y: depthY(depth),
    homeY: depthY(depth),
    dir: rand() < 0.5 ? -1 : 1,
    speed: rr(14, 34) * (sp.rarity >= 4 ? 0.7 : 1),
    len: lerp(34, 96, Math.pow(sizeT, 1.4)) * (sp.id === 'levi' ? 1.9 : sp.id === 'sturgeon' ? 1.5 : 1),
    phase: rr(0, Math.PI * 2),
    wander: rr(0, Math.PI * 2),
    flee: 0,
  };
}

function stockHarbour() {
  G.fish = [];
  // A spread of everyday fish near the surface, rarities deeper down.
  const everyday = ['sprat', 'mackerel', 'perch', 'bream', 'sprat', 'mackerel', 'trout', 'pike'];
  for (const id of everyday) G.fish.push(spawnFish(SPECIES.find((s) => s.id === id)));
  for (let i = 0; i < 6; i++) G.fish.push(spawnFish());
  G.clouds = Array.from({ length: 7 }, () => ({ x: rr(0, W), y: rr(36, 150), s: rr(0.6, 1.5), v: rr(3, 9) }));
  G.gulls = Array.from({ length: 5 }, () => ({ x: rr(0, W), y: rr(70, 200), v: rr(18, 34) * (rand() < 0.5 ? -1 : 1), phase: rr(0, 6) }));
}

function updateHarbour(dt) {
  for (const f of G.fish) {
    f.phase += dt * (4 + f.speed * 0.12) * (f.flee > 0 ? 2.4 : 1);
    f.wander += dt * 0.5;
    if (G.suitor === f && (G.mode === 'wait' || G.mode === 'bite')) {
      const hook = hookPos();
      const tx = hook.x - f.dir * f.len * 0.55;
      const ty = hook.y + Math.sin(G.time * 2.4) * 4;
      f.x += clamp(tx - f.x, -dt * 74, dt * 74);
      f.y += clamp(ty - f.y, -dt * 52, dt * 52);
      f.dir = hook.x >= f.x ? 1 : -1;
    } else {
      const sp = f.speed * (f.flee > 0 ? 4.2 : 1);
      f.x += f.dir * sp * dt;
      f.y += Math.sin(f.wander) * 7 * dt + (f.homeY - f.y) * dt * 0.25;
      if (f.x < 360) { f.x = 360; f.dir = 1; }
      if (f.x > 1252) { f.x = 1252; f.dir = -1; }
    }
    if (f.flee > 0) f.flee -= dt;
    if (rand() < dt * 0.14) G.bubbles.push({ x: f.x + f.dir * f.len * 0.5, y: f.y - 4, r: rr(1.2, 3.2), v: rr(16, 34) });
  }
  for (const c of G.clouds) { c.x += c.v * dt; if (c.x > W + 160) c.x = -160; }
  for (const g of G.gulls) {
    g.x += g.v * dt; g.phase += dt * 7;
    if (g.x < -60) g.x = W + 60;
    if (g.x > W + 60) g.x = -60;
    if (rand() < dt * 0.004) audio.gull();
  }
  G.bubbles = G.bubbles.filter((b) => { b.y -= b.v * dt; b.x += Math.sin(G.time * 3 + b.y * 0.05) * 9 * dt; return b.y > SURFACE + 4; });
  G.ripples = G.ripples.filter((r) => { r.r += dt * 46; r.a -= dt * 0.55; return r.a > 0; });
  G.particles = G.particles.filter((p) => {
    p.vy += 620 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt;
    return p.life > 0 && p.y < SURFACE + 30;
  });
}

function splashAt(x, strength = 1) {
  G.ripples.push({ x, y: SURFACE + 3, r: 6, a: 0.75 });
  G.ripples.push({ x, y: SURFACE + 5, r: 2, a: 0.6 });
  for (let i = 0; i < 16 * strength; i++) {
    G.particles.push({
      x: x + rr(-6, 6), y: SURFACE,
      vx: rr(-70, 70) * strength, vy: rr(-230, -70) * strength,
      r: rr(1.4, 3.4), life: rr(0.35, 0.8),
    });
  }
}

// ---------- the fishing loop ----------

function startCharge() {
  if (G.mode !== 'aim' || G.panel) return;
  G.mode = 'charge';
  G.power = 0.12;
  G.powerDir = 1;
}

function releaseCast() {
  if (G.mode !== 'charge') return;
  const speed = 330 + G.power * 560;
  const tip = G.rodTip;
  G.bobber.x = tip.tipX;
  G.bobber.y = tip.tipY;
  G.bobber.vx = Math.cos(G.aimAngle) * speed;
  G.bobber.vy = Math.sin(G.aimAngle) * speed;
  G.bobber.dip = 0;
  G.mode = 'fly';
  G.castSwing = 1;
  audio.castWhoosh();
}

function landBobber() {
  G.bobber.y = SURFACE;
  G.mode = 'wait';
  splashAt(G.bobber.x, 1);
  audio.splash(0.9);
  armBite();
  say('The bait sinks… watch the bobber. W/S sets the depth.', 2.2);
}

function armBite() {
  const bait = BAITS[G.baitIndex];
  G.biteTimer = rr(2.6, 6.4) / bait.biteSpeed;
  G.nibbles = 0;
  // Choose who is coming: a species that lives at this depth.
  const sp = speciesAtDepth(G.depth, rareBoost(), rand);
  G.suitor = spawnFish(sp, clamp(G.bobber.x + rr(-320, 320), 380, 1240));
  G.fish.push(G.suitor);
}

function strike() {
  if (G.mode === 'bite') {
    const perfect = G.biteWindow > 0.62;
    const sp = G.suitor ? G.suitor.sp : speciesAtDepth(G.depth, rareBoost(), rand);
    const kg = rollWeight(sp, rand) * (perfect ? 1.18 : 1);
    if (G.suitor) { G.fish = G.fish.filter((f) => f !== G.suitor); G.suitor = null; }
    G.hooked = {
      sp, kg,
      dist: Math.max(190, G.bobber.x - 330),
      tension: 34,
      stamina: 55 + sp.fight * 55 + kg * 4,
      surge: 0,
      surgeTimer: rr(1.4, 2.6),
      slack: 0,
      phase: 0,
      perfect,
    };
    G.mode = 'fight';
    splashAt(G.bobber.x, 1.5);
    audio.bite();
    say(perfect ? `Perfect strike! A ${sp.name} is on!` : `Hooked! A ${sp.name} — hold to reel, ease off when it surges.`, 2.8);
  } else if (G.mode === 'wait') {
    // Striking at shadows scares the suitor off.
    if (G.suitor) { G.suitor.flee = 1.2; G.suitor = null; }
    audio.pluck();
    say('Too soon — you scared it off. Wait for the plunge.', 2);
    G.biteTimer = rr(2.2, 4.6) / BAITS[G.baitIndex].biteSpeed;
    const sp = speciesAtDepth(G.depth, rareBoost(), rand);
    G.suitor = spawnFish(sp, clamp(G.bobber.x + rr(-360, 360), 380, 1240));
    G.fish.push(G.suitor);
  }
}

function retrieve() {
  if (!['wait', 'bite', 'fly'].includes(G.mode)) return;
  if (G.suitor) { G.suitor.flee = 0.8; G.suitor = null; }
  G.mode = 'aim';
  say('Reeled in. Cast again when ready.', 1.6);
}

function landCatch() {
  const h = G.hooked;
  const coins = Math.max(1, Math.round(h.kg * h.sp.value * (h.perfect ? 1.15 : 1)));
  G.lastCatch = { sp: h.sp, kg: h.kg, coins, perfect: h.perfect };
  G.catches += 1;
  G.todayCatches += 1;
  G.todayWeight += h.kg;
  G.todayCoins += coins;
  G.totalWeight += h.kg;
  G.coins += coins;
  const entry = G.log[h.sp.id] || { count: 0, best: 0 };
  entry.count += 1;
  entry.best = Math.max(entry.best, h.kg);
  G.log[h.sp.id] = entry;
  if (!G.bestCatch || coins > G.bestCatch.coins) G.bestCatch = G.lastCatch;
  G.hooked = null;
  G.mode = 'caught';
  splashAt(356, 1.6);
  audio.catchJingle(h.sp.rarity);
  setTimeout(() => audio.coin(), 420);
  say(`Caught a ${h.sp.name}, ${h.kg.toFixed(2)} kg — sold for ${coins} coins.`, 3.4);
}

function loseFish(reason) {
  const h = G.hooked;
  if (h) {
    const esc = spawnFish(h.sp, clamp(330 + h.dist, 380, 1240));
    esc.flee = 1.6;
    esc.dir = 1;
    G.fish.push(esc);
  }
  G.hooked = null;
  G.mode = 'aim';
  if (reason === 'snap') { audio.snap(); say('The line snapped! A stronger line would hold that one.', 3); }
  else { audio.escape(); say('It shook the hook in the slack. Keep some tension on.', 3); }
  G.shake = 0.35;
}

function updateFishing(dt) {
  if (G.mode === 'charge') {
    G.power += G.powerDir * dt * 0.85;
    if (G.power >= 1) { G.power = 1; G.powerDir = -1; }
    if (G.power <= 0.08) { G.power = 0.08; G.powerDir = 1; }
    G.castSwing = lerp(G.castSwing, -0.85, dt * 7);
  } else if (G.mode === 'fly') {
    G.castSwing = lerp(G.castSwing, 0.25, dt * 5);
    G.bobber.vy += 860 * dt;
    G.bobber.x += G.bobber.vx * dt;
    G.bobber.y += G.bobber.vy * dt;
    if (G.bobber.x > 1256) { G.bobber.x = 1256; G.bobber.vx = 0; }
    if (G.bobber.y >= SURFACE && G.bobber.vy > 0) landBobber();
  } else if (G.mode === 'wait') {
    G.castSwing = lerp(G.castSwing, 0, dt * 4);
    G.biteTimer -= dt;
    // Nibbles telegraph the real bite: little dips as the fish mouths the bait.
    const nibbleAt = [2.1, 1.35, 0.65];
    if (G.nibbles < nibbleAt.length && G.biteTimer < nibbleAt[G.nibbles]) {
      G.nibbles += 1;
      G.bobber.dip = 7;
      audio.nibble();
      G.ripples.push({ x: G.bobber.x, y: SURFACE + 3, r: 3, a: 0.5 });
    }
    if (G.biteTimer <= 0) {
      G.mode = 'bite';
      G.biteWindow = 1.05;
      G.bobber.dip = 26;
      splashAt(G.bobber.x, 0.8);
      audio.bite();
      say('It\'s on! Strike now — click or Space!', 1.1);
    }
  } else if (G.mode === 'bite') {
    G.biteWindow -= dt;
    if (G.biteWindow <= 0) {
      if (G.suitor) { G.suitor.flee = 1.4; G.suitor = null; }
      G.mode = 'wait';
      say('It spat the bait. Patience — another will come.', 2.2);
      armBite();
    }
  } else if (G.mode === 'fight') {
    updateFight(dt);
  } else {
    G.castSwing = lerp(G.castSwing, 0, dt * 4);
  }
  G.bobber.dip = Math.max(0, G.bobber.dip - dt * 34);
}

let reelHeld = false;
let reelClickTimer = 0;

function updateFight(dt) {
  const h = G.hooked;
  if (!h) return;
  h.phase += dt * (7 + h.sp.fight * 3);
  h.surgeTimer -= dt;
  if (h.surgeTimer <= 0 && h.surge <= 0) {
    h.surge = rr(0.7, 1.25);
    h.surgeTimer = rr(1.8, 3.4) / Math.max(0.5, h.sp.fight);
    splashAt(clamp(330 + h.dist, 360, 1250), 0.9);
  }
  const surging = h.surge > 0;
  if (surging) h.surge -= dt;

  const pull = h.sp.fight * (surging ? 46 : 15) * (0.55 + h.stamina / 160);
  if (reelHeld) {
    h.dist -= reelRate() * dt * (surging ? 0.25 : 1);
    h.tension += dt * (surging ? 58 : 30) * h.sp.fight;
    reelClickTimer -= dt;
    if (reelClickTimer <= 0) { audio.reelClick(); reelClickTimer = 0.09; }
  } else {
    h.tension -= dt * 46;
  }
  h.dist += pull * dt * (reelHeld ? 0.35 : 1);
  h.tension = clamp(h.tension, 0, lineCap() + 30);

  // The sweet zone tires the fish; slack lets it work the hook loose.
  if (h.tension > 30 && h.tension < 82) h.stamina -= dt * (reelHeld ? 13 : 7);
  if (h.tension < 9) h.slack += dt; else h.slack = Math.max(0, h.slack - dt * 1.6);
  if (h.stamina <= 0) h.dist -= dt * 130; // spent fish comes in easy

  if (h.tension >= lineCap()) { loseFish('snap'); return; }
  if (h.slack > 2.6) { loseFish('slack'); return; }
  if (h.dist <= 46) { landCatch(); return; }
  h.dist = Math.min(h.dist, 920);
}

function endDay() {
  G.mode = 'dayend';
  G.panel = null;
  if (G.suitor) { G.suitor.flee = 1; G.suitor = null; }
  G.hooked = null;
  audio.dayBell();
  say(`Dusk settles. Day ${G.day}: ${G.todayCatches} fish, ${G.todayCoins} coins earned.`, 5);
}

function newDay() {
  G.day += 1;
  G.dayLeft = DAY_SECONDS;
  G.dayT = 0.04;
  G.todayCatches = 0;
  G.todayWeight = 0;
  G.todayCoins = 0;
  G.mode = 'aim';
  stockHarbour();
  say(`Day ${G.day} on the pier. The harbour is waking up.`, 3);
}

// ---------- painting the harbour ----------

function drawScene() {
  const sky = skyAt(G.dayT);
  const grad = ctx.createLinearGradient(0, 0, 0, SURFACE);
  grad.addColorStop(0, sky.top);
  grad.addColorStop(0.62, sky.mid);
  grad.addColorStop(1, sky.low);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, SURFACE + 2);

  // Sun travelling its arc, with a soft halo.
  const sunX = lerp(180, 1100, G.dayT);
  const sunY = SURFACE - 40 - Math.sin(G.dayT * Math.PI) * 210;
  const halo = ctx.createRadialGradient(sunX, sunY, 8, sunX, sunY, 150);
  halo.addColorStop(0, sky.sun);
  halo.addColorStop(1, 'rgba(255,220,160,0)');
  ctx.globalAlpha = 0.55;
  ctx.fillStyle = halo;
  ctx.fillRect(sunX - 160, sunY - 160, 320, 320);
  ctx.globalAlpha = 1;
  ctx.fillStyle = sky.sun;
  ctx.beginPath(); ctx.arc(sunX, sunY, 34, 0, Math.PI * 2); ctx.fill();

  // Clouds, lit from below by the low sun.
  for (const c of G.clouds) {
    ctx.fillStyle = 'rgba(255,248,238,0.82)';
    for (const [dx, dy, r] of [[0, 0, 34], [36, 6, 26], [-38, 8, 24], [12, -14, 24]]) {
      ctx.beginPath();
      ctx.ellipse(c.x + dx * c.s, c.y + dy * c.s, r * c.s * 1.5, r * c.s * 0.52, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(240,170,130,0.35)';
    ctx.beginPath();
    ctx.ellipse(c.x, c.y + 15 * c.s, 58 * c.s, 11 * c.s, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Far headland and the lighthouse on the point.
  ctx.fillStyle = 'rgba(58,84,104,0.75)';
  ctx.beginPath();
  ctx.moveTo(0, SURFACE);
  ctx.quadraticCurveTo(240, SURFACE - 118, 520, SURFACE - 66);
  ctx.quadraticCurveTo(760, SURFACE - 30, 980, SURFACE - 58);
  ctx.lineTo(W, SURFACE);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(38,62,82,0.9)';
  ctx.beginPath();
  ctx.moveTo(1010, SURFACE);
  ctx.quadraticCurveTo(1120, SURFACE - 74, W, SURFACE - 34);
  ctx.lineTo(W, SURFACE);
  ctx.closePath();
  ctx.fill();
  drawLighthouse(1158, SURFACE - 52);

  // Two little boats riding the swell.
  drawBoat(690 + Math.sin(G.time * 0.5) * 6, SURFACE - 8 + Math.sin(G.time * 0.9) * 3, 1, '#7a4a3a');
  drawBoat(940 + Math.cos(G.time * 0.4) * 8, SURFACE - 5 + Math.cos(G.time * 0.8) * 2.5, 0.72, '#3f5a6e');

  // Gulls.
  ctx.strokeStyle = 'rgba(250,250,246,0.92)';
  ctx.lineWidth = 2.4;
  ctx.lineCap = 'round';
  for (const g of G.gulls) {
    const flap = Math.sin(g.phase) * 6;
    ctx.beginPath();
    ctx.moveTo(g.x - 13, g.y + flap);
    ctx.quadraticCurveTo(g.x - 4, g.y - 4, g.x, g.y);
    ctx.quadraticCurveTo(g.x + 4, g.y - 4, g.x + 13, g.y + flap);
    ctx.stroke();
  }

  drawWater(sky);
}

function drawLighthouse(x, baseY) {
  ctx.save();
  ctx.translate(x, baseY);
  for (let i = 0; i < 4; i++) {
    ctx.fillStyle = i % 2 ? '#e8e2d4' : '#c04a3e';
    const wTop = 15 - i * 1.6, wBot = 17 - i * 1.6;
    ctx.beginPath();
    ctx.moveTo(-wBot, -i * 26);
    ctx.lineTo(wBot, -i * 26);
    ctx.lineTo(wTop, -(i + 1) * 26);
    ctx.lineTo(-wTop, -(i + 1) * 26);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = '#2c3540';
  ctx.fillRect(-13, -118, 26, 14);
  ctx.beginPath();
  ctx.moveTo(-16, -118); ctx.lineTo(0, -134); ctx.lineTo(16, -118); ctx.closePath(); ctx.fill();
  const lampGlow = 0.35 + G.dayT * 0.65;
  ctx.fillStyle = `rgba(255,224,150,${lampGlow})`;
  ctx.beginPath(); ctx.arc(0, -111, 6.5, 0, Math.PI * 2); ctx.fill();
  if (G.dayT > 0.55) {
    const beam = ctx.createLinearGradient(0, -111, -340, -70);
    beam.addColorStop(0, 'rgba(255,230,170,0.34)');
    beam.addColorStop(1, 'rgba(255,230,170,0)');
    ctx.fillStyle = beam;
    ctx.beginPath();
    ctx.moveTo(0, -114); ctx.lineTo(-350, -96); ctx.lineTo(-350, -46); ctx.lineTo(0, -108);
    ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}

function drawBoat(x, y, s, hull) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  ctx.fillStyle = hull;
  ctx.beginPath();
  ctx.moveTo(-44, 0); ctx.lineTo(44, 0); ctx.lineTo(30, 16); ctx.lineTo(-28, 16);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#4a3a2a';
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -52); ctx.stroke();
  ctx.fillStyle = 'rgba(250,246,234,0.95)';
  ctx.beginPath();
  ctx.moveTo(3, -50); ctx.lineTo(3, -6); ctx.lineTo(34, -6);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(240,220,190,0.9)';
  ctx.beginPath();
  ctx.moveTo(-3, -44); ctx.lineTo(-3, -6); ctx.lineTo(-26, -6);
  ctx.closePath(); ctx.fill();
  ctx.restore();
}

function drawWater(sky) {
  const grad = ctx.createLinearGradient(0, SURFACE, 0, H);
  grad.addColorStop(0, sky.waterTop);
  grad.addColorStop(1, sky.waterDeep);
  ctx.fillStyle = grad;
  ctx.fillRect(0, SURFACE, W, H - SURFACE);

  // Sun glitter path on the surface.
  const sunX = lerp(180, 1100, G.dayT);
  ctx.fillStyle = 'rgba(255,230,180,0.16)';
  for (let i = 0; i < 26; i++) {
    const y = SURFACE + 6 + i * 5.2;
    const spread = 26 + i * 7;
    const x = sunX + Math.sin(G.time * 1.7 + i * 1.9) * spread * 0.5;
    ctx.fillRect(x - spread * 0.32, y, spread * 0.64, 2);
  }

  // Light rays slanting into the depths.
  ctx.fillStyle = 'rgba(190,235,255,0.055)';
  for (let i = 0; i < 5; i++) {
    const x = 430 + i * 190 + Math.sin(G.time * 0.24 + i) * 22;
    ctx.beginPath();
    ctx.moveTo(x, SURFACE);
    ctx.lineTo(x + 64, SURFACE);
    ctx.lineTo(x + 190, FLOOR);
    ctx.lineTo(x + 60, FLOOR);
    ctx.closePath();
    ctx.fill();
  }

  // Harbour floor: sand, rocks, weed and a sunken anchor.
  ctx.fillStyle = '#8a7a58';
  ctx.beginPath();
  ctx.moveTo(0, H);
  ctx.lineTo(0, FLOOR + 8);
  for (let x = 0; x <= W; x += 80) ctx.lineTo(x, FLOOR + Math.sin(x * 0.014) * 9);
  ctx.lineTo(W, H);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(70,86,80,0.85)';
  for (const [x, r] of [[420, 30], [640, 22], [880, 36], [1120, 26], [520, 16]]) {
    ctx.beginPath();
    ctx.ellipse(x, FLOOR + 6, r, r * 0.45, 0, Math.PI, 0);
    ctx.fill();
  }
  for (let i = 0; i < 14; i++) {
    const x = 380 + i * 66 + Math.sin(i * 7.3) * 18;
    const sway = Math.sin(G.time * 1.1 + i * 1.7) * 9;
    ctx.strokeStyle = i % 3 ? 'rgba(46,120,84,0.8)' : 'rgba(70,150,96,0.8)';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x, FLOOR + 8);
    ctx.quadraticCurveTo(x + sway * 0.4, FLOOR - 34, x + sway, FLOOR - 62 - (i % 4) * 12);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(52,58,64,0.9)';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(1018, FLOOR - 44); ctx.lineTo(1018, FLOOR + 2);
  ctx.moveTo(998, FLOOR - 34); ctx.lineTo(1038, FLOOR - 34);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(1018, FLOOR - 52, 9, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(1018, FLOOR - 16, 26, 0.25, Math.PI - 0.25);
  ctx.stroke();

  // Surface wavelets.
  ctx.strokeStyle = 'rgba(235,250,255,0.5)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 22; i++) {
    const x = ((i * 173 + G.time * 26) % (W + 80)) - 40;
    const y = SURFACE + 4 + (i % 4) * 7;
    ctx.beginPath();
    ctx.arc(x, y, 13 + (i % 3) * 5, Math.PI * 1.08, Math.PI * 1.72);
    ctx.stroke();
  }
  // The bright waterline itself.
  ctx.fillStyle = 'rgba(240,252,255,0.75)';
  ctx.fillRect(0, SURFACE - 1.5, W, 3);
}

function drawPier() {
  // Posts going down into the water, cross-braced.
  ctx.fillStyle = '#5a4230';
  for (const x of [36, 150, 264, 338]) ctx.fillRect(x, DECK + 8, 17, H - DECK - 30);
  ctx.strokeStyle = 'rgba(74,54,38,0.85)';
  ctx.lineWidth = 9;
  ctx.beginPath(); ctx.moveTo(44, DECK + 120); ctx.lineTo(158, DECK + 220); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(158, DECK + 120); ctx.lineTo(272, DECK + 220); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(272, DECK + 120); ctx.lineTo(346, DECK + 210); ctx.stroke();

  // Deck planks with worn edges.
  for (let x = -6; x < 368; x += 46) {
    const shade = 0.92 + ((x / 46) % 3) * 0.05;
    ctx.fillStyle = `rgb(${Math.round(138 * shade)},${Math.round(102 * shade)},${Math.round(66 * shade)})`;
    ctx.fillRect(x, DECK, 43, 15);
    ctx.fillStyle = 'rgba(60,40,24,0.5)';
    ctx.fillRect(x, DECK + 13, 43, 2);
    ctx.fillStyle = 'rgba(255,235,200,0.28)';
    ctx.fillRect(x, DECK, 43, 2);
  }
  ctx.fillStyle = '#6e4f33';
  ctx.fillRect(0, DECK + 15, 368, 9);

  // Tackle box, bucket of the day's catch, coiled rope, hanging lantern.
  ctx.fillStyle = '#a8433a';
  roundRect(ctx, 62, DECK - 30, 58, 30, 5); ctx.fill();
  ctx.fillStyle = '#8a352e';
  roundRect(ctx, 62, DECK - 38, 58, 12, 5); ctx.fill();
  ctx.strokeStyle = '#5e241f';
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(91, DECK - 38, 13, Math.PI, 0); ctx.stroke();

  ctx.fillStyle = '#7d8894';
  ctx.beginPath();
  ctx.moveTo(140, DECK - 34); ctx.lineTo(178, DECK - 34); ctx.lineTo(172, DECK); ctx.lineTo(146, DECK);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(120,190,215,0.85)';
  ctx.beginPath(); ctx.ellipse(159, DECK - 34, 19, 4.5, 0, 0, Math.PI * 2); ctx.fill();
  if (G.todayCatches > 0) {
    const sp = G.lastCatch ? G.lastCatch.sp : SPECIES[1];
    ctx.save();
    ctx.translate(159, DECK - 40);
    ctx.rotate(-0.5 + Math.sin(G.time * 9) * 0.06);
    drawFish(ctx, sp, 52, G.time * 8);
    ctx.restore();
  }

  ctx.strokeStyle = '#c9b083';
  ctx.lineWidth = 5;
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.ellipse(316, DECK - 4 - i * 5, 24 - i * 4, 7 - i, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  if (G.tiers.lantern > 0) {
    const lx = 352, ly = DECK - 66 + Math.sin(G.time * 1.3) * 3;
    ctx.strokeStyle = '#4a3a2a';
    ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(352, DECK); ctx.lineTo(352, DECK - 92); ctx.lineTo(330, DECK - 92); ctx.stroke();
    const glow = ctx.createRadialGradient(lx - 18, ly, 4, lx - 18, ly, 120);
    glow.addColorStop(0, 'rgba(255,214,140,0.5)');
    glow.addColorStop(1, 'rgba(255,214,140,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(lx - 140, ly - 120, 240, 240);
    ctx.fillStyle = '#3a3428';
    roundRect(ctx, lx - 28, ly - 14, 20, 28, 4); ctx.fill();
    ctx.fillStyle = '#ffd98c';
    roundRect(ctx, lx - 24, ly - 9, 12, 18, 3); ctx.fill();
  }
}

function drawLineAndBobber() {
  const tip = G.rodTip;
  if (G.mode === 'aim' || G.mode === 'title' || G.mode === 'dayend' || G.mode === 'caught') {
    // Line hangs slack from the tip with the bait swinging gently.
    const sway = Math.sin(G.time * 1.8) * 7;
    const bx = tip.tipX + 26 + sway, by = tip.tipY + 92;
    ctx.strokeStyle = 'rgba(245,242,230,0.85)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(tip.tipX, tip.tipY);
    ctx.quadraticCurveTo(tip.tipX + 34, tip.tipY + 46, bx, by);
    ctx.stroke();
    drawBobber(bx, by, 0);
    drawBait(bx, by + 16);
    return;
  }
  if (G.mode === 'charge') {
    // Dotted preview of the cast arc at the current power.
    const speed = 330 + G.power * 560;
    let px = tip.tipX, py = tip.tipY;
    let vx = Math.cos(G.aimAngle) * speed, vy = Math.sin(G.aimAngle) * speed;
    ctx.fillStyle = 'rgba(255,244,214,0.85)';
    for (let i = 0; i < 46; i++) {
      const step = 0.055;
      vy += 860 * step; px += vx * step; py += vy * step;
      if (py > SURFACE) break;
      if (i % 2 === 0) { ctx.beginPath(); ctx.arc(px, py, 3, 0, Math.PI * 2); ctx.fill(); }
    }
    const sway = Math.sin(G.time * 2.4) * 5;
    ctx.strokeStyle = 'rgba(245,242,230,0.85)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(tip.tipX, tip.tipY);
    ctx.quadraticCurveTo(tip.tipX - 30, tip.tipY + 40, tip.tipX - 44 + sway, tip.tipY + 84);
    ctx.stroke();
    drawBobber(tip.tipX - 44 + sway, tip.tipY + 84, 0);
    return;
  }

  const b = G.bobber;
  const bobY = G.mode === 'fly' ? b.y : SURFACE + Math.sin(G.time * 2.6 + b.x * 0.02) * 3 + b.dip;
  // The line: rod tip to bobber with a believable sag, taut in a fight.
  const taut = G.mode === 'fight';
  ctx.strokeStyle = taut ? 'rgba(255,250,235,0.95)' : 'rgba(245,242,230,0.8)';
  ctx.lineWidth = taut ? 2 : 1.6;
  ctx.beginPath();
  ctx.moveTo(tip.tipX, tip.tipY);
  const sag = taut ? 6 : 42;
  ctx.quadraticCurveTo((tip.tipX + b.x) / 2, Math.max(tip.tipY, bobY) + sag, b.x, bobY);
  ctx.stroke();

  if (G.mode === 'wait' || G.mode === 'bite') {
    const hook = hookPos();
    ctx.strokeStyle = 'rgba(230,244,250,0.55)';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(b.x, bobY + 6);
    ctx.quadraticCurveTo(b.x + Math.sin(G.time * 1.4) * 8, (bobY + hook.y) / 2, hook.x, hook.y);
    ctx.stroke();
    drawBait(hook.x, hook.y);
    // Depth guide ticks beside the line.
    ctx.fillStyle = 'rgba(220,242,250,0.5)';
    ctx.font = '600 12px system-ui, sans-serif';
    ctx.textAlign = 'left';
    const label = G.depth < 0.3 ? 'shallows' : G.depth < 0.62 ? 'mid-water' : 'the deep';
    ctx.fillText(label, hook.x + 14, hook.y + 4);
  }
  drawBobber(b.x, bobY, b.dip);

  if (G.mode === 'bite') {
    const pulse = 1 + Math.sin(G.time * 16) * 0.14;
    ctx.save();
    ctx.translate(b.x + 26, bobY - 44);
    ctx.scale(pulse, pulse);
    ctx.fillStyle = '#e0473a';
    ctx.beginPath(); ctx.arc(0, 0, 19, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#fff4e0';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = '#fff8ec';
    ctx.font = '900 27px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('!', 0, 1);
    ctx.restore();
  }
}

function drawBobber(x, y, dip) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(clamp(dip * 0.012, 0, 0.35) + Math.sin(G.time * 2.6) * 0.06);
  ctx.fillStyle = '#e0473a';
  ctx.beginPath(); ctx.arc(0, 0, 9, Math.PI, 0); ctx.fill();
  ctx.fillStyle = '#f6f1e2';
  ctx.beginPath(); ctx.arc(0, 0, 9, 0, Math.PI); ctx.fill();
  ctx.strokeStyle = 'rgba(30,50,60,0.4)';
  ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.arc(0, 0, 9, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = '#8a6a42';
  ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.moveTo(0, -9); ctx.lineTo(0, -19); ctx.stroke();
  ctx.fillStyle = '#ffd166';
  ctx.beginPath(); ctx.arc(0, -20, 3.4, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

function drawBait(x, y) {
  const bait = BAITS[G.baitIndex];
  ctx.save();
  ctx.translate(x, y);
  // Hook.
  ctx.strokeStyle = '#d8dee4';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(0, -10); ctx.lineTo(0, 2);
  ctx.arc(4, 2, 4.5, Math.PI, Math.PI * 0.15, true);
  ctx.stroke();
  if (bait.id === 'worm') {
    ctx.strokeStyle = '#c96a7a';
    ctx.lineWidth = 4.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-2, -4);
    ctx.quadraticCurveTo(9, 2 + Math.sin(G.time * 5) * 2, 2, 10);
    ctx.stroke();
  } else if (bait.id === 'shrimp') {
    ctx.strokeStyle = '#f0926a';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(2, 3, 7, -0.6, 2.6); ctx.stroke();
    ctx.strokeStyle = '#d96f4a';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(8, -3); ctx.lineTo(15, -9); ctx.stroke();
  } else if (bait.id === 'glow') {
    const glow = ctx.createRadialGradient(2, 4, 1, 2, 4, 30);
    glow.addColorStop(0, 'rgba(140,255,220,0.85)');
    glow.addColorStop(1, 'rgba(140,255,220,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(-30, -28, 64, 64);
    ctx.fillStyle = '#9ff5d8';
    ctx.beginPath(); ctx.ellipse(2, 4, 9, 5, 0.5, 0, Math.PI * 2); ctx.fill();
  } else {
    ctx.fillStyle = '#ffd166';
    for (const [dx, dy] of [[-3, 0], [3, 2], [0, 7], [5, 8]]) {
      ctx.beginPath(); ctx.arc(dx, dy, 4, 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.restore();
}

function drawHookedFish() {
  const h = G.hooked;
  if (!h) return;
  const fx = clamp(330 + h.dist, 356, 1246);
  const fy = SURFACE + 54 + Math.sin(h.phase * 0.7) * 26 + clamp(h.dist / 9, 0, 90);
  const len = clamp(58 + h.kg * 9, 62, 190);
  ctx.save();
  ctx.translate(fx, fy);
  ctx.rotate(Math.sin(h.phase) * 0.16 - 0.08);
  ctx.scale(-1, 1); // head toward the pier, fighting away
  drawFish(ctx, h.sp, len, h.phase * 1.7);
  ctx.restore();
  // Line from bobber down to the fish's mouth.
  ctx.strokeStyle = 'rgba(240,250,252,0.75)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(G.bobber.x, SURFACE + 4);
  ctx.quadraticCurveTo((G.bobber.x + fx) / 2, fy - 30, fx - len * 0.48, fy - 4);
  ctx.stroke();
  if (rand() < 0.3) splashAt(fx + rr(-30, 30), 0.55);
}

function drawEffects() {
  for (const r of G.ripples) {
    ctx.strokeStyle = `rgba(235,250,255,${r.a.toFixed(3)})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(r.x, r.y, r.r, r.r * 0.26, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(240,252,255,0.9)';
  for (const p of G.particles) {
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.strokeStyle = 'rgba(220,245,255,0.55)';
  ctx.lineWidth = 1.2;
  for (const b of G.bubbles) {
    ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2); ctx.stroke();
  }
}

// ---------- HUD, panels and screens ----------

function pill(x, y, w, h, fill = 'rgba(16,36,52,0.72)') {
  ctx.fillStyle = fill;
  roundRect(ctx, x, y, w, h, h / 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,240,210,0.28)';
  ctx.lineWidth = 1.4;
  ctx.stroke();
}

function drawHUD() {
  G.clickZones = [];
  ctx.textBaseline = 'middle';

  // Top-left purse and tally: the catch, counted where everyone can see it.
  pill(16, 14, 392, 46);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffd166';
  ctx.beginPath(); ctx.arc(42, 37, 11, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#8a5f14';
  ctx.font = '900 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('¢', 42, 38);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#fff6e2';
  ctx.font = '800 21px system-ui, sans-serif';
  ctx.fillText(`${G.coins}`, 60, 38);
  ctx.font = '700 16px system-ui, sans-serif';
  ctx.fillStyle = '#cfe8f2';
  ctx.fillText(`🐟 ${G.catches} caught`, 138, 38);
  ctx.fillText(`${G.totalWeight.toFixed(1)} kg`, 292, 38);

  // Day arc across the top centre.
  pill(448, 14, 384, 46);
  ctx.fillStyle = '#fff6e2';
  ctx.font = '800 15px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(`Day ${G.day}`, 468, 38);
  const barX = 528, barW = 226;
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  roundRect(ctx, barX, 30, barW, 14, 7); ctx.fill();
  const dayGrad = ctx.createLinearGradient(barX, 0, barX + barW, 0);
  dayGrad.addColorStop(0, '#f2b879');
  dayGrad.addColorStop(0.5, '#ffe9a8');
  dayGrad.addColorStop(1, '#e07a4e');
  ctx.fillStyle = dayGrad;
  roundRect(ctx, barX, 30, Math.max(14, barW * G.dayT), 14, 7); ctx.fill();
  ctx.fillStyle = '#fff3c4';
  ctx.beginPath(); ctx.arc(barX + barW * G.dayT, 37, 8, 0, Math.PI * 2); ctx.fill();
  const mins = Math.max(0, Math.ceil(G.dayLeft));
  ctx.fillStyle = '#cfe8f2';
  ctx.font = '700 14px system-ui, sans-serif';
  ctx.fillText(`${Math.floor(mins / 60)}:${String(mins % 60).padStart(2, '0')}`, 766, 38);

  // Top-right: bait and the two harbour books.
  const bait = BAITS[G.baitIndex];
  pill(848, 14, 416, 46);
  ctx.fillStyle = '#fff6e2';
  ctx.font = '700 15px system-ui, sans-serif';
  ctx.fillText(`Bait: ${bait.name}`, 868, 38);
  const buttons = [['Log  L', 'log'], ['Shop  B', 'shop'], [audio.muted ? 'Sound off' : 'Sound  M', 'sound']];
  let bx = 1024;
  for (const [label, action] of buttons) {
    const bw = action === 'sound' ? 92 : 70;
    ctx.fillStyle = G.panel === action ? '#e0a83c' : 'rgba(255,246,226,0.14)';
    roundRect(ctx, bx, 22, bw, 30, 15); ctx.fill();
    ctx.fillStyle = G.panel === action ? '#2c2110' : '#fff6e2';
    ctx.font = '800 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(label, bx + bw / 2, 38);
    ctx.textAlign = 'left';
    G.clickZones.push({ x: bx, y: 22, w: bw, h: 30, action });
    bx += bw + 8;
  }

  // Bottom-left log strip: what the day has been worth so far.
  const best = G.bestCatch ? `best ${G.bestCatch.sp.name} ${G.bestCatch.kg.toFixed(1)} kg` : 'no fish yet — the harbour is waiting';
  pill(16, H - 52, 430, 38, 'rgba(16,36,52,0.62)');
  ctx.fillStyle = '#e8f2e9';
  ctx.font = '600 14.5px system-ui, sans-serif';
  ctx.fillText(`Log: today ${G.todayCatches} fish · ${G.todayWeight.toFixed(1)} kg · ${G.todayCoins} coins · ${best}`, 34, H - 32);

  // Contextual hint, bottom centre-right.
  const hints = {
    title: 'Click or press Enter to start the day',
    aim: 'Hold mouse / Space to charge the cast · ← → aim · 1–4 bait',
    charge: 'Release to throw!',
    fly: '…',
    wait: 'W / S or wheel: bait depth · R: reel in · strike only on the plunge',
    bite: 'STRIKE! Click or Space, now!',
    fight: 'Hold mouse / Space to reel · ease off during a surge (fish flashing)',
    caught: 'Enter or click to cast again',
    dayend: 'Enter for a new day — upgrades and log carry over',
  };
  ctx.textAlign = 'right';
  ctx.fillStyle = 'rgba(255,248,232,0.92)';
  ctx.font = '600 15px system-ui, sans-serif';
  ctx.shadowColor = 'rgba(8,24,36,0.8)';
  ctx.shadowBlur = 6;
  ctx.fillText(hints[G.mode] || '', W - 22, H - 32);
  ctx.shadowBlur = 0;
  ctx.textAlign = 'left';

  if (G.mode === 'charge') drawPowerMeter();
  if (G.mode === 'fight' && G.hooked) drawFightMeters();
  if (G.messageTimer > 0 && G.mode !== 'title') {
    ctx.textAlign = 'center';
    ctx.font = '800 21px system-ui, sans-serif';
    const w = ctx.measureText(G.message).width + 44;
    pill(W / 2 - w / 2, 74, w, 42, 'rgba(16,36,52,0.78)');
    ctx.fillStyle = '#fff6e2';
    ctx.fillText(G.message, W / 2, 96);
    ctx.textAlign = 'left';
  }
}

function drawPowerMeter() {
  const x = FISHER_X + 66, y = DECK - 196, w = 190, h = 18;
  ctx.fillStyle = 'rgba(16,36,52,0.78)';
  roundRect(ctx, x - 8, y - 30, w + 16, 58, 12); ctx.fill();
  ctx.fillStyle = '#fff6e2';
  ctx.font = '800 13px system-ui, sans-serif';
  ctx.fillText('CAST POWER', x, y - 14);
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  roundRect(ctx, x, y, w, h, 9); ctx.fill();
  const grad = ctx.createLinearGradient(x, 0, x + w, 0);
  grad.addColorStop(0, '#7fc97f');
  grad.addColorStop(0.65, '#ffd166');
  grad.addColorStop(1, '#e0473a');
  ctx.fillStyle = grad;
  roundRect(ctx, x, y, Math.max(16, w * G.power), h, 9); ctx.fill();
}

function drawFightMeters() {
  const h = G.hooked;
  const x = W / 2 - 240, y = 176, w = 480;
  ctx.fillStyle = 'rgba(16,36,52,0.82)';
  roundRect(ctx, x - 16, y - 40, w + 32, 130, 16); ctx.fill();
  ctx.strokeStyle = 'rgba(255,240,210,0.3)';
  ctx.stroke();
  ctx.fillStyle = '#fff6e2';
  ctx.font = '800 17px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(`${h.sp.name} · ${h.kg.toFixed(2)} kg ${rarityStars(h.sp.rarity)}`, x, y - 18);
  ctx.textAlign = 'right';
  ctx.fillStyle = h.surge > 0 ? '#ff9a7a' : '#cfe8f2';
  ctx.font = '800 15px system-ui, sans-serif';
  ctx.fillText(h.surge > 0 ? 'IT SURGES — EASE OFF!' : reelHeld ? 'Reeling…' : 'Hold to reel', x + w, y - 18);
  ctx.textAlign = 'left';

  // Tension bar with the sweet zone marked and the snap point at the end.
  const cap = lineCap();
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  roundRect(ctx, x, y, w, 20, 10); ctx.fill();
  ctx.fillStyle = 'rgba(127,201,127,0.5)';
  ctx.fillRect(x + w * (30 / cap), y, w * (52 / cap), 20);
  const tFrac = clamp(h.tension / cap, 0, 1);
  ctx.fillStyle = h.tension > cap * 0.82 ? '#e0473a' : h.tension > 82 ? '#ffb04e' : '#ffd166';
  roundRect(ctx, x, y, Math.max(18, w * tFrac), 20, 10); ctx.fill();
  ctx.fillStyle = '#e8f2e9';
  ctx.font = '700 12.5px system-ui, sans-serif';
  ctx.fillText('LINE TENSION', x + 4, y + 36);
  ctx.textAlign = 'right';
  ctx.fillText(h.slack > 0.7 ? '⚠ too slack — it will shake free' : 'green = tiring it out', x + w, y + 36);
  ctx.textAlign = 'left';

  // Distance-to-pier bar.
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  roundRect(ctx, x, y + 46, w, 13, 7); ctx.fill();
  ctx.fillStyle = '#6fc3df';
  roundRect(ctx, x, y + 46, Math.max(12, w * clamp(1 - h.dist / 920, 0, 1)), 13, 7); ctx.fill();
  ctx.fillStyle = '#e8f2e9';
  ctx.font = '700 12.5px system-ui, sans-serif';
  ctx.fillText(`TO THE PIER · stamina ${Math.max(0, Math.round(h.stamina))}`, x + 4, y + 72);
}

function panelBox(w, h, title, subtitle) {
  const x = W / 2 - w / 2, y = H / 2 - h / 2;
  ctx.fillStyle = 'rgba(10,26,40,0.55)';
  ctx.fillRect(0, 0, W, H);
  const grad = ctx.createLinearGradient(0, y, 0, y + h);
  grad.addColorStop(0, '#fdf6e3');
  grad.addColorStop(1, '#f3e3bc');
  ctx.fillStyle = grad;
  roundRect(ctx, x, y, w, h, 22); ctx.fill();
  ctx.strokeStyle = '#a87c3f';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.fillStyle = '#43331c';
  ctx.font = '900 34px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText(title, W / 2, y + 46);
  ctx.font = '600 15.5px system-ui, sans-serif';
  ctx.fillStyle = '#7a6238';
  ctx.fillText(subtitle, W / 2, y + 76);
  ctx.textAlign = 'left';
  return { x, y };
}

function drawShop() {
  const { x, y } = panelBox(860, 556, 'The Tackle Shop', `Coins in purse: ${G.coins} · click a row or press its number · B / Esc to close`);
  let rowY = y + 104;
  ctx.font = '900 16px system-ui, sans-serif';
  ctx.fillStyle = '#8a5f14';
  ctx.fillText('BAIT  (keys 1–4)', x + 44, rowY);
  rowY += 14;
  BAITS.forEach((bait, i) => {
    const owned = G.ownedBaits[i];
    const active = G.baitIndex === i;
    ctx.fillStyle = active ? '#ffe1a0' : 'rgba(255,255,255,0.55)';
    roundRect(ctx, x + 36, rowY, 788, 46, 12); ctx.fill();
    ctx.strokeStyle = active ? '#d99a2e' : 'rgba(168,124,63,0.4)';
    ctx.lineWidth = active ? 2.6 : 1.4;
    ctx.stroke();
    ctx.fillStyle = '#43331c';
    ctx.font = '800 18px system-ui, sans-serif';
    ctx.fillText(`${i + 1}. ${bait.name}`, x + 56, rowY + 24);
    ctx.font = '600 14px system-ui, sans-serif';
    ctx.fillStyle = '#7a6238';
    ctx.fillText(bait.note, x + 252, rowY + 24);
    ctx.textAlign = 'right';
    ctx.font = '900 16px system-ui, sans-serif';
    ctx.fillStyle = active ? '#a86a10' : owned ? '#4a7a3a' : G.coins >= bait.price ? '#43331c' : '#b04a3a';
    ctx.fillText(active ? 'ON THE HOOK' : owned ? 'owned — use it' : `${bait.price} coins`, x + 800, rowY + 24);
    ctx.textAlign = 'left';
    G.clickZones.push({ x: x + 36, y: rowY, w: 788, h: 46, action: `bait:${i}` });
    rowY += 56;
  });

  rowY += 8;
  ctx.font = '900 16px system-ui, sans-serif';
  ctx.fillStyle = '#8a5f14';
  ctx.fillText('GEAR  (keys 5–7)', x + 44, rowY);
  rowY += 14;
  UPGRADES.forEach((up, i) => {
    const tier = G.tiers[up.id];
    const maxed = tier >= up.tiers.length - 1;
    const price = maxed ? null : up.prices[tier + 1];
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    roundRect(ctx, x + 36, rowY, 788, 46, 12); ctx.fill();
    ctx.strokeStyle = 'rgba(168,124,63,0.4)';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.fillStyle = '#43331c';
    ctx.font = '800 18px system-ui, sans-serif';
    ctx.fillText(`${i + 5}. ${up.name}: ${up.tiers[tier]}`, x + 56, rowY + 24);
    ctx.font = '600 14px system-ui, sans-serif';
    ctx.fillStyle = '#7a6238';
    ctx.fillText(maxed ? up.note : `→ ${up.tiers[tier + 1]} · ${up.note}`, x + 392, rowY + 24);
    ctx.textAlign = 'right';
    ctx.font = '900 16px system-ui, sans-serif';
    ctx.fillStyle = maxed ? '#4a7a3a' : G.coins >= price ? '#43331c' : '#b04a3a';
    ctx.fillText(maxed ? 'FINEST MADE' : `${price} coins`, x + 800, rowY + 24);
    ctx.textAlign = 'left';
    // Tier pips.
    for (let p = 0; p < up.tiers.length; p++) {
      ctx.fillStyle = p <= tier ? '#d99a2e' : 'rgba(122,98,56,0.3)';
      ctx.beginPath(); ctx.arc(x + 640 + p * 18, rowY + 36, 5, 0, Math.PI * 2); ctx.fill();
    }
    G.clickZones.push({ x: x + 36, y: rowY, w: 788, h: 46, action: `upgrade:${up.id}` });
    rowY += 56;
  });
}

function drawLog() {
  const found = SPECIES.filter((s) => G.log[s.id]).length;
  const { x, y } = panelBox(920, 556, 'The Harbour Log', `${found} of ${SPECIES.length} species landed · ${G.catches} fish all told · ${G.totalWeight.toFixed(1)} kg · L / Esc to close`);
  const cols = 3, cellW = 282, cellH = 98;
  SPECIES.forEach((sp, i) => {
    const cx = x + 36 + (i % cols) * (cellW + 10);
    const cy = y + 104 + Math.floor(i / cols) * (cellH + 10);
    const entry = G.log[sp.id];
    ctx.fillStyle = entry ? 'rgba(255,255,255,0.68)' : 'rgba(190,175,145,0.4)';
    roundRect(ctx, cx, cy, cellW, cellH, 14); ctx.fill();
    ctx.strokeStyle = 'rgba(168,124,63,0.45)';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.save();
    ctx.translate(cx + 74, cy + 42);
    if (!entry) ctx.globalAlpha = 0.28;
    drawFish(ctx, entry ? sp : { ...sp, body: '#6e6250', belly: '#8a7c66', fin: '#554a3c', pattern: 'plain' }, 112, G.time * 3 + i);
    ctx.restore();
    ctx.fillStyle = '#43331c';
    ctx.font = '800 15.5px system-ui, sans-serif';
    ctx.fillText(entry ? sp.name : '???', cx + 138, cy + 26);
    ctx.font = '700 13px system-ui, sans-serif';
    ctx.fillStyle = '#a86a10';
    ctx.fillText(rarityStars(sp.rarity), cx + 138, cy + 47);
    ctx.font = '600 13px system-ui, sans-serif';
    ctx.fillStyle = '#7a6238';
    if (entry) ctx.fillText(`${entry.count} caught · best ${entry.best.toFixed(2)} kg`, cx + 138, cy + 68);
    else ctx.fillText(`${rarityWord(sp.rarity)} · ${sp.depth[0] < 0.3 ? 'shallows' : sp.depth[0] < 0.6 ? 'mid-water' : 'the deep'}`, cx + 138, cy + 68);
  });
}

function drawCaughtCard() {
  const c = G.lastCatch;
  if (!c) return;
  const w = 560, h = 340, x = W / 2 - w / 2, y = 168;
  ctx.fillStyle = 'rgba(10,26,40,0.42)';
  ctx.fillRect(0, 0, W, H);
  const grad = ctx.createLinearGradient(0, y, 0, y + h);
  grad.addColorStop(0, '#fdf6e3');
  grad.addColorStop(1, '#f0dcb2');
  ctx.fillStyle = grad;
  roundRect(ctx, x, y, w, h, 24); ctx.fill();
  ctx.strokeStyle = c.sp.rarity >= 4 ? '#d99a2e' : '#a87c3f';
  ctx.lineWidth = c.sp.rarity >= 4 ? 5 : 3;
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#8a5f14';
  ctx.font = '900 16px system-ui, sans-serif';
  ctx.fillText(c.perfect ? '✦ PERFECT STRIKE ✦' : 'CAUGHT!', W / 2, y + 38);
  ctx.fillStyle = '#43331c';
  ctx.font = '900 38px Georgia, serif';
  ctx.fillText(c.sp.name, W / 2, y + 80);
  ctx.save();
  ctx.translate(W / 2, y + 150);
  drawFish(ctx, c.sp, clamp(150 + c.kg * 12, 160, 320), G.time * 6);
  ctx.restore();
  ctx.font = '800 21px system-ui, sans-serif';
  ctx.fillStyle = '#43331c';
  ctx.fillText(`${c.kg.toFixed(2)} kg · ${rarityStars(c.sp.rarity)} ${rarityWord(c.sp.rarity)} · sold for ${c.coins} coins`, W / 2, y + 226);
  ctx.font = 'italic 600 16px Georgia, serif';
  ctx.fillStyle = '#7a6238';
  ctx.fillText(`“${c.sp.blurb}”`, W / 2, y + 258);
  ctx.font = '700 15px system-ui, sans-serif';
  ctx.fillText(`Catch #${G.catches} in the log · Enter or click to cast again`, W / 2, y + 302);
  ctx.textAlign = 'left';
}

function drawTitle() {
  ctx.fillStyle = 'rgba(12,30,48,0.34)';
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.shadowColor = 'rgba(8,24,36,0.75)';
  ctx.shadowBlur = 14;
  ctx.fillStyle = '#fff3d6';
  ctx.font = '900 96px Georgia, serif';
  ctx.fillText('Lantern Tide', W / 2, 168);
  ctx.font = 'italic 600 26px Georgia, serif';
  ctx.fillStyle = '#ffe1a8';
  ctx.fillText('a day of fishing from the old harbour pier', W / 2, 214);
  ctx.shadowBlur = 0;

  const lines = [
    'Hold mouse / Space to charge, release to cast. Aim with the mouse or ← →.',
    'Set the bait depth with W / S — sprats up top, monsters in the deep.',
    'Strike the instant the bobber plunges, then reel against the surges',
    'without snapping the line or letting it go slack.',
    'Sell every catch, fill the log (L), and spend coins at the shop (B)',
    'before dusk ends the day. Twelve species are out there.',
  ];
  ctx.font = '600 19px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255,248,232,0.96)';
  lines.forEach((line, i) => ctx.fillText(line, W / 2, 282 + i * 31));

  const pulse = 0.75 + Math.sin(G.time * 3.2) * 0.25;
  ctx.globalAlpha = pulse;
  ctx.font = '900 27px system-ui, sans-serif';
  ctx.fillStyle = '#ffd166';
  ctx.fillText('Click or press Enter to start Day 1', W / 2, 512);
  ctx.globalAlpha = 1;
  ctx.textAlign = 'left';
}

function drawDayEnd() {
  const found = SPECIES.filter((s) => G.log[s.id]).length;
  const { x, y } = panelBox(640, 470, `Day ${G.day} — Dusk`, 'The lanterns come on along the pier. What the day was worth:');
  const rows = [
    ['Fish landed today', `${G.todayCatches}`],
    ['Weight today', `${G.todayWeight.toFixed(2)} kg`],
    ['Coins earned today', `${G.todayCoins}`],
    ['Coins in purse', `${G.coins}`],
    ['All-time catches', `${G.catches} fish · ${G.totalWeight.toFixed(1)} kg`],
    ['Species in the log', `${found} of ${SPECIES.length}`],
    ['Best fish ever', G.bestCatch ? `${G.bestCatch.sp.name}, ${G.bestCatch.kg.toFixed(2)} kg (${G.bestCatch.coins} coins)` : '—'],
  ];
  let ry = y + 132;
  for (const [label, value] of rows) {
    ctx.fillStyle = '#7a6238';
    ctx.font = '600 17px system-ui, sans-serif';
    ctx.fillText(label, x + 64, ry);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#43331c';
    ctx.font = '800 18px system-ui, sans-serif';
    ctx.fillText(value, x + 576, ry);
    ctx.textAlign = 'left';
    ctx.strokeStyle = 'rgba(168,124,63,0.3)';
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(x + 64, ry + 15); ctx.lineTo(x + 576, ry + 15); ctx.stroke();
    ry += 42;
  }
  ctx.textAlign = 'center';
  ctx.fillStyle = '#8a5f14';
  ctx.font = '900 20px system-ui, sans-serif';
  ctx.fillText('Enter or click for a new day', W / 2, ry + 16);
  ctx.textAlign = 'left';
}

// ---------- input ----------

function canvasPos(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (event.clientX - rect.left) * (W / rect.width),
    y: (event.clientY - rect.top) * (H / rect.height),
  };
}

function buyBait(i) {
  const bait = BAITS[i];
  if (!bait) return;
  if (G.ownedBaits[i]) {
    G.baitIndex = i;
    audio.pluck();
    say(`${bait.name} on the hook.`, 1.8);
  } else if (G.coins >= bait.price) {
    G.coins -= bait.price;
    G.ownedBaits[i] = true;
    G.baitIndex = i;
    audio.coin();
    say(`Bought ${bait.name} — and it's already on the hook.`, 2.4);
  } else {
    say(`Not enough coins for ${bait.name} (${bait.price}). Sell more fish!`, 2.4);
  }
}

function buyUpgrade(id) {
  const up = UPGRADES.find((u) => u.id === id);
  const tier = G.tiers[id];
  if (tier >= up.tiers.length - 1) { say(`The ${up.tiers[tier]} is the finest made.`, 2); return; }
  const price = up.prices[tier + 1];
  if (G.coins >= price) {
    G.coins -= price;
    G.tiers[id] += 1;
    audio.coin();
    say(`${up.tiers[G.tiers[id]]} fitted. ${up.note}`, 2.8);
  } else {
    say(`Not enough coins — the ${up.tiers[tier + 1]} costs ${price}.`, 2.4);
  }
}

function pressAction() {
  audio.wake();
  if (G.panel) return;
  if (G.mode === 'title') { G.mode = 'aim'; say('Dawn on the pier. Hold to charge your first cast.', 3); return; }
  if (G.mode === 'dayend') { newDay(); return; }
  if (G.mode === 'caught') { G.mode = 'aim'; return; }
  if (G.mode === 'aim') startCharge();
  else if (G.mode === 'wait' || G.mode === 'bite') strike();
  else if (G.mode === 'fight') reelHeld = true;
}

function releaseAction() {
  if (G.mode === 'charge') releaseCast();
  reelHeld = false;
}

canvas.addEventListener('pointerdown', (event) => {
  const pos = canvasPos(event);
  audio.wake();
  for (const zone of G.clickZones) {
    if (pos.x >= zone.x && pos.x <= zone.x + zone.w && pos.y >= zone.y && pos.y <= zone.y + zone.h) {
      if (zone.action === 'log') G.panel = G.panel === 'log' ? null : 'log';
      else if (zone.action === 'shop') G.panel = G.panel === 'shop' ? null : 'shop';
      else if (zone.action === 'sound') say(audio.toggleMute() ? 'Sound off.' : 'Sound on.', 1.4);
      else if (zone.action.startsWith('bait:')) buyBait(parseInt(zone.action.slice(5), 10));
      else if (zone.action.startsWith('upgrade:')) buyUpgrade(zone.action.slice(8));
      return;
    }
  }
  if (event.button === 2) { retrieve(); return; }
  pressAction();
});
canvas.addEventListener('pointerup', releaseAction);
canvas.addEventListener('pointerleave', releaseAction);
canvas.addEventListener('contextmenu', (event) => event.preventDefault());
canvas.addEventListener('pointermove', (event) => {
  const pos = canvasPos(event);
  const tip = G.rodTip;
  const angle = Math.atan2(pos.y - (DECK - 120), pos.x - FISHER_X);
  G.aimAngle = clamp(angle, -1.25, -0.18);
  void tip;
});
canvas.addEventListener('wheel', (event) => {
  if (G.mode === 'wait' || G.mode === 'aim') {
    G.depth = clamp(G.depth + Math.sign(event.deltaY) * 0.07, 0.04, 0.96);
  }
  event.preventDefault();
}, { passive: false });

const keysDown = new Set();
window.addEventListener('keydown', (event) => {
  const key = event.key.toLowerCase();
  if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(key)) event.preventDefault();
  if (event.repeat) return;
  keysDown.add(key);
  audio.wake();

  if (key === 'm') { say(audio.toggleMute() ? 'Sound off.' : 'Sound on.', 1.4); return; }
  if (key === 'l') { G.panel = G.panel === 'log' ? null : 'log'; return; }
  if (key === 'b') { G.panel = G.panel === 'shop' ? null : 'shop'; return; }
  if (key === 'escape') {
    if (G.panel) G.panel = null;
    else retrieve();
    return;
  }
  if (G.panel === 'shop') {
    if (['1', '2', '3', '4'].includes(key)) buyBait(parseInt(key, 10) - 1);
    if (['5', '6', '7'].includes(key)) buyUpgrade(UPGRADES[parseInt(key, 10) - 5].id);
    return;
  }
  if (G.panel) return;

  if (key === 'enter') { pressAction(); releaseAction(); return; }
  if (key === ' ') { pressAction(); return; }
  if (key === 'r') { retrieve(); return; }
  if (['1', '2', '3', '4'].includes(key)) {
    const i = parseInt(key, 10) - 1;
    if (G.ownedBaits[i]) { G.baitIndex = i; say(`${BAITS[i].name} on the hook.`, 1.6); }
    else say(`You don't own ${BAITS[i].name} yet — the shop (B) sells it for ${BAITS[i].price}.`, 2.4);
  }
});
window.addEventListener('keyup', (event) => {
  const key = event.key.toLowerCase();
  keysDown.delete(key);
  if (key === ' ') releaseAction();
});

function pollKeys(dt) {
  if (keysDown.has('arrowleft') || keysDown.has('a')) G.aimAngle = clamp(G.aimAngle - dt * 0.9, -1.25, -0.18);
  if (keysDown.has('arrowright') || keysDown.has('d')) G.aimAngle = clamp(G.aimAngle + dt * 0.9, -1.25, -0.18);
  if (keysDown.has('w') || keysDown.has('arrowup')) G.depth = clamp(G.depth - dt * 0.45, 0.04, 0.96);
  if (keysDown.has('s') || keysDown.has('arrowdown')) G.depth = clamp(G.depth + dt * 0.45, 0.04, 0.96);
  if (keysDown.has(' ') && G.mode === 'fight') reelHeld = true;
}

// ---------- screenshot staging ----------
// ?shot=cover|bite|catch|shop poses a real moment of play for the entry
// screenshots: same code paths, same drawing, just a seeded harbour and a
// hand-placed situation so each frame shows a different part of the game.

function stageShot(name) {
  G.coins = 137;
  G.catches = 7;
  G.todayCatches = 7;
  G.todayWeight = 9.4;
  G.todayCoins = 164;
  G.totalWeight = 9.4;
  G.ownedBaits = [true, true, true, false];
  G.tiers = { rod: 1, line: 1, lantern: 1 };
  const landed = [['sprat', 3, 0.31], ['mackerel', 2, 0.94], ['perch', 1, 1.42], ['koi', 1, 2.38]];
  for (const [id, count, best] of landed) G.log[id] = { count, best };
  const koi = SPECIES.find((s) => s.id === 'koi');
  G.bestCatch = { sp: koi, kg: 2.38, coins: 226, perfect: true };
  G.lastCatch = G.bestCatch;

  if (name === 'cover') {
    // Mid-fight with a moonfish, line taut, tension in the green.
    G.mode = 'fight';
    G.dayT = 0.68;
    G.dayLeft = 74;
    G.baitIndex = 2;
    G.bobber.x = 858;
    const moon = SPECIES.find((s) => s.id === 'moonfish');
    G.hooked = { sp: moon, kg: 3.84, dist: 528, tension: 56, stamina: 61, surge: 0, surgeTimer: 9, slack: 0, phase: 2.2, perfect: true };
    say('Hooked! A Moonfish — hold to reel, ease off when it surges.', 30);
  } else if (name === 'bite') {
    G.mode = 'bite';
    G.dayT = 0.3;
    G.dayLeft = 142;
    G.baitIndex = 1;
    G.depth = 0.42;
    G.bobber.x = 806;
    G.bobber.dip = 24;
    G.biteWindow = 0.9;
    const trout = SPECIES.find((s) => s.id === 'trout');
    G.suitor = spawnFish(trout, 742);
    G.suitor.len = 118;
    G.fish.push(G.suitor);
    say('It\'s on! Strike now — click or Space!', 30);
  } else if (name === 'catch') {
    G.mode = 'caught';
    G.dayT = 0.52;
    G.dayLeft = 96;
    say('Caught an Ember Koi, 2.38 kg — sold for 226 coins.', 30);
  } else if (name === 'shop') {
    G.mode = 'aim';
    G.panel = 'shop';
    G.dayT = 0.82;
    G.dayLeft = 41;
  } else if (name === 'log') {
    G.mode = 'aim';
    G.panel = 'log';
    G.dayT = 0.45;
    G.dayLeft = 110;
  }
}

// ---------- main loop ----------

function fitCanvas() {
  const scale = Math.min(window.innerWidth / W, window.innerHeight / H);
  canvas.width = Math.round(W * scale * (window.devicePixelRatio || 1));
  canvas.height = Math.round(H * scale * (window.devicePixelRatio || 1));
  canvas.style.width = `${Math.round(W * scale)}px`;
  canvas.style.height = `${Math.round(H * scale)}px`;
}
window.addEventListener('resize', fitCanvas);
fitCanvas();

stockHarbour();
if (shotMode) stageShot(shotMode);

let lastStamp = performance.now();
function frame(now) {
  const dt = clamp((now - lastStamp) / 1000, 0, 0.05);
  lastStamp = now;
  G.time += dt;
  if (G.messageTimer > 0) G.messageTimer -= dt;
  if (G.shake > 0) G.shake -= dt;

  const playing = !G.panel && !['title', 'caught', 'dayend'].includes(G.mode);
  if (playing && !shotMode) {
    G.dayLeft -= dt;
    G.dayT = clamp(1 - G.dayLeft / DAY_SECONDS, 0, 1);
    if (G.dayLeft <= 0) endDay();
  }
  if (!G.panel) {
    pollKeys(dt);
    updateFishing(dt);
  }
  updateHarbour(dt);

  ctx.setTransform(canvas.width / W, 0, 0, canvas.height / H, 0, 0);
  if (G.shake > 0) ctx.translate(rr(-4, 4) * G.shake * 2, rr(-3, 3) * G.shake * 2);

  drawScene();

  // Ambient fish under the surface, dimmer with depth.
  for (const f of G.fish) {
    const depthFrac = clamp((f.y - SURFACE) / (FLOOR - SURFACE), 0, 1);
    ctx.save();
    ctx.translate(f.x, f.y);
    if (f.dir < 0) ctx.scale(-1, 1);
    drawFish(ctx, f.sp, f.len, f.phase, 0.96 - depthFrac * 0.34);
    ctx.restore();
  }

  drawPier();
  const bend = G.mode === 'fight' && G.hooked ? clamp(G.hooked.tension / lineCap(), 0, 1) : G.mode === 'bite' ? 0.3 : 0.06;
  G.rodTip = drawFisher(ctx, FISHER_X, DECK, bend, G.castSwing, G.time);
  drawLineAndBobber();
  if (G.mode === 'fight') drawHookedFish();
  drawEffects();

  drawHUD();
  if (G.mode === 'title') drawTitle();
  if (G.mode === 'caught') drawCaughtCard();
  if (G.mode === 'dayend') drawDayEnd();
  if (G.panel === 'shop') drawShop();
  if (G.panel === 'log') drawLog();

  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
