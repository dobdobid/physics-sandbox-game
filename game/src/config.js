// Tumbleworks: shared constants for the physics sandbox.
export const VIEW_W = 1280;
export const VIEW_H = 642; // scene height; the page is 1280x800 with a top bar and toolbar
export const GROUND_Y = 600;
export const STEP = 1 / 60;
export const GRAVITY = 980; // px/s^2, downward
export const MAX_PARTS = 400;

// Materials: restitution, friction, density (mass per particle), colour hints.
export const MATERIALS = {
  steel: { rest: 0.25, fric: 0.45, density: 3.0 },
  wood: { rest: 0.3, fric: 0.6, density: 1.0 },
  bouncy: { rest: 0.88, fric: 0.25, density: 0.8 },
  glass: { rest: 0.15, fric: 0.2, density: 0.7 },
  stone: { rest: 0.1, fric: 0.7, density: 2.2 },
  tnt: { rest: 0.3, fric: 0.6, density: 1.1 },
  egg: { rest: 0.1, fric: 0.4, density: 0.6 },
  star: { rest: 0.4, fric: 0.5, density: 1.0 },
  rope: { rest: 0.0, fric: 0.1, density: 0.2 },
};

// The 18 tools, in toolbar order (two rows of nine).
export const TOOLS = [
  { id: 'hand', name: 'Hand', key: '`' },
  { id: 'steel', name: 'Steel Ball', key: '1' },
  { id: 'wood', name: 'Wood Ball', key: '2' },
  { id: 'bouncy', name: 'Bouncy Ball', key: '3' },
  { id: 'glass', name: 'Glass Ball', key: '4' },
  { id: 'crate', name: 'Crate', key: '5' },
  { id: 'tnt', name: 'TNT Crate', key: '6' },
  { id: 'beam', name: 'Beam', key: '7' },
  { id: 'pane', name: 'Glass Pane', key: '8' },
  { id: 'rope', name: 'Rope', key: '9' },
  { id: 'wrecker', name: 'Wrecker', key: '0' },
  { id: 'balloon', name: 'Balloon', key: 'b' },
  { id: 'well', name: 'Gravity Well', key: 'g' },
  { id: 'portal', name: 'Portal', key: 'p' },
  { id: 'magnet', name: 'Magnet', key: 'm' },
  { id: 'pad', name: 'Bounce Pad', key: 'k' },
  { id: 'bomb', name: 'Bomb', key: 'x' },
  { id: 'eraser', name: 'Eraser', key: 'e' },
];

export const TOOL_BY_ID = Object.fromEntries(TOOLS.map((t) => [t.id, t]));
export const TOOL_BY_KEY = Object.fromEntries(TOOLS.map((t) => [t.key, t]));

// Challenge roster: id, name, tagline, par (parts for 3 stars).
export const CHALLENGES = [
  { id: 'topple', name: 'Topple the Tower', tagline: 'Knock the tower flat', par: 2 },
  { id: 'bridge', name: 'Bridge the Gap', tagline: 'Build a bridge and roll the crate across', par: 3 },
  { id: 'star', name: 'Star in the Zone', tagline: 'Rest the star ball inside the gold ring', par: 2 },
  { id: 'castle', name: 'Wreck the Castle', tagline: 'Smash 75% of the castle down', par: 3 },
  { id: 'sky', name: 'Reach the Sky', tagline: 'Get any part above the sky line', par: 3 },
  { id: 'egg', name: 'Egg Drop', tagline: 'Catch the egg without cracking it', par: 3 },
  { id: 'balloon', name: 'Balloon Lift', tagline: 'Float the crate up onto the high shelf', par: 3 },
];
