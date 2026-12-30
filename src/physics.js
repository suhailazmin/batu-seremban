import RAPIER from '@dimforge/rapier3d-compat';
import { AREA, FLOOR, SCATTER, STONE_GAP, STONE_R } from './config.js';

export const STEP = 1 / 60;
export const initPhysics = () => RAPIER.init();

// Runs a whole throw and records it, so the game can play it back.
// It stops after every step, so a long job can be spread over many frames. finish() runs it in one go.
// bodies: [{ hull, pos, quat, vel, spin }]
function* simulate(bodies, walls) {
  const world = new RAPIER.World({ x: 0, y: -FLOOR.gravity, z: 0 });
  world.timestep = STEP;
  const wall = (hx, hy, hz, x, y, z) =>
    world.createCollider(RAPIER.ColliderDesc.cuboid(hx, hy, hz).setTranslation(x, y, z).setFriction(FLOOR.friction));
  wall(20, 1, 20, 0, -1, 0);
  if (walls) {
    wall(0.2, 5, 9, -AREA.x - 0.5, 5, 0);
    wall(0.2, 5, 9, AREA.x + 0.5, 5, 0);
    wall(9, 5, 0.2, 0, 5, AREA.back - 0.5);
  }
  const rigid = bodies.map((b) => {
    const body = world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(b.pos.x, b.pos.y, b.pos.z)
        .setRotation(b.quat)
        .setLinvel(b.vel.x, b.vel.y, b.vel.z)
        .setAngvel(b.spin)
        .setLinearDamping(FLOOR.slow)
        .setAngularDamping(FLOOR.slowSpin),
    );
    world.createCollider(
      RAPIER.ColliderDesc.convexHull(b.hull).setFriction(FLOOR.friction).setRestitution(FLOOR.bounce),
      body,
    );
    return body;
  });

  const frames = [];
  const clicks = [];
  let before = bodies.map((b) => b.vel.y);
  for (let i = 0; i < 300; i++) {
    frames.push(rigid.map((r) => ({ p: r.translation(), q: r.rotation() })));
    world.step();
    const now = rigid.map((r) => r.linvel().y);
    if (now.some((v, k) => before[k] < -1 && v > before[k] + 0.8)) clicks.push(i * STEP);
    before = now;
    yield;
    if (i > 20 && rigid.every((r) => r.isSleeping() || Math.hypot(...Object.values(r.linvel())) < 0.08)) break;
  }
  world.free();
  return { frames, clicks };
}

function finish(job) {
  let step;
  do step = job.next(); while (!step.done);
  return step.value;
}

// How bad a layout is: stones out of the area, or stacked on each other. 0 = fair.
export function layoutProblems(points) {
  let bad = 0;
  points.forEach((a, i) => {
    if (Math.abs(a.x) > AREA.x || a.z > AREA.front || a.z < AREA.back) bad++;
    for (const b of points.slice(i + 1)) if (Math.hypot(a.x - b.x, a.z - b.z) < STONE_R * STONE_GAP) bad++;
  });
  return bad;
}

const rand = (a, b) => a + Math.random() * (b - a);

// Re-rolls the throw until the layout is fair to play.
function* rollScatter(hulls, power) {
  let best;
  const spread = SCATTER.side + power * SCATTER.sidePower;
  const [slowest, fastest] = SCATTER.forward;
  for (let attempt = 0; attempt < 40; attempt++) {
    const sim = yield* simulate(
      hulls.map((hull, i) => ({
        hull,
        pos: { x: ((i % 3) - 1) * 0.55, y: 1 + Math.floor(i / 3) * 0.55, z: 2.3 },
        quat: { x: 0, y: 0, z: 0, w: 1 },
        vel: { x: rand(-spread, spread), y: rand(...SCATTER.lift), z: -rand(slowest, fastest + power * SCATTER.forwardPower) },
        spin: { x: rand(...SCATTER.spinX), y: rand(...SCATTER.spinY), z: rand(...SCATTER.spinZ) },
      })),
      true,
    );
    const bad = layoutProblems(sim.frames.at(-1).map((f) => f.p));
    if (!best || bad < best.bad) best = { ...sim, bad };
    if (!bad) break;
  }
  return best;
}

export const scatter = (hulls, power) => finish(rollScatter(hulls, power));
export const drop = (bodies) => finish(simulate(bodies, false));

// Keeps one fair throw ready for each strength, so a swipe does not have to wait for the physics.
const STRENGTHS = [1, 0.75, 0.5, 0.25, 0]; // hardest first: most swipes are hard
const PREPARE_MS = 6; // how much of a frame prepare() may use
export function createThrows(hulls) {
  const start = (power) => ({ power, work: rollScatter(hulls, power), result: null });
  const jobs = STRENGTHS.map(start);
  return {
    // Call this every frame while the game is calm.
    prepare() {
      const stop = performance.now() + PREPARE_MS;
      for (const job of jobs) {
        while (!job.result) {
          if (performance.now() >= stop) return;
          job.result = job.work.next().value ?? null;
        }
      }
    },
    // The throw nearest to this power (0 to 1). If it is not ready, one of nearly the same strength will do.
    // Only when there is none of those either is the rest worked out now.
    take(power) {
      const gap = (job) => Math.abs(job.power - power);
      const byGap = [...jobs].sort((a, b) => gap(a) - gap(b));
      const job = byGap.find((j) => j.result && gap(j) <= 0.375) ?? byGap[0];
      const result = job.result ?? finish(job.work);
      jobs[jobs.indexOf(job)] = start(job.power);
      return result;
    },
  };
}
