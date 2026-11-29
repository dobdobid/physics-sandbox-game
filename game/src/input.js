// Tumbleworks input: mouse and keyboard play. Tools spawn bodies, drag tools aim a
// beam/pane/rope, the hand grabs a particle and drags it, the eraser removes what the
// player built. Undo is a stack of world snapshots (40 deep) taken before every change.
import { TOOL_BY_KEY } from './config.js';
import { addBody, addConstraint, addParticle, removeBody } from './engine.js';
import {
  makeBall, makeBalloon, makeBeam, makeBomb, makeCrate, makeMagnet, makePad,
  makePane, makePortal, makeRope, makeWell, makeWrecker, nearestBody, nearestParticle,
} from './bodies.js';
import { sfx } from './audio.js';

function serializeBody(body) {
  const data = { ...body.data };
  delete data.tiedTo; // a live particle reference; the snapshot keeps data.tie instead
  return {
    kind: body.kind,
    data,
    parts: body.parts.map((p) => ({
      x: p.x, y: p.y, px: p.px, py: p.py, r: p.r,
      invM: p.invM, fixed: p.fixed, rest: p.rest, fric: p.fric, mat: p.mat,
    })),
  };
}

export function snapshotWorld(world) {
  return {
    bodies: world.bodies.map(serializeBody),
    wells: world.wells.map((w) => ({ ...w })),
    magnets: world.magnets.map((m) => ({ ...m })),
    portals: world.portals.map((p) => ({ ...p })),
    time: world.time,
  };
}

function restoreParticle(world, spec) {
  const p = addParticle(world, {
    x: spec.x, y: spec.y, r: spec.r, mass: spec.invM === 0 ? 1 : 1 / spec.invM,
    rest: spec.rest, fric: spec.fric, mat: spec.mat, fixed: spec.fixed,
  });
  p.px = spec.px;
  p.py = spec.py;
  return p;
}

function rebuildBody(world, snap) {
  const parts = snap.parts.map((spec) => restoreParticle(world, spec));
  const cons = [];
  const link = (i, j) => cons.push(addConstraint(world, parts[i], parts[j]));
  if (snap.kind === 'crate' || snap.kind === 'tnt') {
    link(0, 1); link(1, 2); link(2, 3); link(3, 0); link(0, 2); link(1, 3);
  } else if (snap.kind === 'beam' || snap.kind === 'pane') {
    link(0, 1);
  } else {
    // rope, wrecker, balloon: a chain down the parts list.
    for (let i = 1; i < parts.length; i += 1) link(i - 1, i);
  }
  const edges = (snap.kind === 'crate' || snap.kind === 'tnt')
    ? [[0, 1], [1, 2], [2, 3], [3, 0]]
    : (snap.kind === 'beam' || snap.kind === 'pane' ? [[0, 1]] : []);
  return addBody(world, snap.kind, parts, cons, { ...snap.data, edges });
}

export function restoreWorld(world, snap) {
  // Clear every body and field object, then rebuild from the snapshot.
  for (const body of [...world.bodies]) removeBody(world, body);
  world.wells = snap.wells.map((w) => ({ ...w }));
  world.magnets = snap.magnets.map((m) => ({ ...m }));
  world.portals = snap.portals.map((p) => ({ ...p }));
  world.timers = [];
  world.time = snap.time;
  const rebuilt = snap.bodies.map((bodySnap) => rebuildBody(world, bodySnap));
  // Re-tie balloons: their constraint points at a particle of another body, which the
  // snapshot records by body index and part index.
  for (const body of rebuilt) {
    if (body.kind === 'balloon' && body.data.tie) {
      const target = rebuilt[body.data.tie.bodyIndex];
      if (target) {
        const part = target.parts[body.data.tie.partIndex];
        if (part) {
          body.data.tiedTo = part;
          body.cons.push(addConstraint(world, body.parts[0], part));
        }
      }
    }
  }
}

