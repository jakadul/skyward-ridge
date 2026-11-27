// Runs one mission while it is flown: ticks the clock, scores rings and beacons, watches for the
// landing at the destination strip, fuel-out and crashes, and writes the debrief and the HUD's
// mission card and objective marker from what actually happened.
import * as THREE from 'three';
import { createMissionRun, fieldById, gradeLanding, MISSIONS } from './missions.js';
import { groundHeight, runwayPoint } from './heightfield.js';
import { FIRE_CENTRE } from './firefight.js';

const BEACON_RADIUS = 380;

export function createSortie(mission, markers, callbacks, extras = {}) {
  const { fire, drop } = extras;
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
    const scored = stats.find((st) => st[0] === 'Score');
    const points = scored ? Number(String(scored[1]).replace(/,/g, '')) : score();
    run.result = { success, title, tag: success ? 'Sortie complete' : 'Sortie failed', stats, points, missionId: mission.id };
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
    run.ice = state.ice || 0;
    run.maxIce = Math.max(run.maxIce || 0, run.ice);
    if (mission.timeLimit && run.clock > mission.timeLimit && !state.landed) {
      finish(false, 'The patient could not wait', [...baseStats(state), ['Limit', `${Math.floor(mission.timeLimit / 60)}:00`, 'big']]);
      return;
    }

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

    if (fire && fire.fraction >= 0.8 && !run.done) {
      const stats = [...baseStats(state), ['Fires out', `${fire.total - fire.alive}/${fire.total}`], ['Water drops', String(fire.drops)]];
      stats.push(['Score', Math.round(4000 - run.clock * 6 + state.fuel * 10).toLocaleString('en-US'), 'big']);
      finish(true, 'Fire line held', stats);
    }
    if (drop && drop.done && !run.done) {
      const stats = [...baseStats(state)];
      for (const t of drop.targets) stats.push([t.name, t.crate ? `${Math.round(t.crate.distance)} m · ${t.crate.points}` : 'missed']);
      stats.push(['Score', drop.score.toLocaleString('en-US'), 'big']);
      finish(drop.score > 0, drop.score >= 1400 ? 'All villages supplied' : 'Drops complete', stats);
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
          if (mission.timeLimit) {
            const spare = Math.max(0, mission.timeLimit - run.clock);
            stats.push(['Time to spare', `${Math.floor(spare / 60)}:${String(Math.floor(spare % 60)).padStart(2, '0')}`], ['Worst wing ice', `${Math.round((run.maxIce || 0) * 100)}%`]);
            score += Math.round(spare * 4) - Math.round((run.maxIce || 0) * 400);
          }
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
    if (fire) {
      if (fire.tank < 0.3) return { x: 900, y: 6, z: 5600, label: 'SCOOP · SKIM THE BAY' };
      return { x: FIRE_CENTRE.x, y: groundHeight(FIRE_CENTRE.x, FIRE_CENTRE.z) + 60, z: FIRE_CENTRE.z, label: 'FIRE LINE · DROP' };
    }
    if (drop) {
      const t = drop.targets.find((v) => !v.crate) || drop.targets[0];
      return { x: t.x, y: groundHeight(t.x, t.z) + 20, z: t.z, label: `DROP · ${t.name.toUpperCase()}` };
    }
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
    if (fire) {
      lines.push(`Fires out ${fire.total - fire.alive} of ${fire.total} · need ${Math.ceil(fire.total * 0.8)}`);
      lines.push(fire.tank < 0.3 ? 'Skim the bay: low, slow, gear up' : 'Over the flames, press X to drop');
      lines.push(`Time ${fmtTime(run.clock)}   Drops ${fire.drops}`);
    } else if (drop) {
      const left = drop.targets.filter((v) => !v.crate).length;
      lines.push(`Villages supplied ${3 - left} of 3 · crates aboard ${drop.aboard}`);
      lines.push('Lead the drop: the wind drifts the canopy');
      lines.push(`Time ${fmtTime(run.clock)}   Score ${drop.score}`);
    } else if (mission.rings) {
      lines.push(ringsLeft() ? `Ring ${run.next + 1} of ${mission.rings.length}` : `Course ${run.courseTime.toFixed(1)} s · land for bonus`);
      lines.push(`Time ${fmtTime(run.clock)}   Missed ${run.missed} (+${run.missed * 10}s)`);
    } else if (mission.beacons) {
      lines.push(beaconsLeft() ? `Beacon ${run.next + 1}/${mission.beacons.length}: ${mission.beacons[run.next].name}` : 'Return to Harbor Field');
      lines.push(`Time ${fmtTime(run.clock)}`);
    } else if (mission.timeLimit) {
      lines.push(`Patient aboard · land at ${dest.name}, rwy ${dest.number}`);
      lines.push(`Time ${fmtTime(run.clock)} of ${Math.floor(mission.timeLimit / 60)}:00`);
    } else if (dest) {
      lines.push(`Land at ${dest.name}, rwy ${dest.number}`);
      lines.push(`Time ${fmtTime(run.clock)}`);
    } else {
      lines.push('Explore · land on any strip');
    }
    if (distance != null) lines.push(`Target ${(distance / 1000).toFixed(1)} km`);
    if (state.fuel < 500) lines.push(`Fuel ${state.fuel.toFixed(1)} L · ${state.fuel < state.fuelMax * 0.2 ? 'LOW' : 'ok'}`);
    const index = MISSIONS.indexOf(mission);
    return { title: mission.title, tag: mission.tag, sortie: `SORTIE ${index + 1}/${MISSIONS.length}`, score: score(), checklist: checklist(state), lines };
  }

  /** The sortie's objectives, ticked as they are met. */
  function checklist(state) {
    if (fire) return [
      [`Scoop water from the bay`, fire.drops > 0 || fire.tank > 0.3],
      [`Knock down ${Math.ceil(fire.total * 0.8)} of ${fire.total} fires (${fire.total - fire.alive} out)`, fire.fraction >= 0.8],
      ['Keep the airframe out of the flames', state.damage < 0.05],
    ];
    if (drop) return drop.targets.map((t) => [`Supply ${t.name}${t.crate ? ` · ${Math.round(t.crate.distance)} m` : ''}`, !!t.crate]);
    if (mission.rings) return [
      [`Thread ${mission.rings.length} rings (${Math.min(run.next, mission.rings.length) - run.missed} through)`, !ringsLeft()],
      ['Miss no ring', run.missed === 0 && !ringsLeft()],
      ['Land at Harbor Field for the bonus', !!state.landed],
    ];
    if (mission.beacons) return [...mission.beacons.map((b, i) => [`Overfly ${b.name}`, i < run.next]), ['Land at Harbor Field', !!state.landed]];
    if (mission.timeLimit) {
      const left = Math.max(0, mission.timeLimit - run.clock);
      return [
        [`Take off from ${mission.from || 'the strip'}`, state.position.y > (mission.fromElev || 0) + 60 || run.clock > 60],
        [`Land at ${dest.name} with ${Math.floor(left / 60)}:${String(Math.floor(left % 60)).padStart(2, '0')} left`, !!state.landed],
        ['Keep wing ice under 30%', (run.maxIce || 0) < 0.3],
      ];
    }
    if (dest) return [['Take off from Harbor Field', state.position.y > 120 || run.clock > 60], [`Land at ${dest.name} rwy ${dest.number}`, !!state.landed]];
    return [];
  }

  function score() {
    if (fire) return (fire.total - fire.alive) * 300;
    if (drop) return drop.score;
    if (mission.rings) return Math.max(0, (run.next - run.missed) * 250 - run.missed * 100);
    if (mission.beacons) return run.next * 400;
    return 0;
  }

  /** A line on the radio from the tower, the fire boss or the village, by mission and progress. */
  function radio() {
    if (fire) return fire.tank < 0.3 ? ['FIRE BOSS', 'Bay is flat calm. Skim it gear up and bring me a full load.'] : ['FIRE BOSS', 'Head of the fire is on the east flank. Drop on the flames, not the smoke.'];
    if (drop) return ['FERNHOLLOW', 'We hear your engine! Orange smoke marks the drop zone.'];
    if (mission.rings) return ['HARBOR TOWER', ringsLeft() ? `Ring ${run.next + 1} sits over the river. Keep your speed up, wind 250 at 6.` : 'Course complete. Cleared to land runway 36.'];
    if (mission.beacons) return ['HARBOR TOWER', beaconsLeft() ? 'Report each beacon. Fuel is your clock today.' : 'Larkspur LS-4, cleared to land runway 36, wind 310 at 8.'];
    if (mission.timeLimit) return ['MEDEVAC', (run.ice || 0) > 0.15 ? 'Picking up ice? Descend below 3,600 ft or get out of the cloud.' : 'Patient is stable. Two cells over the ridge, icing above 3,600 ft.'];
    if (dest) return ['MEADOW RADIO', 'Strip 20 is short and the crosswind is gusting 12. Stabilise early.'];
    return null;
  }

  /** Every point the mission flies through, in order, for the moving map. */
  function route() {
    const pts = [...(mission.rings || []), ...(mission.beacons || []), ...(drop ? drop.targets : []), ...(fire ? [FIRE_CENTRE] : [])].map((p) => ({ x: p.x, z: p.z }));
    if (dest) pts.push({ x: dest.x, z: dest.z });
    return pts;
  }

  /** A mission gauge under the card: the water tank or the crates aboard. */
  function extra(cardLines) {
    if (fire) return { label: 'WATER TANK', value: fire.tank, text: `${Math.round(fire.tank * 2400)} L`, color: '#4fc3f7', cardLines };
    if (drop) return { label: 'CRATES ABOARD', value: drop.aboard / 3, text: `${drop.aboard} / 3`, color: '#ffb02e', cardLines };
    return null;
  }

  return { run, update, target, card, route, extra, radio };
}
