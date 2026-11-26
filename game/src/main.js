// Skyward Ridge: boots the renderer and the island, then runs the game loop through its modes:
// the title flyby with the sortie cards, flying a mission, paused, and the debrief. ?shot=<name>
// hands over to shots.js, which stages one scene for the screenshots.
import * as THREE from 'three';
import { CAMERA } from './config.js';
import { buildSky } from './sky.js';
import { buildTerrain } from './terrain.js';
import { buildAircraft } from './aircraft.js';
import { createFlightState, placeAircraft, stepFlight, airspeed } from './flight.js';
import { createCameraRig } from './camera.js';
import { createInput } from './input.js';
import { createHud } from './hud.js';
import { createUI } from './ui.js';
import { createAudio } from './audio.js';
import { createEffects } from './effects.js';
import { createMarkers } from './markers.js';
import { MISSIONS } from './missions.js';
import { createSortie } from './sortie.js';
import { autopilot } from './autopilot.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('view');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.NoToneMapping;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(CAMERA.fov, window.innerWidth / window.innerHeight, 0.5, 30000);
buildSky(scene);
buildTerrain(scene);
const plane = buildAircraft();
scene.add(plane.root);

const state = createFlightState();
const rig = createCameraRig(camera);
const input = createInput(canvas);
const hud = createHud(document.getElementById('hud'));
const audio = createAudio();
const effects = createEffects(scene);
const markers = createMarkers(scene);
const status = document.getElementById('status');

let mode = 'title';
let missionIndex = 0;
let sortie = null;

const ui = createUI(document.getElementById('ui'), MISSIONS, {
  start: (i) => startMission(i),
  resume: () => setMode('flying'),
  restart: () => startMission(missionIndex),
  menu: () => toTitle(),
});

function setMode(m) {
  mode = m;
  if (m === 'flying') ui.hide();
  if (m === 'paused') ui.show('pause');
  if (m === 'title') ui.show('title');
}

function startMission(i) {
  audio.start();
  missionIndex = i;
  const mission = MISSIONS[i];
  effects.clear();
  const start = mission.start();
  placeAircraft(state, start);
  state.gearDown = start.gearDown;
  state.flaps = 0;
  state.throttle = start.onGround ? 0 : 0.62;
  state.fuel = state.fuelMax = mission.fuel;
  rig.mode = 'chase';
  sortie = createSortie(mission, markers, {
    onRing: (n, total) => { audio.ring(); hud.callout(`RING ${n}/${total}`, '#59f08a', 1.4); },
    onMiss: (n, total) => hud.callout(`MISSED RING ${n}/${total}`, '#ff5b4d', 1.6, '+10 s'),
    onCourseDone: (t, missed) => { audio.success(); hud.callout('COURSE COMPLETE', '#ffd98a', 3.5, `${t.toFixed(1)} s · ${missed} missed · land at Harbor Field for a bonus`); },
    onBeacon: (name, n, total) => { audio.ring(); hud.callout(`${name.toUpperCase()} ✓`, '#5fe3ff', 2, `${n}/${total} beacons`); },
    onFreeLanding: (field, grade) => hud.callout(`${grade.feel.toUpperCase()} LANDING`, '#59f08a', 3, `${field.name} · ${grade.sink.toFixed(1)} m/s · ${grade.points} pts`),
    onFinish: (result) => {
      if (result.success) audio.success();
      setTimeout(() => { ui.debrief(result); mode = 'debrief'; }, result.success ? 900 : 2200);
    },
  });
  hud.callout(mission.title.toUpperCase(), '#ffd98a', 3, mission.brief.split('.')[0] + '.');
  status.textContent = `${mission.title}: ${mission.brief}`;
  setMode('flying');
}

function toTitle() {
  sortie = null;
  markers.clear();
  effects.clear();
  placeAircraft(state, { x: 300, y: 420, z: 3200, heading: 0.4, speed: 62 });
  state.gearDown = false; state.fuel = state.fuelMax = 999; state.throttle = 0.6;
  setMode('title');
}

function handleActions() {
  while (input.actions.length) {
    const a = input.actions.shift();
    audio.start();
    if (a === 'mute') { const m = audio.toggleMute(); hud.callout(m ? 'SOUND OFF' : 'SOUND ON', '#ffffff', 1); continue; }
    if (mode === 'title') {
      if (a.startsWith('mission')) startMission(Number(a.slice(7)) - 1);
      if (a === 'confirm') startMission(0);
      continue;
    }
    if (mode === 'debrief') {
      if (a === 'restart') startMission(missionIndex);
      if (a === 'confirm' || a === 'pause') toTitle();
      continue;
    }
    if (a === 'pause') { setMode(mode === 'paused' ? 'flying' : 'paused'); continue; }
    if (a === 'restart') { startMission(missionIndex); continue; }
    if (mode !== 'flying') continue;
    if (a === 'gear') {
      // The squat switch keeps the gear locked down while the weight is on the wheels.
      if (state.onGround && state.gearDown) { hud.callout('GEAR LOCKED', '#f2c12e', 1, 'weight on wheels'); continue; }
      state.gearDown = !state.gearDown;
      hud.callout(state.gearDown ? 'GEAR DOWN' : 'GEAR UP', '#59f08a', 1);
    }
    if (a === 'flaps') { state.flaps = state.flaps ? 0 : 1; hud.callout(state.flaps ? 'FLAPS 20°' : 'FLAPS UP', '#5fe3ff', 1); }
    if (a === 'camera') hud.callout(rig.toggle() === 'chase' ? 'CHASE VIEW' : 'COCKPIT VIEW', '#ffffff', 1);
  }
}

