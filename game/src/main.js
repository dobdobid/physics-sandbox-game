// Tumbleworks boot and loop: screens (menu with a living diorama, play, win, help),
// the fixed-step loop, HUD wiring, undo/clear, gravity flip, pause and slow motion.
//
// ?seed=N fixes the random pattern. ?shot=cover|build|portal|balloon (with &seed=N)
// stages that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { CHALLENGES, GRAVITY, STEP, TOOLS, VIEW_H, VIEW_W } from './config.js';
import { createRandom } from './random.js';
import { createWorld, removeBody, stepWorld } from './engine.js';
import { makeBalloon, makeWell, makeWrecker } from './bodies.js';
import { CHALLENGE_DEFS, challengeAction } from './challenges.js';
import { processEvents } from './systems.js';
import { confetti, createEffects, stepEffects } from './effects.js';
import { createAudio, sfx } from './audio.js';
import { drawScene } from './render.js';
import { applyGrab, createInput, restoreWorld, snapshotWorld } from './input.js';
import { stageShot } from './shots.js';

const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);
const rng = createRandom(seed);

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const errorsEl = document.getElementById('errors');
window.addEventListener('error', (e) => {
  if (errorsEl) errorsEl.textContent += `${e.message} @ ${e.filename}:${e.lineno}\n`;
});

const session = {
  world: createWorld(),
  fx: createEffects(),
  audio: createAudio(),
  tool: 'hand',
  challenge: null,
  challengeState: null,
  zones: [],
  banner: null,
  partsUsed: 0,
  undoStack: [],
  paused: false,
  slowmo: false,
  gravityFlipped: false,
  screen: 'menu',
  flags: { eggCracked: false },
  drag: null,
  won: false,
  time: 0,
};

function announce(message) {
  statusEl.textContent = message;
}

function starsFor(partsUsed, par) {
  if (partsUsed <= par) return 3;
  if (partsUsed <= par + 3) return 2;
  return 1;
}

function updateHud() {
  const nameEl = document.getElementById('challenge-name');
  const progEl = document.getElementById('progress');
  const infoEl = document.getElementById('challenge-info');
  const partsEl = document.getElementById('parts-used');
  if (session.challenge) {
    const def = CHALLENGES.find((c) => c.id === session.challenge);
    nameEl.textContent = `Challenge: ${def.name}`;
    infoEl.textContent = `${def.name} — ${def.tagline}`;
    partsEl.textContent = `Parts used: ${session.partsUsed} • Par: ${def.par} for ★★★ • R retry • N next`;
    if (session.challengeState) {
      const result = CHALLENGE_DEFS[session.challenge].check(session, session.challengeState);
      progEl.textContent = result.text;
    } else {
      progEl.textContent = '';
    }
  } else {
    nameEl.textContent = 'Free Play';
    infoEl.textContent = 'Free Play — build anything, break everything';
    partsEl.textContent = `Parts used: ${session.partsUsed} • R retry • N next`;
    progEl.textContent = '';
  }
  const bannerEl = document.getElementById('banner');
  if (session.banner && session.screen === 'play') {
    bannerEl.style.display = 'block';
    document.getElementById('banner-title').textContent = session.banner.title;
    document.getElementById('banner-sub').textContent = session.banner.sub;
  } else {
    bannerEl.style.display = 'none';
  }
}

session.startChallenge = function startChallenge(id) {
  session.world = createWorld();
  session.fx = createEffects();
  session.challenge = id;
  session.challengeState = null;
  session.zones = [];
  session.partsUsed = 0;
  session.undoStack = [];
  session.flags = { eggCracked: false };
  session.won = false;
  session.paused = false;
  const def = CHALLENGE_DEFS[id];
  session.challengeState = def.setup(session);
  updateHud();
  announce(`${CHALLENGES.find((c) => c.id === id).name}. ${CHALLENGES.find((c) => c.id === id).tagline}.`);
};

session.startSandbox = function startSandbox() {
  session.world = createWorld();
  session.fx = createEffects();
  session.challenge = null;
  session.challengeState = null;
  session.zones = [];
  session.banner = null;
  session.partsUsed = 0;
  session.undoStack = [];
  session.flags = { eggCracked: false };
  session.won = false;
  session.paused = false;
  updateHud();
  announce('Free play. Pick a tool and build.');
};

