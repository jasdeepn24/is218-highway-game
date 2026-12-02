import { describe, it, expect } from 'vitest';
import { createGame, step, togglePause, DURATION, MAX_SPEED, ROAD_LIMIT } from './game.js';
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
    expect(game.speed).toBe(40);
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
    expect(game.x).toBe(x);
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
  it('ends at 20 seconds, freezes the result, and resets for replay', () => {
    const game = running();
    advance(game, 20, { accelerate: true });
    expect(game.status).toBe('over');
    expect(game.reason).toBe('finished');
    expect(game.elapsed).toBe(20);
    const score = game.score;
    advance(game, 2, { accelerate: true });
    expect(game.score).toBe(score);
    const replay = createGame();
    expect(replay).toMatchObject({ score: 0, elapsed: 0, obstacles: [], nextId: 0, status: 'ready' });
    replay.status = 'running';
    step(replay, {}, 1 / 60, () => 0.5);
    expect(replay.obstacles.map(car => car.id)).toEqual([0, 1, 2]);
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
    expect(game.obstacles[0].z - previousZ).toBeCloseTo(12);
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
    expect(game.obstacles.every(car => car.z < -39 && car.speed >= 14 && car.speed <= 24)).toBe(true);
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
