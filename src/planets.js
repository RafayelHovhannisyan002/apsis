// Positions are in km, velocities in km/s. Time is in days since J2000 noon.
// https://ssd.jpl.nasa.gov/planets/approx_pos.html (Table 1, 1800–2050)
// Columns: a (au), eccentricity, inclination, mean longitude, longitudes
// of perihelion and ascending node (degrees). Second row: rates per century.
const elements = {
  Earth: [
    [1.00000261, .01671123, -.00001531, 100.46457166, 102.93768193, 0],
    [.00000562, -.00004392, -.01294668, 35999.37244981, .32327364, 0]
  ],
  Mars: [
    [1.52371034, .09339410, 1.84969142, -4.55343205, -23.94362959, 49.55953891],
    [.00001847, .00007882, -.00813131, 19140.30268499, .44441088, -.29257343]
  ],
  Venus: [
    [.72333566, .00677672, 3.39467605, 181.97909950, 131.60246718, 76.67984255],
    [.00000390, -.00004107, -.00078890, 58517.81538729, .00268329, -.27769418]
  ],
  Jupiter: [
    [5.20288700, .04838624, 1.30439695, 34.39644051, 14.72847983, 100.47390909],
    [-.00011607, -.00013253, -.00183714, 3034.74612775, .21252668, .20469106]
  ]
};

export const AU = 149597870.7;
export const DAY = 86400;
export const SUN = 1.327124400412794e11;
const epoch = Date.UTC(2000, 0, 1, 12);
const rad = Math.PI / 180;

export function toDay(date) {
  const day = (Date.parse(date + 'T00:00:00Z') - epoch) / (1000 * DAY);
  if (!Number.isFinite(day) || iso(day) !== date) throw new Error('Use a valid YYYY-MM-DD date');
  return day;
}

export function iso(day) {
  return new Date(epoch + Math.round(day * DAY * 1000)).toISOString().slice(0, 10);
}

export function position(name, day) {
  const [base, rates] = elements[name];
  const [a, e, inc, longitude, peri, node] = base.map((v, i) =>
    (v + rates[i] * day / 36525) * (i < 2 ? 1 : rad)
  );
  const M = (longitude - peri) % (Math.PI * 2);
  let E = M;
  for (let i = 0; i < 6; i++) {
    E -= (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E));
  }
  const x = a * AU * (Math.cos(E) - e);
  const y = a * AU * Math.sqrt(1 - e * e) * Math.sin(E);

  // Rotate from the orbital plane into the J2000 ecliptic frame.
  const w = peri - node;
  const u = x * Math.cos(w) - y * Math.sin(w);
  const v = x * Math.sin(w) + y * Math.cos(w);
  return [
    u * Math.cos(node) - v * Math.cos(inc) * Math.sin(node),
    u * Math.sin(node) + v * Math.cos(inc) * Math.cos(node),
    v * Math.sin(inc)
  ];
}

export function state(name, day) {
  const before = position(name, day - .005);
  const after = position(name, day + .005);
  return {
    r: position(name, day),
    v: after.map((x, i) => (x - before[i]) / (.01 * DAY))
  };
}