function showScreen(name) {
  session.screen = name;
  for (const id of ['menu', 'win', 'help']) {
    document.getElementById(`${id}-overlay`).style.display = id === name ? 'flex' : 'none';
  }
  document.getElementById('banner').style.display = name === 'play' && session.banner ? 'block' : 'none';
  updateHud();
}

function showWin() {
  const def = CHALLENGES.find((c) => c.id === session.challenge);
  const stars = starsFor(session.partsUsed, def.par);
  document.getElementById('win-title').textContent = `${def.name} — cleared!`;
  document.getElementById('win-stars').textContent = '★'.repeat(stars) + '☆'.repeat(3 - stars);
  document.getElementById('win-detail').textContent =
    `Parts used: ${session.partsUsed} (par ${def.par} for three stars)`;
  session.won = true;
  confetti(session.fx, 640, 240, 40);
  sfx.win(session.audio);
  showScreen('win');
  announce(`${def.name} cleared with ${stars} stars.`);
}

// ---- toolbar ---------------------------------------------------------------
const ICONS = {
  hand: '<path d="M7 11V5.5a1.5 1.5 0 013 0V10m0-4.5v-1a1.5 1.5 0 013 0V10m0-3.5a1.5 1.5 0 013 0V12m0-3a1.5 1.5 0 013 0v4c0 3-2 6-5 6s-4.5-2-6-4.5L4 11.5c-.8-1.2.5-2.5 1.7-1.8L7 11z" fill="none" stroke="#fff" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>',
  steel: '<circle cx="12" cy="12" r="8" fill="#c7d0d8" stroke="#7d8894" stroke-width="1.5"/>',
  wood: '<circle cx="12" cy="12" r="8" fill="#c98f4e" stroke="#8a5a26" stroke-width="1.5"/>',
  bouncy: '<circle cx="12" cy="12" r="8" fill="#ff5c5c" stroke="#a11" stroke-width="1.5"/>',
  glass: '<circle cx="12" cy="12" r="8" fill="#cfeeff" stroke="#7fb8d8" stroke-width="1.5"/>',
  crate: '<rect x="4" y="4" width="16" height="16" fill="#c98f4e" stroke="#8a5a26" stroke-width="1.5"/><path d="M4 4l16 16M20 4L4 20" stroke="#8a5a26" stroke-width="1.5"/>',
  tnt: '<rect x="4" y="4" width="16" height="16" fill="#c22f2f" stroke="#7d1a1a" stroke-width="1.5"/><text x="12" y="15" font-size="7" fill="#fff" text-anchor="middle" font-weight="bold">TNT</text>',
  beam: '<rect x="2" y="10" width="20" height="5" rx="2" fill="#b5773a" stroke="#7a4f22"/>',
  pane: '<rect x="3" y="9" width="18" height="6" rx="3" fill="#bfe8ff" stroke="#7fb8d8"/>',
  rope: '<path d="M6 4c6 4 6 12 12 16" fill="none" stroke="#d9b380" stroke-width="2.4" stroke-linecap="round"/>',
  wrecker: '<circle cx="12" cy="16" r="6" fill="#c7d0d8" stroke="#7d8894"/><path d="M12 10V4" stroke="#d9b380" stroke-width="2"/>',
  balloon: '<ellipse cx="12" cy="9" rx="6" ry="7" fill="#ff7fa5"/><path d="M12 16l-2 3h4z" fill="#e85a86"/>',
  well: '<circle cx="12" cy="12" r="3" fill="#2a0a4d"/><circle cx="12" cy="12" r="7" fill="none" stroke="#c9a7ff" stroke-width="1.6"/><circle cx="12" cy="12" r="10" fill="none" stroke="#c9a7ff" stroke-width="1" stroke-dasharray="3 3"/>',
  portal: '<circle cx="8" cy="12" r="5" fill="none" stroke="#3fa9ff" stroke-width="2"/><circle cx="16" cy="12" r="5" fill="none" stroke="#ff8a2a" stroke-width="2"/>',
  magnet: '<path d="M6 5v7a6 6 0 0012 0V5" fill="none" stroke="#e23b3b" stroke-width="3"/><path d="M6 5v3M18 5v3" stroke="#c9ced4" stroke-width="3"/>',
  pad: '<ellipse cx="12" cy="14" rx="9" ry="4" fill="#7ddb6a"/>',
  bomb: '<circle cx="11" cy="14" r="7" fill="#22242a"/><path d="M15 8c2-2 4-2 5-4" stroke="#8a6a3f" stroke-width="1.6" fill="none"/>',
  eraser: '<rect x="5" y="9" width="14" height="8" rx="2" transform="rotate(-30 12 13)" fill="#ff8a8a" stroke="#a33"/>',
};

