// Hand-drawn canvas art for Lantern Tide: every fish, the fisher, the pier
// and the harbour backdrop are vector shapes painted here, so the game ships
// no image files at all and stays crisp at any window size.

export function roundRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

export function lerp(a, b, t) { return a + (b - a) * t; }

export function mixColor(c1, c2, t) {
  const p = (c) => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
  const a = p(c1), b = p(c2);
  const m = a.map((v, i) => Math.round(lerp(v, b[i], t)));
  return `rgb(${m[0]},${m[1]},${m[2]})`;
}

// Sky palettes across the fishing day: first light, bright noon, amber dusk.
export const SKY_STOPS = [
  { at: 0.0, top: '#2e4a7a', mid: '#c97e63', low: '#f2b879', sun: '#ffd9a0', waterTop: '#2c6e8a', waterDeep: '#123c56' },
  { at: 0.35, top: '#5fa8cf', mid: '#a8d4e6', low: '#eaf3e8', sun: '#fff3c4', waterTop: '#3d93ad', waterDeep: '#17506e' },
  { at: 0.72, top: '#4a86b8', mid: '#d9a06b', low: '#f6c177', sun: '#ffce8a', waterTop: '#33748f', waterDeep: '#143e5c' },
  { at: 1.0, top: '#26355e', mid: '#8a5a72', low: '#e08a5a', sun: '#ff9e66', waterTop: '#27566e', waterDeep: '#0e2c44' },
];

export function skyAt(dayT) {
  let a = SKY_STOPS[0], b = SKY_STOPS[SKY_STOPS.length - 1];
  for (let i = 0; i < SKY_STOPS.length - 1; i++) {
    if (dayT >= SKY_STOPS[i].at && dayT <= SKY_STOPS[i + 1].at) { a = SKY_STOPS[i]; b = SKY_STOPS[i + 1]; break; }
  }
  const t = (dayT - a.at) / Math.max(0.0001, b.at - a.at);
  const out = {};
  for (const k of ['top', 'mid', 'low', 'sun', 'waterTop', 'waterDeep']) out[k] = mixColor(a[k], b[k], t);
  return out;
}

