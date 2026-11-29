// Tumbleworks systems: what happens when the physics reports back. Each frame the game
// drains world.events and turns hard hits into broken glass, cracked eggs, TNT blasts
// (which chain to nearby TNT 0.14 s later), dust, sounds and combo counts.
import { explode, removeBody } from './engine.js';
import { bodyCentreOf, shatterBody } from './bodies.js';
import { addShake, burst, dust, floatText, registerSmash } from './effects.js';
import { sfx } from './audio.js';

export function detonate(world, body, fx, audio) {
  if (!body || body.broken) return;
  const c = bodyCentreOf(body);
  removeBody(world, body);
  explode(world, c.x, c.y, 190, 950);
  burst(fx, c.x, c.y, 34, { colors: ['#ff9d5c', '#ffd76a', '#ff5c5c', '#fff3c4'], speed: 340, life: 0.9 });
  burst(fx, c.x, c.y, 12, { colors: ['#5a5a5a', '#3a3a3a'], speed: 120, life: 1.2, size: 7 });
  addShake(fx, 11);
  sfx.boom(audio);
  registerSmash(fx, c.x, c.y, world.time);
  // Chain reaction: TNT caught in the blast goes off a heartbeat later.
  for (const other of [...world.bodies]) {
    if (other.kind !== 'tnt' || other.broken) continue;
    const oc = bodyCentreOf(other);
    if (Math.hypot(oc.x - c.x, oc.y - c.y) < 210) {
      world.timers.push({ at: world.time + 0.14, fn: (w) => detonate(w, other, fx, audio) });
    }
  }
}

export function processEvents(world, fx, audio, flags) {
  const events = world.events.splice(0);
  for (const ev of events) {
    if (ev.type === 'impact') {
      const p = ev.particle;
      if (!p || p.dead || !p.body) continue;
      const body = p.body;
      if (ev.speed > 300 && (body.kind === 'pane' || (body.kind === 'ball' && body.data.mat === 'glass'))) {
        const c = bodyCentreOf(body);
        shatterBody(world, body);
        burst(fx, c.x, c.y, 10, { colors: ['#bfe8ff', '#e8f6ff', '#9fd8ff'], speed: 180, life: 0.8, size: 4 });
        sfx.glass(audio);
        registerSmash(fx, c.x, c.y, world.time);
        continue;
      }
      if (body.kind === 'egg' && ev.speed > 260) {
        const c = bodyCentreOf(body);
        removeBody(world, body);
        burst(fx, c.x, c.y, 14, { colors: ['#ffffff', '#ffd76a', '#fff3c4'], speed: 150, life: 0.9, size: 5 });
        floatText(fx, c.x, c.y - 20, 'CRACKED!', '#ff8a8a', 24);
        sfx.lose(audio);
        flags.eggCracked = true;
        continue;
      }
      if (body.kind === 'tnt' && ev.speed > 200) { detonate(world, body, fx, audio); continue; }
      if (body.kind === 'bomb' && ev.speed > 250) { detonate(world, body, fx, audio); continue; }
      if (ev.speed > 170) {
        dust(fx, p.x, p.y, 5);
        sfx.thud(audio, Math.min(1, ev.speed / 500));
        if (ev.speed > 380) registerSmash(fx, p.x, p.y - 10, world.time);
      } else if (p.mat === 'bouncy' && ev.speed > 130) {
        sfx.bounce(audio);
      }
    } else if (ev.type === 'portal') {
      burst(fx, ev.x, ev.y, 10, { colors: ['#c58cff', '#7dd7ff', '#ffffff'], speed: 140, life: 0.6, size: 4 });
      sfx.portal(audio);
    }
  }
  // Bomb fuses burn down on their own.
  for (const body of [...world.bodies]) {
    if (body.kind === 'bomb' && !body.broken && world.time - body.bornAt > body.data.fuse) {
      detonate(world, body, fx, audio);
    }
  }
}