const toolbarEl = document.getElementById('toolbar-tools');
for (const tool of TOOLS) {
  const button = document.createElement('button');
  button.className = 'tool';
  button.dataset.tool = tool.id;
  button.innerHTML = `<svg viewBox="0 0 24 24" width="26" height="26">${ICONS[tool.id] ?? ''}</svg><span class="tool-name">${tool.name}</span><span class="tool-key">${tool.key}</span>`;
  button.addEventListener('click', () => selectTool(tool.id));
  toolbarEl.appendChild(button);
}

function selectTool(id) {
  session.tool = id;
  for (const b of toolbarEl.querySelectorAll('.tool')) {
    b.classList.toggle('selected', b.dataset.tool === id);
  }
  sfx.click(session.audio);
}
selectTool('hand');

// ---- UI actions ------------------------------------------------------------
const ui = {
  selectTool,
  togglePause() {
    if (session.screen !== 'play') return;
    session.paused = !session.paused;
    document.getElementById('pause-btn').textContent = session.paused ? 'Resume' : 'Pause';
    announce(session.paused ? 'Paused.' : 'Playing.');
  },
  undo() {
    const snap = session.undoStack.pop();
    if (!snap) return;
    restoreWorld(session.world, snap);
    if (session.partsUsed > 0) session.partsUsed -= 1;
    sfx.click(session.audio);
    updateHud();
  },
  clearPlayer() {
    session.undoStack.push(snapshotWorld(session.world));
    if (session.undoStack.length > 40) session.undoStack.shift();
    for (const body of [...session.world.bodies]) {
      if (body.playerPlaced) removeBody(session.world, body);
    }
    session.world.wells = [];
    session.world.magnets = [];
    session.world.portals = [];
    session.partsUsed = 0;
    sfx.pop(session.audio);
    updateHud();
  },
  challengeAction() {
    if (session.screen === 'win') { ui.replay(); return; }
    if (session.screen !== 'play') return;
    session.undoStack.push(snapshotWorld(session.world));
    challengeAction(session);
    updateHud();
  },
  nextChallenge() {
    if (!session.challenge) return;
    const idx = CHALLENGES.findIndex((c) => c.id === session.challenge);
    const next = CHALLENGES[(idx + 1) % CHALLENGES.length];
    session.startChallenge(next.id);
    showScreen('play');
  },
  flipGravity() {
    session.gravityFlipped = !session.gravityFlipped;
    session.world.gravity = session.gravityFlipped ? -GRAVITY : GRAVITY;
    sfx.pop(session.audio);
    announce(session.gravityFlipped ? 'Gravity flipped!' : 'Gravity normal.');
  },
  toMenu() {
    showScreen('menu');
    buildDiorama();
  },
  replay() {
    if (session.challenge) session.startChallenge(session.challenge);
    else session.startSandbox();
    showScreen('play');
  },
};

