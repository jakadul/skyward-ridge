// The screenshot scenes behind ?shot=rings|fire|title|approach|drop. Each one starts a real sortie
// through main.js's beginMission (same time of day, wind and mission systems as play), flies the
// real flight model forward with the autopilot, then renders one frame with the HUD, so every
// screenshot is the game's own output.
import * as THREE from 'three';
import { runwayPoint, AIRFIELDS, groundHeight } from './heightfield.js';
import { placeAircraft } from './flight.js';
import { FIRE_CENTRE } from './firefight.js';
import { VILLAGES } from './airdrop.js';

const DT = 1 / 60;
const NO_CALLBACKS = { onRing() {}, onMiss() {}, onCourseDone() {}, onBeacon() {}, onFreeLanding() {}, onFinish() {} };

function settle(ctx, seconds, steer, { chase = true } = {}) {
  for (let t = 0; t < seconds; t += DT) {
    ctx.state.controls = steer();
    const events = ctx.flyStep(DT);
    ctx.missionStep(DT, ctx.clock);
    ctx.clock += DT;
    ctx.sortie.update(ctx.state, DT, events);
    ctx.effects.update(DT);
    if (chase) ctx.rig.update(DT, ctx.state, ctx.plane.root);
  }
}

function render(ctx, view) {
  const { state, plane, renderer, scene, camera, hud, markers, papi } = ctx;
  plane.root.position.copy(state.position);
  plane.root.quaternion.copy(state.quaternion);
  plane.update(DT, state);
  plane.placeShadow(state);
  papi.update(state);
  markers.update(1.0, ctx.sortie ? ctx.sortie.run.next : -1);
  renderer.render(scene, camera);
  hud.draw(state, view);
}

const missionIndex = (ctx, id) => ctx.MISSIONS.findIndex((m) => m.id === id);

