// Tumbleworks bodies: every spawnable thing is built from particles and distance
// constraints. A ball is one particle, a crate is four particles plus six constraints
// (four edges, two diagonals), a beam is two particles, a rope is a chain. Nothing here
// touches the DOM, so Node can import it for tests.
import { MATERIALS } from './config.js';
import { addBody, addConstraint, addParticle, addSegment, removeBody } from './engine.js';

function matProps(mat) {
  return MATERIALS[mat] ?? MATERIALS.wood;
}

export function makeBall(world, x, y, r, mat, data = {}) {
  const m = matProps(mat);
  const mass = m.density * Math.max(0.4, (r / 16) * (r / 16)) * 2;
  const p = addParticle(world, { x, y, r, mass, rest: m.rest, fric: m.fric, mat });
  return addBody(world, mat === 'star' ? 'star' : 'ball', [p], [], { ...data, mat, r });
}

export function makeCrate(world, x, y, size = 56, kind = 'wood', data = {}) {
  const half = size / 2;
  const mat = kind === 'tnt' ? 'tnt' : kind === 'stone' ? 'stone' : 'wood';
  const m = matProps(mat);
  const mass = m.density * 1.1;
  // Corner particles are small points: the crate's real contact surface is its edges,
  // and fat corner circles make stacked crates overlap and shove each other apart.
  const mk = (dx, dy) => addParticle(world, { x: x + dx, y: y + dy, r: 2, mass, rest: m.rest, fric: m.fric, mat });
  const tl = mk(-half, -half), tr = mk(half, -half), br = mk(half, half), bl = mk(-half, half);
  const parts = [tl, tr, br, bl];
  const cons = [
    addConstraint(world, tl, tr), addConstraint(world, tr, br),
    addConstraint(world, br, bl), addConstraint(world, bl, tl),
    addConstraint(world, tl, br), addConstraint(world, tr, bl),
  ];
  return addBody(world, kind === 'tnt' ? 'tnt' : 'crate', parts, cons, {
    ...data, mat, size, edges: [[0, 1], [1, 2], [2, 3], [3, 0]],
  });
}

export function makeBeam(world, x1, y1, x2, y2, data = {}) {
  const m = matProps('wood');
  const len = Math.hypot(x2 - x1, y2 - y1);
  const a = addParticle(world, { x: x1, y: y1, r: 8, mass: m.density * 0.9, rest: 0.2, fric: m.fric, mat: 'wood' });
  const b = addParticle(world, { x: x2, y: y2, r: 8, mass: m.density * 0.9, rest: 0.2, fric: m.fric, mat: 'wood' });
  const cons = [addConstraint(world, a, b)];
  return addBody(world, 'beam', [a, b], cons, { ...data, mat: 'wood', len, edges: [[0, 1]] });
}

export function makePane(world, x1, y1, x2, y2, data = {}) {
  const m = matProps('glass');
  const a = addParticle(world, { x: x1, y: y1, r: 6, mass: m.density * 0.7, rest: 0.15, fric: m.fric, mat: 'glass' });
  const b = addParticle(world, { x: x2, y: y2, r: 6, mass: m.density * 0.7, rest: 0.15, fric: m.fric, mat: 'glass' });
  const cons = [addConstraint(world, a, b)];
  return addBody(world, 'pane', [a, b], cons, { ...data, mat: 'glass', edges: [[0, 1]] });
}

/** A rope chain from (x1,y1) to (x2,y2). Ends glue to a nearby body, or anchor in place. */
export function makeRope(world, x1, y1, x2, y2, data = {}) {
  const len = Math.hypot(x2 - x1, y2 - y1);
  const n = Math.max(2, Math.min(18, Math.round(len / 14)));
  const parts = [];
  const cons = [];
  for (let i = 0; i <= n; i += 1) {
    const t = i / n;
    const p = addParticle(world, {
      x: x1 + (x2 - x1) * t, y: y1 + (y2 - y1) * t,
      r: 3, mass: 0.25, rest: 0, fric: 0.1, mat: 'rope',
    });
    parts.push(p);
    if (i > 0) cons.push(addConstraint(world, parts[i - 1], p));
  }
  const body = addBody(world, 'rope', parts, cons, { ...data, mat: 'rope', edges: [] });
  // Glue each end to the nearest body particle within reach, else anchor it.
  for (const [end, other] of [[parts[0], parts[1]], [parts[n], parts[n - 1]]]) {
    const near = nearestParticle(world, end.x, end.y, 42, body);
    if (near) addConstraint(world, end, near);
    else end.fixed = true, end.invM = 0;
  }
  return body;
}

