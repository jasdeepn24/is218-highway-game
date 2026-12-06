const lanes = [-3.5, 0, 3.5];
const dt = 1 / 60;
export function drive({ createGame, step }, traffic, seed, driver, hash) {
  let state = seed;
  const random = () => ((state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 2 ** 32);
  const game = createGame({ traffic });
  game.status = 'running';
  let lane = 0, turns = 0, brakes = 0, peak = 0, nearby = 0, frames = 0, encounter = false;
  let minGap = Infinity, sameLaneGap = Infinity, minWindow = Infinity;
  const observedSpeed = new Map();
  const previousZ = new Map();
  const visibleSince = new Map();
  while (game.status === 'running') {
    let brake = false;
    const ahead = game.obstacles.filter(c => c.z < 4 && c.z >= -105);
    for (const car of ahead) {
      if (previousZ.has(car.id)) observedSpeed.set(car.id, game.speed - (car.z - previousZ.get(car.id)) / dt);
      previousZ.set(car.id, car.z);
      if (!visibleSince.has(car.id)) visibleSince.set(car.id, game.elapsed);
    }
    const adjacent = lanes.filter(x => Math.abs(x - lane) === 3.5);
    if (driver === 'steer') {
      if (Math.abs(lane - game.x) < .15 && ahead.some(c => c.x === lane && c.z > -31)) {
        const next = adjacent.find(x => !game.obstacles.some(c => c.x === x && c.z > -22 && c.z < 6));
        if (next !== undefined) { lane = next; turns++; }
      }
    } else if (driver === 'delayed') {
      // Only use cars seen for >=1s within the next 105 m. Brake or change lane
      // when closing within 2.8s, leaving enough distance for the steering response.
      const visible = game.obstacles.filter(c => game.elapsed - visibleSince.get(c.id) >= 1);
      const lead = visible.findLast(c => c.x === lane && c.z < 4 && c.z > -105);
      if (lead && -lead.z < 12 + 2.8 * Math.max(0, game.speed - observedSpeed.get(lead.id))) {
        const next = adjacent.find(x => !visible.some(c => c.x === x && c.z > -60 && c.z < 16));
        if (next !== undefined && Math.abs(game.x - lane) < .15) { lane = next; turns++; }
        else brake = game.speed > observedSpeed.get(lead.id) - 1;
      }
    }
    const firstId = game.nextId;
    step(game, { steer: Math.abs(lane - game.x) < .12 ? 0 : Math.sign(lane - game.x),
      accelerate: !brake, brake }, dt, random);
    if (brake) brakes++;
    const lastInLane = new Map();
    for (const [i, car] of game.obstacles.entries()) {
      if (car.z < 0 && car.z > -105) nearby++;
      if (lastInLane.has(car.x)) sameLaneGap = Math.min(sameLaneGap, car.z - lastInLane.get(car.x));
      lastInLane.set(car.x, car.z);
      if (i) minGap = Math.min(minGap, car.z - game.obstacles[i - 1].z);
      if (car.id >= firstId) {
        const closing = 50 - Math.min(car.speed, ...game.obstacles.map(c => c.speed));
        // Conservative full-speed time until braking must begin, including
        // collision depth and the game's full-brake deceleration.
        const window = (Math.min(105, -car.z) - 3.2 - closing * closing / 78) / closing;
        minWindow = Math.min(minWindow, window);
      }
      if (car.x === lane && car.z < -20 && car.z >= -105 && game.speed > car.speed + 5 &&
          (-car.z - 3.2) > (game.speed - car.speed) ** 2 / 78) encounter = true;
    }
    if (hash) hash.update(JSON.stringify(game.obstacles));
    peak = Math.max(peak, game.obstacles.length); frames++;
  }
  return {finished: game.reason === 'finished', peak, turns, brakes, encounter, minGap, sameLaneGap, minWindow, nearby, frames};
}
