// Tumbleworks physics: hand-written verlet / position-based dynamics.
// A world is particles (points with a radius and an inverse mass) joined by distance
// constraints into bodies, plus static segments (ground, platforms, walls). Bodies also
// expose their edges as dynamic segments, so a ball can roll along the top of a beam or
// rest on a crate's edge. Nothing here touches the DOM, so Node can import it for tests.
import { GRAVITY, VIEW_W, GROUND_Y } from './config.js';

let nextBodyId = 1;

export function createWorld(options = {}) {
  const world = {
    width: options.width ?? VIEW_W,
    height: options.height ?? GROUND_Y,
    gravity: options.gravity ?? GRAVITY,
    time: 0,
    particles: [],
    constraints: [],
    segments: [], // static colliders: {x1,y1,x2,y2,rest,fric,kind}
    bodies: [],
    wells: [], // {x,y,strength,radius}
    magnets: [], // {x,y,radius}
    portals: [], // {x,y,label,paired}
    pads: [], // bounce pads are also segments; kept here for drawing
    events: [], // drained each frame: {type, ...}
    timers: [], // {at, fn} — fn(world)
    stats: { placed: 0 },
  };
  // The room itself: floor, walls, ceiling.
  addSegment(world, 0, GROUND_Y, world.width, GROUND_Y, 0.2, 0.6, 'ground');
  addSegment(world, 0, 0, 0, GROUND_Y, 0.2, 0.4, 'wall');
  addSegment(world, world.width, 0, world.width, GROUND_Y, 0.2, 0.4, 'wall');
  addSegment(world, 0, 0, world.width, 0, 0.2, 0.4, 'ceiling');
  return world;
}

export function addParticle(world, spec) {
  const p = {
    x: spec.x, y: spec.y, px: spec.x, py: spec.y,
    r: spec.r ?? 10,
    invM: spec.fixed ? 0 : 1 / (spec.mass ?? 1),
    fixed: !!spec.fixed,
    rest: spec.rest ?? 0.3,
    fric: spec.fric ?? 0.5,
    mat: spec.mat ?? 'wood',
    body: null,
    dead: false,
    portalCool: 0,
  };
  world.particles.push(p);
  return p;
}

export function addConstraint(world, a, b, rest = null) {
  const c = { a, b, rest: rest ?? Math.hypot(b.x - a.x, b.y - a.y) };
  world.constraints.push(c);
  return c;
}

export function addSegment(world, x1, y1, x2, y2, rest = 0.3, fric = 0.5, kind = 'platform') {
  // Static segments are one-sided: the room's floor, platforms and pads are solid from
  // above, the ceiling from below, the walls from inside. A particle resting exactly
  // on the line, or one that steps across it, is always pushed back into the room.
  const len = Math.hypot(x2 - x1, y2 - y1) || 1;
  let snx = -(y2 - y1) / len, sny = (x2 - x1) / len;
  if (kind === 'ceiling') { snx = 0; sny = 1; }
  else if (kind === 'wall') { snx = x1 < world.width / 2 ? 1 : -1; sny = 0; }
  else if (sny > 0) { snx = -snx; sny = -sny; }
  const s = { x1, y1, x2, y2, rest, fric, kind, snx, sny };
  world.segments.push(s);
  return s;
}

export function addBody(world, kind, particles, constraints, data = {}) {
  const body = {
    id: nextBodyId++,
    kind,
    parts: particles,
    cons: constraints,
    edges: data.edges ?? [],
    data,
    playerPlaced: !!data.playerPlaced,
    broken: false,
    bornAt: world.time,
  };
  for (const p of particles) p.body = body;
  world.bodies.push(body);
  return body;
}

export function removeBody(world, body) {
  body.broken = true;
  for (const p of body.parts) p.dead = true;
  world.bodies = world.bodies.filter((b) => b !== body);
  world.constraints = world.constraints.filter((c) => !body.cons.includes(c));
  world.particles = world.particles.filter((p) => p.body !== body);
}

export function bodyCentre(body) {
  let x = 0, y = 0;
  for (const p of body.parts) { x += p.x; y += p.y; }
  return { x: x / body.parts.length, y: y / body.parts.length };
}

export function bodySpeed(body) {
  let s = 0;
  for (const p of body.parts) s = Math.max(s, Math.hypot(p.x - p.px, p.y - p.py) * 60);
  return s;
}

