// Tumbleworks challenges: seven goals beyond free play. Each one sets up its fixtures
// (marked playerPlaced=false so Clear never wipes them) and says how to tell when it
// is won. The game layer records every fixture's home position, so "smashed" means a
// part that moved far from where it started, or is gone.
import { GROUND_Y } from './config.js';
import { addSegment, bodyCentre, bodySpeed } from './engine.js';
import { makeBall, makeBeam, makeCrate, makeEgg, makeStar } from './bodies.js';

function platform(world, x1, y1, x2, y2) {
  addSegment(world, x1, y1, x2, y2, 0.3, 0.6, 'platform');
}

function homeOf(parts) {
  const home = new Map();
  for (const b of parts) {
    const c = bodyCentre(b);
    home.set(b.id, { x: c.x, y: c.y });
  }
  return home;
}

function displaced(parts, home, dist = 55) {
  let n = 0;
  for (const b of parts) {
    if (b.broken) { n += 1; continue; }
    const h = home.get(b.id);
    if (!h) continue;
    const c = bodyCentre(b);
    if (Math.hypot(c.x - h.x, c.y - h.y) > dist) n += 1;
  }
  return n;
}

export const CHALLENGE_DEFS = {
  topple: {
    setup(s) {
      const { world } = s;
      const parts = [];
      for (const y of [572, 514, 456]) parts.push(makeCrate(world, 640, y, 56, 'wood'));
      parts.push(makeBeam(world, 590, 428, 690, 428));
      parts.push(makeBall(world, 830, 584, 16, 'wood'));
      s.zones = [];
      s.banner = { title: 'Knock the tower flat!', sub: 'Throw balls, swing the wrecker, or drop a bomb on it.' };
      return { parts, home: homeOf(parts) };
    },
    check(s, st) {
      const n = displaced(st.parts, st.home);
      return { won: n >= 3, progress: n, total: 4, text: `Toppled ${n}/4` };
    },
  },

  bridge: {
    setup(s) {
      const { world } = s;
      platform(world, 100, 545, 420, 545);
      platform(world, 700, 545, 1180, 545);
      const crate = makeCrate(world, 260, 517, 56, 'wood');
      crate.data.roller = true;
      s.zones = [{ kind: 'rect', x: 700, y: 500, w: 480, h: 45, label: 'far side' }];
      s.banner = { title: 'Build a bridge!', sub: 'Then press R to roll the crate.' };
      return { parts: [crate], home: homeOf([crate]), rolled: false };
    },
    // Once rolled, the crate keeps a steady push to the right: the challenge is the
    // bridge holding up, not the crate running out of steam halfway across. The push
    // stops once the crate is safely on the far platform.
    update(s, st) {
      if (!st.rolled || st.parts[0].broken) return;
      const c = bodyCentre(st.parts[0]);
      if (c.x > 950) return;
      for (const p of st.parts[0].parts) p.px -= 0.22;
    },
    check(s, st) {
      const crate = st.parts[0];
      if (crate.broken) return { won: false, progress: 0, total: 1, text: 'The crate broke!' };
      const c = bodyCentre(crate);
      const across = c.x > 760 && c.y > 500;
      return { won: across, progress: across ? 1 : 0, total: 1, text: across ? 'Across!' : 'Roll the crate across' };
    },
  },

  star: {
    setup(s) {
      const { world } = s;
      const parts = [];
      // Three high: a taller stone column topples itself in this engine (a slow
      // rigid-body lean), three stands for as long as the player takes. The tower
      // is a stone monument, pinned in place: it is scenery for this challenge,
      // not something to knock down, so its particles are fixed.
      for (const y of [572, 514, 456]) {
        const crate = makeCrate(world, 620, y, 56, 'stone');
        for (const p of crate.parts) { p.invM = 0; p.fixed = true; }
        parts.push(crate);
      }
      const star = makeStar(world, 800, 584);
      parts.push(star);
      s.zones = [{ kind: 'circle', x: 1060, y: 556, r: 56, label: 'gold ring' }];
      s.banner = { title: 'Rest the star ball inside the gold ring!', sub: 'Push it, roll it, or fling it through a portal.' };
      return { parts, home: homeOf(parts), star };
    },
    check(s, st) {
      const c = bodyCentre(st.star);
      const z = s.zones[0];
      const d = Math.hypot(c.x - z.x, c.y - z.y);
      const inside = d < 46 && bodySpeed(st.star) < 60;
      return { won: inside, progress: inside ? 1 : 0, total: 1, text: inside ? 'Star in the zone!' : 'Get the star into the ring' };
    },
  },

  castle: {
    setup(s) {
      const { world } = s;
      const parts = [];
      for (const x of [480, 800]) {
        for (const y of [572, 514, 456]) parts.push(makeCrate(world, x, y, 56, 'wood'));
      }
      for (const x of [560, 640, 720]) parts.push(makeCrate(world, x, 572, 56, 'wood'));
      parts.push(makeCrate(world, 600, 514, 56, 'wood'));
      parts.push(makeCrate(world, 680, 514, 56, 'wood'));
      parts.push(makeBeam(world, 452, 428, 828, 428));
      s.zones = [];
      s.banner = { title: 'Smash 75% of the castle down!', sub: 'Wrecker, TNT, bombs — whatever it takes.' };
      return { parts, home: homeOf(parts) };
    },
    check(s, st) {
      const n = displaced(st.parts, st.home);
      return { won: n >= 9, progress: n, total: 12, text: `Smashed ${n}/12` };
    },
  },

  sky: {
    setup(s) {
      const { world } = s;
      makeBall(world, 300, 584, 16, 'steel');
      makeBall(world, 980, 584, 16, 'wood');
      makeCrate(world, 640, 572, 56, 'wood');
      s.zones = [{ kind: 'line', x: 0, y: 170, w: 1280, h: 0, label: 'sky line' }];
      s.banner = { title: 'Get any part above the sky line!', sub: 'Build a tower, stack crates, or launch something.' };
      return { parts: [], home: new Map() };
    },
    check(s) {
      let best = 0;
      for (const b of s.world.bodies) {
        if (!b.playerPlaced || b.broken) continue;
        const c = bodyCentre(b);
        best = Math.max(best, 600 - c.y);
        if (c.y < 170) return { won: true, progress: 1, total: 1, text: 'Above the sky line!' };
      }
      void best;
      return { won: false, progress: 0, total: 1, text: 'Build above the line' };
    },
  },

  egg: {
    setup(s) {
      const { world } = s;
      platform(world, 580, 120, 700, 120);
      const egg = makeEgg(world, 640, 107);
      egg.data.held = true;
      // Hold the egg on its shelf until the player drops it.
      egg.parts[0].fixed = true;
      egg.parts[0].invM = 0;
      platform(world, 480, 545, 800, 545);
      s.zones = [{ kind: 'circle', x: 640, y: 560, r: 70, label: 'nest' }];
      s.banner = { title: 'Catch the egg without cracking it!', sub: 'Build a soft landing, then press R to drop it.' };
      return { parts: [egg], home: homeOf([egg]), egg, dropped: false };
    },
    check(s, st) {
      if (s.flags.eggCracked) return { won: false, progress: 0, total: 1, text: 'The egg cracked!' };
      const egg = st.egg;
      if (egg.broken) return { won: false, progress: 0, total: 1, text: 'The egg cracked!' };
      if (!st.dropped) return { won: false, progress: 0, total: 1, text: 'Build a cushion, then press R' };
      const c = bodyCentre(egg);
      const z = s.zones[0];
      const inside = Math.hypot(c.x - z.x, c.y - z.y) < 60;
      const calm = bodySpeed(egg) < 30;
      return { won: inside && calm, progress: inside && calm ? 1 : 0, total: 1, text: inside && calm ? 'Safe landing!' : 'Land the egg in the nest' };
    },
  },

  balloon: {
    setup(s) {
      const { world } = s;
      platform(world, 880, 300, 1180, 300);
      const crate = makeCrate(world, 300, 572, 56, 'wood');
      s.zones = [{ kind: 'circle', x: 1030, y: 252, r: 56, label: 'high shelf' }];
      s.banner = { title: 'Float the crate up onto the high shelf!', sub: 'Tie balloons to it and float it up.' };
      return { parts: [crate], home: homeOf([crate]), crate };
    },
    check(s, st) {
      const c = bodyCentre(st.crate);
      const z = s.zones[0];
      const inside = Math.hypot(c.x - z.x, c.y - z.y) < 52;
      return { won: inside, progress: inside ? 1 : 0, total: 1, text: inside ? 'On the shelf!' : 'Lift the crate to the shelf' };
    },
  },
};

/** Drop the egg (challenge "egg") or roll the crate (challenge "bridge"). */
export function challengeAction(session) {
  const { challenge, challengeState: st } = session;
  if (!challenge || !st) return;
  if (challenge === 'egg' && st.egg && !st.dropped) {
    const p = st.egg.parts[0];
    p.fixed = false;
    p.invM = 1 / (0.6 * 1.4);
    st.dropped = true;
    session.banner = { title: 'The egg is falling!', sub: 'Hope your cushion is ready…' };
  }
  if (challenge === 'bridge' && st.parts[0] && !st.rolled) {
    const crate = st.parts[0];
    for (const p of crate.parts) p.px -= 3.5;
    st.rolled = true;
  }
}

export { GROUND_Y };
