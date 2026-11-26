// Runs one mission while it is flown: ticks the clock, scores rings and beacons, watches for the
// landing at the destination strip, fuel-out and crashes, and writes the debrief and the HUD's
// mission card and objective marker from what actually happened.
import * as THREE from 'three';
import { createMissionRun, fieldById, gradeLanding } from './missions.js';
import { groundHeight, runwayPoint } from './heightfield.js';

const BEACON_RADIUS = 380;

export function createSortie(mission, markers, callbacks) {
  const run = createMissionRun(mission);
  const dest = mission.landAt ? fieldById(mission.landAt) : null;
  const last = new THREE.Vector3();
  let started = false;

  markers.clear();
  if (mission.rings) markers.setRings(mission.rings);
  if (mission.beacons) markers.setBeacons(mission.beacons);
  if (dest) markers.setDestination(dest);

  const ringsLeft = () => (mission.rings ? run.next < mission.rings.length : false);
  const beaconsLeft = () => (mission.beacons ? run.next < mission.beacons.length : false);

  function finish(success, title, stats) {
    if (run.done) return;
    run.done = true;
    run.result = { success, title, tag: success ? 'Sortie complete' : 'Sortie failed', stats };
    callbacks.onFinish(run.result);
  }

  function baseStats(state) {
    const t = run.clock;
    return [
      ['Flight time', `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`],
      ['Fuel left', state.fuel > 500 ? '—' : `${state.fuel.toFixed(1)} L`],
      ['Airframe', `${Math.round((1 - state.damage) * 100)}%`],
    ];
  }

  function update(state, dt, events) {
    if (run.done) return;
    if (!started) { last.copy(state.position); started = true; }
    run.clock += dt;

    if (mission.rings && ringsLeft()) {
      if (markers.crossedRing(run.next, last, state.position)) {
        markers.rings[run.next].state = 'cleared';
        run.next += 1;
        callbacks.onRing(run.next, mission.rings.length);
      } else {
        // Flying well past the ring without threading it counts as a miss.
        const r = mission.rings[run.next];
        const ahead = new THREE.Vector3(r.x, r.y, r.z).sub(state.position);
        const ringObj = markers.rings[run.next];
        if (ahead.dot(ringObj.normal) < -60 && ahead.length() < 900) {
          ringObj.state = 'missed';
          run.missed += 1;
          run.next += 1;
          callbacks.onMiss(run.next, mission.rings.length);
        }
      }
      if (!ringsLeft()) {
        run.courseTime = run.clock + run.missed * 10;
        callbacks.onCourseDone(run.courseTime, run.missed);
      }
    }

    if (mission.beacons && beaconsLeft()) {
      const b = mission.beacons[run.next];
      if (Math.hypot(state.position.x - b.x, state.position.z - b.z) < BEACON_RADIUS) {
        markers.beacons[run.next].state = 'cleared';
        run.next += 1;
        callbacks.onBeacon(b.name, run.next, mission.beacons.length);
      }
    }

    for (const e of events) {
      if (e === 'crash') {
        finish(false, state.crashReason || 'Aircraft lost', [...baseStats(state), ['Cause', state.crashReason || 'Impact', 'big']]);
      }
      if (e === 'stopped' && state.touchdown) {
        const field = state.touchdown.field ? fieldById(state.touchdown.field) : null;
        if (dest && field && field.id === dest.id && !ringsLeft() && !beaconsLeft()) {
          const grade = gradeLanding(state.touchdown, field);
          const stats = [...baseStats(state),
            ['Touchdown', `${grade.feel} · ${grade.sink.toFixed(1)} m/s`],
            ['From aim point', `${Math.round(grade.aimError)} m`],
            ['Off centreline', `${grade.centre.toFixed(1)} m`]];
          let score = grade.points + Math.round(state.fuel > 500 ? 0 : state.fuel * 6);
          if (mission.rings) {
            stats.unshift(['Course time', `${run.courseTime.toFixed(1)} s`], ['Rings', `${mission.rings.length - run.missed}/${mission.rings.length}`]);
            score += Math.max(0, Math.round(3000 - run.courseTime * 12));
          }
          stats.push(['Score', score.toLocaleString('en-US'), 'big']);
          finish(true, `Landed at ${field.name}`, stats);
        } else if (mission.id === 'free' && field) {
          const grade = gradeLanding(state.touchdown, field);
          callbacks.onFreeLanding(field, grade);
          state.touchdown = null; state.landed = false;
        }
      }
    }
    if (mission.rings && !ringsLeft() && mission.landOptional && run.clock - (run.courseTime ?? run.clock) > 0 && !state.engineOn && state.velocity.length() < 1) {
      finish(true, 'Course complete', [...baseStats(state), ['Course time', `${run.courseTime.toFixed(1)} s`, 'big']]);
    }
    last.copy(state.position);
  }

  /** The next thing to fly to, for the HUD marker and the compass bug. */
  function target() {
    if (mission.rings && ringsLeft()) {
      const r = mission.rings[run.next];
      return { x: r.x, y: r.y, z: r.z, label: `RING ${run.next + 1}` };
    }
    if (mission.beacons && beaconsLeft()) {
      const b = mission.beacons[run.next];
      return { x: b.x, y: Math.max(groundHeight(b.x, b.z), 0) + 120, z: b.z, label: b.name.toUpperCase() };
    }
    if (dest) {
      const p = runwayPoint(dest, dest.halfLength + 900, 0);
      return { x: p.x, y: dest.elev + 70, z: p.z, label: `${dest.name.toUpperCase()} FINAL` };
    }
    return null;
  }

  function card(state, distance) {
    const lines = [];
    const fmtTime = (t) => `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}`;
    if (mission.rings) {
      lines.push(ringsLeft() ? `Ring ${run.next + 1} of ${mission.rings.length}` : `Course ${run.courseTime.toFixed(1)} s · land for bonus`);
      lines.push(`Time ${fmtTime(run.clock)}   Missed ${run.missed} (+${run.missed * 10}s)`);
    } else if (mission.beacons) {
      lines.push(beaconsLeft() ? `Beacon ${run.next + 1}/${mission.beacons.length}: ${mission.beacons[run.next].name}` : 'Return to Harbor Field');
      lines.push(`Time ${fmtTime(run.clock)}`);
    } else if (dest) {
      lines.push(`Land at ${dest.name}, rwy ${dest.number}`);
      lines.push(`Time ${fmtTime(run.clock)}`);
    } else {
      lines.push('Explore · land on any strip');
    }
    if (distance != null) lines.push(`Target ${(distance / 1000).toFixed(1)} km`);
    if (state.fuel < 500) lines.push(`Fuel ${state.fuel.toFixed(1)} L · ${state.fuel < state.fuelMax * 0.2 ? 'LOW' : 'ok'}`);
    return { title: mission.title, tag: mission.tag, lines };
  }

  /** Every point the mission flies through, in order, for the moving map. */
  function route() {
    const pts = [...(mission.rings || []), ...(mission.beacons || [])].map((p) => ({ x: p.x, z: p.z }));
    if (dest) pts.push({ x: dest.x, z: dest.z });
    return pts;
  }

  return { run, update, target, card, route };
}
