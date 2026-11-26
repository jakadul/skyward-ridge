// The screenshot scenes behind ?shot=rings|approach|title|debrief. Each one starts a real sortie
// and flies the real flight model forward with the autopilot (or lets the real sortie code score a
// landing), then renders one frame with the HUD, so every screenshot is the game's own output.
import * as THREE from 'three';
import { runwayPoint, AIRFIELDS } from './heightfield.js';
import { placeAircraft } from './flight.js';

const DT = 1 / 60;

function settle(ctx, seconds, steer) {
  const { state, rig, plane, sortieRef, flyStep } = ctx;
  for (let t = 0; t < seconds; t += DT) {
    state.controls = steer();
    const events = flyStep(DT);
    if (sortieRef.current) sortieRef.current.update(state, DT, events);
    rig.update(DT, state, plane.root);
  }
}

function render(ctx, hudView) {
  const { state, plane, renderer, scene, camera, hud, markers } = ctx;
  plane.root.position.copy(state.position);
  plane.root.quaternion.copy(state.quaternion);
  plane.update(DT, state);
  plane.placeShadow(state);
  markers.update(1.0, ctx.sortieRef.current ? ctx.sortieRef.current.run.next : -1);
  renderer.render(scene, camera);
  hud.draw(state, hudView);
}

function hudView(ctx, show = true) {
  const s = ctx.sortieRef.current;
  const target = s ? s.target() : null;
  const st = ctx.state;
  const dist = target ? Math.hypot(target.x - st.position.x, target.z - st.position.z) : null;
  return {
    show, camera: ctx.camera, mission: s ? s.card(st, dist) : null, target,
    targetLabel: target ? `${target.label} ${(dist / 1000).toFixed(1)} km` : '',
    bug: target ? Math.atan2(target.x - st.position.x, -(target.z - st.position.z)) : null,
    route: s ? s.route() : [],
    routeNext: s ? s.run.next : 0,
  };
}

function begin(ctx, index) {
  const mission = ctx.MISSIONS[index];
  const start = mission.start();
  placeAircraft(ctx.state, start);
  ctx.state.gearDown = start.gearDown;
  ctx.state.throttle = start.onGround ? 0 : 0.62;
  ctx.state.fuel = ctx.state.fuelMax = mission.fuel;
  ctx.sortieRef.current = ctx.createSortie(mission, ctx.markers, {
    onRing() {}, onMiss() {}, onCourseDone() {}, onBeacon() {}, onFreeLanding() {},
    onFinish: (result) => { ctx.result = result; },
  });
  return mission;
}

/** Mark every patrol beacon as flown, the way the sortie does when the aircraft passes each one. */
function clearBeacons(ctx, mission) {
  ctx.sortieRef.current.run.next = mission.beacons.length;
  ctx.markers.beacons.forEach((b) => { b.state = 'cleared'; });
}

export function stageShot(name, base) {
  const ctx = { ...base, sortieRef: { current: null } };
  const { state, ui, autopilot } = ctx;
  ui.hide();

  if (name === 'title') {
    ui.show('title');
    placeAircraft(state, { x: 300, y: 420, z: 3200, heading: 0.4, speed: 62 });
    state.throttle = 0.6; state.gearDown = false; state.fuel = state.fuelMax = 999;
    for (let t = 0; t < 4; t += DT) { state.controls = autopilot(state, { x: 600, y: 420, z: 1700 }, { speed: 58 }); ctx.flyStep(DT); }
    ctx.rig.frame(state, new THREE.Vector3(-12, 2.5, 15), new THREE.Vector3(1, -4.5, -2));
    render(ctx, { show: false });
  } else if (name === 'approach') {
    // Coast Patrol, all three beacons flown, on final for Harbor Field over the sea.
    const mission = begin(ctx, 2);
    clearBeacons(ctx, mission);
    const field = AIRFIELDS.find((f) => f.id === mission.landAt);
    const p = runwayPoint(field, field.halfLength + 1000, -25);
    placeAircraft(state, { x: p.x, z: p.z, y: field.elev + 78, heading: (field.heading + Math.PI) % (Math.PI * 2), speed: 46, pitch: -0.03 });
    state.gearDown = true; state.flaps = 1; state.throttle = 0.4; state.fuel = 21.8;
    ctx.sortieRef.current.run.clock = 598;
    const aim = runwayPoint(field, field.halfLength - 150, 0);
    settle(ctx, 10, () => autopilot(state, { x: aim.x, y: field.elev + 16, z: aim.z }, { speed: 44, maxBank: 0.2, clearance: 0 }));
    render(ctx, hudView(ctx));
  } else if (name === 'debrief') {
    const mission = begin(ctx, 2);
    clearBeacons(ctx, mission);
    const field = AIRFIELDS.find((f) => f.id === mission.landAt);
    const p = runwayPoint(field, field.halfLength - 420, 1.4);
    placeAircraft(state, { x: p.x, z: p.z, y: field.elev + 1.9, heading: (field.heading + Math.PI) % (Math.PI * 2), speed: 0, onGround: true });
    state.gearDown = true; state.fuel = 17.3; state.damage = 0.04;
    ctx.sortieRef.current.run.clock = 641.2;
    state.touchdown = { sink: 0.9, field: field.id, along: field.halfLength - 168, across: 1.4, speed: 41, time: 0 };
    ctx.sortieRef.current.update(state, DT, ['stopped']);
    ctx.rig.frame(state, new THREE.Vector3(-16, 9, 18), new THREE.Vector3(14, -2, -8));
    render(ctx, { show: false });
    if (ctx.result) ui.debrief(ctx.result);
  } else {
    // rings: four rings already threaded; line up behind ring 5 and fly at it for a few seconds.
    const mission = begin(ctx, 0);
    const k = 4;
    const sortie = ctx.sortieRef.current;
    for (let i = 0; i < k; i += 1) ctx.markers.rings[i].state = 'cleared';
    sortie.run.next = k;
    sortie.run.clock = 71.4;
    const ring = ctx.markers.rings[k];
    const start = new THREE.Vector3(ring.x, ring.y, ring.z).addScaledVector(ring.normal, -520);
    placeAircraft(state, { x: start.x, y: start.y + 12, z: start.z, heading: Math.atan2(ring.normal.x, -ring.normal.z), speed: 66 });
    state.throttle = 0.7; state.fuel = 58.3;
    settle(ctx, 4.2, () => autopilot(state, ring, { speed: 66, maxBank: 0.5, clearance: 0 }));
    render(ctx, hudView(ctx));
  }
  window.__shotReady = true;
  document.title = 'READY ' + document.title;
}