/** A wrecking ball: a fixed anchor, a rope, and a heavy steel ball to swing. */
export function makeWrecker(world, ax, ay, length = 170, data = {}) {
  const anchor = addParticle(world, { x: ax, y: ay, r: 4, fixed: true, mat: 'steel' });
  const n = 9;
  const parts = [anchor];
  const cons = [];
  for (let i = 1; i <= n; i += 1) {
    const t = i / n;
    const p = addParticle(world, {
      x: ax, y: ay + length * t, r: 3,
      mass: 0.25, rest: 0, fric: 0.1, mat: 'rope',
    });
    parts.push(p);
    cons.push(addConstraint(world, parts[i - 1], p));
  }
  const ball = addParticle(world, {
    x: ax, y: ay + length + 18, r: 26,
    mass: 9, rest: 0.25, fric: 0.45, mat: 'steel',
  });
  parts.push(ball);
  cons.push(addConstraint(world, parts[n], ball));
  return addBody(world, 'wrecker', parts, cons, { ...data, mat: 'steel', edges: [] });
}

/** A balloon: one light particle that rises. Ties itself straight onto the nearest
 *  body nearby, so the lift pulls the load directly. */
export function makeBalloon(world, x, y, data = {}) {
  const p = addParticle(world, { x, y, r: 15, mass: 0.5, rest: 0.3, fric: 0.1, mat: 'balloon' });
  const body = addBody(world, 'balloon', [p], [], { ...data, mat: 'balloon', edges: [] });
  const near = nearestParticle(world, x, y + 26, 120, body);
  if (near) {
    body.cons.push(addConstraint(world, p, near));
    body.data.tiedTo = near;
    body.data.tie = { bodyIndex: world.bodies.indexOf(near.body), partIndex: near.body.parts.indexOf(near) };
  }
  return body;
}

export function makeWell(world, x, y, data = {}) {
  const well = { x, y, strength: 2400, radius: 260, ...data };
  world.wells.push(well);
  return well;
}

export function makePortal(world, x, y, label) {
  const portal = { x, y, label };
  world.portals.push(portal);
  return portal;
}

export function makeMagnet(world, x, y, data = {}) {
  const magnet = { x, y, radius: 230, ...data };
  world.magnets.push(magnet);
  return magnet;
}

/** A bounce pad: a short static segment with a lively restitution. */
export function makePad(world, x, y, angle = 0, data = {}) {
  const half = 46;
  const dx = Math.cos(angle) * half, dy = Math.sin(angle) * half;
  const seg = addSegment(world, x - dx, y - dy, x + dx, y + dy, 1.15, 0.1, 'pad');
  world.pads.push({ x, y, angle, seg, ...data });
  return seg;
}

export function makeBomb(world, x, y, data = {}) {
  const p = addParticle(world, { x, y, r: 13, mass: 1.4, rest: 0.2, fric: 0.5, mat: 'steel' });
  // The fuse is lit at birth; the game's system pass blows it up 1.5 s later.
  return addBody(world, 'bomb', [p], [], { ...data, mat: 'steel', fuse: 1.5 });
}

export function makeEgg(world, x, y, data = {}) {
  const m = matProps('egg');
  const p = addParticle(world, { x, y, r: 13, mass: m.density * 1.4, rest: m.rest, fric: m.fric, mat: 'egg' });
  return addBody(world, 'egg', [p], [], { ...data, mat: 'egg', r: 13 });
}

export function makeStar(world, x, y, data = {}) {
  const p = addParticle(world, { x, y, r: 16, mass: 1.6, rest: 0.4, fric: 0.5, mat: 'star' });
  return addBody(world, 'star', [p], [], { ...data, mat: 'star', r: 16 });
}

export function nearestParticle(world, x, y, maxDist, exceptBody = null) {
  let best = null, bestD = maxDist;
  for (const p of world.particles) {
    if (p.dead || p.fixed || p.body === exceptBody || p.mat === 'balloon') continue;
    const d = Math.hypot(p.x - x, p.y - y);
    if (d < bestD) { bestD = d; best = p; }
  }
  return best;
}

export function nearestBody(world, x, y, maxDist, kinds = null) {
  let best = null, bestD = maxDist;
  for (const b of world.bodies) {
    if (b.broken || (kinds && !kinds.includes(b.kind))) continue;
    for (const p of b.parts) {
      const d = Math.hypot(p.x - x, p.y - y);
      if (d < bestD) { bestD = d; best = b; }
    }
  }
  return best;
}

/** Shatter a glass body into shards: the body goes, small particles fly out. */
export function shatterBody(world, body, shardCount = 7) {
  if (body.broken) return [];
  const shards = [];
  for (const p of body.parts) {
    for (let i = 0; i < Math.ceil(shardCount / body.parts.length); i += 1) {
      const a = Math.random() * Math.PI * 2;
      const s = addParticle(world, {
        x: p.x + Math.cos(a) * 6, y: p.y + Math.sin(a) * 6,
        r: 4, mass: 0.3, rest: 0.3, fric: 0.3, mat: 'glass',
      });
      s.px = s.x - Math.cos(a) * 2.2;
      s.py = s.y - Math.sin(a) * 2.2 - 1;
      shards.push(s);
    }
  }
  removeBody(world, body);
  return shards;
}

/** The centre of a body, for explosions and effects. */
export function bodyCentreOf(body) {
  const c = { x: 0, y: 0 };
  for (const p of body.parts) { c.x += p.x; c.y += p.y; }
  c.x /= body.parts.length;
  c.y /= body.parts.length;
  return c;
}