export function createInput(session, canvas, ui) {
  const input = {
    mouse: { x: 0, y: 0, vx: 0, vy: 0, down: false },
    grabbed: null,
    drag: null, // {kind, x1, y1, x2, y2}
    portalNext: 'A',
  };
  session.drag = null;

  function toLocal(e) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * 1280,
      y: ((e.clientY - rect.top) / rect.height) * 642,
    };
  }

  function pushUndo() {
    session.undoStack.push(snapshotWorld(session.world));
    if (session.undoStack.length > 40) session.undoStack.shift();
  }

  function countPart() {
    if (session.challenge) session.partsUsed += 1;
  }

  function spawn(toolId, x, y, x2 = null, y2 = null) {
    const { world } = session;
    pushUndo();
    let body = null;
    switch (toolId) {
      case 'steel': body = makeBall(world, x, y, 16, 'steel', { playerPlaced: true }); break;
      case 'wood': body = makeBall(world, x, y, 14, 'wood', { playerPlaced: true }); break;
      case 'bouncy': body = makeBall(world, x, y, 14, 'bouncy', { playerPlaced: true }); break;
      case 'glass': body = makeBall(world, x, y, 13, 'glass', { playerPlaced: true }); break;
      case 'crate': body = makeCrate(world, x, y, 56, 'wood', { playerPlaced: true }); break;
      case 'tnt': body = makeCrate(world, x, y, 56, 'tnt', { playerPlaced: true }); break;
      case 'beam': {
        const len = Math.hypot(x2 - x, y2 - y);
        if (len < 40) return null;
        body = makeBeam(world, x, y, x2, y2, { playerPlaced: true });
        break;
      }
      case 'pane': {
        const len = Math.hypot(x2 - x, y2 - y);
        if (len < 40) return null;
        body = makePane(world, x, y, x2, y2, { playerPlaced: true });
        break;
      }
      case 'rope': {
        const len = Math.hypot(x2 - x, y2 - y);
        if (len < 30) return null;
        body = makeRope(world, x, y, x2, y2, { playerPlaced: true });
        break;
      }
      case 'wrecker': body = makeWrecker(world, x, y, 170, { playerPlaced: true }); break;
      case 'balloon': body = makeBalloon(world, x, y, { playerPlaced: true }); break;
      case 'well': {
        if (world.wells.length >= 3) world.wells.shift();
        makeWell(world, x, y);
        break;
      }
      case 'portal': {
        const label = input.portalNext;
        input.portalNext = label === 'A' ? 'B' : 'A';
        const old = world.portals.find((p) => p.label === label);
        if (old) world.portals = world.portals.filter((p) => p !== old);
        makePortal(world, x, y, label);
        break;
      }
      case 'magnet': {
        if (world.magnets.length >= 3) world.magnets.shift();
        makeMagnet(world, x, y);
        break;
      }
      case 'pad': makePad(world, x, y, 0, { playerPlaced: true }); break;
      case 'bomb': body = makeBomb(world, x, y, { playerPlaced: true }); break;
      default: return null;
    }
    if (body || toolId === 'well' || toolId === 'portal' || toolId === 'magnet' || toolId === 'pad') {
      countPart();
      sfx.place(session.audio);
    }
    return body;
  }

  function eraseAt(x, y) {
    const body = nearestBody(session.world, x, y, 60);
    if (!body || !body.playerPlaced) return;
    pushUndo();
    removeBody(session.world, body);
    sfx.pop(session.audio);
  }

  canvas.addEventListener('pointerdown', (e) => {
    canvas.setPointerCapture(e.pointerId);
    const p = toLocal(e);
    input.mouse.x = p.x;
    input.mouse.y = p.y;
    input.mouse.down = true;
    const tool = session.tool;
    if (tool === 'hand') {
      const near = nearestParticle(session.world, p.x, p.y, 48);
      if (near) input.grabbed = near;
      return;
    }
    if (tool === 'eraser') {
      eraseAt(p.x, p.y);
      return;
    }
    if (tool === 'beam' || tool === 'pane' || tool === 'rope') {
      input.drag = { kind: tool, x1: p.x, y1: p.y, x2: p.x, y2: p.y };
      session.drag = input.drag;
      return;
    }
    spawn(tool, p.x, p.y);
  });

  canvas.addEventListener('pointermove', (e) => {
    const p = toLocal(e);
    input.mouse.vx = p.x - input.mouse.x;
    input.mouse.vy = p.y - input.mouse.y;
    input.mouse.x = p.x;
    input.mouse.y = p.y;
    if (input.drag) {
      input.drag.x2 = p.x;
      input.drag.y2 = p.y;
    }
    if (input.mouse.down && session.tool === 'eraser') eraseAt(p.x, p.y);
  });

  function endPointer() {
    if (input.drag) {
      const d = input.drag;
      spawn(d.kind, d.x1, d.y1, d.x2, d.y2);
      input.drag = null;
      session.drag = null;
    }
    input.grabbed = null;
    input.mouse.down = false;
  }
  canvas.addEventListener('pointerup', endPointer);
  canvas.addEventListener('pointercancel', endPointer);

  window.addEventListener('keydown', (e) => {
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
    const key = e.key.toLowerCase();
    if (TOOL_BY_KEY[key]) {
      ui.selectTool(TOOL_BY_KEY[key].id);
      return;
    }
    if (key === ' ') { e.preventDefault(); ui.togglePause(); }
    else if (key === 'shift') { session.slowmo = true; }
    else if (key === 'u') ui.undo();
    else if (key === 'c') ui.clearPlayer();
    else if (key === 'r') ui.challengeAction();
    else if (key === 'n') ui.nextChallenge();
    else if (key === 'v') ui.flipGravity();
    else if (key === 'escape') ui.toMenu();
  });
  window.addEventListener('keyup', (e) => {
    if (e.key === 'Shift') session.slowmo = false;
  });

  return input;
}

/** The hand's grip: pin the grabbed particle to the mouse, with mouse velocity. */
export function applyGrab(input, world) {
  const p = input.grabbed;
  if (!p || p.dead) return;
  p.x = input.mouse.x;
  p.y = input.mouse.y;
  p.px = input.mouse.x - input.mouse.vx * 2;
  p.py = input.mouse.y - input.mouse.vy * 2;
}