/** Radial blast: shove every particle inside `radius` away from (x, y). */
export function explode(world, x, y, radius, power) {
  for (const p of world.particles) {
    if (p.dead || p.invM === 0) continue;
    const dx = p.x - x, dy = p.y - y;
    const d = Math.hypot(dx, dy);
    if (d > radius + p.r || d < 0.001) continue;
    const fall = 1 - d / (radius + p.r);
    const kick = (power * fall) / 60;
    const nx = dx / d, ny = dy / d;
    p.px -= nx * kick;
    p.py -= ny * kick;
  }
  world.events.push({ type: 'explode', x, y, radius });
}

function applyForces(world, dt) {
  const dt2 = dt * dt;
  for (const p of world.particles) {
    if (p.dead || p.invM === 0) continue;
    // Wells pull everything nearby toward their centre.
    for (const w of world.wells) {
      const dx = w.x - p.x, dy = w.y - p.y;
      const d = Math.hypot(dx, dy);
      if (d < w.radius && d > 1) {
        const a = w.strength * (1 - d / w.radius) * dt2;
        p.px -= (dx / d) * a;
        p.py -= (dy / d) * a;
      }
    }
    // Magnets pull only steel.
    if (p.mat === 'steel') {
      for (const m of world.magnets) {
        const dx = m.x - p.x, dy = m.y - p.y;
        const d = Math.hypot(dx, dy);
        if (d < m.radius && d > 1) {
          const a = 2600 * (1 - d / m.radius) * dt2;
          p.px -= (dx / d) * a;
          p.py -= (dy / d) * a;
        }
      }
    }
    // Balloons rise hard, but their climb is capped so a loose one drifts up gently.
    // (Up is negative y: lifting means the previous position moves down, so the
    // implied velocity points up.) The lift is sized so three balloons carry a crate
    // and one cannot.
    if (p.mat === 'balloon') {
      p.py += 4600 * dt2;
      const vy = p.y - p.py;
      if (vy < -6) p.py = p.y + 6;
      p.px += (p.x - p.px) * -0.02;
    }
  }
}

/** One verlet step of length dt (seconds). */
export function stepWorld(world, dt) {
  world.time += dt;
  // Timers (chained TNT, bomb fuses).
  for (let i = world.timers.length - 1; i >= 0; i -= 1) {
    if (world.time >= world.timers[i].at) {
      const timer = world.timers.splice(i, 1)[0];
      timer.fn(world);
    }
  }
  applyForces(world, dt);
  const g = world.gravity * dt * dt;
  for (const p of world.particles) {
    if (p.dead || p.invM === 0) continue;
    const vx = (p.x - p.px) * 0.999;
    const vy = (p.y - p.py) * 0.999;
    p.px = p.x;
    p.py = p.y;
    p.x += vx;
    p.y += vy + g;
    if (p.portalCool > 0) p.portalCool -= dt;
  }
  // Portals: a particle inside ring A jumps to ring B (and back), keeping its velocity.
  if (world.portals.length >= 2) {
    const [pa, pb] = world.portals;
    for (const p of world.particles) {
      if (p.dead || p.portalCool > 0) continue;
      for (const [from, to] of [[pa, pb], [pb, pa]]) {
        const d = Math.hypot(p.x - from.x, p.y - from.y);
        if (d < 36) {
          const vx = p.x - p.px, vy = p.y - p.py;
          p.x = to.x + (p.x - from.x);
          p.y = to.y + (p.y - from.y);
          p.px = p.x - vx;
          p.py = p.y - vy;
          p.portalCool = 0.35;
          world.events.push({ type: 'portal', x: to.x, y: to.y });
          break;
        }
      }
    }
  }
  // Contacts and constraints are solved together, three rounds: a contact push that
  // deforms a body is re-balanced by the constraints in the same step. Impact
  // events are only recorded on the first round, when the incoming speed is still
  // the true impact speed.
  for (let iter = 0; iter < 3; iter += 1) {
    solveConstraints(world);
    collide(world, dt, iter === 0);
  }
  // Damp every body's spin a little. Solver noise tilts a tall stack a fraction of
  // a degree per step, and gravity turns that tilt into a topple; taking a slice
  // of the spin each step keeps a stack standing until the player knocks it over.
  for (const body of world.bodies) {
    if (body.broken || body.parts.length < 2) continue;
    const c = bodyCentre(body);
    let num = 0, den = 0;
    for (const p of body.parts) {
      const rx = p.x - c.x, ry = p.y - c.y;
      num += rx * (p.y - p.py) - ry * (p.x - p.px);
      den += rx * rx + ry * ry;
    }
    if (den < 1) continue;
    const omega = num / den;
    const keep = 0.92;
    for (const p of body.parts) {
      const rx = p.x - c.x, ry = p.y - c.y;
      // Remove (1-keep) of the rotational velocity: v_rot = (-omega*ry, omega*rx).
      p.px += (1 - keep) * (-omega * ry);
      p.py += (1 - keep) * (omega * rx);
    }
  }
}

