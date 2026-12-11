import { toDay } from './src/planets.js';
import { survey, plan, routes, offsetAt } from './src/mission.js';
import { norm } from './src/orbit.js';

try {
  const [name = 'Mars', date = routes[name]?.start, days, error = '1'] = process.argv.slice(2);
  if (!Object.hasOwn(routes, name) || !Number.isFinite(+error) || Math.abs(+error) > 100) {
    throw new Error('Unknown destination or speed error outside ±100 m/s');
  }
  const start = toDay(date);
  const mission = days ? plan(name, start, +days) : survey(name, start).best;
  console.log(JSON.stringify({
    destination: name, launch: mission.launch, arrival: mission.arrival,
    flightDays: mission.days, departureKmS: mission.depart, captureKmS: mission.capture,
    totalDeltaVKmS: mission.total, errorMS: +error,
    arrivalOffsetKm: norm(offsetAt(mission, 1, +error))
  }, null, 2));
} catch (e) {
  console.error(e.message);
  console.error('Usage: node cli.js [Mars|Venus|Jupiter] [YYYY-MM-DD] [days] [error-m/s]');
  process.exitCode = 1;
}