// One fish, drawn facing right in a box roughly `len` long, centred on 0,0.
// The tail beats with `swim` (radians of phase); pattern comes from species.
export function drawFish(ctx, sp, len, swim, alpha = 1) {
  const h = len * (sp.pattern === 'disc' ? 0.64 : sp.pattern === 'ribbon' ? 0.2 : 0.36);
  const wag = Math.sin(swim) * len * 0.09;
  ctx.save();
  ctx.globalAlpha = alpha;

  // Tail fin, swept by the swim phase.
  ctx.fillStyle = sp.fin;
  ctx.beginPath();
  ctx.moveTo(-len * 0.38, 0);
  ctx.quadraticCurveTo(-len * 0.56, -h * 0.62 + wag, -len * 0.62, -h * 0.78 + wag);
  ctx.quadraticCurveTo(-len * 0.52, wag * 0.6, -len * 0.62, h * 0.78 + wag);
  ctx.quadraticCurveTo(-len * 0.56, h * 0.62 + wag, -len * 0.38, 0);
  ctx.fill();

  // Body: a teardrop with the belly painted as a second, lower sweep.
  const bodyPath = () => {
    ctx.beginPath();
    ctx.moveTo(len * 0.5, 0);
    ctx.quadraticCurveTo(len * 0.28, -h * 0.62, -len * 0.12, -h * 0.52);
    ctx.quadraticCurveTo(-len * 0.42, -h * 0.3, -len * 0.44, wag * 0.35);
    ctx.quadraticCurveTo(-len * 0.42, h * 0.34, -len * 0.1, h * 0.54);
    ctx.quadraticCurveTo(len * 0.3, h * 0.6, len * 0.5, 0);
    ctx.closePath();
  };
  bodyPath();
  ctx.fillStyle = sp.body;
  ctx.fill();
  ctx.save();
  bodyPath();
  ctx.clip();
  ctx.fillStyle = sp.belly;
  ctx.beginPath();
  ctx.ellipse(len * 0.08, h * 0.62, len * 0.52, h * 0.55, 0, 0, Math.PI * 2);
  ctx.fill();
  drawPattern(ctx, sp, len, h);
  // A soft sheen along the back so the fish reads as wet, not flat.
  const sheen = ctx.createLinearGradient(0, -h * 0.6, 0, h * 0.2);
  sheen.addColorStop(0, 'rgba(255,255,255,0.34)');
  sheen.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = sheen;
  ctx.fillRect(-len * 0.65, -h * 0.65, len * 1.3, h * 0.9);
  ctx.restore();

  // Dorsal and pectoral fins.
  ctx.fillStyle = sp.fin;
  ctx.beginPath();
  ctx.moveTo(-len * 0.18, -h * 0.46);
  ctx.quadraticCurveTo(len * 0.02, -h * 0.95, len * 0.2, -h * 0.5);
  ctx.quadraticCurveTo(0, -h * 0.34, -len * 0.18, -h * 0.46);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(len * 0.16, h * 0.18);
  ctx.quadraticCurveTo(len * 0.02, h * 0.62, -len * 0.12, h * 0.6);
  ctx.quadraticCurveTo(len * 0.02, h * 0.3, len * 0.16, h * 0.18);
  ctx.fill();

  // Gill curve, eye, mouth.
  ctx.strokeStyle = 'rgba(20,40,50,0.35)';
  ctx.lineWidth = Math.max(1, len * 0.014);
  ctx.beginPath();
  ctx.arc(len * 0.26, 0, h * 0.42, -1.1, 1.1);
  ctx.stroke();
  ctx.fillStyle = '#10222e';
  ctx.beginPath();
  ctx.arc(len * 0.37, -h * 0.14, Math.max(1.6, len * 0.035), 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.beginPath();
  ctx.arc(len * 0.385, -h * 0.2, Math.max(0.7, len * 0.013), 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(20,40,50,0.55)';
  ctx.beginPath();
  ctx.arc(len * 0.47, h * 0.08, len * 0.045, 0.4, 2.4);
  ctx.stroke();

  if (sp.pattern === 'whiskers') {
    ctx.strokeStyle = sp.belly;
    ctx.lineWidth = Math.max(1, len * 0.012);
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(len * 0.46, h * 0.12 * s);
      ctx.quadraticCurveTo(len * 0.66, h * 0.3 * s, len * 0.78, h * 0.18 * s + wag * 0.4);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawPattern(ctx, sp, len, h) {
  ctx.save();
  if (sp.pattern === 'bars') {
    ctx.fillStyle = 'rgba(18,42,54,0.4)';
    for (let i = 0; i < 5; i++) {
      const x = len * (0.22 - i * 0.15);
      ctx.beginPath();
      ctx.ellipse(x, -h * 0.08, len * 0.035, h * 0.52, 0.18, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (sp.pattern === 'spots') {
    ctx.fillStyle = 'rgba(24,44,34,0.45)';
    const spots = [[0.3, -0.2], [0.12, -0.32], [-0.05, -0.18], [-0.22, -0.3], [0.2, 0.02], [0.0, 0.05], [-0.3, -0.05], [0.38, -0.05]];
    for (const [fx, fy] of spots) {
      ctx.beginPath();
      ctx.arc(len * fx, h * fy, len * 0.032, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (sp.pattern === 'scales') {
    ctx.strokeStyle = 'rgba(90,50,20,0.35)';
    ctx.lineWidth = Math.max(1, len * 0.01);
    for (let row = 0; row < 3; row++) {
      for (let col = 0; col < 6; col++) {
        ctx.beginPath();
        ctx.arc(len * (0.32 - col * 0.13) + (row % 2) * len * 0.06, h * (-0.3 + row * 0.3), len * 0.075, 0.15, Math.PI - 0.15);
        ctx.stroke();
      }
    }
  } else if (sp.pattern === 'patches') {
    ctx.fillStyle = '#d96f3c';
    const blobs = [[0.28, -0.22, 0.13], [0.02, 0.05, 0.17], [-0.26, -0.18, 0.12], [0.42, 0.12, 0.08]];
    for (const [fx, fy, fr] of blobs) {
      ctx.beginPath();
      ctx.ellipse(len * fx, h * fy, len * fr, h * fr * 1.5, 0.4, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (sp.pattern === 'plates') {
    ctx.fillStyle = 'rgba(240,236,220,0.55)';
    for (let i = 0; i < 6; i++) {
      ctx.beginPath();
      ctx.ellipse(len * (0.3 - i * 0.13), -h * 0.34, len * 0.045, h * 0.13, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (sp.pattern === 'glow') {
    ctx.fillStyle = 'rgba(140,230,255,0.85)';
    for (let i = 0; i < 7; i++) {
      ctx.beginPath();
      ctx.arc(len * (0.34 - i * 0.12), h * 0.12, Math.max(1.4, len * 0.02), 0, Math.PI * 2);
      ctx.fill();
    }
    const halo = ctx.createRadialGradient(0, 0, 0, 0, 0, len * 0.62);
    halo.addColorStop(0, 'rgba(110,210,255,0.20)');
    halo.addColorStop(1, 'rgba(110,210,255,0)');
    ctx.fillStyle = halo;
    ctx.fillRect(-len * 0.65, -h, len * 1.3, h * 2);
  } else if (sp.pattern === 'disc') {
    ctx.strokeStyle = 'rgba(70,95,140,0.5)';
    ctx.lineWidth = Math.max(1.2, len * 0.016);
    ctx.beginPath();
    ctx.ellipse(len * 0.02, 0, len * 0.3, h * 0.36, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

// The fisher on the pier: oilskin coat, sou'wester hat, rod bending under
// `bend` (0 relaxed, 1 fully loaded). Returns the rod tip position.
export function drawFisher(ctx, x, deckY, bend, castSwing, t) {
  const bob = Math.sin(t * 1.6) * 1.6;
  const hipY = deckY - 52 + bob;
  const shoulderY = deckY - 96 + bob;
  ctx.save();

  // Legs and boots.
  ctx.strokeStyle = '#33414f';
  ctx.lineWidth = 11;
  ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x - 4, hipY); ctx.lineTo(x - 13, deckY - 4); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x + 5, hipY); ctx.lineTo(x + 16, deckY - 4); ctx.stroke();
  ctx.fillStyle = '#22282e';
  roundRect(ctx, x - 24, deckY - 8, 22, 8, 3); ctx.fill();
  roundRect(ctx, x + 6, deckY - 8, 22, 8, 3); ctx.fill();

  // Oilskin coat with a belt and a warm scarf.
  const coat = ctx.createLinearGradient(x, shoulderY, x, hipY + 16);
  coat.addColorStop(0, '#e0a83c');
  coat.addColorStop(1, '#c07f24');
  ctx.fillStyle = coat;
  ctx.beginPath();
  ctx.moveTo(x - 17, shoulderY + 4);
  ctx.quadraticCurveTo(x, shoulderY - 8, x + 18, shoulderY + 5);
  ctx.lineTo(x + 21, hipY + 14);
  ctx.quadraticCurveTo(x, hipY + 22, x - 20, hipY + 14);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#7a4a1e';
  ctx.fillRect(x - 19, hipY - 4, 39, 6);
  ctx.fillStyle = '#b8433a';
  roundRect(ctx, x - 11, shoulderY - 6, 24, 10, 5); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(x + 8, shoulderY + 2);
  ctx.quadraticCurveTo(x + 20 + Math.sin(t * 2.2) * 3, shoulderY + 20, x + 13, shoulderY + 34);
  ctx.lineTo(x + 4, shoulderY + 30);
  ctx.quadraticCurveTo(x + 8, shoulderY + 16, x + 2, shoulderY + 4);
  ctx.closePath();
  ctx.fill();

  // Head and sou'wester.
  ctx.fillStyle = '#e8b48c';
  ctx.beginPath(); ctx.arc(x + 2, shoulderY - 18, 13, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#5a4632';
  ctx.beginPath(); ctx.arc(x + 1, shoulderY - 11, 11, 0.15, Math.PI - 0.4); ctx.fill(); // beard
  ctx.fillStyle = '#e0a83c';
  ctx.beginPath(); ctx.ellipse(x + 1, shoulderY - 27, 21, 6, -0.06, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(x + 1, shoulderY - 28, 12.5, Math.PI, 0); ctx.fill();
  ctx.fillStyle = '#10222e';
  ctx.beginPath(); ctx.arc(x + 9, shoulderY - 19, 1.8, 0, Math.PI * 2); ctx.fill();

  // Arms reaching to the rod grip; the rod itself is a tapered curve whose
  // tip drops as the bend load grows, or sweeps back during a cast.
  const gripX = x + 30, gripY = shoulderY + 22;
  const swing = castSwing; // -1 wound back, 0 neutral, 1 thrown forward
  const rodLen = 190;
  const baseAngle = -0.72 + swing * 0.85 + bend * 0.34;
  const tipX = gripX + Math.cos(baseAngle) * rodLen;
  const tipY = gripY + Math.sin(baseAngle) * rodLen + bend * 46;
  const midX = gripX + Math.cos(baseAngle - bend * 0.22) * rodLen * 0.55;
  const midY = gripY + Math.sin(baseAngle - bend * 0.22) * rodLen * 0.55 + bend * 12;

  ctx.strokeStyle = '#c07f24';
  ctx.lineWidth = 10;
  ctx.beginPath(); ctx.moveTo(x + 12, shoulderY + 12); ctx.quadraticCurveTo(x + 26, shoulderY + 26, gripX, gripY); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x + 8, shoulderY + 16); ctx.quadraticCurveTo(x + 20, shoulderY + 38, gripX - 8, gripY + 12); ctx.stroke();
  ctx.fillStyle = '#e8b48c';
  ctx.beginPath(); ctx.arc(gripX, gripY, 5.5, 0, Math.PI * 2); ctx.fill();

  ctx.strokeStyle = '#4a3421';
  ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(gripX - 16, gripY + 14); ctx.lineTo(gripX + 6, gripY - 4); ctx.stroke();
  // Reel drum under the grip.
  ctx.fillStyle = '#8a929c';
  ctx.beginPath(); ctx.arc(gripX - 2, gripY + 13, 8, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#565e68';
  ctx.beginPath(); ctx.arc(gripX - 2, gripY + 13, 3.4, 0, Math.PI * 2); ctx.fill();

  ctx.strokeStyle = '#6b4a2a';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(gripX, gripY);
  ctx.quadraticCurveTo(midX, midY, tipX, tipY);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(240,230,210,0.85)';
  ctx.lineWidth = 1.4;
  for (const f of [0.34, 0.58, 0.8, 0.97]) {
    const qx = (1 - f) * (1 - f) * gripX + 2 * (1 - f) * f * midX + f * f * tipX;
    const qy = (1 - f) * (1 - f) * gripY + 2 * (1 - f) * f * midY + f * f * tipY;
    ctx.beginPath(); ctx.arc(qx, qy + 3, 3, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.restore();
  return { tipX, tipY, gripX, gripY };
}
