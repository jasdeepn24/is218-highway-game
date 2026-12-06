import { drive } from '../scripts/traffic-driver.mjs';
import { describe, it, expect } from 'vitest';
import { createGame, step, togglePause, DURATION, MAX_SPEED, ROAD_LIMIT, TRAFFIC } from './game.js';
const running = () => ({ ...createGame(), status: 'running', spawnIn: 100 });
function advance(game, seconds, input = {}, hz = 60) {
  for (let i = 0; i < Math.round(seconds * hz); i++) step(game, input, 1 / hz, () => 0);
}
describe('highway rules', () => {
  it('accelerates, brakes, clamps steering and scores distance', () => {
    const game = running();
    advance(game, 2.5, { accelerate: true, steer: 1 });
    expect(game.speed).toBeGreaterThan(39);
    advance(game, 1.5, { accelerate: true, steer: 1 });
    expect(game.speed).toBe(MAX_SPEED);
    expect(game.x).toBe(ROAD_LIMIT);
    expect(game.score).toBe(Math.floor(game.distance));
    expect(game.score).toBeGreaterThan(90);
    advance(game, 2, { brake: true });
    expect(game.speed).toBe(0);
  });
  it('responds to steering at low speed and stops moving sideways on release', () => {
    const game = running();
    advance(game, 0.4, { accelerate: true, steer: 1 });
    expect(game.x).toBeGreaterThan(0.25);
    const x = game.x;
    advance(game, 0.3, { accelerate: true, brake: true });
    expect(game.x).toBeGreaterThan(x);
    expect(game.x - x).toBeLessThan(0.15);
    expect(game.speed).toBe(0);
  });

  it('freezes everything when paused and resumes', () => {
    const game = running();
    game.obstacles = [{ id: 0, x: 3.5, z: -35, speed: 16 }];
    advance(game, 1, { accelerate: true });
    togglePause(game);
    const snapshot = structuredClone(game);
    advance(game, 5, { accelerate: true });
    expect(game).toEqual(snapshot);
    togglePause(game);
    advance(game, 1);
    expect(game.elapsed).toBeGreaterThan(snapshot.elapsed);
    expect(game.obstacles[0].z).not.toBe(snapshot.obstacles[0].z);
  });
  it('ends at 60 seconds, freezes the result, and resets for replay', () => {
    const game = running();
    advance(game, DURATION, { accelerate: true });
    expect(game.status).toBe('over');
    expect(game.reason).toBe('finished');
    expect(game.elapsed).toBe(DURATION);
    const score = game.score;
    advance(game, 2, { accelerate: true });
    expect(game.score).toBe(score);
    const replay = createGame();
    expect(replay).toMatchObject({ score: 0, elapsed: 0, obstacles: [], nextId: 0, status: 'ready' });
    replay.status = 'running';
    step(replay, {}, 1 / 60, () => 0.5);
    expect(replay.obstacles.map(car => car.id).sort()).toEqual([0, 1, 2]);
  });
  it('detects collisions but allows adjacent lanes', () => {
    const game = running();
    game.obstacles = [{ id: 0, x: 3.5, z: -2.5, speed: 16 }];
    step(game, {}, 1 / 60);
    expect(game.status).toBe('running');
    game.obstacles[0].x = 0;
    step(game, {}, 1 / 60);
    expect(game.reason).toBe('collision');
  });
  it('moves traffic forward at a stop and closes the gap only when the player is faster', () => {
    const game = running();
    game.obstacles = [{ id: 0, x: -3.5, z: -40, speed: 16 }];
    step(game, {}, 0.5);
    expect(game.obstacles[0].z).toBe(-48);
    game.speed = 12;
    step(game, { accelerate: true }, 0.1);
    expect(game.obstacles[0].z).toBeLessThan(-48);
    const previousZ = game.obstacles[0].z;
    game.speed = MAX_SPEED;
    step(game, { accelerate: true }, 0.5);
    expect(game.obstacles[0].z - previousZ).toBeCloseTo((MAX_SPEED - 16) * 0.5);
  });

  it('detects swept collisions from both directions', () => {
    const catchingUp = running();
    catchingUp.speed = MAX_SPEED;
    catchingUp.obstacles = [{ id: 0, x: 0, z: -10, speed: 14 }];
    step(catchingUp, { accelerate: true }, 1);
    expect(catchingUp.reason).toBe('collision');

    const overtaken = running();
    overtaken.obstacles = [{ id: 0, x: 0, z: 8, speed: 24 }];
    step(overtaken, {}, 1);
    expect(overtaken.reason).toBe('collision');
  });

  it('does not count a lane crossing after the longitudinal collision window', () => {
    const game = running();
    game.speed = MAX_SPEED;
    game.x = -3.5;
    game.obstacles = [{ id: 0, x: 0, z: -4, speed: 14 }];
    step(game, { accelerate: true, steer: 1 }, 0.5);
    expect(game.x).toBeGreaterThan(-1.65);
    expect(game.status).toBe('running');
  });

  it('starts with three staggered cars, even if the random source repeats', () => {
    const game = createGame();
    game.status = 'running';
    step(game, {}, 1 / 60, () => 0.5);
    expect(game.obstacles.map(car => car.x).sort((a, b) => a - b)).toEqual([-3.5, 0, 3.5]);
    expect(game.obstacles.every(car => car.z < -39 && car.speed >= 17 && car.speed <= 27)).toBe(true);
  });

  it.each([1, 5, 42])('keeps traffic spaced and a full-speed route playable (seed %i)', seed => {
    let state = seed;
    const random = () => {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
      return state / 2 ** 32;
    };
    const game = createGame();
    game.status = 'running';
    let lane = 0;
    let nearestGap = Infinity;
    let longestEmptyStretch = 0;
    let emptyTime = 0;
    const seen = new Map();
    for (let frame = 0; frame < DURATION * 60 && game.status === 'running'; frame++) {
      if (Math.abs(lane - game.x) < 0.15
          && game.obstacles.some(car => car.x === lane && car.z > -36 && car.z < 6)) {
        const openLane = [lane - 3.5, lane + 3.5].find(x => Math.abs(x) <= 3.5
          && !game.obstacles.some(car => car.x === x && car.z > -24 && car.z < 8));
        if (openLane !== undefined) lane = openLane;
      }
      const steer = Math.abs(lane - game.x) < 0.12 ? 0 : Math.sign(lane - game.x);
      step(game, { accelerate: true, steer }, 1 / 60, random);
      const cars = [...game.obstacles].sort((a, b) => a.z - b.z);
      for (const car of cars) seen.set(car.id, car);
      nearestGap = Math.min(nearestGap, ...cars.slice(1).map((car, i) => car.z - cars[i].z));
      emptyTime = cars.some(car => car.z < 0 && car.z > -105) ? 0 : emptyTime + 1 / 60;
      longestEmptyStretch = Math.max(longestEmptyStretch, emptyTime);
    }
    const speeds = [...seen.values()].map(car => car.speed);
    expect(Math.max(...speeds) - Math.min(...speeds)).toBeGreaterThan(2);
    expect(seen.size).toBeGreaterThanOrEqual(13);
    expect(nearestGap).toBeGreaterThanOrEqual(21 - 1e-6);
    expect(longestEmptyStretch).toBeLessThan(1);
    expect(game).toMatchObject({ status: 'over', reason: 'finished', elapsed: DURATION });
    expect(game.score).toBeLessThanOrEqual(MAX_SPEED * DURATION);
  });

  it('keeps distance within 1% across frame rates', () => {
    const a = running(), b = running();
    advance(a, 10, { accelerate: true }, 30);
    advance(b, 10, { accelerate: true }, 60);
    expect(Math.abs(a.distance - b.distance) / b.distance).toBeLessThan(0.01);
  });
});

