import { iso, toDay } from './planets.js';
import { plan, survey, span, routes, bodies, firstDay, lastDay, offsetAt } from './mission.js';
import { norm } from './orbit.js';
import { scene, planetIcon } from './scene.js';
import { clamp, heatmap, mapPoint, driftSeries, driftChart } from './charts.js';
import { flightCSV } from './report.js';

const $ = id => document.getElementById(id);
const view = scene($('scene'), $('scale'));
const worldButtons = document.querySelectorAll('[data-name]');
const errorButtons = document.querySelectorAll('[data-error]');
const formatDate = (day, options = {day:'numeric',month:'short',year:'numeric'}) =>
  new Date(iso(day)).toLocaleDateString('en-GB', { timeZone:'UTC', ...options });
const km = value => Math.round(value).toLocaleString('en-US') + ' km';
const signed = n => (n > 0 ? '+' : '') + n + ' m/s';
let grid, mission, offsets, toastTimer;
let progress = 0, speed = 1, running = false, lastFrame, frame;
let drift = false, error = 1;

function notify(text) {
  clearTimeout(toastTimer);
  $('toast').textContent = text;
  $('toast').hidden = false;
  toastTimer = setTimeout(() => $('toast').hidden = true, 3000);
}

function draw() {
  view.draw(progress);
  const elapsed = Math.floor(mission.days*progress);
  $('day').textContent = 'Day ' + elapsed + ' / ' + mission.days;
  $('today').textContent = formatDate(mission.start + elapsed);
  $('timeline').value = Math.round(progress*10000);
  $('timeline').style.setProperty('--progress', progress*100 + '%');
  $('timeline').setAttribute('aria-valuetext',$('day').textContent);
  $('angle').textContent = view.top() ? 'Top view' : '3D view';
  if (drift) {
    driftChart($('chart'), offsets, progress);
    $('now').textContent = 'Day ' + elapsed + '  ·  ' + km(norm(offsetAt(mission,progress,error))) + ' off course';
  }
}

function tick(time) {
  if (!running) return;
  progress = Math.min(1, progress + Math.min(100,time-lastFrame)*speed/18000);
  lastFrame = time;
  draw();
  if (progress === 1) play(false);
  else frame = requestAnimationFrame(tick);
}

function play(on) {
  cancelAnimationFrame(frame);
  running = on;
  if (running) {
    if (progress === 1) progress = 0;
    lastFrame = performance.now();
    frame = requestAnimationFrame(tick);
  }
  $('symbol').setAttribute('d', on ? 'M5 4h5v16H5zM14 4h5v16h-5z' : 'M6 3 21 12 6 21Z');
  $('play').setAttribute('aria-label',on ? 'Pause' : 'Play');
}

function updateError(value) {
  error = value;
  $('error').value = error;
  $('error').style.setProperty('--progress',(error+10)*5 + '%');
  $('delta').textContent = signed(error);
  for (const btn of errorButtons) btn.setAttribute('aria-pressed', +btn.dataset.error === error);
  offsets = driftSeries(mission,error);
  const gap = offsets.at(-1);
  $('offset').textContent = km(gap);
  $('radii').textContent = (gap/bodies[mission.name].radius).toFixed(2) + ' × the radius of ' + mission.name;
  $('end').textContent = 'Day ' + mission.days;
  draw();
}

function switchTab(test) {
  drift = test;
  $('planner').setAttribute('aria-pressed', !test);
  $('experiment').setAttribute('aria-pressed', test);
  $('inputs').hidden = test;
  $('drift').hidden = !test;
  if (test) updateError(error);
  else draw();
}

function axis(element, labels) {
  element.replaceChildren(...labels.map(label => {
    const item = document.createElement('span');
    item.textContent = label;
    return item;
  }));
}

