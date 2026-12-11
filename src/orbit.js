// The solver and the trajectory propagator use the same physical units: km and s.
export const norm = a => Math.hypot(...a);
export const scale = (a, k) => a.map(x => x * k);
export const add = (a, b) => a.map((x, i) => x + b[i]);
export const sub = (a, b) => a.map((x, i) => x - b[i]);
export const dot = (a, b) => a[0]*b[0] + a[1]*b[1] + a[2]*b[2];

function stumpff(z) {
  // Series avoid subtracting nearly equal numbers at the parabolic limit.
  if (Math.abs(z) < 1e-4) {
    return [.5 - z/24 + z*z/720 - z**3/40320, 1/6 - z/120 + z*z/5040 - z**3/362880];
  }
  const x = Math.sqrt(Math.abs(z));
  if (z > 0) return [2 * Math.sin(x/2)**2 / z, (x - Math.sin(x)) / x**3];
  return [(Math.cosh(x) - 1) / -z, (Math.sinh(x) - x) / x**3];
}

// Solve the zero-revolution prograde Lambert problem. The sign of A selects
// the short or long arc. Collinear endpoints need a separate plane choice.
export function lambert(r1, r2, seconds, mu) {
  const a = norm(r1), b = norm(r2);
  const crossZ = r1[0]*r2[1] - r1[1]*r2[0];
  const cos = dot(r1, r2) / (a*b);
  if (!(seconds > 0 && mu > 0) || Math.abs(cos) >= 1 - 1e-12 || !crossZ) {
    throw new RangeError('Need noncollinear endpoints, positive flight time and gravity');
  }
  const A = Math.sign(crossZ) * Math.sqrt(a*b*(1 + cos));
  const target = seconds * Math.sqrt(mu);

  // Time of flight increases with z on this branch. A negative y puts
  // a trial below the physical interval and can be discarded.
  function trial(z) {
    const [C, S] = stumpff(z);
    const y = a + b + A * (z*S - 1) / Math.sqrt(C);
    const time = y < 0 ? -1 : (y/C)**1.5 * S + A * Math.sqrt(y);
    return { y, time };
  }

  let lo = -4, hi = 4 * Math.PI**2;
  while (trial(lo).time > target && lo > -4096) lo *= 2;
  for (let i = 0; i < 70; i++) {
    const z = (lo + hi) / 2;
    const { y, time } = trial(z);
    if (Math.abs(time - target) <= target * 1e-12) {
      const f = 1 - y/a, g = A * Math.sqrt(y/mu), gDot = 1 - y/b;
      return {
        v1: scale(sub(r2, scale(r1, f)), 1/g),
        v2: scale(sub(scale(r2, gDot), r1), 1/g)
      };
    }
    if (time < target) lo = z;
    else hi = z;
  }
  throw new RangeError('No converged transfer for this geometry');
}

// Universal Kepler equation. Unlike interpolation this can predict where
// an off-course spacecraft ends up without knowing its arrival position.
export function propagate(r, v, seconds, mu) {
  if (seconds === 0) return { r: [...r], v: [...v] };
  if (!(seconds > 0 && mu > 0)) throw new RangeError('Invalid time or gravity');
  const radius = norm(r), root = Math.sqrt(mu);
  const alpha = 2/radius - dot(v, v)/mu;
  const rv = dot(r, v)/root;
  const target = seconds * root;
  function evaluate(x) {
    const z = alpha * x*x;
    const [C, S] = stumpff(z);
    const time = rv*x*x*C + (1 - alpha*radius)*x**3*S + radius*x;
    const derivative = rv*x*(1 - z*S) + (1 - alpha*radius)*x*x*C + radius;
    return { C, S, time, derivative };
  }
  let lo = 0, hi = Math.sqrt(radius);
  while (evaluate(hi).time < target && hi < 1e9) hi *= 2;
  let x = hi / 2;
  for (let i = 0; i < 80; i++) {
    const { C, S, time, derivative } = evaluate(x);
    if (Math.abs(time - target) < 1e-13 * target) {
      const f = 1 - x*x*C/radius;
      const g = seconds - x**3*S/root;
      const pos = add(scale(r, f), scale(v, g));
      const fDot = root * x * (alpha*x*x*S - 1) / (norm(pos)*radius);
      const gDot = 1 - x*x*C/norm(pos);
      return { r: pos, v: add(scale(r, fDot), scale(v, gDot)) };
    }
    if (time < target) lo = x;
    else hi = x;
    const step = x - (time - target) / derivative;
    x = step > lo && step < hi ? step : (lo + hi) / 2;
  }
  throw new RangeError('Propagation did not converge');
}