function solveConstraints(world) {
  for (const c of world.constraints) {
    const dx = c.b.x - c.a.x, dy = c.b.y - c.a.y;
    const d = Math.hypot(dx, dy);
    if (d < 0.0001) continue;
    const diff = (d - c.rest) / d;
    const w = c.a.invM + c.b.invM;
    if (w === 0) continue;
    const fa = c.a.invM / w, fb = c.b.invM / w;
    c.a.x += dx * diff * fa;
    c.a.y += dy * diff * fa;
    c.b.x -= dx * diff * fb;
    c.b.y -= dy * diff * fb;
  }
}

function collideParticleSegment(world, p, ax, ay, apx, apy, am, bx, by, bpx, bpy, bm, rest, fric, solid = null) {
  const abx = bx - ax, aby = by - ay;
  const len2 = abx * abx + aby * aby;
  let t = len2 === 0 ? 0 : ((p.x - ax) * abx + (p.y - ay) * aby) / len2;
  t = Math.max(0, Math.min(1, t));
  const cx = ax + abx * t, cy = ay + aby * t;
  const ox = p.x - cx, oy = p.y - cy;
  const d = Math.hypot(ox, oy);
  // How far to push, and in which direction. A one-sided segment also catches a
  // particle that tunnelled across its line in one step: a heavy stack can shove a
  // corner a couple of pixels under the ground in a single step, and the old
  // "only engage within the radius" test then let it fall through for good.
  let pushDist = p.r - d;
  if (solid) {
    const ssd = (p.x - ax) * solid.x + (p.y - ay) * solid.y;
    const sspd = (p.px - ax) * solid.x + (p.py - ay) * solid.y;
    if (ssd < 0 && sspd >= 0) pushDist = p.r - ssd; // tunnelled through: back to the surface
  }
  if (pushDist <= 0) return 0;
  // The push direction: a one-sided segment always pushes into the room; a
  // double-sided edge pushes away from the side the particle sits on, except when
  // the particle tunnelled across its line in one step — then it goes back the way
  // it came, never through to the other side.
  let dx, dy;
  if (solid) {
    // A one-sided segment pushes into the room whenever the particle is on the room
    // side, or crossed over from it; only a particle that was already underneath is
    // pushed away underneath (a ball bouncing off a platform's underside).
    const ssd = (p.x - ax) * solid.x + (p.y - ay) * solid.y;
    const sspd = (p.px - ax) * solid.x + (p.py - ay) * solid.y;
    if (ssd >= 0 || sspd >= 0) { dx = solid.x; dy = solid.y; }
    else { dx = -solid.x; dy = -solid.y; }
  } else {
    const segLen = Math.sqrt(len2) || 1;
    const nx0 = -aby / segLen, ny0 = abx / segLen;
    const sd = (p.x - ax) * nx0 + (p.y - ay) * ny0;
    const spd = (p.px - ax) * nx0 + (p.py - ay) * ny0;
    if (d < 0.001 || (sd !== 0 && spd !== 0 && Math.sign(sd) !== Math.sign(spd))) {
      const side = spd !== 0 ? Math.sign(spd) : -1;
      dx = nx0 * side;
      dy = ny0 * side;
    } else {
      dx = ox / d;
      dy = oy / d;
    }
  }
  // Point velocity at the contact, from the endpoints' own motion.
  const avx = ax - apx, avy = ay - apy;
  const bvx = bx - bpx, bvy = by - bpy;
  const svx = avx + (bvx - avx) * t, svy = avy + (bvy - avy) * t;
  const pvx = p.x - p.px, pvy = p.y - p.py;
  const rvx = pvx - svx, rvy = pvy - svy;
  const vn = rvx * dx + rvy * dy;
  const impact = Math.max(0, -vn) * 60; // px/s into the surface
  // Positional correction. The edge is treated as immovable here: its endpoints
  // are part of another body whose own contacts hold it up, and counting their
  // mass in the denominator halves the push on this particle — a stack then sinks
  // through itself a fraction of a pixel per step. The push still uses the edge's
  // own velocity for friction and bounce, and a body is shoved by the
  // particle-particle hits on its corners.
  const w = p.invM;
  if (w === 0) return impact;
  const push = pushDist / w;
  p.x += dx * push * p.invM;
  p.y += dy * push * p.invM;
  // Coulomb friction along the tangent: at most mu times the normal load, where the
  // load is the impact speed, or the weight of one gravity step for a resting contact.
  const tx = -dy, ty = dx;
  const vt = rvx * tx + rvy * ty;
  const mu = Math.min(fric, 0.9);
  const load = Math.max(-vn, 0.3);
  const f = Math.min(Math.abs(vt), mu * load);
  p.px += tx * Math.sign(vt) * f;
  p.py += ty * Math.sign(vt) * f;
  if (vn < 0) {
    const bounce = -vn * Math.min(rest, p.rest);
    p.px -= dx * bounce;
    p.py -= dy * bounce;
  }
  return impact;
}

