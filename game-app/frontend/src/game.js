export const DURATION = 20;
export const MAX_SPEED = 40;
export const ROAD_LIMIT = 4.8;

const LANES = [-3.5, 0, 3.5];
const MIN_TRAFFIC_GAP = 21;
const MIN_TRAFFIC_SPEED = 14;
const MAX_TRAFFIC_SPEED = 24;
const TRAFFIC_HORIZON = -156;
const TRAFFIC_REAR_LIMIT = 30;
const COLLISION_DEPTH = 3.2;
const COLLISION_WIDTH = 1.65;

export function createGame() {
  return {
    status: 'ready', elapsed: 0, distance: 0, score: 0, speed: 0, x: 0, steer: 0,
    obstacles: [], spawnIn: 0, nextId: 0, lastLane: null, reason: '',
  };
}

export function togglePause(game) {
  if (game.status === 'running') game.status = 'paused';
  else if (game.status === 'paused') game.status = 'running';
}

function spawnTraffic(game, z, random) {
  const laneCounts = [0, 0, 0];
  const timeLeft = DURATION - game.elapsed;
  let minSpeed = MIN_TRAFFIC_SPEED;
  let maxSpeed = MAX_TRAFFIC_SPEED;
  for (const car of game.obstacles) {
    const gap = Math.abs(car.z - z);
    if (gap < MIN_TRAFFIC_GAP) return false;
    // Stagger all lanes longitudinally. Keep the gap even if two cars close on each other.
    const allowedClosingSpeed = (gap - MIN_TRAFFIC_GAP) / timeLeft;
    if (z < car.z) minSpeed = Math.max(minSpeed, car.speed - allowedClosingSpeed);
    else maxSpeed = Math.min(maxSpeed, car.speed + allowedClosingSpeed);
    laneCounts[LANES.indexOf(car.x)]++;
  }
  if (minSpeed > maxSpeed) return false;

  const otherLanes = LANES.filter(x => x !== game.lastLane);
  const leastTraffic = Math.min(...otherLanes.map(x => laneCounts[LANES.indexOf(x)]));
  const lanes = otherLanes.filter(x => laneCounts[LANES.indexOf(x)] === leastTraffic);
  const x = lanes[Math.floor(random() * lanes.length)];
  game.obstacles.push({ id: game.nextId++, x, z, speed: minSpeed + random() * (maxSpeed - minSpeed) });
  game.lastLane = x;
  return true;
}

function hitsPlayer(car, previousZ, previousX, currentX) {
  const low = Math.min(previousZ, car.z);
  const high = Math.max(previousZ, car.z);
  if (low >= COLLISION_DEPTH || high <= -COLLISION_DEPTH) return false;

  // Only consider lateral overlap while the cars also overlap longitudinally.
  const travel = high - low;
  const enter = travel ? Math.max(0, (-COLLISION_DEPTH - low) / travel) : 0;
  const exit = travel ? Math.min(1, (COLLISION_DEPTH - low) / travel) : 1;
  const [startX, endX] = previousZ <= car.z ? [previousX, currentX] : [currentX, previousX];
  const entryX = startX + (endX - startX) * enter;
  const exitX = startX + (endX - startX) * exit;
  return Math.min(entryX, exitX) < car.x + COLLISION_WIDTH
    && Math.max(entryX, exitX) > car.x - COLLISION_WIDTH;
}

// Pure simulation boundary. The UI calls this at a fixed 60 Hz.
export function step(game, input, dt, random = Math.random) {
  if (game.status !== 'running' || dt <= 0) return;
  dt = Math.min(dt, DURATION - game.elapsed);
  const previousX = game.x;
  const speedRatio = game.speed / MAX_SPEED;
  const acceleration = input.brake ? -31 : input.accelerate ? 18 - 4 * speedRatio : -3.6;
  game.speed = Math.max(0, Math.min(MAX_SPEED, game.speed + acceleration * dt));
  const steer = input.steer || 0;
  game.steer = steer ? game.steer + (steer - game.steer) * (1 - Math.exp(-dt / 0.075)) : 0;
  const steeringRate = (2.25 + 3.65 * game.speed / MAX_SPEED) * Math.min(1, game.speed / 8);
  game.x = Math.max(-ROAD_LIMIT, Math.min(ROAD_LIMIT, game.x + game.steer * steeringRate * dt));

  const traveled = game.speed * dt;
  game.distance += traveled;
  game.score = Math.floor(game.distance);
  game.elapsed = Math.min(DURATION, game.elapsed + dt);
  for (const car of game.obstacles) {
    const previousZ = car.z;
    car.z += traveled - car.speed * dt;
    if (hitsPlayer(car, previousZ, previousX, game.x)) {
      game.status = 'over';
      game.reason = 'collision';
    }
  }
  game.obstacles = game.obstacles.filter(car => car.z > TRAFFIC_HORIZON && car.z < TRAFFIC_REAR_LIMIT);
  if (game.status !== 'running') return;
  if (game.elapsed >= DURATION - 1e-9) {
    game.elapsed = DURATION;
    game.status = 'over';
    game.reason = 'finished';
    return;
  }

  game.spawnIn -= dt;
  if (game.spawnIn > 0) return;
  if (game.nextId === 0) {
    let z = -40 - random() * 6;
    for (let i = 0; i < LANES.length; i++) {
      spawnTraffic(game, z, random);
      z -= 28 + random() * 6;
    }
    game.spawnIn = 0.8;
  } else {
    const added = spawnTraffic(game, -113 - random() * 17, random);
    game.spawnIn = added ? 0.7 + random() * 0.4 : 0.18;
  }
}
