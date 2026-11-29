// Tumbleworks screenshot scenes behind ?shot=cover|build|portal|balloon. Each one plays
// the real rules forward from a fresh challenge for a fixed number of steps, so the frame
// is what a short game really looks like and the same seed always gives the same frame.
import { STEP } from './config.js';
import { stepWorld } from './engine.js';
import { makeBall, makeBalloon, makeBeam, makeCrate, makeWell, makeWrecker } from './bodies.js';
import { dust } from './effects.js';

/** Run the world forward `seconds` of fixed steps, draining events silently. */
export function simulate(session, seconds) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i += 1) stepWorld(session.world, STEP);
  session.world.events.length = 0;
}

function wreckCastle(session) {
  const { world } = session;
  // Two castle crates are already on the floor: the count reads Smashed 2/12.
  const fallen = world.bodies.filter((b) => b.kind === 'crate').slice(0, 2);
  for (const [i, b] of fallen.entries()) {
    const dx = i === 0 ? -260 : 300;
    for (const p of b.parts) {
      p.x += dx;
      p.px += dx;
      p.y = 580 + (i === 0 ? -6 : 4);
      p.py = p.y;
    }
  }
  // A wrecker swings in from the top right, a beam hangs mid-collapse.
  const wrecker = makeWrecker(world, 930, 40, 150, { playerPlaced: true });
  const ball = wrecker.parts[wrecker.parts.length - 1];
  ball.px = ball.x + 2.4; // a running start to the left
  makeWell(world, 640, 250);
  makeBeam(world, 700, 420, 860, 470, { playerPlaced: true });
  makeBall(world, 200, 300, 14, 'bouncy', { playerPlaced: true });
  session.portals = [];
  session.world.portals.push({ x: 170, y: 540, label: 'A' });
  session.world.portals.push({ x: 1100, y: 460, label: 'B' });
  simulate(session, 1.6);
}

function buildBridge(session) {
  const { world } = session;
  // One long beam spans the whole gap (the beam tool has no length cap, so a player
  // can drag exactly this). Two short beams sag at their unsupported middle joint.
  makeBeam(world, 400, 540, 720, 540, { playerPlaced: true });
  makeBall(world, 1050, 520, 14, 'wood', { playerPlaced: true });
  simulate(session, 0.6);
}

function portalStar(session) {
  const { world } = session;
  // The well sits well clear of the tower so the shot still shows the tower standing.
  makeWell(world, 420, 200);
  session.world.portals.push({ x: 280, y: 540, label: 'A' });
  session.world.portals.push({ x: 1090, y: 470, label: 'B' });
  makeBall(world, 720, 584, 14, 'wood', { playerPlaced: true });
  makeBall(world, 760, 584, 14, 'bouncy', { playerPlaced: true });
  // The star rests inside its gold ring.
  const star = session.challengeState.star;
  const sp = star.parts[0];
  sp.x = 1060; sp.y = 556; sp.px = 1060; sp.py = 556;
  // A short settle: longer and the well starts tugging the tower apart.
  simulate(session, 0.6);
}

function liftBalloon(session) {
  const { world, fx } = session;
  const crate = session.challengeState.crate;
  // Three balloons tied to the crate, lifting it off the ground.
  for (const [dx, dy] of [[-14, -30], [14, -30], [0, -44]]) {
    const c = { x: 0, y: 0 };
    for (const p of crate.parts) { c.x += p.x; c.y += p.y; }
    c.x /= crate.parts.length;
    c.y /= crate.parts.length;
    makeBalloon(world, c.x + dx, c.y + dy, { playerPlaced: true });
  }
  makeBalloon(world, 150, 90, { playerPlaced: true });
  dust(fx, 300, 580, 14);
  // Shorter run: a longer one lets the crate drift off the left edge.
  simulate(session, 1.2);
}

const SHOTS = { cover: wreckCastle, build: buildBridge, portal: portalStar, balloon: liftBalloon };

/** Stage the named scene on a fresh challenge and return the screen to paint. */
export function stageShot(name, session) {
  const challengeFor = { cover: 'castle', build: 'bridge', portal: 'star', balloon: 'balloon' };
  const challenge = challengeFor[name] ?? 'castle';
  session.startChallenge(challenge);
  (SHOTS[name] ?? wreckCastle)(session);
  return { screen: 'play' };
}
