// Tumbleworks juice: dust, sparks, confetti, floating texts, screen shake and the
// combo counter. Pure data and numbers; the renderer draws them.
export function createEffects() {
  return {
    particles: [], // {x,y,vx,vy,life,maxLife,size,color,grav,kind}
    texts: [], // {x,y,vy,life,text,color,size}
    shake: 0,
    combo: 0,
    comboTimer: 0,
    lastSmashAt: -10,
  };
}

export function burst(fx, x, y, count, opts = {}) {
  const colors = opts.colors ?? ['#ffffff', '#ffd76a', '#ff9d5c'];
  for (let i = 0; i < count; i += 1) {
    const a = Math.random() * Math.PI * 2;
    const sp = (opts.speed ?? 160) * (0.3 + Math.random() * 0.9);
    fx.particles.push({
      x, y,
      vx: Math.cos(a) * sp,
      vy: Math.sin(a) * sp - (opts.up ?? 40),
      life: 0, maxLife: (opts.life ?? 0.7) * (0.6 + Math.random() * 0.8),
      size: (opts.size ?? 4) * (0.6 + Math.random() * 0.8),
      color: colors[Math.floor(Math.random() * colors.length)],
      grav: opts.grav ?? 500,
      kind: opts.kind ?? 'dot',
    });
  }
}

export function dust(fx, x, y, count = 6) {
  burst(fx, x, y, count, { speed: 60, life: 0.9, size: 5, colors: ['#d8c9a3', '#cbb98d', '#e8dcc0'], grav: 120, up: 20 });
}

export function confetti(fx, x, y, count = 26) {
  burst(fx, x, y, count, {
    speed: 260, life: 1.4, size: 6,
    colors: ['#ff5c7a', '#ffd76a', '#5cd6ff', '#7dff8a', '#c58cff'],
    grav: 420, up: 160, kind: 'rect',
  });
}

export function floatText(fx, x, y, text, color = '#ffffff', size = 20) {
  fx.texts.push({ x, y, vy: -46, life: 0, maxLife: 1.1, text, color, size });
}

/** A smash (a part broken or knocked hard) feeds the combo counter. */
export function registerSmash(fx, x, y, now) {
  if (now - fx.lastSmashAt < 1.4) fx.combo += 1;
  else fx.combo = 1;
  fx.lastSmashAt = now;
  if (fx.combo >= 2) floatText(fx, x, y - 30, `COMBO x${fx.combo}`, '#ffd76a', 22 + Math.min(10, fx.combo * 2));
}

export function addShake(fx, amount) {
  fx.shake = Math.min(16, fx.shake + amount);
}

export function stepEffects(fx, dt) {
  for (const p of fx.particles) {
    p.life += dt;
    p.vy += p.grav * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
  }
  fx.particles = fx.particles.filter((p) => p.life < p.maxLife);
  for (const t of fx.texts) {
    t.life += dt;
    t.y += t.vy * dt;
  }
  fx.texts = fx.texts.filter((t) => t.life < t.maxLife);
  fx.shake = Math.max(0, fx.shake - dt * 26);
  if (fx.combo > 0 && fx.lastSmashAt >= 0) {
    fx.comboTimer += dt;
    if (fx.comboTimer > 1.4) { fx.combo = 0; fx.comboTimer = 0; }
  }
}