it('preserves the three existing traffic presets', () => {
  expect(TRAFFIC.light).toEqual({ gap: 32, spawnInterval: 0.9, minSpeed: 19, maxSpeed: 29 });
  expect(TRAFFIC.medium).toEqual({ gap: 24, spawnInterval: 0.55, minSpeed: 17, maxSpeed: 27 });
  expect(TRAFFIC.heavy).toEqual({ gap: 21, spawnInterval: 0.36, minSpeed: 20, maxSpeed: 32, queueGap: 3 });
});

it('orders traffic density across 100 matched seeds while preserving passing space', () => {
  const means = [];
  for (const [traffic, minimumGap] of [['light', 32], ['medium', 24], ['heavy', 21]]) {
    let nearbyCars = 0;
    let peakCars = 0;
    let laneChanges = 0;
    for (let seed = 1; seed <= 100; seed++) {
      let state = seed;
      const random = () => {
        state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
        return state / 2 ** 32;
      };
      const game = createGame({ traffic });
      game.status = 'running';
      let lane = 0;
      let tightest = Infinity;
      for (let frame = 0; frame < 3600; frame++) {
        // React to the nearest oncoming encounter; steer only into a clear adjacent lane.
        const danger = game.obstacles.some(c => c.x === lane && c.z > -31 && c.z < 4);
        if (danger && Math.abs(lane - game.x) < 0.15) {
          const next = [lane - 3.5, lane + 3.5].find(x => Math.abs(x) <= 3.5 &&
            !game.obstacles.some(c => c.x === x && c.z > -22 && c.z < 6));
          if (next !== undefined) {
            lane = next;
            laneChanges++;
          }
        }
        const firstNewId = game.nextId;
        step(game, { accelerate: true, steer: Math.abs(lane - game.x) < 0.12 ? 0 : Math.sign(lane - game.x) }, 1 / 60, random);
        peakCars = Math.max(peakCars, game.obstacles.length);
        for (const [i, car] of game.obstacles.entries()) {
          if (car.id >= firstNewId) expect(car.z).toBeLessThanOrEqual(firstNewId === 0 ? -40 : -113);
          if (car.z < 0 && car.z > -105) nearbyCars++;
          if (i) tightest = Math.min(tightest, car.z - game.obstacles[i - 1].z);
        }
      }
      expect(game.reason, traffic + ' seed ' + seed).toBe('finished');
      expect(tightest).toBeGreaterThanOrEqual(minimumGap - 1e-6);
    }
    // The active road spans 186 m. Even the tightest pack must stay bounded.
    expect(peakCars).toBeLessThanOrEqual(1 + Math.floor(186 / minimumGap));
    console.info(traffic, { peakCars, laneChangesPerRun: laneChanges / 100 });
    means.push(nearbyCars / (100 * 3600));
  }
  expect(means[1]).toBeGreaterThan(means[0] * 1.15);
  expect(means[2]).toBeGreaterThan(means[1] * 1.15);
  console.info('Mean cars in the next 105 m (Light, Medium, Heavy):', means.map(n => n.toFixed(2)).join(', '));
});

