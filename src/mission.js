import { DAY, SUN, iso, toDay, state } from './planets.js';
import { lambert, norm, sub, scale, propagate } from './orbit.js';

// Equatorial radii in km, GM in km^3/s^2. Parking heights are design choices.
// https://ssd.jpl.nasa.gov/astro_par.html and /planets/phys_par.html
export const bodies = {
  Earth:   { mu: 398600.435507, radius: 6378.1366, height: 300, period: 365.256 },
  Mars:    { mu: 42828.375816, radius: 3396.19, height: 300, period: 686.98 },
  Venus:   { mu: 324858.592, radius: 6051.8, height: 300, period: 224.701 },
  Jupiter: { mu: 126712764.1, radius: 71492, height: 10000, period: 4332.59 }
};

export const routes = {
  Mars: { min: 100, max: 380, start: '2028-06-01' },
  Venus: { min: 70, max: 210, start: '2027-07-01' },
  Jupiter: { min: 440, max: 1140, start: '2028-01-01' }
};
export const firstDay = toDay('2000-01-01');
export const lastDay = toDay('2046-12-31');

// Tangential, impulsive burn between a hyperbola at periapsis and a circular orbit.
export function burn(body, excess) {
  const orbital = body.mu / (body.radius + body.height);
  return Math.sqrt(excess**2 + 2*orbital) - Math.sqrt(orbital);
}

function transfer(name, start, days, earth, planet) {
  const { v1, v2 } = lambert(earth.r, planet.r, days*DAY, SUN);
  const escape = norm(sub(v1, earth.v));
  const approach = norm(sub(v2, planet.v));
  const depart = burn(bodies.Earth, escape);
  const capture = burn(bodies[name], approach);
  return {
    name, start, days, launch: iso(start), arrival: iso(start + days),
    r: earth.r, v: v1, target: planet.r, v2, escape, approach,
    depart, capture, total: depart + capture
  };
}

export function plan(name, start, days) {
  const route = Object.hasOwn(routes, name) && routes[name];
  if (!route || !Number.isInteger(start + .5) || start < firstDay || start > lastDay ||
      !Number.isInteger(days) || days < route.min || days > route.max) {
    throw new RangeError('Choose a supported destination, date and duration');
  }
  return transfer(name, start, days, state('Earth', start), state(name, start + days));
}

// Add an along-track velocity error in m/s to the initial heliocentric state.
export function flightAt(mission, fraction, error = 0) {
  const v = scale(mission.v, 1 + error / (1000 * norm(mission.v)));
  return propagate(mission.r, v, mission.days * fraction * DAY, SUN);
}

export function offsetAt(mission, fraction, error) {
  const expected = flightAt(mission, fraction);
  const perturbed = flightAt(mission, fraction, error);
  return sub(perturbed.r, expected.r);
}

// Sample a 366-day departure window. Use every third day, then refine the
// best neighborhood to whole days. This does not promise a global optimum.
export const span = 366;
export function survey(name, start) {
  const { min, max } = routes[name];
  if (!Number.isInteger(start + .5) || start < firstDay || start + span > lastDay) {
    throw new RangeError('Survey outside allowed dates');
  }
  const cols = 123, rows = 71;
  const values = new Float64Array(cols * rows);
  const targets = new Map();
  let best = null;
  for (let col = 0; col < cols; col++) {
    const date = start + col*3;
    const earth = state('Earth', date);
    for (let row = 0; row < rows; row++) {
      const days = max - (max - min)*row/(rows - 1);
      const arrival = date + days;
      if (!targets.has(arrival)) targets.set(arrival, state(name, arrival));
      try {
        const result = transfer(name, date, days, earth, targets.get(arrival));
        values[row*cols + col] = result.total;
        if (!best || result.total < best.total) best = result;
      } catch (err) {
        if (!(err instanceof RangeError)) throw err;
        values[row*cols + col] = NaN;
      }
    }
  }
  if (!best) throw new RangeError('No valid routes in this window');
  const center = best, step = (max - min)/(rows - 1);
  for (let x = -3; x <= 3; x++) {
    const date = center.start + x;
    if (date < start || date > start + span) continue;
    for (let y = -step; y <= step; y++) {
      const days = center.days + y;
      if (days < min || days > max) continue;
      try {
        const candidate = plan(name, date, days);
        if (candidate.total < best.total) best = candidate;
      } catch (err) {
        if (!(err instanceof RangeError)) throw err;
      }
    }
  }
  return { name, start, cols, rows, values, best };
}
