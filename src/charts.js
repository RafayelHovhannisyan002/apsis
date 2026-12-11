import { fit } from './scene.js';
import { routes, span, offsetAt } from './mission.js';
import { norm } from './orbit.js';

const palette = [[220,252,105],[84,219,171],[38,146,175],[65,81,161],[54,38,95],[32,25,52]];
export const clamp = (n, low, high) => Math.max(low, Math.min(n, high));

export function mapPoint(grid, x, y) {
  const { min, max } = routes[grid.name];
  return {
    day: grid.start + Math.round(span * clamp(x,0,1)),
    days: Math.round(max - (max-min) * clamp(y,0,1))
  };
}

export function heatmap(canvas, grid) {
  const { cols, rows, values, best } = grid;
  // A logarithmic color stretch makes the narrow low-delta-v valleys visible.
  const sorted = values.slice().sort();
  const limit = Math.log1p(sorted[Math.floor(values.length * .85)] - best.total);
  const w = canvas.width = 615, h = canvas.height = 355;
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(w, h);
  const value = (i,j) => values[j*cols+i];
  for (let y=0; y<h; y++) {
    const v = (rows-1)*y/h, j = Math.floor(v), b = v-j;
    for (let x=0; x<w; x++) {
      const u = (cols-1)*x/w, i = Math.floor(u), a = u-i;
      const top = value(i,j)*(1-a) + value(i+1,j)*a;
      const bottom = value(i,j+1)*(1-a) + value(i+1,j+1)*a;
      const raw = top*(1-b) + bottom*b;
      if (!Number.isFinite(raw)) continue;
      const t = clamp(Math.log1p(raw - best.total) / limit, 0, 1);
      const p = t * (palette.length - 1), k = Math.min(4, Math.floor(p));
      const weight = p-k;
      const stripe = (t*15)%1;
      const dim = stripe < .06 && t < .99 ? .78 : 1;
      const index = 4*(x+w*y);
      for (let c=0; c<3; c++) {
        img.data[index+c] = dim * (palette[k][c]*(1-weight) + palette[k+1][c]*weight);
      }
      img.data[index+3] = 255;
    }
  }
  ctx.putImageData(img,0,0);
}

export function driftSeries(mission, error) {
  return Array.from({length:121}, (_,i) => norm(offsetAt(mission,i/120,error)));
}

export function driftChart(canvas, offsets, fraction) {
  const { ctx, w, h } = fit(canvas);
  if (!w || !h) return;
  const max = Math.max(1,...offsets);
  const y = value => h-5 - (h-14)*value/max;
  ctx.clearRect(0,0,w,h);
  ctx.strokeStyle = '#343945';
  ctx.lineWidth = 1;
  for (let i=0; i<=4; i++) {
    ctx.beginPath(); ctx.moveTo(0,y(max*i/4)); ctx.lineTo(w,y(max*i/4)); ctx.stroke();
  }
  ctx.beginPath();
  offsets.forEach((d,i) => ctx.lineTo(w*i/(offsets.length-1),y(d)));
  ctx.strokeStyle = '#c5f75d';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.lineTo(w,h); ctx.lineTo(0,h); ctx.closePath();
  const fill = ctx.createLinearGradient(0,0,0,h);
  fill.addColorStop(0,'#c5f75d44'); fill.addColorStop(1,'#c5f75d02');
  ctx.fillStyle = fill; ctx.fill();
  const at = fraction*(offsets.length-1), left = Math.floor(at);
  const gap = offsets[left]*(1-at+left) + offsets[Math.ceil(at)]*(at-left);
  const x = clamp(w*fraction,4,w-4);
  ctx.beginPath(); ctx.moveTo(x,0); ctx.lineTo(x,h);
  ctx.strokeStyle = '#ecf2fb88'; ctx.lineWidth = 1; ctx.stroke();
  ctx.beginPath(); ctx.arc(x,y(gap),4,0,Math.PI*2);
  ctx.fillStyle = '#fff'; ctx.fill();
}
