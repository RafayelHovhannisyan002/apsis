import { test } from 'node:test';
import assert from 'node:assert/strict';
import { add, sub, norm, scale, lambert, propagate } from '../src/orbit.js';
import { AU, DAY, SUN, iso, toDay, state } from '../src/planets.js';
import { plan, routes, survey, offsetAt, flightAt, firstDay, lastDay, span } from '../src/mission.js';

function near(value, expected, tolerance) {
  assert.ok(Math.abs(value - expected) < tolerance, value + ' differs from ' + expected);
}

test('J2000 noon and calendar roundtrips including leap years', () => {
  assert.equal(toDay('2000-01-01'), -.5);
  assert.equal(iso(toDay('2028-02-28') + 1), '2028-02-29');
  assert.throws(() => toDay('2029-02-29'));
  assert.throws(() => toDay('03/05/30'));
});

test('Earth is near perihelion in early January and moving prograde', () => {
  const { r, v } = state('Earth', 0);
  near(r[0]/AU, -.1772, .0001);
  near(r[1]/AU, .9672, .0001);
  near(norm(v), 30.29, .02);
  assert.ok(v[0] < 0);
});

// Curtis example 5.2 as tabulated by poliastro (see README).
test('published 3D Lambert benchmark, both endpoints', () => {
  const r1 = [5000, 10000, 2100], r2 = [-14600, 2500, 7000];
  const { v1, v2 } = lambert(r1, r2, 3600, 398600.4418);
  near(norm(sub(v1, [-5.99249503, 1.92536671, 3.24563805])), 0, 2e-8);
  near(norm(sub(v2, [-3.31245851, -4.19661901, -.38528906])), 0, 2e-8);
});

test('short and long circular transfers have the same prograde speed', () => {
  for (const [y, angle] of [[1, Math.PI/2], [-1, 3*Math.PI/2]]) {
    const { v1 } = lambert([1,0,0], [0,y,0], angle, 1);
    near(norm(sub(v1, [0,1,0])), 0, 1e-10);
  }
});

test('elliptic, parabolic and hyperbolic arcs conserve specific energy', () => {
  for (const speed of [1, Math.SQRT2, 2]) {
    const { r, v } = propagate([1,0,0], [0,speed,0], 2, 1);
    near(norm(v)**2/2 - 1/norm(r), speed**2/2 - 1, 1e-10);
  }
});

test('invalid geometries and unsupported inputs fail explicitly', () => {
  assert.throws(() => lambert([1,0,0], [-1,0,0], 1, 1));
  assert.throws(() => plan('Pluto', firstDay, 200));
  assert.throws(() => plan('Mars', lastDay + 1, 200));
  assert.throws(() => plan('Mars', firstDay, 99));
  assert.throws(() => survey('Mars', lastDay - span + 1));
});

for (const [name, route] of Object.entries(routes)) {
  test(name + ' window, constraints and position and velocity at intercept', () => {
    const grid = survey(name, toDay(route.start));
    const m = grid.best;
    assert.ok(grid.values.every(Number.isFinite));
    assert.ok(m.total <= Math.min(...grid.values) + 1e-9);
    assert.ok(m.start >= grid.start && m.start <= grid.start + span);
    assert.ok(m.days >= route.min && m.days <= route.max);
    near(norm(sub(flightAt(m, 1).r, m.target)), 0, .02);
    near(norm(sub(flightAt(m, 1).v, m.v2)), 0, 1e-8);
    near(norm(offsetAt(m, 1, 0)), 0, 1e-12);
  });
}

// Independent check via small time steps and Newton's gravitational law.
// No Stumpff functions, endpoint constraints or Kepler solves in this path.
function integrate(m, error) {
  const steps = 3000;
  const h = m.days * DAY / steps;
  let r = m.r, v = scale(m.v, 1 + error / (1000 * norm(m.v)));
  const gravity = p => scale(p, -SUN / norm(p)**3);
  const shift = (p, k) => add(p, scale(k, h/2));
  const advance = (p, a, b, c, d) => add(p, scale(add(add(a,d), scale(add(b,c),2)), h/6));
  for (let i = 0; i < steps; i++) {
    const a1 = gravity(r);
    const v2 = shift(v, a1), a2 = gravity(shift(r, v));
    const v3 = shift(v, a2), a3 = gravity(shift(r, v2));
    const v4 = add(v, scale(a3, h)), a4 = gravity(add(r, scale(v3, h)));
    r = advance(r, v, v2, v3, v4);
    v = advance(v, a1, a2, a3, a4);
  }
  return r;
}

test('separate RK4 integrator reproduces Mars intercept and a +1 m/s deviation', () => {
  const m = plan('Mars', toDay('2028-11-24'), 300);
  const clean = integrate(m, 0), drift = integrate(m, 1);
  near(norm(sub(clean, m.target)), 0, .05);
  near(norm(sub(sub(drift, clean), offsetAt(m, 1, 1))), 0, .01);
  near(norm(sub(drift, clean)), 100411, 1);
});