it('ramps a steering tap, settles after release, and reverses promptly at 180 km/h', () => {
  const game = running();
  game.speed = MAX_SPEED;
  const tick = steer => step(game, { accelerate: true, steer }, 1 / 60);
  tick(1);
  expect(game.steer).toBeGreaterThan(0);
  expect(game.x).toBeLessThan(0.04);
  for (let i = 0; i < 15; i++) tick(1);
  expect(game.steer).toBeGreaterThan(0.97);
  const heldX = game.x;
  tick(0);
  expect(game.steer).toBeGreaterThan(0);
  expect(game.steer).toBeLessThan(0.7);
  for (let i = 0; i < 12; i++) tick(0);
  expect(game.steer).toBe(0);
  expect(game.x - heldX).toBeLessThan(0.22);
  for (let i = 0; i < 12; i++) tick(1);
  tick(-1);
  expect(game.steer).toBeGreaterThan(-1);
  tick(-1);
  expect(game.steer).toBeLessThan(0);
  const reversalX = game.x;
  tick(-1);
  expect(game.x).toBeLessThan(reversalX);
});

it.each([false, true])('Heavy opening: braking-free escape with steering=%s', steer => {
  const game = createGame({ traffic: 'heavy' });
  Object.assign(game, { status: 'running', spawnIn: 100, speed: MAX_SPEED,
    obstacles: [{ id: 1, x: 3.5, z: -55, speed: 24 }, { id: 2, x: 0, z: -30, speed: 20 }] });
  for (let i = 0; i < 75; i++) step(game, { accelerate: true, steer: steer && game.x > -3.5 ? -1 : 0 }, 1 / 60);
  expect(game.status).toBe(steer ? 'running' : 'over');
  if (!steer) expect(game.reason).toBe('collision');
});

it('keeps Extreme passable after a one-second delay across 100 fixed seeds', () => {
  let encounters = 0, brakingRuns = 0, finished = 0, fixedFinishes = 0, steeringFinishes = 0;
  for (let seed = 1; seed <= 100; seed++) {
    const result = drive({ createGame, step }, 'extreme', seed, 'delayed');
    encounters += Number(result.encounter);
    brakingRuns += Number(result.brakes > 0);
    finished += Number(result.finished);
    fixedFinishes += Number(drive({ createGame, step }, 'extreme', seed, 'fixed').finished);
    steeringFinishes += Number(drive({ createGame, step }, 'extreme', seed, 'steer').finished);
    expect(result.minWindow).toBeGreaterThanOrEqual(1);
    expect(result.minGap).toBeGreaterThanOrEqual(7 - 1e-8);
    expect(result.sameLaneGap).toBeGreaterThanOrEqual(30 - 1e-8);
    expect(result.peak).toBeLessThanOrEqual(11);
  }
  expect(encounters).toBeGreaterThanOrEqual(90);
  expect(brakingRuns).toBeGreaterThanOrEqual(90);
  expect(finished).toBeGreaterThanOrEqual(95);
  expect(fixedFinishes).toBe(0);
  expect(steeringFinishes).toBeLessThan(100);
});