function loadGrid(name, start) {
  grid = survey(name, clamp(start,firstDay,lastDay-span));
  const { min, max } = routes[name];
  $('days').min = min;
  $('days').max = max;
  $('year').textContent = iso(grid.start).slice(0,4) + '–' + iso(grid.start+span).slice(2,4);
  $('prev').disabled = grid.start === firstDay;
  $('next').disabled = grid.start === lastDay-span;
  axis($('yaxis'),[max, (min+max)/2, min].map(v => v + 'd'));
  axis($('xaxis'),[0, .25, .5, .75, 1].map(t => formatDate(grid.start + span*t,{month:'short'})));
  heatmap($('heat'),grid);
}

function select(next) {
  play(false);
  const changed = mission?.name !== next.name;
  mission = next;
  progress = 0;
  const { name, start, days, launch, depart, capture, total } = mission;
  const { min, max } = routes[name];
  if (changed) view.reset();
  if (grid?.name !== name || start < grid.start || start > grid.start+span) {
    loadGrid(name,start-Math.floor(span/2));
  }
  view.load(mission);
  for (const btn of worldButtons) btn.setAttribute('aria-pressed', btn.dataset.name === name);
  $('target').textContent = name;
  $('dates').textContent = formatDate(start) + ' — ' + formatDate(start+days);
  $('date').value = launch;
  $('days').value = days;
  $('marker').style.left = (start-grid.start)/span*100 + '%';
  $('marker').style.top = (max-days)/(max-min)*100 + '%';
  $('total').textContent = total.toFixed(2) + ' km/s';
  $('depart').textContent = depart.toFixed(2);
  $('capture').textContent = capture.toFixed(2);
  $('bar').style.width = depart/total*100 + '%';
  if (drift) updateError(error);
  else draw();
}

function edit(date,days) {
  try {
    select(plan(mission.name,date,days));
  } catch {
    $('date').value = mission.launch;
    $('days').value = mission.days;
    notify('Choose a valid departure and a flight of ' + $('days').min + '–' + $('days').max + ' days.');
  }
}

for (const btn of worldButtons) {
  const name = btn.dataset.name;
  planetIcon(btn.querySelector('canvas'),name);
  btn.onclick = () => {
    if (name === mission.name) return;
    loadGrid(name, toDay(routes[name].start));
    select(grid.best);
  };
}
for (const btn of errorButtons) btn.onclick = () => updateError(+btn.dataset.error);
$('error').oninput = e => updateError(+e.target.value);
$('planner').onclick = () => switchTab(false);
$('experiment').onclick = () => switchTab(true);
$('date').onchange = () => {
  if ($('date').validity.valid) edit(toDay($('date').value),mission.days);
};
$('date').onblur = () => {
  if (!$('date').validity.valid) edit(NaN,mission.days);
};
$('days').onchange = () => edit(mission.start,+$('days').value);
$('days').onkeydown = e => { if (e.key === 'Enter') e.target.blur(); };
$('optimize').onclick = () => {
  const previous = mission.total;
  select(grid.best.total < previous ? grid.best : mission);
  const diff = previous - mission.total;
  notify(diff >= .005 ? 'Saved ' + diff.toFixed(2) + ' km/s across both burns.' : 'Already at the best known transfer in this window.');
};
function moveWindow(delta) {
  loadGrid(mission.name,grid.start+delta);
  select(grid.best);
  notify('Selected the best sampled flight in this window.');
}
$('prev').onclick = () => moveWindow(-365);
$('next').onclick = () => moveWindow(365);

