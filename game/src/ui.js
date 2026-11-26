// The game's screens as HTML over the canvas: the title and mission select, the pause card with
// the controls, and the debrief that explains how the sortie ended (rings, time, landing grade,
// fuel left, or why the aircraft was lost).
import { TIMES } from './config.js';

const CONTROLS = [
  ['W / S or ↑ ↓', 'Pitch'], ['A / D or ← →', 'Roll'], ['Q / E', 'Rudder'], ['Shift / Ctrl, wheel', 'Throttle'],
  ['G', 'Gear'], ['F', 'Flaps'], ['X', 'Drop water / crate'], ['Space', 'Brakes'], ['C', 'Chase / cockpit'], ['Click', 'Mouse stick'], ['P', 'Pause'],
];

export function createUI(root, missions, handlers) {
  root.innerHTML = `
    <div id="title" class="screen">
      <div class="brand">
        <div class="logo">SKYWARD<span>RIDGE</span></div>
        <div class="sub">Bush flying over Larkspur Island · ${missions.length} sorties</div>
      </div>
      <div class="lower"><div class="cards">${missions.map((m, i) => `
        <button class="card" data-mission="${i}">
          <div class="num">${i + 1}</div>
          <div class="tag">${m.tag}</div>
          <div class="name">${m.title}</div>
          <div class="brief">${m.brief}</div>
          <div class="meta">${TIMES[m.time] ? TIMES[m.time].label : ''} · wind ${Math.round(Math.hypot(m.wind.x, m.wind.z) / 0.5144)} kt · ${m.fuel > 500 ? 'fuel unlimited' : `${m.fuel} L fuel`}</div>
        </button>`).join('')}
      </div>
      <div class="keys">${CONTROLS.map(([k, v]) => `<span><b>${k}</b> ${v}</span>`).join('')}</div>
      <div class="hint">Press 1–${missions.length} or click a sortie to fly</div></div>
    </div>
    <div id="pause" class="screen hidden"><div class="panel"><h2>Paused</h2>
      <div class="keys col">${CONTROLS.map(([k, v]) => `<span><b>${k}</b> ${v}</span>`).join('')}</div>
      <div class="row"><button data-act="resume">Resume (P)</button><button data-act="restart">Restart (R)</button><button data-act="menu">Sorties</button></div></div></div>
    <div id="debrief" class="screen hidden"><div class="panel"><div class="dtag"></div><h2></h2><div class="stats"></div>
      <div class="row"><button data-act="restart">Fly again (R)</button><button data-act="menu">Sorties (Enter)</button></div></div></div>`;

  const $ = (sel) => root.querySelector(sel);
  root.querySelectorAll('[data-mission]').forEach((b) => b.addEventListener('click', () => handlers.start(Number(b.dataset.mission))));
  root.querySelectorAll('[data-act]').forEach((b) => b.addEventListener('click', () => handlers[b.dataset.act]()));

  function show(id) {
    for (const sid of ['title', 'pause', 'debrief']) $('#' + sid).classList.toggle('hidden', sid !== id);
  }

  function debrief({ success, title, tag, stats }) {
    $('#debrief .dtag').textContent = tag;
    $('#debrief .dtag').className = 'dtag ' + (success ? 'ok' : 'bad');
    $('#debrief h2').textContent = title;
    $('#debrief .stats').innerHTML = stats.map(([k, v, cls]) => `<div class="stat ${cls || ''}"><span>${k}</span><b>${v}</b></div>`).join('');
    show('debrief');
  }

  return { show, debrief, hide: () => show(null) };
}
