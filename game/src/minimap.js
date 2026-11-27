// The moving map in the corner of the HUD: the island painted once from the heightfield (sea,
// beaches, meadows, rock, snow, both runways), then each frame the route, the next objective and
// the aircraft's own arrow on top, north up.
import { WORLD } from './config.js';
import { AIRFIELDS, groundHeight, runwayPoint } from './heightfield.js';

const SIZE = 168;
const SPAN = WORLD.size * 0.82;   // metres shown across the map

function paintIsland() {
  const c = document.createElement('canvas');
  c.width = c.height = SIZE;
  const g = c.getContext('2d');
  const img = g.createImageData(SIZE, SIZE);
  for (let j = 0; j < SIZE; j += 1) {
    for (let i = 0; i < SIZE; i += 1) {
      const x = (i / SIZE - 0.5) * SPAN, z = (j / SIZE - 0.5) * SPAN;
      const h = groundHeight(x, z);
      let r, gr, b;
      if (h < 0) { const d = Math.min(1, -h / 140); r = 40 - d * 20; gr = 110 - d * 40; b = 150 - d * 30; }
      else if (h < 15) { r = 214; gr = 196; b = 140; }
      else if (h < 500) { const t = h / 500; r = 100 + t * 30; gr = 150 - t * 30; b = 70; }
      else if (h < 800) { const t = (h - 500) / 300; r = 130 + t * 30; gr = 120 + t * 20; b = 100 + t * 30; }
      else { r = 236; gr = 240; b = 244; }
      const k = (j * SIZE + i) * 4;
      img.data[k] = r; img.data[k + 1] = gr; img.data[k + 2] = b; img.data[k + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  g.strokeStyle = '#f4f1e6'; g.lineWidth = 3;
  for (const f of AIRFIELDS) {
    const a = runwayPoint(f, f.halfLength), b = runwayPoint(f, -f.halfLength);
    g.beginPath(); g.moveTo(...toMap(a.x, a.z)); g.lineTo(...toMap(b.x, b.z)); g.stroke();
  }
  return c;
}

export function toMap(x, z) {
  return [(x / SPAN + 0.5) * SIZE, (z / SPAN + 0.5) * SIZE];
}

export function createMinimap() {
  let base = null;
  /** Draw at (x, y) with scale s: the island, the route points, the target and the aircraft. */
  function draw(g, x, y, s, { position, headingRad, route = [], next = 0, target, storms = [] }) {
    if (!base) base = paintIsland();
    const size = SIZE * s;
    g.save();
    g.fillStyle = 'rgba(6,10,14,0.7)';
    g.fillRect(x - 6 * s, y - 6 * s, size + 12 * s, size + 30 * s);
    g.beginPath(); g.rect(x, y, size, size); g.clip();
    g.globalAlpha = 0.95;
    g.drawImage(base, x, y, size, size);
    g.globalAlpha = 1;
    const P = (px, pz) => { const [mx, my] = toMap(px, pz); return [x + mx * s, y + my * s]; };
    // Storm cells as weather-radar returns: green edge, yellow body, red core.
    for (const c of storms) {
      const [mx, my] = P(c.x, c.z);
      const rr = c.r / SPAN * SIZE * s;
      for (const [k, col] of [[1, 'rgba(70,200,90,0.45)'], [0.66, 'rgba(240,210,50,0.6)'], [0.33, 'rgba(230,60,50,0.75)']]) {
        g.fillStyle = col; g.beginPath(); g.arc(mx, my, rr * k, 0, Math.PI * 2); g.fill();
      }
    }
    if (route.length) {
      g.strokeStyle = 'rgba(255,176,46,0.85)'; g.lineWidth = 1.5 * s; g.setLineDash([4 * s, 3 * s]);
      g.beginPath();
      route.forEach((p, i) => { const [mx, my] = P(p.x, p.z); if (i === 0) g.moveTo(mx, my); else g.lineTo(mx, my); });
      g.stroke(); g.setLineDash([]);
      route.forEach((p, i) => {
        const [mx, my] = P(p.x, p.z);
        g.fillStyle = i < next ? '#59f08a' : i === next ? '#ffb02e' : '#f4f1e6';
        g.beginPath(); g.arc(mx, my, (i === next ? 3.6 : 2.2) * s, 0, Math.PI * 2); g.fill();
      });
    }
    if (target) {
      const [mx, my] = P(target.x, target.z);
      g.strokeStyle = '#5fe3ff'; g.lineWidth = 2 * s;
      g.beginPath(); g.arc(mx, my, 6 * s, 0, Math.PI * 2); g.stroke();
    }
    const [px, py] = P(position.x, position.z);
    g.translate(px, py); g.rotate(headingRad);
    g.fillStyle = '#ffffff'; g.strokeStyle = '#000'; g.lineWidth = 1;
    g.beginPath(); g.moveTo(0, -7 * s); g.lineTo(5 * s, 6 * s); g.lineTo(0, 3 * s); g.lineTo(-5 * s, 6 * s); g.closePath(); g.fill(); g.stroke();
    g.restore();
    g.fillStyle = '#ffd98a'; g.font = `700 ${Math.round(11 * s)}px "Trebuchet MS", sans-serif`; g.textAlign = 'left';
    g.fillText('LARKSPUR ISLAND', x, y + size + 16 * s);
    g.textAlign = 'right'; g.fillText('N ↑', x + size, y + size + 16 * s);
  }
  return { draw };
}
