import { AU, position } from './planets.js';
import { flightAt, bodies } from './mission.js';

const tau = Math.PI * 2;
const lime = '#c5f75d';
const colors = { Earth: '#77bdff', Mars: '#ff905c', Venus: '#fcc474', Jupiter: '#f4c6a2' };

export function fit(canvas) {
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  const w = canvas.clientWidth, h = canvas.clientHeight;
  if (canvas.width !== w*ratio || canvas.height !== h*ratio) {
    canvas.width = Math.round(w*ratio);
    canvas.height = Math.round(h*ratio);
  }
  const ctx = canvas.getContext('2d');
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  return { ctx, w, h };
}

function layer(w, h) {
  const image = document.createElement('canvas');
  image.width = w;
  image.height = h;
  return image;
}

function disc(ctx, x, y, r, fill) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, tau);
  ctx.fillStyle = fill;
  ctx.fill();
}

function glow(ctx, x, y, radius, stops) {
  const brush = ctx.createRadialGradient(x, y, 0, x, y, radius);
  for (const [at, color] of stops) brush.addColorStop(at, color);
  disc(ctx, x, y, radius, brush);
}

// A deterministic, tiled value noise field for surface detail and stellar dust.
let seed = 158;
function random() {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return seed / 4294967296;
}
const texture = Float32Array.from({ length: 65536 }, random);
function noise(x, y) {
  const i = Math.floor(x), j = Math.floor(y);
  const a = x - i, b = y - j;
  const at = (u,v) => texture[((v & 255)<<8) + (u & 255)];
  return (1-b)*((1-a)*at(i,j) + a*at(i+1,j)) + b*((1-a)*at(i,j+1) + a*at(i+1,j+1));
}

function makeSky(w, h) {
  const sky = layer(w, h);
  const ctx = sky.getContext('2d');
  ctx.fillStyle = '#05070d';
  ctx.fillRect(0, 0, w, h);
  seed = 1329;
  // Render a faint diagonal band of dust at low resolution, then scatter stars.
  const dust = layer(Math.ceil(w/3), Math.ceil(h/3));
  const d = dust.getContext('2d');
  for (let i=0; i<dust.width; i++) {
    for (let j=0; j<dust.height; j++) {
      const cloud = noise(i/42,j/42)*.52 + noise(i/13,j/13)*.28 + noise(i/4,j/4)*.2;
      const band = (j/dust.height + i/dust.width*.68 - .84) * 4.5;
      const alpha = cloud**2 * Math.exp(-band*band) * .37;
      d.fillStyle = 'rgba(58,89,144,' + alpha + ')';
      d.fillRect(i,j,1,1);
    }
  }
  ctx.drawImage(dust, 0, 0, w, h);
  for (let i=0; i<w*h/210; i++) {
    const x = random()*w, y = random()*h, t = random()**6;
    ctx.globalAlpha = .16 + .72*t;
    if (t > .96) glow(ctx,x,y,4,[[0,'#a7ccff90'],[1,'#6f9eff00']]);
    disc(ctx, x, y, .42 + .65*t, i%8 ? '#d7e7ff' : '#ffdeb9');
  }
  return sky;
}

// Shaded sphere sprites are drawn once, then rotated to face the Sun.
function sphere(name) {
  const surface = layer(160,160);
  const ctx = surface.getContext('2d');
  const pixels = ctx.createImageData(160,160);
  for (let j=0; j<160; j++) {
    for (let i=0; i<160; i++) {
      const x = (i-79.5)/80, y = (j-79.5)/80;
      if (x*x+y*y > 1) continue;
      const z = Math.sqrt(1-x*x-y*y);
      const u = 30 + Math.atan2(x,z)*4, v = 40 + Math.asin(y)*4;
      const n = .46*noise(u,v) + .28*noise(u*2,v*2) + .16*noise(u*5,v*5) + .1*noise(u*18,v*18);
      const band = noise(u*.4+n, v*5+n*.9);
      let base;
      if (name === 'Earth') {
        base = n > .53 ? [85,151,122] : [24,105,203];
        if (band + noise(u*3,v*2)*.54 > 1.01 || Math.abs(y) > .94) base = [220,245,255];
      } else if (name === 'Mars') base = n > .43 ? [242,112,61] : [164,64,38];
      else if (name === 'Jupiter') base = band > .55 ? [195,126,83] : [249,215,174];
      else if (name === 'Venus') base = [246,169+band*45,78+band*70];
      else base = [255,142+n*140,40+n*180];
      const light = Math.max(0, .77*x + .64*z);
      const shade = name === 'Sun' ? .77+.28*z+.2*n : .055 + (.65+.65*n)*Math.sqrt(light);
      const edge = name === 'Sun' ? 0 : 72*(1-z)**3;
      const k = (j*160+i)*4;
      for (let c=0; c<3; c++) pixels.data[k+c] = base[c]*shade + edge;
      pixels.data[k+3] = 255;
    }
  }
  ctx.putImageData(pixels,0,0);
  return surface;
}

