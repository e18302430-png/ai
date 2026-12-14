// Deterministic Rapier (2D) bake for Remotion: step a fixed-timestep simulation from frame 0 and save every
// body's position/rotation per video frame, so any frame renders the same in any order.
//   node tools/rapier_bake.mjs <scene.mjs> <out.json>
// scene.mjs default-exports { fps, seconds, gravity, statics:[{x,y,w,h,rot?}], bodies:[{id,x,y,w,h,at?,vx?,vy?,av?,density?,restitution?,friction?}] }
// A body with `path: [[t, x, y, rot], …]` is a scripted pusher (kinematic: infinite mass, follows the path, shoves the others).
// Units: pixels (1 px = 1/100 m inside the sim). y grows downward like the screen. `at` = drop time (s): before it the body is frozen in place.
import RAPIER from "@dimforge/rapier2d-compat";
import { writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";

const [, , sceneFile, out] = process.argv;
const scene = (await import(pathToFileURL(resolve(sceneFile)).href)).default;
await RAPIER.init();
const S = 100; // px per metre
const world = new RAPIER.World({ x: 0, y: (scene.gravity ?? 9.81) });
world.timestep = 1 / 240;
for (const s of scene.statics) {
  const b = world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(s.x / S, s.y / S).setRotation(s.rot ?? 0));
  world.createCollider(RAPIER.ColliderDesc.cuboid(s.w / 2 / S, s.h / 2 / S).setFriction(s.friction ?? 0.6), b);
}
const bodies = scene.bodies.map((d) => {
  if (d.path) [, d.x, d.y, d.rot] = d.path[0];
  const desc = d.path || (d.at ?? 0) > 0 ? RAPIER.RigidBodyDesc.kinematicPositionBased() : RAPIER.RigidBodyDesc.dynamic();
  const b = world.createRigidBody(desc.setTranslation(d.x / S, d.y / S).setRotation(d.rot ?? 0));
  world.createCollider(RAPIER.ColliderDesc.cuboid(d.w / 2 / S, d.h / 2 / S).setDensity(d.density ?? 1).setRestitution(d.restitution ?? 0.15).setFriction(d.friction ?? 0.5), b);
  return { d, b, live: !d.path && !((d.at ?? 0) > 0) };
});
const frames = Math.round(scene.fps * scene.seconds);
const sub = Math.round(240 / scene.fps);
const lerp = (a, b, k) => a + (b - a) * k;
const smooth = (k) => k * k * (3 - 2 * k);
const along = (path, t) => {
  if (t <= path[0][0]) return path[0];
  for (let i = 1; i < path.length; i++) if (t <= path[i][0]) { const [a, b] = [path[i - 1], path[i]]; const k = smooth((t - a[0]) / (b[0] - a[0])); return [t, lerp(a[1], b[1], k), lerp(a[2], b[2], k), lerp(a[3] ?? 0, b[3] ?? 0, k)]; }
  return path[path.length - 1];
};
const track = Object.fromEntries(scene.bodies.map((d) => [d.id, []]));
for (let f = 0; f < frames; f++) {
  const t = f / scene.fps;
  for (const o of bodies) {
    if (!o.live && !o.d.path && t >= o.d.at) {
      o.b.setBodyType(RAPIER.RigidBodyType.Dynamic, true);
      o.b.setLinvel({ x: (o.d.vx ?? 0) / S, y: (o.d.vy ?? 0) / S }, true);
      o.b.setAngvel(o.d.av ?? 0, true);
      o.live = true;
    }
  }
  for (const o of bodies) { const p = o.b.translation(); track[o.d.id].push([+(p.x * S).toFixed(1), +(p.y * S).toFixed(1), +o.b.rotation().toFixed(4)]); }
  for (let i = 0; i < sub; i++) {
    const ts = t + (i + 1) / (sub * scene.fps);
    for (const o of bodies) if (o.d.path) { const [, x, y, r] = along(o.d.path, ts); o.b.setNextKinematicTranslation({ x: x / S, y: y / S }); o.b.setNextKinematicRotation(r ?? 0); }
    world.step();
  }
}
writeFileSync(out, JSON.stringify({ fps: scene.fps, frames, track }));
console.log(`${out}: ${scene.bodies.length} bodies × ${frames} frames`);