document.getElementById('undo-btn').addEventListener('click', ui.undo);
document.getElementById('clear-btn').addEventListener('click', ui.clearPlayer);
document.getElementById('pause-btn').addEventListener('click', ui.togglePause);
document.getElementById('flip-btn').addEventListener('click', ui.flipGravity);
document.getElementById('slowmo-btn').addEventListener('click', () => {
  session.slowmo = !session.slowmo;
  document.getElementById('slowmo-btn').classList.toggle('active', session.slowmo);
});
document.getElementById('sound-btn').addEventListener('click', () => {
  session.audio.enabled = !session.audio.enabled;
  document.getElementById('sound-btn').textContent = session.audio.enabled ? 'Sound' : 'Muted';
});
document.getElementById('menu-btn').addEventListener('click', ui.toMenu);
document.getElementById('help-btn').addEventListener('click', () => {
  session.returnTo = session.screen;
  showScreen('help');
});
document.getElementById('help-close').addEventListener('click', () => showScreen(session.returnTo || 'menu'));
document.getElementById('sound-top-btn').addEventListener('click', () => {
  session.audio.enabled = !session.audio.enabled;
  document.getElementById('sound-top-btn').textContent = session.audio.enabled ? 'Sound' : 'Muted';
  document.getElementById('sound-btn').textContent = session.audio.enabled ? 'Sound' : 'Muted';
});
document.getElementById('play-sandbox').addEventListener('click', () => {
  session.startSandbox();
  showScreen('play');
});
document.getElementById('win-replay').addEventListener('click', ui.replay);
document.getElementById('win-next').addEventListener('click', ui.nextChallenge);
document.getElementById('win-menu').addEventListener('click', ui.toMenu);

const challengeListEl = document.getElementById('challenge-list');
for (const c of CHALLENGES) {
  const button = document.createElement('button');
  button.className = 'challenge-item';
  button.innerHTML = `<b>${c.name}</b><span>${c.tagline} — par ${c.par} for ★★★</span>`;
  button.addEventListener('click', () => {
    session.startChallenge(c.id);
    showScreen('play');
  });
  challengeListEl.appendChild(button);
}

const input = createInput(session, canvas, ui);

// ---- menu diorama: a living scene behind the title -------------------------
let diorama = null;
function buildDiorama() {
  const world = createWorld();
  const s = { world, zones: [], banner: null, flags: {} };
  CHALLENGE_DEFS.castle.setup(s);
  makeWrecker(world, 1050, 30, 150);
  makeWell(world, 620, 230);
  makeBalloon(world, 300, 200, { playerPlaced: true });
  makeBalloon(world, 340, 170, { playerPlaced: true });
  diorama = { world, fx: createEffects(), bornAt: performance.now() };
  session.diorama = diorama;
}

// ---- the loop --------------------------------------------------------------
let last = performance.now();
let accumulator = 0;

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min((now - last) / 1000, 0.25);
  last = now;
  session.time += dt;
  if (session.screen === 'menu') {
    if (!diorama) buildDiorama();
    if (now - diorama.bornAt > 22000) buildDiorama();
    stepWorld(diorama.world, STEP);
    stepEffects(diorama.fx, STEP);
    drawScene(ctx, { world: diorama.world, zones: [], fx: diorama.fx, challenge: null, drag: null }, now / 1000);
    return;
  }
  if (session.screen !== 'play') return;
  applyGrab(input, session.world);
  if (!session.paused) {
    if (session.challenge && session.challengeState) {
      const def = CHALLENGE_DEFS[session.challenge];
      if (def.update) def.update(session, session.challengeState);
    }
    accumulator += dt;
    const scale = session.slowmo ? 0.35 : 1;
    while (accumulator >= STEP) {
      stepWorld(session.world, STEP * scale);
      accumulator -= STEP;
    }
    processEvents(session.world, session.fx, session.audio, session.flags);
    stepEffects(session.fx, dt);
    if (session.challenge && !session.won && session.challengeState) {
      const result = CHALLENGE_DEFS[session.challenge].check(session, session.challengeState);
      document.getElementById('progress').textContent = result.text;
      if (result.won) showWin();
    }
  }
  drawScene(ctx, session, now / 1000);
}

// ---- shots -----------------------------------------------------------------
if (shotName) {
  const shotSession = session;
  stageShot(shotName, shotSession);
  showScreen('play');
  let painted = 0;
  function paint() {
    drawScene(ctx, shotSession, 1.6);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
} else {
  buildDiorama();
  showScreen('menu');
  requestAnimationFrame(frame);
}