function hoverMap(event) {
  const box = $('heat').getBoundingClientRect();
  const x = event.clientX - box.left, y = event.clientY - box.top;
  const { day, days } = mapPoint(grid,x/box.width,y/box.height);
  const hint = $('hint');
  hint.hidden = false;
  try {
    const m = plan(grid.name,day,days);
    hint.textContent = formatDate(day) + '\n' + days + ' d · ' + m.total.toFixed(2) + ' km/s';
  } catch {
    hint.textContent = 'Unavailable';
  }
  hint.style.left = clamp(x-hint.offsetWidth/2,0,box.width-hint.offsetWidth) + 'px';
  hint.style.top = (y > 60 ? y-hint.offsetHeight-10 : y+10) + 'px';
  return { day, days };
}
$('heat').onpointermove = hoverMap;
$('heat').onpointerleave = () => $('hint').hidden = true;
$('heat').onclick = e => {
  const { day, days } = hoverMap(e);
  $('hint').hidden = true;
  edit(day,days);
};
$('heat').onkeydown = e => {
  const change = { ArrowLeft:[-1,0], ArrowRight:[1,0], ArrowUp:[0,1], ArrowDown:[0,-1] }[e.key];
  if (!change) return;
  e.preventDefault();
  const step = e.shiftKey ? 10 : 1;
  const { min,max } = routes[mission.name];
  edit(clamp(mission.start+step*change[0],grid.start,grid.start+span),clamp(mission.days+step*change[1],min,max));
};

$('play').onclick = () => play(!running);
$('run').onclick = () => { progress = 0; play(true); };
$('rewind').onclick = () => { play(false); progress = 0; draw(); };
$('timeline').oninput = e => { play(false); progress = e.target.value/10000; draw(); };
$('rate').onclick = () => {
  speed = speed === 4 ? .5 : speed * 2;
  $('rate').textContent = speed + '×';
};
$('reset').onclick = () => { view.reset(); draw(); };
$('tilt').onclick = () => { view.toggle(); draw(); };
$('in').onclick = () => { view.magnify(1.2); draw(); };
$('out').onclick = () => { view.magnify(1/1.2); draw(); };
$('scene').onwheel = e => {
  if (innerWidth <= 860 || e.ctrlKey) return;
  e.preventDefault();
  view.magnify(Math.exp(-e.deltaY*.001));
  draw();
};
let pointer;
$('scene').onpointerdown = e => {
  $('scene').setPointerCapture(e.pointerId);
  pointer = e;
};
$('scene').onpointermove = e => {
  if (!$('scene').hasPointerCapture(e.pointerId)) return;
  view.orbit(e.clientX-pointer.clientX, e.clientY-pointer.clientY);
  pointer = e;
  draw();
};

$('about').onclick = () => { play(false); $('info').showModal(); };
$('close').onclick = () => $('info').close();
$('export').onclick = () => {
  const csv = flightCSV(mission,drift ? error : 0);
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([csv],{type:'text/csv'}));
  link.download = 'apsis-' + mission.name + '-' + mission.launch + '.csv';
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href),10000);
};
$('share').onclick = async () => {
  const url = new URL(location.href);
  const params = new URLSearchParams({
    to:mission.name, launch:mission.launch, days:mission.days, window:iso(grid.start),
    progress:progress.toFixed(4)
  });
  if (drift) params.set('error',error);
  url.hash = params;
  try {
    await navigator.clipboard.writeText(url.href);
    notify('Flight link copied.');
  } catch {
    prompt('Copy this flight link',url.href);
  }
};
if (location.protocol === 'file:') $('share').style.display = 'none';

function startApp() {
  const p = new URLSearchParams(location.hash.slice(1));
  try {
    const name = p.get('to') || 'Mars';
    const requested = plan(name,toDay(p.get('launch') || '2028-10-15'),Number(p.get('days') || 280));
    const start = toDay(p.get('window') || routes[name].start);
    const value = Number(p.get('error')), t = Number(p.get('progress'));
    if (!Number.isFinite(value+t) || Math.abs(value)>10 || t<0 || t>1) throw new Error();
    loadGrid(name,start);
    select(requested);
    progress = t;
    error = p.has('error') ? Math.round(value*10)/10 : 1;
    switchTab(p.has('error'));
  } catch {
    loadGrid('Mars',toDay(routes.Mars.start));
    select(grid.best);
    switchTab(false);
    notify('Could not load this flight. Showing the default Mars window.');
  }
}
startApp();
window.addEventListener('hashchange',startApp);
new ResizeObserver(() => draw()).observe($('space'));