const vortexPoint = new THREE.Vector3();
function flyStep(dt) {
  const events = stepFlight(state, dt);
  for (const e of events) {
    if (e === 'crash') { audio.crash(); effects.explosion(state.position); plane.root.visible = false; hud.callout('CRASHED', '#ff5b4d', 3, state.crashReason); }
    if (e === 'touchdown') {
      audio.touchdown(); effects.dust(state.position.clone().addScaledVector(state.up, -1.8));
      const sink = state.touchdown.sink;
      hud.callout(sink < 1 ? 'GREASED IT' : sink < 2.2 ? 'TOUCHDOWN' : 'HARD LANDING', sink < 2.2 ? '#59f08a' : '#f2c12e', 2, `${sink.toFixed(1)} m/s sink`);
    }
    if (e === 'stall') hud.callout('STALL', '#ff5b4d', 1.2, 'nose down, add power');
    if (e === 'fuel-out') hud.callout('ENGINE OUT', '#ff5b4d', 3, 'fuel exhausted, glide to a field');
  }
  if (state.damage > 0.25 && !state.crashed) effects.smoke(state.position.clone().addScaledVector(state.forward, 3), state.damage);
  if (Math.abs(state.gLoad) > 3.2 && !state.crashed) {
    for (const side of [-1, 1]) effects.vortex(vortexPoint.copy(state.position).addScaledVector(state.right, side * 5.4).addScaledVector(state.forward, -1));
  }
  return events;
}

let lastTime = performance.now();
let titleAngle = 0;
const titleTarget = { x: 600, y: 420, z: 2600 };
function frame(now) {
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;
  handleActions();

  if (mode === 'title') {
    // Fly a lazy circuit and swing the camera around it.
    titleAngle += dt * 0.12;
    const t = { x: titleTarget.x + Math.cos(titleAngle) * 900, y: titleTarget.y, z: titleTarget.z + Math.sin(titleAngle) * 900 };
    state.controls = autopilot(state, t, { speed: 58, maxBank: 0.45 });
    stepFlight(state, dt);
    const orbit = now / 1000 * 0.15;
    rig.frame(state, new THREE.Vector3(Math.sin(orbit) * 22, 5, Math.cos(orbit) * 22 + 6), new THREE.Vector3(0, 0, -6));
    plane.root.visible = true;
  } else if (mode === 'flying') {
    const c = input.sample(dt);
    state.controls = { pitch: c.pitch, roll: c.roll, yaw: c.yaw };
    state.throttle = Math.max(0, Math.min(1, state.throttle + c.throttle));
    state.brakes = c.brakes;
    // Two physics substeps per frame keep fast turns and touchdowns stable.
    let events = [];
    for (let k = 0; k < 2; k += 1) events = events.concat(flyStep(dt / 2));
    sortie.update(state, dt, events);
    if (!state.crashed) rig.update(dt, state, plane.root);
  }

  plane.root.position.copy(state.position);
  plane.root.quaternion.copy(state.quaternion);
  plane.update(dt, state);
  plane.placeShadow(state);
  markers.update(now / 1000, sortie ? sortie.run.next : -1);
  effects.update(dt);
  audio.update(state, airspeed(state));
  renderer.render(scene, camera);

  const target = sortie && mode !== 'title' ? sortie.target() : null;
  const dist = target ? Math.hypot(target.x - state.position.x, target.z - state.position.z) : null;
  hud.draw(state, {
    show: mode === 'flying' || mode === 'paused',
    camera,
    mission: sortie ? sortie.card(state, dist) : null,
    target,
    targetLabel: target ? `${target.label} ${(dist / 1000).toFixed(1)} km` : '',
    bug: target ? Math.atan2(target.x - state.position.x, -(target.z - state.position.z)) : null,
    route: sortie ? sortie.route() : [],
    routeNext: sortie ? sortie.run.next : 0,
  });
  requestAnimationFrame(frame);
}

function onResize() {
  renderer.setSize(window.innerWidth, window.innerHeight);
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', onResize);

const shot = new URLSearchParams(location.search).get('shot');
if (shot) {
  stageShot(shot, { state, plane, rig, camera, renderer, scene, hud, ui, markers, effects, MISSIONS, createSortie, flyStep, autopilot });
} else {
  toTitle();
  requestAnimationFrame(frame);
}
