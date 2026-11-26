// Landing guidance: where the aircraft sits on a runway's approach (distance, glide angle, offset
// from the centreline) and the four PAPI lights beside each runway that turn red or white with the
// glide angle, so a pilot can fly a 3-degree slope by eye as well as by the HUD panel.
import * as THREE from 'three';
import { AIRFIELDS, groundHeight, runwayLocal, runwayPoint } from './heightfield.js';

const AIM_IN = 150;                       // aim point, metres in from the approach threshold
const PAPI_ANGLES = [3.5, 3.17, 2.83, 2.5]; // degrees, outermost light first

/** Approach state for one field, or null when the aircraft is not on its approach side. */
export function approachInfo(state, field) {
  const p = runwayLocal(field, state.position.x, state.position.z);
  const aimAlong = field.halfLength - AIM_IN;
  const dist = p.along - aimAlong;               // metres short of the aim point
  if (dist < -field.halfLength || dist > 6000) return null;
  const height = state.position.y - field.elev;
  const glide = Math.atan2(height, Math.max(dist, 1)) * 180 / Math.PI;
  const angleOff = Math.atan2(Math.abs(p.across), Math.max(dist, 1)) * 180 / Math.PI;
  const glideState = dist < 30 ? 'FLARE' : glide > 3.6 ? 'HIGH' : glide < 2.4 ? 'LOW' : 'ON PATH';
  const lineState = Math.abs(p.across) < 6 ? 'ON LINE' : p.across > 0 ? `${Math.round(p.across)} m RIGHT` : `${Math.round(-p.across)} m LEFT`;
  return { field, dist, height, glide, glideState, across: p.across, lineState, aligned: angleOff < 25 };
}

/** The field the HUD guides to: the mission's destination, else the nearest one ahead. */
export function guidanceField(state, destId) {
  if (destId) return AIRFIELDS.find((f) => f.id === destId) || null;
  let best = null, bestD = Infinity;
  for (const f of AIRFIELDS) {
    const d = Math.hypot(state.position.x - f.x, state.position.z - f.z);
    if (d < bestD) { bestD = d; best = f; }
  }
  return best;
}

export function createPapi(scene) {
  const units = [];
  const geo = new THREE.SphereGeometry(1.6, 8, 6);
  for (const field of AIRFIELDS) {
    PAPI_ANGLES.forEach((angle, i) => {
      const p = runwayPoint(field, field.halfLength - AIM_IN, -field.halfWidth - 12 - i * 9);
      const box = new THREE.Mesh(new THREE.BoxGeometry(3, 2, 3), new THREE.MeshLambertMaterial({ color: 0x333333 }));
      const y = groundHeight(p.x, p.z);
      box.position.set(p.x, y + 1, p.z);
      const lamp = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0xffffff }));
      lamp.position.set(p.x, y + 2.6, p.z);
      scene.add(box, lamp);
      units.push({ field, angle, lamp });
    });
  }
  function update(state) {
    for (const u of units) {
      const info = approachInfo(state, u.field);
      const white = info ? info.glide > u.angle : true;
      u.lamp.material.color.set(white ? 0xfff6e8 : 0xff2a1a);
    }
  }
  return { update };
}
