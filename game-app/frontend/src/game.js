import catalog from '../../highway/rules.json' with { type: 'json' };

export const DURATION = catalog.timed60.duration_seconds;
export const MAX_SPEED = catalog.timed60.max_speed;
export const TRAFFIC = catalog.traffic;
export const ROAD_LIMIT = 4.8;

const LANES = [-3.5, 0, 3.5];
const TRAFFIC_HORIZON = -156;
const TRAFFIC_REAR_LIMIT = 30;
const COLLISION_DEPTH = 3.2;
const COLLISION_WIDTH = 1.65;

export function createGame({ traffic = 'medium', duration_seconds = DURATION, max_speed = MAX_SPEED } = {}) {
  return {
    traffic, duration: duration_seconds, maxSpeed: max_speed,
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
  const { gap, minSpeed, maxSpeed } = TRAFFIC[game.traffic];
  for (const car of game.obstacles) {
    if (Math.abs(car.z - z) < gap) return false;
    laneCounts[LANES.indexOf(car.x)]++;
  }
  if (minSpeed > maxSpeed) return false;

  const otherLanes = LANES.filter(x => x !== game.lastLane);
  const leastTraffic = Math.min(...otherLanes.map(x => laneCounts[LANES.indexOf(x)]));
  const lanes = otherLanes.filter(x => laneCounts[LANES.indexOf(x)] === leastTraffic);
  const x = lanes[Math.floor(random() * lanes.length)];
  game.obstacles.push({ id: game.nextId++, x, z, speed: minSpeed + random() * (maxSpeed - minSpeed) });
  game.obstacles.sort((a, b) => a.z - b.z);
  game.lastLane = x;
  return true;
}

// A staggered pair occupies two lanes. Keep a full passing gap to the
// next pair and enough horizon to insert both cars together.
function spawnPair(game, preset, random) {
  if (game.obstacles.length + 2 > preset.maxVehicles) return false;
  const first = game.nextId === 0;
  const rear = first ? -65 : Math.min(-113 - random() * 8,
    (game.obstacles[0]?.z ?? 0) - preset.gap - random() * preset.queueGap);
  const front = rear - preset.pairOffset;
  if (front <= TRAFFIC_HORIZON) return false;
  const openings = LANES.filter(x => x !== game.lastLane);
  const opening = openings[Math.floor(random() * openings.length)];
  const occupied = LANES.filter(x => x !== opening);
  if (random() < 0.5) occupied.reverse();
  const speed = preset.minSpeed + random() * (preset.maxSpeed - preset.minSpeed);
  game.obstacles.unshift(
    { id: game.nextId++, x: occupied[0], z: front, speed },
    { id: game.nextId++, x: occupied[1], z: rear, speed, paired: true });
  game.lastLane = opening;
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
  dt = Math.min(dt, game.duration - game.elapsed);
  const previousX = game.x;
  const speedRatio = game.speed / game.maxSpeed;
  const acceleration = input.brake ? -3.6 - 35.4 * input.brake
    : input.accelerate ? (24 - 6 * speedRatio) * input.accelerate : -3.6;
  game.speed = Math.max(0, Math.min(game.maxSpeed, game.speed + acceleration * dt));
  const steer = input.steer || 0;
  // Ease into a hold, shed lateral speed quickly on release or reversal.
  const reversing = steer * game.steer < 0;
  const response = !steer ? 0.035 : reversing ? 0.028 : 0.065;
  game.steer += (steer - game.steer) * (1 - Math.exp(-dt / response));
  if (!steer && Math.abs(game.steer) < 0.005) game.steer = 0;
  const steeringRate = (2.5 + 4.7 * game.speed / game.maxSpeed) * Math.min(1, game.speed / 8);
  game.x = Math.max(-ROAD_LIMIT, Math.min(ROAD_LIMIT, game.x + game.steer * steeringRate * dt));

  const traveled = game.speed * dt;
  game.distance += traveled;
  game.score = Math.floor(game.distance);
  game.elapsed = Math.min(game.duration, game.elapsed + dt);
  const preset = TRAFFIC[game.traffic];
  // Cars are ordered front to back. Limit closing distance to leave a passing corridor.
  let leaderZ = -Infinity;
  let leaderId;
  for (const car of game.obstacles) {
    const previousZ = car.z;
    const gap = car.paired && leaderId === car.id - 1 ? preset.pairOffset : preset.gap;
    car.z = Math.max(previousZ + traveled - car.speed * dt, leaderZ + gap);
    leaderId = car.id;
    leaderZ = car.z;
    if (hitsPlayer(car, previousZ, previousX, game.x)) {
      game.status = 'over';
      game.reason = 'collision';
    }
  }
  game.obstacles = game.obstacles.filter(car => car.z > TRAFFIC_HORIZON && car.z < TRAFFIC_REAR_LIMIT);
  if (game.status !== 'running') return;
  if (game.elapsed >= game.duration - 1e-9) {
    game.elapsed = game.duration;
    game.status = 'over';
    game.reason = 'finished';
    return;
  }

  game.spawnIn -= dt;
  if (game.spawnIn > 0) return;
  if (preset.pairOffset) {
    game.spawnIn = spawnPair(game, preset, random) ? preset.spawnInterval : 0.18;
  } else if (game.nextId === 0) {
    let z = -40 - random() * 6;
    for (let i = 0; i < LANES.length; i++) {
      spawnTraffic(game, z, random);
      z -= preset.gap + 4 + random() * 5;
    }
    game.spawnIn = preset.spawnInterval;
  } else {
    let z = -113 - random() * 17;
    if (preset.queueGap && game.obstacles.length) {
      // Extend the queue in the distance instead of repeatedly sampling an occupied gap.
      z = Math.min(z, game.obstacles[0].z - preset.gap - random() * preset.queueGap);
    }
    const added = z > TRAFFIC_HORIZON && spawnTraffic(game, z, random);
    game.spawnIn = added ? preset.spawnInterval * (1 + random() * 0.2) : 0.18;
  }
}
