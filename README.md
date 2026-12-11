# Apsis

[Open the flight planner](https://rafayelhovhannisyan002.github.io/apsis/) · [Replay the Mars experiment](https://rafayelhovhannisyan002.github.io/apsis/#to=Mars&launch=2028-11-24&days=300&window=2028-06-01&error=1&progress=0.54)

**What happens if a spacecraft leaves Earth just 1 m/s too fast?** On one 300-day transfer to Mars, the simulated spacecraft ends up **100,411 km** from its planned position. Multiplying the speed error by the travel time gives only 25,920 km. The difference comes from following a different orbit around the Sun.

Apsis is an interactive interplanetary flight planner written in JavaScript. It runs entirely in your browser, including the trajectory solver. The same calculations run in Node.js without external packages.

## Try the experiment

1. Start with the Earth–Mars flight on October 15, 2028. Its two burns cost about 6.99 km/s of velocity change (Δv).
2. Choose **Optimize flight**. The solver finds a November 24 departure that brings the budget down to 5.86 km/s. The trip takes 20 days longer.
3. Open **Drift test**, choose **+1 m/s**, and press **Replay drift test**. The plot measures separation from the planned position at each instant. The main view follows the original flight.
4. Set the error to zero as a control, or export a CSV to compare both paths day by day.

The map uses launch dates along the horizontal axis and flight times on the vertical axis. Select a point or focus the map and use the arrow keys. Hold Shift for ten-day steps. Drag the orbital view to change its orientation.

## Run locally

Use Node.js 20 or later. No install step is required.

```sh
node --test
node scripts/bundle.js
```

Open `dist/index.html` in a browser. To work directly on the modules, run `python -m http.server 8000 --bind 127.0.0.1` from the repository and open [localhost](http://127.0.0.1:8000/). Flight links work when served over HTTPS or localhost.

### Command line

```sh
node cli.js Mars 2028-11-24 300 1
node cli.js Venus 2027-07-01
node cli.js Jupiter
```

Arguments are destination, departure date, flight time in days and speed error in m/s. Omit the flight time to search a 366-day window starting on the given date. Omit the date to use the destination's example window. The default speed error is +1 m/s.

## What the solver does

| Step | Calculation | Source |
| --- | --- | --- |
| Locate each planet | Advance the orbital elements from J2000, solve Kepler's equation and rotate into the ecliptic frame. Estimate planet velocities by central differences. | [planets.js](src/planets.js) |
| Meet the target | Solve Lambert's problem for the departure position, the planet's future position and the chosen flight time. | [orbit.js](src/orbit.js) |
| Compare flights | Convert relative velocities to burns from and into circular orbits. Search 123 departure dates × 71 durations and refine the best neighborhood at daily resolution. | [mission.js](src/mission.js) |
| Test sensitivity | Perturb the initial heliocentric velocity along its direction and propagate both initial states independently. | [mission.js](src/mission.js) |
| Inspect the data | Export nominal position and velocity, target position, test position and separation in km and km/s. | [report.js](src/report.js) |

The launch map interpolates colors between samples and rescales them for each window. Selecting a point recomputes that exact day pair. The lowest sampled Δv is an estimate, not a proof of a global minimum.

## Verification

The [physics tests](test/physics.test.js) compare both endpoint velocities with a published three-dimensional Lambert example. They also check conservation of orbital energy, short and long arcs, and the intercept for each destination. A separate fourth-order Runge–Kutta integrator takes 3,000 steps using only Newton's law of gravity. For the Mars example, the test requires the two predicted drift vectors to agree within 10 meters. That tolerance measures numerical agreement under the same assumptions, not accuracy against real spacecraft tracking.

## Model limits

The model uses approximate planetary elements, treats UTC as dynamical time, and uses the Earth–Moon barycenter as Earth. It permits prograde, zero-revolution transfers with solar gravity alone during cruise. The burn estimate assumes instantaneous tangential maneuvers at an altitude of 300 km, or 10,000 km for Jupiter. It omits surface launch, plane changes, correction burns, landing and atmospheric effects. Planet symbols are enlarged for readability. The drift value is the offset at the scheduled arrival time, not the closest approach to a planet. This is an educational simulation.

## References

- NASA/JPL Solar System Dynamics — [planetary elements, Table 1](https://ssd.jpl.nasa.gov/planets/approx_pos.html), [gravitational parameters](https://ssd.jpl.nasa.gov/astro_par.html) and [equatorial radii](https://ssd.jpl.nasa.gov/planets/phys_par.html)
- poliastro — [Lambert solver reference example](https://docs.poliastro.space/en/latest/autoapi/poliastro/core/iod/index.html)
- Bryan Weber, *Orbital Mechanics & Astrodynamics* — [planetary departure](https://orbital-mechanics.space/interplanetary-maneuvers/planetary-departure-trajectory.html) and [capture](https://orbital-mechanics.space/interplanetary-maneuvers/planetary-arrival-capture.html)