function collide(world, dt, record = true) {
  void dt;
  for (const p of world.particles) {
    if (p.dead || p.invM === 0) continue;
    let hardest = 0;
    // Static segments (ground, walls, platforms, pads) — one-sided, solid into the room.
    for (const s of world.segments) {
      const hit = collideParticleSegment(world, p, s.x1, s.y1, s.x1, s.y1, 0, s.x2, s.y2, s.x2, s.y2, 0, s.rest, s.fric, { x: s.snx, y: s.sny });
      hardest = Math.max(hardest, hit);
    }
    // Dynamic edges: the sides of crates, beams and panes.
    for (const body of world.bodies) {
      if (body.broken) continue;
      for (const [ia, ib] of body.edges) {
        const a = body.parts[ia], b = body.parts[ib];
        if (a === p || b === p) continue;
        const hit = collideParticleSegment(world, p, a.x, a.y, a.px, a.py, a.invM, b.x, b.y, b.px, b.py, b.invM, 0.25, 0.55);
        hardest = Math.max(hardest, hit);
      }
    }
    if (record && hardest > 0) {
      world.events.push({ type: 'impact', particle: p, speed: hardest });
    }
  }
  // Particle against particle. Pairs where both particles belong to edged bodies
  // (crates, beams, panes) are skipped: their contact is already resolved by the
  // edge collisions above, and resolving it twice over-counts the push — the stack
  // gains energy each step and topples itself.
  const list = world.particles;
  for (let i = 0; i < list.length; i += 1) {
    const a = list[i];
    if (a.dead) continue;
    for (let j = i + 1; j < list.length; j += 1) {
      const b = list[j];
      if (b.dead || a.body === b.body) continue;
      if (a.body && b.body && a.body.edges.length > 0 && b.body.edges.length > 0) continue;
      const dx = b.x - a.x, dy = b.y - a.y;
      const min = a.r + b.r;
      const d2 = dx * dx + dy * dy;
      if (d2 >= min * min || d2 === 0) continue;
      const d = Math.sqrt(d2);
      const nx = dx / d, ny = dy / d;
      const w = a.invM + b.invM;
      if (w === 0) continue;
      const push = (min - d) / w;
      a.x -= nx * push * a.invM;
      a.y -= ny * push * a.invM;
      b.x += nx * push * b.invM;
      b.y += ny * push * b.invM;
      const rvx = (b.x - b.px) - (a.x - a.px);
      const rvy = (b.y - b.py) - (a.y - a.py);
      const vn = rvx * nx + rvy * ny;
      if (vn < 0) {
        const rest = Math.min(a.rest, b.rest);
        const bounce = -vn * rest;
        // Bounce pushes the two apart: a away from b (-n), b away from a (+n).
        // (The signs were flipped here once and the stack blew itself apart.)
        a.px += nx * bounce * 0.5;
        a.py += ny * bounce * 0.5;
        b.px -= nx * bounce * 0.5;
        b.py -= ny * bounce * 0.5;
        const speed = -vn * 60;
        if (record && speed > 60) {
          world.events.push({ type: 'impact', particle: a, speed });
          world.events.push({ type: 'impact', particle: b, speed });
        }
      }
    }
  }
}
