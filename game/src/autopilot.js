// A simple autopilot that flies the real flight model toward a point: it banks to turn onto the
// bearing, pitches to hold the height, and sets power for a target speed. The title-screen flyby
// and the screenshot scenes use it, so their frames are the game itself flying.
import { heading, bankAngle, airspeed } from './flight.js';
import { clamp } from './noise.js';
import { surfaceHeight } from './heightfield.js';

export function autopilot(state, target, { speed = 60, maxBank = 0.6, clearance = 70 } = {}) {
  const dx = target.x - state.position.x, dz = target.z - state.position.z;
  const want = Math.atan2(dx, -dz);
  let err = want - heading(state);
  while (err > Math.PI) err -= Math.PI * 2;
  while (err < -Math.PI) err += Math.PI * 2;
  const targetBank = clamp(err * 1.4, -maxBank, maxBank);
  const roll = clamp((targetBank - bankAngle(state)) * 2.2, -1, 1);
  // Look ahead along the flight path and never let the target height dip below the terrain.
  let floor = -Infinity;
  for (const d of [150, 300, 500, 800]) {
    const x = state.position.x + state.forward.x * d, z = state.position.z + state.forward.z * d;
    floor = Math.max(floor, surfaceHeight(x, z) + clearance);
  }
  const altErr = Math.max(target.y, floor) - state.position.y;
  const climb = clamp(altErr * 0.05, -7, 12);
  const pitch = clamp((climb - state.velocity.y) * 0.12 + Math.abs(bankAngle(state)) * 0.25, -1, 1);
  const spdErr = speed - airspeed(state);
  state.throttle = clamp(state.throttle + spdErr * 0.02, 0.15, 1);
  return { pitch, roll, yaw: 0 };
}