const sprites = Object.fromEntries(['Sun', ...Object.keys(bodies)].map(name => [name, sphere(name)]));

export function planetIcon(canvas, name) {
  canvas.width = canvas.height = 70;
  const ctx = canvas.getContext('2d');
  ctx.translate(35,35);
  ctx.rotate(-2.55);
  ctx.drawImage(sprites[name],-32,-32,64,64);
}

export function scene(canvas, ruler) {
  let sky, m, paths, track, extent;
  let rotation, slope, zoom;
  function reset() {
    rotation = -1.12;
    slope = .61;
    zoom = 1;
  }
  reset();

  function load(mission) {
    m = mission;
    const names = ['Venus','Earth','Mars','Jupiter'];
    paths = names.slice(0, Math.max(3, names.indexOf(m.name)+1)).map(name => {
      const period = bodies[name].period;
      // Sample about the launch epoch to avoid extrapolating past 2050.
      const points = Array.from({length:361}, (_, i) =>
        position(name, m.start - period * (1 - i/360)));
      return { name, points };
    });
    track = Array.from({ length:361 }, (_, i) => flightAt(m,i/360).r);
    extent = Math.max(m.name === 'Jupiter' ? 5.46 : 1.6, ...track.map(p => Math.hypot(...p)/AU));
  }

  function draw(progress) {
    const { ctx, w, h } = fit(canvas);
    if (!w || !h || !m) return;
    if (!sky || sky.width !== w || sky.height !== h) sky = makeSky(w,h);
    ctx.drawImage(sky, 0, 0);
    const small = w < 570;
    const cx = w*.5, cy = h*.492;
    const size = zoom * Math.min(w*.425, (h - (small ? 159 : 205))*.47 / slope) / extent;
    const unit = [.1,.2,.5,1,2,5,10].find(n => n*size >= 53) || 10;
    ruler.style.width = unit*size + 'px';
    ruler.textContent = unit + ' AU';
    const sin = Math.sin(rotation), cos = Math.cos(rotation);
    function project([x,y,z]) {
      return [
        cx + size*(x*cos - y*sin)/AU,
        cy - size*((y*cos + x*sin)*slope + z*Math.sqrt(1-slope*slope))/AU
      ];
    }
    function line(points, color, width, dash = []) {
      ctx.beginPath();
      for (const p of points) ctx.lineTo(...project(p));
      ctx.lineWidth = width;
      ctx.strokeStyle = color;
      ctx.setLineDash(dash);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    for (const {name, points} of paths) {
      const focus = name === m.name || name === 'Earth';
      line(points, focus ? '#9fb2d379' : '#718bb54a', focus ? 1.1 : .9);
      for (let i=0; i<360; i+=5) disc(ctx,...project(points[i]), i%30 ? .65 : 1.35, '#cad9fa64');
    }
    // Soft halo around a textured stellar disc.
    const sr = Math.min(30, Math.max(12, (small ? 14 : 22)*Math.sqrt(zoom)));
    glow(ctx,cx,cy,sr*7,[[0,'#ffe297'],[.15,'#ffb338b0'],[.3,'#ff87282e'],[.65,'#dc60200c'],[1,'#ff752000']]);
    glow(ctx,cx,cy,sr*1.7,[[0,'#fff0bf'],[.6,'#ffad38be'],[1,'#ff820000']]);
    ctx.drawImage(sprites.Sun,cx-sr,cy-sr,sr*2,sr*2);

    const current = project(flightAt(m,progress).r);
    const start = project(m.r), end = project(m.target);
    ctx.save();
    ctx.lineCap = 'round';
    ctx.shadowColor = '#bcff4c80';
    ctx.shadowBlur = 9;
    line(track, '#c8fa6599', 1.7, [5,6]);
    line(track.slice(0,1 + Math.floor(progress*360)), lime, 2.5);
    ctx.restore();

    const labels = [];
    const occupied = [[cx,cy,sr+4], [...current,12], [...start,7], [...end,11]];
    const elapsed = m.days*progress;
    for (const {name} of paths) {
      const [x,y] = project(position(name, m.start + elapsed));
      const focus = name === m.name || name === 'Earth';
      const r = (small ? .73 : 1)*(focus ? (name === 'Jupiter' ? 22 : 14) : 6)*Math.min(1.4,Math.sqrt(zoom));
      const color = colors[name];
      glow(ctx,x,y,r*2.6,[[0,color+'aa'],[.4,color+'38'],[1,color+'00']]);
      ctx.save();
      ctx.translate(x,y);
      ctx.rotate(Math.atan2(cy-y,cx-x));
      ctx.drawImage(sprites[name],-r,-r,r*2,r*2);
      ctx.restore();
      occupied.push([x,y,r+3]);
      labels.push({label:name, x, y, r, focus, color:focus ? '#f7f9ff' : '#9ea9bd'});
    }

    function ring([x,y], radius) {
      ctx.beginPath();
      ctx.arc(x,y,radius,0,tau);
      ctx.strokeStyle = lime;
      ctx.lineWidth = 1.3;
      ctx.stroke();
      disc(ctx,x,y,2.7,lime);
    }
    if (progress > .04) ring(start,5);
    if (progress < .97) {
      ring(end,9);
      labels.push({label:'Arrival', x:end[0],y:end[1],r:10,focus:true,color:lime});
    }
    if (progress > .02 && progress < .98) {
      const ahead = project(flightAt(m,progress + .001).r);
      ctx.save();
      ctx.translate(...current);
      ctx.rotate(Math.atan2(ahead[1] - current[1], ahead[0] - current[0]));
      ctx.shadowBlur = 14;
      ctx.shadowColor = lime;
      ctx.fillStyle = '#e7ffb1';
      ctx.strokeStyle = '#3d540c';
      ctx.beginPath();
      ctx.moveTo(12,0); ctx.lineTo(-8,-7); ctx.lineTo(-4,0); ctx.lineTo(-8,7); ctx.closePath();
      ctx.stroke(); ctx.fill();
      ctx.restore();
    }

    // Give labels a choice of sides to keep them clear of planets and each other.
    const boxes = [];
    for (const {label, x, y, r, focus, color} of labels.sort((a,b) => b.focus-a.focus)) {
      if (x < 0 || x > w || y < 0 || y > h || (!focus && small)) continue;
      ctx.font = (focus ? '600 ' : '400 ') + (small ? 12 : focus ? 15 : 13) + 'px Segoe UI, Arial';
      const width = ctx.measureText(label).width;
      const side = x > cx ? 1 : -1;
      for (const [dx,dy] of [[side,0],[0,-1],[0,1],[-side,0],[side,-1],[-side,1]]) {
        const left = x + dx*(r+9+width/2) - width/2;
        const top = y + dy*(r+16) - 9;
        const right = left + width, bottom = top+18;
        if (left < 8 || right > w-8 || top < 70 || bottom > h-(small?78:107)) continue;
        if (occupied.some(([u,v,s]) => u+s>left && u-s<right && v+s>top && v-s<bottom)) continue;
        if (boxes.some(([a,b,c,d]) => right>a && left<c && bottom>b && top<d)) continue;
        boxes.push([left-5,top-3,right+5,bottom+3]);
        ctx.lineWidth = 3;
        ctx.strokeStyle = '#05080edb';
        ctx.strokeText(label,left,top+14);
        ctx.fillStyle = color;
        ctx.fillText(label,left,top+14);
        break;
      }
    }
  }

  return {
    load, draw, reset,
    orbit(dx,dy) {
      rotation += dx*.008;
      slope = Math.max(.16,Math.min(1,slope+dy*.004));
    },
    toggle() { slope = slope === 1 ? .61 : 1; },
    top() { return slope === 1; },
    magnify(ratio) { zoom = Math.max(.55,Math.min(4,zoom*ratio)); }
  };
}
