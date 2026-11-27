// The heads-up display and instrument panel, painted on a 2D canvas over the 3D view: a backlit
// six-pack (airspeed, attitude, altimeter, heading, vertical speed, fuel), throttle and damage
// bars, gear/flaps/stall annunciators, a heading tape with SPD/ALT/HDG readouts, the mission card,
// a marker on the next objective and centre-screen callouts.
import * as THREE from 'three';
import { airspeed, heading, pitchAngle, bankAngle, verticalSpeed, altitudeAGL } from './flight.js';
import { createMinimap } from './minimap.js';

const KT = 1.94384, FT = 3.28084;
const GLOW = '#ffd98a', LIT = '#f4f1e6', GREEN = '#59f08a', RED = '#ff5b4d';

export function createHud(canvas) {
  const g = canvas.getContext('2d');
  const minimap = createMinimap();
  let w = 0, h = 0, s = 1;
  let leftBottom = 0;
  const callouts = [];

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    w = window.innerWidth; h = window.innerHeight;
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    canvas.style.width = w + 'px'; canvas.style.height = h + 'px';
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    s = Math.min(h / 820, w / 1300);
  }
  resize();
  window.addEventListener('resize', resize);

  function callout(text, color = LIT, seconds = 2.2, small = '') {
    callouts.push({ text, color, small, until: performance.now() / 1000 + seconds });
  }

  function bezel(cx, cy, r) {
    const ring = g.createRadialGradient(cx - r * 0.3, cy - r * 0.4, r * 0.2, cx, cy, r * 1.12);
    ring.addColorStop(0, '#5d6268'); ring.addColorStop(0.7, '#2a2d31'); ring.addColorStop(1, '#141517');
    g.fillStyle = ring;
    g.beginPath(); g.arc(cx, cy, r * 1.12, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#0d0f12';
    g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.fill();
    for (const a of [0.25, 0.75, 1.25, 1.75]) {
      g.fillStyle = '#1b1c1f';
      g.beginPath(); g.arc(cx + Math.cos(a * Math.PI) * r * 1.05, cy + Math.sin(a * Math.PI) * r * 1.05, r * 0.05, 0, Math.PI * 2); g.fill();
    }
  }

  function glass(cx, cy, r) {
    const shine = g.createLinearGradient(cx - r, cy - r, cx + r * 0.2, cy + r * 0.3);
    shine.addColorStop(0, 'rgba(255,255,255,0.16)');
    shine.addColorStop(0.5, 'rgba(255,255,255,0.03)');
    shine.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = shine;
    g.beginPath(); g.arc(cx, cy, r, Math.PI * 0.95, Math.PI * 1.85); g.closePath(); g.fill();
  }

  function needle(cx, cy, angle, length, width, color) {
    g.save();
    g.translate(cx, cy); g.rotate(angle);
    g.shadowColor = 'rgba(0,0,0,0.6)'; g.shadowBlur = 4 * s; g.shadowOffsetY = 2 * s;
    g.fillStyle = color;
    g.beginPath();
    g.moveTo(-width, length * 0.18); g.lineTo(0, -length); g.lineTo(width, length * 0.18); g.closePath(); g.fill();
    g.restore();
    g.fillStyle = '#2b2b2b';
    g.beginPath(); g.arc(cx, cy, width * 1.6, 0, Math.PI * 2); g.fill();
  }

  function dial(cx, cy, r, { min, max, from = -Math.PI * 0.75, to = Math.PI * 0.75, major, minor, label, unit, value, arcs = [], format = (v) => v }) {
    bezel(cx, cy, r);
    const ang = (v) => from + (Math.min(Math.max(v, min), max) - min) / (max - min) * (to - from) - Math.PI / 2;
    for (const [a, b, col] of arcs) {
      g.strokeStyle = col; g.lineWidth = r * 0.07;
      g.beginPath(); g.arc(cx, cy, r * 0.86, ang(a), ang(b)); g.stroke();
    }
    g.strokeStyle = LIT; g.fillStyle = GLOW;
    g.font = `600 ${Math.round(r * 0.2)}px "Trebuchet MS", sans-serif`;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    for (let v = min; v <= max + 1e-6; v += minor) {
      const a = ang(v), isMajor = Math.abs((v - min) / major - Math.round((v - min) / major)) < 1e-6;
      const r0 = r * (isMajor ? 0.74 : 0.82);
      g.lineWidth = isMajor ? 2.2 * s : 1.2 * s;
      g.beginPath(); g.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0); g.lineTo(cx + Math.cos(a) * r * 0.93, cy + Math.sin(a) * r * 0.93); g.stroke();
      if (isMajor) g.fillText(format(Math.round(v * 1000) / 1000), cx + Math.cos(a) * r * 0.56, cy + Math.sin(a) * r * 0.56);
    }
    g.fillStyle = 'rgba(255,217,138,0.75)';
    g.font = `600 ${Math.round(r * 0.15)}px "Trebuchet MS", sans-serif`;
    g.fillText(label, cx, cy - r * 0.3);
    g.fillText(unit, cx, cy + r * 0.32);
    needle(cx, cy, ang(value) + Math.PI / 2, r * 0.82, r * 0.06, LIT);
    glass(cx, cy, r);
  }

  function attitude(cx, cy, r, pitch, bank) {
    bezel(cx, cy, r);
    g.save();
    g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.clip();
    g.translate(cx, cy); g.rotate(-bank);
    const off = pitch * r * 2.2;
    g.fillStyle = '#2c7fd0'; g.fillRect(-r * 2, -r * 3 + off, r * 4, r * 3);
    g.fillStyle = '#8a5a2b'; g.fillRect(-r * 2, off, r * 4, r * 3);
    g.strokeStyle = '#fff'; g.lineWidth = 2 * s;
    g.beginPath(); g.moveTo(-r * 2, off); g.lineTo(r * 2, off); g.stroke();
    g.lineWidth = 1.2 * s;
    for (let p = -20; p <= 20; p += 5) {
      if (!p) continue;
      const y = off - p * (Math.PI / 180) * r * 2.2;
      const len = p % 10 ? r * 0.15 : r * 0.3;
      g.beginPath(); g.moveTo(-len, y); g.lineTo(len, y); g.stroke();
    }
    g.restore();
    // Bank scale and fixed aircraft symbol.
    g.strokeStyle = LIT; g.lineWidth = 2 * s;
    for (const a of [-60, -45, -30, -20, -10, 0, 10, 20, 30, 45, 60]) {
      const t = (a - 90) * Math.PI / 180;
      const r0 = a % 30 ? r * 0.88 : r * 0.8;
      g.beginPath(); g.moveTo(cx + Math.cos(t) * r0, cy + Math.sin(t) * r0); g.lineTo(cx + Math.cos(t) * r * 0.96, cy + Math.sin(t) * r * 0.96); g.stroke();
    }
    g.strokeStyle = '#ffb02e'; g.lineWidth = 4 * s; g.lineCap = 'round';
    g.beginPath(); g.moveTo(cx - r * 0.5, cy); g.lineTo(cx - r * 0.16, cy); g.lineTo(cx - r * 0.08, cy + r * 0.08); g.moveTo(cx + r * 0.5, cy); g.lineTo(cx + r * 0.16, cy); g.lineTo(cx + r * 0.08, cy + r * 0.08); g.stroke();
    g.fillStyle = '#ffb02e'; g.beginPath(); g.arc(cx, cy, 3.5 * s, 0, Math.PI * 2); g.fill();
    g.lineCap = 'butt';
    glass(cx, cy, r);
  }

  function compass(cx, cy, r, hdg, bug) {
    bezel(cx, cy, r);
    g.save(); g.translate(cx, cy); g.rotate(-hdg);
    g.strokeStyle = LIT; g.fillStyle = GLOW;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    for (let d = 0; d < 360; d += 5) {
      const a = d * Math.PI / 180 - Math.PI / 2;
      const major = d % 30 === 0;
      g.lineWidth = major ? 2 * s : 1 * s;
      g.beginPath(); g.moveTo(Math.cos(a) * r * (major ? 0.76 : 0.84), Math.sin(a) * r * (major ? 0.76 : 0.84)); g.lineTo(Math.cos(a) * r * 0.93, Math.sin(a) * r * 0.93); g.stroke();
      if (major) {
        g.save(); g.translate(Math.cos(a) * r * 0.6, Math.sin(a) * r * 0.6); g.rotate(a + Math.PI / 2);
        g.font = `600 ${Math.round(r * (d % 90 ? 0.17 : 0.22))}px "Trebuchet MS", sans-serif`;
        g.fillStyle = d % 90 ? GLOW : LIT;
        g.fillText({ 0: 'N', 90: 'E', 180: 'S', 270: 'W' }[d] ?? String(d / 10), 0, 0);
        g.restore();
      }
    }
    if (bug != null) {
      const a = bug - Math.PI / 2;
      g.fillStyle = '#5fe3ff';
      g.save(); g.rotate(a + Math.PI / 2);
      g.fillRect(-r * 0.07, -r * 0.99, r * 0.14, r * 0.12);
      g.restore();
    }
    g.restore();
    g.fillStyle = '#ffb02e';
    g.beginPath(); g.moveTo(cx, cy - r * 0.35); g.lineTo(cx - r * 0.12, cy + r * 0.2); g.lineTo(cx, cy + r * 0.1); g.lineTo(cx + r * 0.12, cy + r * 0.2); g.closePath(); g.fill();
    g.fillStyle = LIT; g.fillRect(cx - 1.5 * s, cy - r * 0.99, 3 * s, r * 0.14);
    glass(cx, cy, r);
  }

  function bar(x, y, bw, bh, value, label, color, text) {
    g.fillStyle = 'rgba(8,10,12,0.85)'; g.fillRect(x, y, bw, bh);
    g.strokeStyle = '#55595e'; g.lineWidth = 1.5 * s; g.strokeRect(x, y, bw, bh);
    const fill = Math.max(0, Math.min(1, value));
    const grad = g.createLinearGradient(0, y + bh, 0, y);
    grad.addColorStop(0, color); grad.addColorStop(1, '#ffffff');
    g.fillStyle = grad; g.globalAlpha = 0.85;
    g.fillRect(x + 3 * s, y + bh - 3 * s - (bh - 6 * s) * fill, bw - 6 * s, (bh - 6 * s) * fill);
    g.globalAlpha = 1;
    g.fillStyle = GLOW; g.textAlign = 'center';
    g.font = `700 ${Math.round(11 * s)}px "Trebuchet MS", sans-serif`;
    g.fillText(label, x + bw / 2, y + bh + 13 * s);
    g.fillStyle = LIT; g.fillText(text, x + bw / 2, y - 9 * s);
  }

  function lamp(x, y, text, on, color) {
    g.fillStyle = on ? color : 'rgba(40,42,46,0.9)';
    g.shadowColor = on ? color : 'transparent'; g.shadowBlur = on ? 10 * s : 0;
    g.fillRect(x, y, 70 * s, 20 * s);
    g.shadowBlur = 0;
    g.strokeStyle = '#111'; g.strokeRect(x, y, 70 * s, 20 * s);
    g.fillStyle = on ? '#111' : '#6b6f75';
    g.font = `800 ${Math.round(11 * s)}px "Trebuchet MS", sans-serif`;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(text, x + 35 * s, y + 10.5 * s);
  }

  function headingTape(hdgDeg, spdKt, altFt) {
    const cx = w / 2, y = 26 * s, tw = 420 * s;
    g.fillStyle = 'rgba(6,10,14,0.55)';
    g.fillRect(cx - tw / 2, y - 16 * s, tw, 46 * s);
    g.save();
    g.beginPath(); g.rect(cx - tw / 2, y - 16 * s, tw, 46 * s); g.clip();
    g.strokeStyle = LIT; g.fillStyle = LIT; g.textAlign = 'center';
    g.font = `600 ${Math.round(13 * s)}px "Trebuchet MS", sans-serif`;
    const pxPerDeg = 3.2 * s;
    for (let d = Math.floor(hdgDeg - 70); d <= hdgDeg + 70; d += 1) {
      if (d % 5) continue;
      const x = cx + (d - hdgDeg) * pxPerDeg;
      const dd = ((d % 360) + 360) % 360;
      g.lineWidth = dd % 10 ? 1 : 2;
      g.beginPath(); g.moveTo(x, y + 18 * s); g.lineTo(x, y + (dd % 10 ? 24 : 28) * s); g.stroke();
      if (dd % 10 === 0) g.fillText({ 0: 'N', 90: 'E', 180: 'S', 270: 'W' }[dd] ?? String(dd).padStart(3, '0'), x, y + 10 * s);
    }
    g.restore();
    g.fillStyle = '#ffb02e';
    g.beginPath(); g.moveTo(cx, y + 18 * s); g.lineTo(cx - 6 * s, y + 30 * s); g.lineTo(cx + 6 * s, y + 30 * s); g.closePath(); g.fill();
    // Big readouts beside the tape.
    const box = (x, label, value) => {
      g.fillStyle = 'rgba(6,10,14,0.65)'; g.fillRect(x - 70 * s, y - 16 * s, 140 * s, 46 * s);
      g.strokeStyle = 'rgba(255,217,138,0.6)'; g.strokeRect(x - 70 * s, y - 16 * s, 140 * s, 46 * s);
      g.fillStyle = GLOW; g.font = `700 ${Math.round(12 * s)}px "Trebuchet MS", sans-serif`; g.textAlign = 'left';
      g.fillText(label, x - 62 * s, y - 2 * s);
      g.fillStyle = LIT; g.font = `700 ${Math.round(24 * s)}px "Trebuchet MS", sans-serif`; g.textAlign = 'right';
      g.fillText(value, x + 62 * s, y + 18 * s);
    };
    box(cx - tw / 2 - 84 * s, 'SPD KT', String(Math.round(spdKt)));
    box(cx + tw / 2 + 84 * s, 'ALT FT', Math.round(altFt).toLocaleString('en-US'));
    g.fillStyle = 'rgba(6,10,14,0.75)'; g.fillRect(cx - 34 * s, y + 32 * s, 68 * s, 24 * s);
    g.fillStyle = LIT; g.textAlign = 'center'; g.font = `700 ${Math.round(15 * s)}px "Trebuchet MS", sans-serif`;
    g.fillText('HDG ' + String(Math.round(hdgDeg) % 360).padStart(3, '0') + '°', cx, y + 49 * s);
  }

  let cardBottom = 0;
  /** The mission card: sortie number and score, the title, a ticked objectives list, then live lines. */
  function missionCard(info) {
    cardBottom = 18 * s;
    if (!info) return;
    const x = 18 * s, y = 18 * s, cw = 318 * s;
    const checks = info.checklist || [];
    const lines = info.lines || [];
    const ch = (62 + checks.length * 19 + 6 + lines.length * 18) * s;
    g.fillStyle = 'rgba(6,10,14,0.66)'; g.fillRect(x, y, cw, ch);
    g.fillStyle = '#ffb02e'; g.fillRect(x, y, 4 * s, ch);
    g.textAlign = 'left'; g.textBaseline = 'alphabetic';
    g.fillStyle = GLOW; g.font = `700 ${Math.round(12 * s)}px "Trebuchet MS", sans-serif`;
    g.fillText(`${info.sortie || ''} · ${info.tag.toUpperCase()}`, x + 16 * s, y + 20 * s);
    g.textAlign = 'right'; g.fillStyle = LIT;
    g.fillText(`SCORE ${Number(info.score || 0).toLocaleString('en-US')}`, x + cw - 12 * s, y + 20 * s);
    g.textAlign = 'left';
    g.fillStyle = LIT; g.font = `700 ${Math.round(21 * s)}px "Trebuchet MS", sans-serif`;
    g.fillText(info.title, x + 16 * s, y + 46 * s);
    let yy = y + 66 * s;
    g.font = `600 ${Math.round(13.5 * s)}px "Trebuchet MS", sans-serif`;
    for (const [text, done] of checks) {
      g.strokeStyle = done ? GREEN : '#9aa7b3'; g.lineWidth = 1.6 * s;
      g.strokeRect(x + 16 * s, yy - 11 * s, 12 * s, 12 * s);
      if (done) { g.beginPath(); g.moveTo(x + 18 * s, yy - 5 * s); g.lineTo(x + 21.5 * s, yy - 1.5 * s); g.lineTo(x + 27 * s, yy - 10 * s); g.stroke(); }
      g.fillStyle = done ? '#a9f5c4' : '#ffffff';
      g.fillText(text, x + 36 * s, yy);
      yy += 19 * s;
    }
    yy += 4 * s;
    g.font = `500 ${Math.round(13 * s)}px "Trebuchet MS", sans-serif`;
    for (const line of lines) { g.fillStyle = '#c9d3dc'; g.fillText(line, x + 16 * s, yy); yy += 18 * s; }
    cardBottom = y + ch;
  }

  /** A radio call across the top of the screen, like a tower or a fire boss talking to you. */
  function radioLine(radio) {
    if (!radio) return;
    const [who, text] = radio;
    g.font = `700 ${Math.round(13.5 * s)}px "Trebuchet MS", sans-serif`;
    const tw = g.measureText(`${who}: ${text}`).width + 26 * s;
    const x = w / 2 - tw / 2, y = 84 * s;
    g.fillStyle = 'rgba(6,10,14,0.66)'; g.fillRect(x, y, tw, 24 * s);
    g.fillStyle = '#ffb02e'; g.fillRect(x, y, 3 * s, 24 * s);
    g.textAlign = 'left'; g.textBaseline = 'middle';
    g.fillStyle = '#ffb02e'; g.fillText(`${who}:`, x + 12 * s, y + 12.5 * s);
    const wwho = g.measureText(`${who}: `).width;
    g.fillStyle = LIT; g.font = `600 ${Math.round(13.5 * s)}px "Trebuchet MS", sans-serif`;
    g.fillText(text, x + 12 * s + wwho, y + 12.5 * s);
    g.textBaseline = 'alphabetic';
  }

  /** Angle of attack, G, vertical speed, fuel endurance and airframe integrity. */
  function flightData(x, y, state) {
    const burn = 0.04 + 0.55 * state.throttle;
    const minutes = state.engineOn ? state.fuel / burn / 60 : 0;
    const rows = [
      ['AOA', `${((state.aoa || 0) * 180 / Math.PI).toFixed(1)}°`, Math.abs(state.aoa || 0) > 0.25 ? '#f2c12e' : LIT],
      ['LOAD', `${(state.gLoad || 1).toFixed(1)} G`, Math.abs(state.gLoad || 1) > 4 ? '#f2c12e' : LIT],
      ['V/S', `${Math.round(verticalSpeed(state) * FT * 60)} fpm`, LIT],
      ['ENDURANCE', state.fuel > 500 ? '—' : `${minutes.toFixed(1)} min`, minutes < 3 && state.fuel < 500 ? RED : LIT],
    ];
    g.fillStyle = 'rgba(6,10,14,0.7)'; g.fillRect(x - 6 * s, y, 180 * s, (rows.length * 17 + 40) * s);
    g.textBaseline = 'alphabetic';
    g.fillStyle = GLOW; g.textAlign = 'left'; g.font = `700 ${Math.round(12 * s)}px "Trebuchet MS", sans-serif`;
    g.fillText('FLIGHT DATA', x + 4 * s, y + 16 * s);
    rows.forEach(([k, v, c], i) => {
      const yy = y + (34 + i * 17) * s;
      g.fillStyle = '#9aa7b3'; g.textAlign = 'left'; g.font = `600 ${Math.round(12 * s)}px "Trebuchet MS", sans-serif`;
      g.fillText(k, x + 4 * s, yy);
      g.fillStyle = c; g.textAlign = 'right'; g.font = `700 ${Math.round(13 * s)}px "Trebuchet MS", sans-serif`;
      g.fillText(v, x + 166 * s, yy);
    });
    const by = y + (rows.length * 17 + 24) * s;
    g.fillStyle = '#9aa7b3'; g.textAlign = 'left'; g.font = `600 ${Math.round(11 * s)}px "Trebuchet MS", sans-serif`;
    g.fillText('AIRFRAME', x + 4 * s, by + 8 * s);
    g.fillStyle = '#1b2a3a'; g.fillRect(x + 70 * s, by, 96 * s, 9 * s);
    g.fillStyle = state.damage > 0.5 ? RED : GREEN; g.fillRect(x + 70 * s, by, 96 * s * (1 - state.damage), 9 * s);
  }

  function targetMarker(camera, target, label) {
    if (!target) return;
    const v = new THREE.Vector3(target.x, target.y, target.z).project(camera);
    const behind = v.z > 1;
    let x = (v.x * 0.5 + 0.5) * w, y = (-v.y * 0.5 + 0.5) * h;
    const margin = 60 * s;
    const inside = !behind && x > margin && x < w - margin && y > margin && y < h - 220 * s;
    if (!inside) {
      let dx = x - w / 2, dy = y - h / 2;
      if (behind) { dx = -dx; dy = -dy; }
      const a = Math.atan2(dy, dx);
      x = w / 2 + Math.cos(a) * Math.min(w, h) * 0.32;
      y = h / 2 + Math.sin(a) * Math.min(w, h) * 0.32;
      g.save(); g.translate(x, y); g.rotate(a);
      g.fillStyle = '#5fe3ff';
      g.beginPath(); g.moveTo(18 * s, 0); g.lineTo(-8 * s, -11 * s); g.lineTo(-3 * s, 0); g.lineTo(-8 * s, 11 * s); g.closePath(); g.fill();
      g.restore();
    } else {
      g.strokeStyle = '#5fe3ff'; g.lineWidth = 2 * s;
      g.beginPath(); g.moveTo(x, y - 14 * s); g.lineTo(x + 14 * s, y); g.lineTo(x, y + 14 * s); g.lineTo(x - 14 * s, y); g.closePath(); g.stroke();
    }
    g.fillStyle = '#5fe3ff'; g.textAlign = 'center';
    g.font = `700 ${Math.round(13 * s)}px "Trebuchet MS", sans-serif`;
    g.fillText(label, x, y + 30 * s);
  }

  /** Wind arrow relative to the nose, with speed in knots. */
  function windBox(x, y, wind, hdg) {
    const kt = Math.hypot(wind.x, wind.z) * KT;
    g.fillStyle = 'rgba(6,10,14,0.7)'; g.fillRect(x - 6 * s, y, 180 * s, 30 * s);
    g.fillStyle = GLOW; g.textAlign = 'left'; g.textBaseline = 'middle';
    g.font = `700 ${Math.round(12 * s)}px "Trebuchet MS", sans-serif`;
    const from = (Math.atan2(-wind.x, wind.z) * 180 / Math.PI + 360) % 360;
    g.fillText(`WIND ${String(Math.round(from)).padStart(3, '0')}° / ${Math.round(kt)} KT`, x + 30 * s, y + 15 * s);
    g.save(); g.translate(x + 12 * s, y + 15 * s);
    g.rotate(Math.atan2(wind.x, -wind.z) - hdg);
    g.strokeStyle = '#5fe3ff'; g.lineWidth = 2.5 * s;
    g.beginPath(); g.moveTo(0, 9 * s); g.lineTo(0, -9 * s); g.moveTo(-5 * s, -3 * s); g.lineTo(0, -9 * s); g.lineTo(5 * s, -3 * s); g.stroke();
    g.restore();
  }

  /** Glide-path and centreline guidance on final, like a PAPI read-out. */
  function approachPanel(x, y, a) {
    const ok = a.glideState === 'ON PATH' || a.glideState === 'FLARE';
    g.fillStyle = 'rgba(6,10,14,0.75)'; g.fillRect(x - 6 * s, y, 180 * s, 92 * s);
    g.fillStyle = '#ffb02e'; g.fillRect(x - 6 * s, y, 3 * s, 92 * s);
    g.textAlign = 'left'; g.textBaseline = 'alphabetic';
    g.fillStyle = GLOW; g.font = `700 ${Math.round(12 * s)}px "Trebuchet MS", sans-serif`;
    g.fillText(`APPROACH · RWY ${a.field.number}`, x + 4 * s, y + 17 * s);
    g.fillStyle = LIT; g.font = `600 ${Math.round(13 * s)}px "Trebuchet MS", sans-serif`;
    g.fillText(a.field.name, x + 4 * s, y + 34 * s);
    g.fillText('Glide', x + 4 * s, y + 53 * s);
    g.fillText('Line', x + 4 * s, y + 71 * s);
    g.fillText('Dist', x + 4 * s, y + 88 * s);
    g.font = `700 ${Math.round(13 * s)}px "Trebuchet MS", sans-serif`;
    g.fillStyle = ok ? GREEN : '#f2c12e'; g.fillText(`${a.glideState} ${a.glide.toFixed(1)}°`, x + 54 * s, y + 53 * s);
    g.fillStyle = a.lineState === 'ON LINE' ? GREEN : '#f2c12e'; g.fillText(a.lineState, x + 54 * s, y + 71 * s);
    g.fillStyle = LIT; g.fillText(`${(Math.max(a.dist, 0) / 1000).toFixed(2)} km`, x + 54 * s, y + 88 * s);
    // Four PAPI dots: white above the slope, red below.
    [3.5, 3.17, 2.83, 2.5].forEach((ang, i) => {
      g.fillStyle = a.glide > ang ? '#fff6e8' : '#ff3b2b';
      g.beginPath(); g.arc(x + 120 * s + i * 13 * s, y + 30 * s, 4.5 * s, 0, Math.PI * 2); g.fill();
    });
  }

  /** A mission-specific gauge (water tank, crates aboard) under the mission card. */
  function extraPanel(e) {
    const x = 18 * s, y = cardBottom + 8 * s;
    leftBottom = y + 40 * s;
    g.fillStyle = 'rgba(6,10,14,0.7)'; g.fillRect(x, y, 300 * s, 40 * s);
    g.fillStyle = GLOW; g.textAlign = 'left'; g.textBaseline = 'middle';
    g.font = `700 ${Math.round(12 * s)}px "Trebuchet MS", sans-serif`;
    g.fillText(e.label, x + 12 * s, y + 13 * s);
    g.fillStyle = '#1b2a3a'; g.fillRect(x + 12 * s, y + 22 * s, 276 * s, 10 * s);
    g.fillStyle = e.color || '#4fc3f7'; g.fillRect(x + 12 * s, y + 22 * s, 276 * s * Math.max(0, Math.min(1, e.value)), 10 * s);
    g.fillStyle = LIT; g.textAlign = 'right'; g.fillText(e.text, x + 288 * s, y + 13 * s);
  }

  /** Weather: turbulence in the cell, wing ice building above the freezing level, the nearest cell. */
  function weatherPanel(x, y, wx) {
    const levelColor = { NONE: GREEN, LIGHT: '#c8e86a', MODERATE: '#f2c12e', SEVERE: RED }[wx.level];
    g.fillStyle = 'rgba(6,10,14,0.7)'; g.fillRect(x - 6 * s, y, 180 * s, 96 * s);
    g.fillStyle = wx.inside ? RED : '#9fb3c8'; g.fillRect(x - 6 * s, y, 3 * s, 96 * s);
    g.textBaseline = 'alphabetic'; g.textAlign = 'left';
    g.fillStyle = GLOW; g.font = `700 ${Math.round(12 * s)}px "Trebuchet MS", sans-serif`;
    g.fillText(wx.inside ? 'WEATHER · IN CLOUD' : 'WEATHER RADAR', x + 4 * s, y + 16 * s);
    const rows = [
      ['TURBULENCE', wx.level, levelColor],
      ['STORM CELL', wx.inside ? 'INSIDE' : wx.nearestKm != null ? `${wx.nearestKm.toFixed(1)} km` : '—', wx.inside ? RED : LIT],
      ['FREEZING LVL', '3,600 ft', wx.freezing ? '#5fe3ff' : LIT],
    ];
    rows.forEach(([k, v, c], i) => {
      const yy = y + (34 + i * 17) * s;
      g.fillStyle = '#9aa7b3'; g.textAlign = 'left'; g.font = `600 ${Math.round(12 * s)}px "Trebuchet MS", sans-serif`;
      g.fillText(k, x + 4 * s, yy);
      g.fillStyle = c; g.textAlign = 'right'; g.font = `700 ${Math.round(13 * s)}px "Trebuchet MS", sans-serif`;
      g.fillText(v, x + 166 * s, yy);
    });
    const by = y + 80 * s;
    g.fillStyle = '#9aa7b3'; g.textAlign = 'left'; g.font = `600 ${Math.round(11 * s)}px "Trebuchet MS", sans-serif`;
    g.fillText('WING ICE', x + 4 * s, by + 8 * s);
    g.fillStyle = '#1b2a3a'; g.fillRect(x + 66 * s, by, 70 * s, 10 * s);
    g.fillStyle = wx.ice > 0.3 ? RED : '#5fe3ff'; g.fillRect(x + 66 * s, by, 70 * s * wx.ice, 10 * s);
    g.fillStyle = LIT; g.textAlign = 'right'; g.font = `700 ${Math.round(12 * s)}px "Trebuchet MS", sans-serif`;
    g.fillText(`${Math.round(wx.ice * 100)}%`, x + 166 * s, by + 9 * s);
    g.textAlign = 'left';
  }

  /** The pilot logbook under the mission card: every sortie, its medal and best score. */
  function logbookPanel(book) {
    if (!book) return;
    const x = 18 * s, y = leftBottom + 8 * s, cw = 318 * s, rowH = 19 * s;
    const ch = 30 * s + book.rows.length * rowH + 6 * s;
    g.fillStyle = 'rgba(6,10,14,0.66)'; g.fillRect(x, y, cw, ch);
    g.fillStyle = '#5fe3ff'; g.fillRect(x, y, 4 * s, ch);
    g.textBaseline = 'alphabetic'; g.textAlign = 'left';
    g.fillStyle = GLOW; g.font = `700 ${Math.round(12 * s)}px "Trebuchet MS", sans-serif`;
    g.fillText('PILOT LOGBOOK', x + 16 * s, y + 20 * s);
    g.textAlign = 'right'; g.fillStyle = LIT;
    g.fillText(`MEDALS ${book.totals.medals}/${book.totals.max}`, x + cw - 12 * s, y + 20 * s);
    const medalColor = ['#3a4450', '#c98a4b', '#cfd8dc', '#ffd23f'];
    let yy = y + 30 * s;
    for (const r of book.rows) {
      if (r.current) { g.fillStyle = 'rgba(255,176,46,0.22)'; g.fillRect(x + 8 * s, yy + 1 * s, cw - 16 * s, rowH - 2 * s); }
      const mid = yy + rowH / 2 + 4.5 * s;
      g.textAlign = 'left';
      g.fillStyle = r.current ? '#ffb02e' : '#9aa7b3'; g.font = `700 ${Math.round(12.5 * s)}px "Trebuchet MS", sans-serif`;
      g.fillText(String(r.n), x + 16 * s, mid);
      g.fillStyle = r.current ? '#ffffff' : '#dfe6ec'; g.font = `600 ${Math.round(13.5 * s)}px "Trebuchet MS", sans-serif`;
      g.fillText(r.title, x + 32 * s, mid);
      g.fillStyle = '#8fa0ad'; g.font = `500 ${Math.round(11.5 * s)}px "Trebuchet MS", sans-serif`;
      g.fillText(r.tag, x + 150 * s, mid);
      for (let k = 0; k < 3; k += 1) {
        g.fillStyle = k < r.medal ? medalColor[r.medal] : medalColor[0];
        g.beginPath(); g.arc(x + 238 * s + k * 13 * s, mid - 4.5 * s, 5 * s, 0, Math.PI * 2); g.fill();
      }
      g.textAlign = 'right'; g.fillStyle = r.best ? LIT : '#6f7c88'; g.font = `600 ${Math.round(12.5 * s)}px "Trebuchet MS", sans-serif`;
      g.fillText(r.best ? r.best.toLocaleString('en-US') : '—', x + cw - 12 * s, mid);
      yy += rowH;
    }
    g.textAlign = 'left';
  }

  /** The key map along the bottom edge, so the controls are never a guess. */
  function controlsBar() {
    const text = 'W/S PITCH · A/D ROLL · Q/E RUDDER · SHIFT/CTRL THROTTLE · G GEAR · F FLAPS · B BRAKE · X DROP · C CAMERA · CLICK = MOUSE STICK · H HELP';
    g.font = `700 ${Math.round(11.5 * s)}px "Trebuchet MS", sans-serif`;
    const tw = g.measureText(text).width + 30 * s;
    g.fillStyle = 'rgba(6,10,14,0.72)'; g.fillRect(w / 2 - tw / 2, h - 22 * s, tw, 20 * s);
    g.fillStyle = '#dfe6ec'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(text, w / 2, h - 11.5 * s);
    g.textBaseline = 'alphabetic'; g.textAlign = 'left';
  }

  function drawCallouts() {
    const now = performance.now() / 1000;
    for (let i = callouts.length - 1; i >= 0; i -= 1) if (callouts[i].until < now) callouts.splice(i, 1);
    callouts.slice(-2).forEach((c, i) => {
      const alpha = Math.min(1, (c.until - now) * 2);
      g.globalAlpha = alpha;
      g.textAlign = 'center';
      g.font = `800 ${Math.round(34 * s)}px "Trebuchet MS", sans-serif`;
      g.lineWidth = 5 * s; g.strokeStyle = 'rgba(0,0,0,0.55)';
      const y = h * 0.3 + i * 64 * s;
      g.strokeText(c.text, w / 2, y);
      g.fillStyle = c.color; g.fillText(c.text, w / 2, y);
      if (c.small) {
        g.font = `600 ${Math.round(17 * s)}px "Trebuchet MS", sans-serif`;
        g.strokeText(c.small, w / 2, y + 26 * s);
        g.fillStyle = LIT; g.fillText(c.small, w / 2, y + 26 * s);
      }
      g.globalAlpha = 1;
    });
  }

  function draw(state, view) {
    g.clearRect(0, 0, w, h);
    if (!view.show) return;
    const spd = airspeed(state) * KT;
    const alt = state.position.y * FT;
    const hdg = heading(state);
    headingTape(hdg * 180 / Math.PI, spd, alt);
    missionCard(view.mission);
    targetMarker(view.camera, view.target, view.targetLabel);
    minimap.draw(g, w - 186 * s, 18 * s, s, { position: state.position, headingRad: hdg, route: view.route || [], next: view.routeNext ?? 0, target: view.target, storms: view.storms || [] });
    windBox(w - 186 * s, 232 * s, state.wind, hdg);
    if (view.approach) approachPanel(w - 186 * s, 268 * s, view.approach);
    flightData(w - 186 * s, (view.approach ? 368 : 268) * s, state);
    if (view.weather) weatherPanel(w - 186 * s, (view.approach ? 484 : 384) * s, view.weather);
    radioLine(view.radio);
    leftBottom = cardBottom;
    if (view.extra) extraPanel(view.extra);
    logbookPanel(view.logbook);
    controlsBar();

    // Instrument panel along the bottom.
    const r = 58 * s, gap = r * 2.42;
    const panelW = gap * 6 + 250 * s, panelH = r * 2 + 52 * s;
    const px = w / 2 - panelW / 2, py = h - panelH - 28 * s;
    const panel = g.createLinearGradient(0, py, 0, py + panelH);
    panel.addColorStop(0, 'rgba(48,52,58,0.92)'); panel.addColorStop(1, 'rgba(22,24,27,0.95)');
    g.fillStyle = panel;
    g.beginPath(); g.roundRect(px, py, panelW, panelH, 16 * s); g.fill();
    g.strokeStyle = 'rgba(255,255,255,0.08)'; g.lineWidth = 2 * s; g.stroke();
    const cy = py + panelH / 2 + 2 * s;
    let cx = px + r * 1.35;
    dial(cx, cy, r, { min: 0, max: 200, major: 40, minor: 10, label: 'AIRSPEED', unit: 'KNOTS', value: spd, arcs: [[50, 65, '#e8e8e8'], [65, 160, '#2fbf55'], [160, 185, '#f2c12e'], [185, 200, '#e04040']] });
    cx += gap; attitude(cx, cy, r, pitchAngle(state), bankAngle(state));
    cx += gap;
    const altK = alt / 1000;
    dial(cx, cy, r, { min: 0, max: 10, from: 0, to: Math.PI * 2 * 0.9999, major: 1, minor: 0.2, label: 'ALT', unit: 'FT ×1000', value: altK % 10, format: (v) => (v === 10 ? '' : v) });
    needle(cx, cy, (alt % 1000) / 1000 * Math.PI * 2, r * 0.86, r * 0.04, GLOW);
    cx += gap; compass(cx, cy, r, hdg, view.bug);
    cx += gap;
    dial(cx, cy, r, { min: -2000, max: 2000, from: -Math.PI * 0.85, to: Math.PI * 0.85, major: 1000, minor: 250, label: 'VERT SPD', unit: 'FT/MIN', value: verticalSpeed(state) * FT * 60, format: (v) => Math.abs(v / 1000) });
    cx += gap;
    dial(cx, cy, r, { min: 0, max: 1, major: 0.25, minor: 0.125, label: 'FUEL', unit: `${Math.round(Math.min(state.fuel, 999))} L`, value: state.fuel / state.fuelMax, arcs: [[0, 0.15, '#e04040']], format: (v) => ({ 0: 'E', 0.5: '½', 1: 'F' }[v] ?? '') });
    const bx = cx + r * 1.45;
    bar(bx, py + 28 * s, 26 * s, panelH - 56 * s, state.throttle, 'THR', '#ffb02e', Math.round(state.throttle * 100) + '%');
    bar(bx + 40 * s, py + 28 * s, 26 * s, panelH - 56 * s, state.damage, 'DMG', '#ff5b4d', Math.round(state.damage * 100) + '%');
    const lx = bx + 84 * s;
    lamp(lx, py + 18 * s, state.gearDown ? 'GEAR DN' : 'GEAR UP', state.gearDown, GREEN);
    lamp(lx, py + 44 * s, 'FLAPS', state.flaps > 0, '#5fe3ff');
    lamp(lx, py + 70 * s, 'BRAKE', state.brakes && state.onGround, '#ffb02e');
    const flash = Math.floor(performance.now() / 250) % 2 === 0;
    lamp(lx, py + 96 * s, state.engineOn ? 'STALL' : 'ENG OUT', (state.stalled && flash) || !state.engineOn, RED);
    lamp(lx, py + 122 * s, 'AGL ' + Math.round(Math.min(altitudeAGL(state) * FT, 9999)), altitudeAGL(state) < 150, '#f2c12e');

    drawCallouts();
  }

  return { draw, callout, resize };
}