export function stageShot(name, base) {
  const ctx = Object.create(base);
  ctx.clock = 0;
  const { state, ui, autopilot } = ctx;
  ui.hide();
  // A returning pilot's logbook: four sorties flown, medals on each, two still to fly.
  ctx.logbook.restore({
    rings: { medal: 2, best: 2640, flown: 3 }, fire: { medal: 3, best: 3120, flown: 2 },
    mail: { medal: 1, best: 870, flown: 1 }, drop: { medal: 2, best: 1900, flown: 2 },
  });

  if (name === 'title') {
    ctx.setTime('golden');
    ui.show('title');
    placeAircraft(state, { x: 300, y: 420, z: 3200, heading: 0.4, speed: 62 });
    state.throttle = 0.6; state.gearDown = false; state.fuel = state.fuelMax = 999;
    for (let t = 0; t < 4; t += DT) { state.controls = autopilot(state, { x: 600, y: 420, z: 1700 }, { speed: 58 }); ctx.flyStep(DT); }
    ctx.rig.frame(state, new THREE.Vector3(-12, 2.5, 15), new THREE.Vector3(1, -4.5, -2));
    render(ctx, { show: false });
  } else if (name === 'approach') {
    // Coast Patrol, all beacons flown, on final for Harbor Field over the sea: PAPI and glide panel.
    ctx.beginMission(missionIndex(ctx, 'patrol'), NO_CALLBACKS);
    ctx.sortie.run.next = 3;
    ctx.markers.beacons.forEach((b) => { b.state = 'cleared'; });
    const field = AIRFIELDS[0];
    const p = runwayPoint(field, field.halfLength + 1100, 0);
    placeAircraft(state, { x: p.x, z: p.z, y: field.elev + 68, heading: (field.heading + Math.PI) % (Math.PI * 2), speed: 46, pitch: -0.03 });
    state.gearDown = true; state.flaps = 1; state.throttle = 0.4; state.fuel = 21.8;
    ctx.sortie.run.clock = 598;
    const aim = runwayPoint(field, field.halfLength - 150, 0);
    settle(ctx, 10, () => autopilot(state, { x: aim.x, y: field.elev + 4, z: aim.z }, { speed: 44, maxBank: 0.2, clearance: 0 }));
    render(ctx, ctx.hudView(true));
  } else if (name === 'fire') {
    // Fire Line: tank full, run in over the burning ridge and release the load.
    ctx.beginMission(missionIndex(ctx, 'fire'), NO_CALLBACKS);
    ctx.fire.fillTank(1);
    ctx.fire.stage(5, 3);
    ctx.sortie.run.clock = 241;
    const ground = groundHeight(FIRE_CENTRE.x, FIRE_CENTRE.z);
    placeAircraft(state, { x: FIRE_CENTRE.x + 40, z: FIRE_CENTRE.z + 900, y: ground + 120, heading: 0, speed: 52, pitch: -0.04 });
    state.throttle = 0.5;
    const over = { x: FIRE_CENTRE.x + 40, y: ground + 85, z: FIRE_CENTRE.z - 400 };
    settle(ctx, 11, () => autopilot(state, over, { speed: 50, maxBank: 0.2, clearance: 40 }));
    ctx.dropAction();
    settle(ctx, 1.1, () => autopilot(state, over, { speed: 50, maxBank: 0.2, clearance: 40 }), { chase: false });
    ctx.rig.frame(state, new THREE.Vector3(-16, 12, 36), new THREE.Vector3(4, -38, -130));
    render(ctx, ctx.hudView(true));
  } else if (name === 'medevac') {
    // Night Medevac: out of the first storm cell's edge with ice on the wings, the second cell ahead.
    ctx.beginMission(missionIndex(ctx, 'medevac'), NO_CALLBACKS);
    const [c1, c2] = ctx.MISSIONS[missionIndex(ctx, 'medevac')].storms;
    placeAircraft(state, { x: c1.x + 60, y: 1180, z: c1.z + 200, heading: Math.atan2(c2.x - c1.x, -(c2.z - c1.z)), speed: 56 });
    state.throttle = 0.75; state.fuel = 44.6; state.gearDown = false;
    ctx.sortie.run.clock = 112;
    settle(ctx, 14, () => autopilot(state, { x: c2.x, y: 1180, z: c2.z - 200 }, { speed: 56, maxBank: 0.3, clearance: 60 }));
    ctx.weather.strike(1, 1);
    render(ctx, ctx.hudView(true));
  } else if (name === 'drop') {
    ctx.beginMission(missionIndex(ctx, 'drop'), NO_CALLBACKS);
    const v = VILLAGES[0];
    const ground = groundHeight(v.x, v.z);
    placeAircraft(state, { x: v.x + 500, z: v.z + 500, y: ground + 110, heading: Math.PI * 1.75, speed: 50 });
    settle(ctx, 7, () => autopilot(state, { x: v.x, y: ground + 90, z: v.z }, { speed: 48, maxBank: 0.3, clearance: 50 }));
    ctx.dropAction();
    settle(ctx, 2.2, () => autopilot(state, { x: v.x - 600, y: ground + 100, z: v.z - 600 }, { speed: 48, maxBank: 0.3, clearance: 50 }));
    render(ctx, ctx.hudView(true));
  } else {
    // Ridge Rings at midday: two rings threaded, flying up the valley at the third.
    ctx.beginMission(missionIndex(ctx, 'rings'), NO_CALLBACKS);
    const k = 2;
    for (let i = 0; i < k; i += 1) ctx.markers.rings[i].state = 'cleared';
    ctx.sortie.run.next = k;
    ctx.sortie.run.clock = 38.6;
    const ring = ctx.markers.rings[k];
    const start = new THREE.Vector3(ring.x, ring.y, ring.z).addScaledVector(ring.normal, -560);
    placeAircraft(state, { x: start.x, y: start.y + 10, z: start.z, heading: Math.atan2(ring.normal.x, -ring.normal.z), speed: 66 });
    state.throttle = 0.7; state.fuel = 63.1;
    settle(ctx, 4.6, () => autopilot(state, ring, { speed: 66, maxBank: 0.5, clearance: 0 }));
    render(ctx, ctx.hudView(true));
  }
  window.__shotReady = true;
  document.title = 'READY ' + document.title;
}
