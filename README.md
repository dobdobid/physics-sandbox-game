[![make.fun](https://make.fun/badge/best-physics-sandbox-game-20261129-0300.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)
[![rank](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/dobdobid/physics-sandbox-game/rank.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)
[![reward](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/dobdobid/physics-sandbox-game/reward.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)

# Tumbleworks — a physics sandbox

Build it, break it, build it better. Tumbleworks is a 2D physics sandbox that runs
entirely from static files: a hand-written verlet / position-based-dynamics engine
(particles + distance constraints, Coulomb friction, restitution, particle–segment
collisions) powers 18 tools and 7 challenges.

## Tools

Hand, Steel / Wood / Bouncy / Glass Ball, Crate, TNT Crate, Beam, Glass Pane, Rope,
Wrecker, Balloon, Gravity Well, Portal (A ↔ B), Magnet (steel only), Bounce Pad,
Bomb, Eraser — plus pause, slow motion, gravity flip, 40-step undo, clear, and
synthesized WebAudio sounds (no audio files).

## The fun bits

- Glass shatters into shards on a hard hit; a fragile egg cracks over 260 px/s.
- TNT chains: one blast sets off nearby TNT 0.14 s later.
- Three balloons lift a crate; balloons tie themselves to whatever is near.
- Portals teleport anything, gravity wells bend every trajectory, magnets drag steel.
- Combo counter, screen shake, dust, sparks and confetti; a living diorama (a castle,
  a swinging wrecker, balloons, a gravity well) plays behind the title screen.

## Challenges

Topple the Tower · Bridge the Gap · Star in the Zone · Wreck the Castle ·
Reach the Sky · Egg Drop · Balloon Lift — each with a par for three stars and a
win panel with Replay / Next.

## Play

```sh
node serve.ts
# open http://localhost:8080
```

## Hand in

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

Screenshots are deterministic renders of the game itself:
`?shot=cover|build|portal|balloon&seed=1` stages each scene and sets
`window.__shotReady`.
