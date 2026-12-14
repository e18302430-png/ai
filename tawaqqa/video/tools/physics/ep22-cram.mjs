// Ep22 «بتحشر فصلين جداد… اللي ذاكرته من بدري بيتزحلق»: old note cards rest on a shelf (the head). Two new chapters are
// shoved in from the top right (scripted pushers) and the real physics decides how the old notes slide off the left edge.
// Baked by tools/rapier_bake.mjs → public/ep22/cram.json.
const cards = [];
const W = 250, Hh = 84;
for (let row = 0; row < 3; row++) for (let col = 0; col < 2; col++) cards.push({ id: `old${row * 2 + col}`, x: 560 + (col ? 132 : -132), y: 1256 - row * (Hh + 2), w: W, h: Hh, density: 0.6, friction: 0.3, restitution: 0.1 });
export default {
  fps: 30,
  seconds: 6,
  gravity: 14,
  statics: [
    { x: 560, y: 1320, w: 680, h: 24 },            // shelf: open on the left
    { x: 912, y: 1220, w: 24, h: 220 },            // right wall
    { x: 540, y: 2600, w: 4000, h: 40 },           // far floor (offscreen)
  ],
  bodies: [
    ...cards,
    { id: "new1", w: 340, h: 140, path: [[0.0, 720, -260, 0.08], [0.35, 720, -260, 0.08], [0.85, 720, 1080, 0.0], [1.3, 520, 1236, 0.0], [6, 520, 1236, 0]] },
    { id: "new2", w: 340, h: 140, path: [[0.0, 740, -300, -0.1], [1.25, 740, -300, -0.1], [1.75, 740, 1000, 0.0], [2.2, 720, 1094, 0.0], [6, 720, 1094, 0]] },
  ],
};
