// Chase and cockpit cameras. The chase camera trails behind and above the aircraft on a spring,
// follows only part of the bank so the horizon stays readable, and never dips under the ground;
// the cockpit camera sits at the pilot's eyes.
import * as THREE from 'three';
import { CAMERA } from './config.js';
import { surfaceHeight } from './heightfield.js';

export function createCameraRig(camera) {
  const pos = new THREE.Vector3();
  const look = new THREE.Vector3();
  const upSmooth = new THREE.Vector3(0, 1, 0);
  let mode = 'chase';
  let initialised = false;

  function toggle() { mode = mode === 'chase' ? 'cockpit' : 'chase'; initialised = false; return mode; }

  function update(dt, state, aircraftRoot) {
    if (mode === 'cockpit') {
      aircraftRoot.visible = false;
      const eye = new THREE.Vector3(0, 0.85, -0.9).applyQuaternion(state.quaternion).add(state.position);
      camera.position.copy(eye);
      camera.quaternion.copy(state.quaternion);
      return;
    }
    aircraftRoot.visible = true;
    // Trail along the flight path more than the nose, so turns swing the view gently.
    const flat = new THREE.Vector3(state.forward.x, state.forward.y * 0.6, state.forward.z).normalize();
    const desired = state.position.clone()
      .addScaledVector(flat, -CAMERA.chaseBack)
      .addScaledVector(new THREE.Vector3(0, 1, 0), CAMERA.chaseUp)
      .addScaledVector(state.up, 0.8);
    const desiredLook = state.position.clone().addScaledVector(state.forward, CAMERA.lookAhead).addScaledVector(state.up, 1.2);
    const k = initialised ? 1 - Math.exp(-CAMERA.stiffness * dt) : 1;
    pos.lerp(desired, k);
    look.lerp(desiredLook, initialised ? 1 - Math.exp(-9 * dt) : 1);
    const floor = surfaceHeight(pos.x, pos.z) + 3;
    if (pos.y < floor) pos.y = floor;
    const wantUp = new THREE.Vector3(0, 1, 0).lerp(state.up, CAMERA.rollFollow).normalize();
    upSmooth.lerp(wantUp, initialised ? 1 - Math.exp(-4 * dt) : 1).normalize();
    camera.position.copy(pos);
    camera.up.copy(upSmooth);
    camera.lookAt(look);
    initialised = true;
  }

  /** Point the camera from an explicit offset (used by the title flyby and the screenshots). */
  function frame(state, offset, lookOffset = new THREE.Vector3()) {
    const p = offset.clone().applyQuaternion(state.quaternion).add(state.position);
    camera.position.copy(p);
    camera.up.set(0, 1, 0);
    camera.lookAt(lookOffset.clone().applyQuaternion(state.quaternion).add(state.position));
    pos.copy(p); initialised = false;
  }

  return { update, toggle, frame, get mode() { return mode; }, set mode(m) { mode = m; initialised = false; } };
}
