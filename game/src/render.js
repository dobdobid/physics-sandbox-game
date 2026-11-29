// Tumbleworks renderer: paints the sky, the hills, the ground, every body, the zones
// and the effects onto the canvas. The toolbar, top bar and panels are DOM; this file
// only draws the play field.
import { GROUND_Y, VIEW_H, VIEW_W } from './config.js';

const CLOUDS = [
  { x: 180, y: 150, s: 1.0 }, { x: 480, y: 120, s: 1.3 }, { x: 820, y: 170, s: 0.9 },
  { x: 1080, y: 110, s: 1.1 }, { x: 60, y: 90, s: 0.7 },
];

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawSky(ctx, time) {
  const sky = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  sky.addColorStop(0, '#7ec3ee');
  sky.addColorStop(0.55, '#a8d8f5');
  sky.addColorStop(1, '#d9eefb');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  // Sun with a soft glow, top right.
  const sx = 1120, sy = 78;
  const glow = ctx.createRadialGradient(sx, sy, 10, sx, sy, 120);
  glow.addColorStop(0, 'rgba(255, 236, 140, 0.9)');
  glow.addColorStop(0.4, 'rgba(255, 220, 90, 0.35)');
  glow.addColorStop(1, 'rgba(255, 220, 90, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(sx - 130, sy - 130, 260, 260);
  ctx.fillStyle = '#ffe14d';
  ctx.beginPath();
  ctx.arc(sx, sy, 34, 0, Math.PI * 2);
  ctx.fill();
  // Clouds drift slowly.
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  for (const c of CLOUDS) {
    const cx = ((c.x + time * 6) % (VIEW_W + 240)) - 120;
    ctx.beginPath();
    ctx.ellipse(cx, c.y, 52 * c.s, 17 * c.s, 0, 0, Math.PI * 2);
    ctx.ellipse(cx - 34 * c.s, c.y + 6, 34 * c.s, 13 * c.s, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + 36 * c.s, c.y + 5, 36 * c.s, 14 * c.s, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // Rolling hills, two layers.
  ctx.fillStyle = '#a9d97a';
  ctx.beginPath();
  ctx.moveTo(0, GROUND_Y);
  for (let x = 0; x <= VIEW_W; x += 16) {
    ctx.lineTo(x, GROUND_Y - 52 - Math.sin(x * 0.004 + 1.2) * 22);
  }
  ctx.lineTo(VIEW_W, GROUND_Y);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#8ecb63';
  ctx.beginPath();
  ctx.moveTo(0, GROUND_Y);
  for (let x = 0; x <= VIEW_W; x += 16) {
    ctx.lineTo(x, GROUND_Y - 18 - Math.sin(x * 0.006 + 4) * 12);
  }
  ctx.lineTo(VIEW_W, GROUND_Y);
  ctx.closePath();
  ctx.fill();
  // Ground: dirt with a grassy top edge.
  const dirt = ctx.createLinearGradient(0, GROUND_Y, 0, VIEW_H);
  dirt.addColorStop(0, '#9c6b3f');
  dirt.addColorStop(1, '#7a4f2c');
  ctx.fillStyle = dirt;
  ctx.fillRect(0, GROUND_Y, VIEW_W, VIEW_H - GROUND_Y);
  ctx.fillStyle = '#5fae4e';
  ctx.fillRect(0, GROUND_Y, VIEW_W, 7);
  ctx.fillStyle = 'rgba(0,0,0,0.12)';
  for (let i = 0; i < 40; i += 1) {
    const x = (i * 173) % VIEW_W;
    const y = GROUND_Y + 14 + ((i * 61) % 24);
    ctx.fillRect(x, y, 5, 3);
  }
}

function drawZones(ctx, session, time) {
  for (const z of session.zones) {
    if (z.kind === 'circle') {
      const pulse = 1 + Math.sin(time * 3) * 0.04;
      ctx.save();
      ctx.strokeStyle = '#f5c542';
      ctx.lineWidth = 4;
      ctx.setLineDash([12, 9]);
      ctx.beginPath();
      ctx.arc(z.x, z.y, z.r * pulse, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = 'rgba(245, 197, 66, 0.10)';
      ctx.beginPath();
      ctx.arc(z.x, z.y, z.r * pulse, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else if (z.kind === 'line') {
      ctx.save();
      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      ctx.lineWidth = 3;
      ctx.setLineDash([16, 12]);
      ctx.beginPath();
      ctx.moveTo(0, z.y);
      ctx.lineTo(VIEW_W, z.y);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 16px system-ui, sans-serif';
      ctx.fillText('SKY LINE', 24, z.y - 10);
      ctx.restore();
    }
  }
  // The bridge gap is measured out loud.
  if (session.challenge === 'bridge') {
    ctx.save();
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.font = 'bold 17px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('280 px', 560, 500);
    ctx.restore();
  }
}

function ballGradient(ctx, x, y, r, c1, c2) {
  const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r);
  g.addColorStop(0, c1);
  g.addColorStop(1, c2);
  return g;
}

function drawStar(ctx, x, y, r, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let i = 0; i < 10; i += 1) {
    const ang = -Math.PI / 2 + (i * Math.PI) / 5;
    const rad = i % 2 === 0 ? r : r * 0.45;
    const px = Math.cos(ang) * rad, py = Math.sin(ang) * rad;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(180,120,0,0.6)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.restore();
}

function drawBody(ctx, body, time) {
  const [a] = body.parts;
  const cx = body.parts.reduce((s, p) => s + p.x, 0) / body.parts.length;
  const cy = body.parts.reduce((s, p) => s + p.y, 0) / body.parts.length;
  switch (body.kind) {
    case 'ball': {
      const r = body.data.r;
      const fills = {
        steel: ['#e8edf2', '#8b98a5'],
        wood: ['#d9a05b', '#9c6b2f'],
        bouncy: ['#ff7d7d', '#d92b2b'],
        glass: ['#dff4ff', '#9fd4ef'],
      };
      const [c1, c2] = fills[body.data.mat] ?? fills.wood;
      ctx.fillStyle = ballGradient(ctx, a.x, a.y, r, c1, c2);
      ctx.beginPath();
      ctx.arc(a.x, a.y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.25)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      if (body.data.mat === 'glass') {
        ctx.strokeStyle = 'rgba(255,255,255,0.8)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(a.x, a.y, r * 0.6, -2.4, -1.2);
        ctx.stroke();
      }
      break;
    }
    case 'star': {
      drawStar(ctx, a.x, a.y, a.r + 4, '#ffd23e');
      break;
    }
    case 'egg': {
      ctx.fillStyle = '#fdf6e3';
      ctx.beginPath();
      ctx.ellipse(a.x, a.y, a.r * 0.85, a.r, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.2)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      break;
    }
    case 'crate':
    case 'tnt': {
      const p = body.parts;
      const angle = Math.atan2(p[1].y - p[0].y, p[1].x - p[0].x);
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(angle);
      const size = body.data.size;
      const half = size / 2;
      if (body.kind === 'tnt') {
        ctx.fillStyle = '#c22f2f';
        ctx.fillRect(-half, -half, size, size);
        ctx.fillStyle = '#8f1d1d';
        ctx.fillRect(-half, -half, size, 8);
        ctx.fillRect(-half, half - 8, size, 8);
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 13px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('TNT', 0, 0);
      } else if (body.data.mat === 'stone') {
        ctx.fillStyle = '#9aa3ab';
        ctx.fillRect(-half, -half, size, size);
        ctx.fillStyle = '#7c858e';
        ctx.fillRect(-half, -half, size, 6);
        ctx.fillRect(-half, half - 6, size, 6);
        ctx.fillStyle = '#5fae4e';
        ctx.fillRect(-half, -half, size, 9);
        ctx.strokeStyle = 'rgba(0,0,0,0.3)';
        ctx.lineWidth = 2;
        ctx.strokeRect(-half, -half, size, size);
      } else {
        ctx.fillStyle = '#c98f4e';
        ctx.fillRect(-half, -half, size, size);
        ctx.strokeStyle = '#8a5a26';
        ctx.lineWidth = 3;
        ctx.strokeRect(-half + 2, -half + 2, size - 4, size - 4);
        ctx.beginPath();
        ctx.moveTo(-half + 3, -half + 3);
        ctx.lineTo(half - 3, half - 3);
        ctx.moveTo(half - 3, -half + 3);
        ctx.lineTo(-half + 3, half - 3);
        ctx.stroke();
      }
      ctx.restore();
      break;
    }
    case 'beam': {
      const [p0, p1] = body.parts;
      const angle = Math.atan2(p1.y - p0.y, p1.x - p0.x);
      const len = Math.hypot(p1.x - p0.x, p1.y - p0.y);
      ctx.save();
      ctx.translate((p0.x + p1.x) / 2, (p0.y + p1.y) / 2);
      ctx.rotate(angle);
      ctx.fillStyle = '#b5773a';
      roundRect(ctx, -len / 2, -8, len, 16, 6);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.18)';
      ctx.fillRect(-len / 2, -8, len, 5);
      ctx.strokeStyle = '#7a4f22';
      ctx.lineWidth = 2;
      roundRect(ctx, -len / 2, -8, len, 16, 6);
      ctx.stroke();
      ctx.restore();
      break;
    }
    case 'pane': {
      const [p0, p1] = body.parts;
      ctx.save();
      ctx.strokeStyle = 'rgba(190, 230, 255, 0.95)';
      ctx.lineWidth = 7;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(p0.x, p0.y);
      ctx.lineTo(p1.x, p1.y);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.9)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(p0.x, p0.y);
      ctx.lineTo(p1.x, p1.y);
      ctx.stroke();
      ctx.restore();
      break;
    }
    case 'rope': {
      ctx.save();
      ctx.strokeStyle = '#8a6a3f';
      ctx.lineWidth = 3;
      ctx.beginPath();
      body.parts.forEach((p, i) => {
        if (i === 0) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      });
      ctx.stroke();
      ctx.restore();
      break;
    }
    case 'wrecker': {
      const parts = body.parts;
      ctx.save();
      ctx.strokeStyle = '#8a6a3f';
      ctx.lineWidth = 3;
      ctx.beginPath();
      parts.forEach((p, i) => {
        if (i === 0) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      });
      ctx.stroke();
      const ball = parts[parts.length - 1];
      ctx.fillStyle = ballGradient(ctx, ball.x, ball.y, ball.r, '#e8edf2', '#7d8894');
      ctx.beginPath();
      ctx.arc(ball.x, ball.y, ball.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.3)';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();
      break;
    }
    case 'balloon': {
      const p = body.parts[0];
      // String down to the tied load, if any.
      const tied = body.data.tiedTo;
      if (tied && !tied.dead) {
        ctx.save();
        ctx.strokeStyle = 'rgba(90,60,60,0.7)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y + 14);
        ctx.lineTo(tied.x, tied.y);
        ctx.stroke();
        ctx.restore();
      }
      ctx.save();
      const wobble = Math.sin(time * 2 + p.x * 0.01) * 0.05;
      ctx.translate(p.x, p.y);
      ctx.rotate(wobble);
      ctx.fillStyle = '#ff7fa5';
      ctx.beginPath();
      ctx.ellipse(0, 0, 14, 17, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      ctx.beginPath();
      ctx.ellipse(-4, -6, 4, 6, -0.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#e85a86';
      ctx.beginPath();
      ctx.moveTo(-4, 16);
      ctx.lineTo(4, 16);
      ctx.lineTo(0, 21);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      break;
    }
    case 'bomb': {
      ctx.save();
      ctx.fillStyle = '#22242a';
      ctx.beginPath();
      ctx.arc(a.x, a.y, a.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffdf6b';
      ctx.beginPath();
      ctx.arc(a.x + 8, a.y - 9, 2.5 + Math.sin(time * 20) * 1.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#8a6a3f';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(a.x + 4, a.y - 10);
      ctx.quadraticCurveTo(a.x + 10, a.y - 18, a.x + 8, a.y - 9);
      ctx.stroke();
      ctx.restore();
      break;
    }
    default:
      break;
  }
}

function drawFieldObjects(ctx, session, time) {
  const { world } = session;
  // Platforms and pads.
  for (const s of world.segments) {
    if (s.kind === 'ground' || s.kind === 'wall' || s.kind === 'ceiling') continue;
    const len = Math.hypot(s.x2 - s.x1, s.y2 - s.y1);
    const angle = Math.atan2(s.y2 - s.y1, s.x2 - s.x1);
    ctx.save();
    ctx.translate((s.x1 + s.x2) / 2, (s.y1 + s.y2) / 2);
    ctx.rotate(angle);
    if (s.kind === 'pad') {
      ctx.fillStyle = '#7ddb6a';
      ctx.beginPath();
      ctx.ellipse(0, 0, len / 2, 9, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      ctx.beginPath();
      ctx.ellipse(0, -3, len / 2 - 8, 4, 0, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = '#9aa3ab';
      roundRect(ctx, -len / 2, -7, len, 14, 4);
      ctx.fill();
      ctx.fillStyle = '#5fae4e';
      ctx.fillRect(-len / 2, -7, len, 6);
    }
    ctx.restore();
  }
  // Gravity wells: a purple swirl.
  for (const w of world.wells) {
    ctx.save();
    ctx.translate(w.x, w.y);
    const pulse = 1 + Math.sin(time * 2.4) * 0.08;
    const glow = ctx.createRadialGradient(0, 0, 4, 0, 0, 58 * pulse);
    glow.addColorStop(0, 'rgba(150, 80, 255, 0.55)');
    glow.addColorStop(1, 'rgba(150, 80, 255, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 0, 58 * pulse, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#c9a7ff';
    ctx.lineWidth = 3;
    for (let i = 0; i < 3; i += 1) {
      ctx.beginPath();
      const r0 = 8 + i * 9;
      ctx.arc(0, 0, r0, time * 1.5 + i, time * 1.5 + i + Math.PI * 1.2);
      ctx.stroke();
    }
    ctx.fillStyle = '#2a0a4d';
    ctx.beginPath();
    ctx.arc(0, 0, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  // Magnets: red horseshoes.
  for (const m of world.magnets) {
    ctx.save();
    ctx.translate(m.x, m.y);
    ctx.strokeStyle = '#e23b3b';
    ctx.lineWidth = 12;
    ctx.beginPath();
    ctx.arc(0, -4, 20, Math.PI, 0);
    ctx.stroke();
    ctx.strokeStyle = '#c9ced4';
    ctx.lineWidth = 12;
    ctx.beginPath();
    ctx.moveTo(-20, -4);
    ctx.lineTo(-20, 12);
    ctx.moveTo(20, -4);
    ctx.lineTo(20, 12);
    ctx.stroke();
    ctx.restore();
  }
  // Portals: glowing rings, A blue, B orange.
  for (const p of world.portals) {
    const isA = p.label === 'A';
    const color = isA ? '#3fa9ff' : '#ff8a2a';
    ctx.save();
    ctx.translate(p.x, p.y);
    const glow = ctx.createRadialGradient(0, 0, 10, 0, 0, 52);
    glow.addColorStop(0, isA ? 'rgba(63,169,255,0.5)' : 'rgba(255,138,42,0.5)');
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 0, 52, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = color;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(0, 0, 30, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(0, 0, 22, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = color;
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(p.label, 0, -44);
    ctx.restore();
  }
  // Loose glass shards.
  for (const p of world.particles) {
    if (p.dead || p.body) continue;
    ctx.save();
    ctx.fillStyle = 'rgba(180, 225, 255, 0.9)';
    ctx.beginPath();
    ctx.moveTo(p.x, p.y - 5);
    ctx.lineTo(p.x + 4, p.y + 3);
    ctx.lineTo(p.x - 4, p.y + 3);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}

function drawEffects(ctx, fx) {
  for (const p of fx.particles) {
    const a = 1 - p.life / p.maxLife;
    ctx.save();
    ctx.globalAlpha = a;
    ctx.fillStyle = p.color;
    if (p.kind === 'rect') {
      ctx.translate(p.x, p.y);
      ctx.rotate(p.life * 6);
      ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.6);
    } else {
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * a, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
  for (const t of fx.texts) {
    const a = 1 - t.life / t.maxLife;
    ctx.save();
    ctx.globalAlpha = a;
    ctx.fillStyle = t.color;
    ctx.font = `bold ${t.size}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.strokeStyle = 'rgba(0,0,0,0.5)';
    ctx.lineWidth = 4;
    ctx.strokeText(t.text, t.x, t.y);
    ctx.fillText(t.text, t.x, t.y);
    ctx.restore();
  }
  if (fx.combo >= 2) {
    ctx.save();
    ctx.fillStyle = '#ffd76a';
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(`COMBO x${fx.combo}`, VIEW_W - 24, 40);
    ctx.restore();
  }
}

/** Draw the drag preview: the beam, pane or rope the player is aiming. */
function drawDrag(ctx, session) {
  const drag = session.drag;
  if (!drag || drag.kind === 'none') return;
  ctx.save();
  ctx.strokeStyle = 'rgba(255,255,255,0.75)';
  ctx.lineWidth = 2;
  ctx.setLineDash([8, 6]);
  if (drag.kind === 'beam' || drag.kind === 'pane') {
    ctx.beginPath();
    ctx.moveTo(drag.x1, drag.y1);
    ctx.lineTo(drag.x2, drag.y2);
    ctx.stroke();
    const len = Math.hypot(drag.x2 - drag.x1, drag.y2 - drag.y1);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 14px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`${Math.round(len)} px`, (drag.x1 + drag.x2) / 2, (drag.y1 + drag.y2) / 2 - 12);
  } else if (drag.kind === 'rope') {
    ctx.beginPath();
    ctx.moveTo(drag.x1, drag.y1);
    ctx.lineTo(drag.x2, drag.y2);
    ctx.stroke();
  }
  ctx.restore();
}

export function drawScene(ctx, session, time) {
  ctx.save();
  if (session.fx.shake > 0.2) {
    ctx.translate((Math.random() - 0.5) * session.fx.shake, (Math.random() - 0.5) * session.fx.shake);
  }
  drawSky(ctx, time);
  drawZones(ctx, session, time);
  drawFieldObjects(ctx, session, time);
  for (const body of session.world.bodies) {
    if (!body.broken) drawBody(ctx, body, time);
  }
  drawEffects(ctx, session.fx);
  drawDrag(ctx, session);
  ctx.restore();
}
