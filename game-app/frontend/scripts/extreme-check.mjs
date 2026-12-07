// Pass a file URL to run the same checks against a saved baseline simulation.
import { createHash } from 'node:crypto';
import { drive } from './traffic-driver.mjs';

const simulation = await import(process.argv[2] || '../src/game.js');
const seedCount = 100;
for (const traffic of ['light', 'medium', 'heavy', 'extreme']) {
  const drivers = traffic === 'extreme' ? ['fixed', 'steer', 'delayed'] : ['steer'];
  for (const driver of drivers) {
    const hash = traffic === 'extreme' ? null : createHash('sha256');
    const runs = Array.from({ length: seedCount }, (_, i) => drive(simulation, traffic, i + 1, driver, hash));
    const sum = key => runs.reduce((value, run) => value + Number(run[key]), 0);
    const minimum = key => Math.min(...runs.map(run => run[key]));
    console.log(JSON.stringify({
      traffic, driver, finished: sum('finished'), encounters: sum('encounter'),
      turns: sum('turns') / seedCount, brakeSeconds: sum('brakes') / (60 * seedCount),
      nearby: sum('nearby') / sum('frames'), peak: Math.max(...runs.map(run => run.peak)),
      minGap: minimum('minGap'), sameLaneGap: minimum('sameLaneGap'), minWindow: minimum('minWindow'),
      sequence: hash?.digest('hex'),
      failedSeeds: driver === 'delayed' ? runs.flatMap((run, i) => run.finished ? [] : [i + 1]) : undefined,
    }));
  }
}
