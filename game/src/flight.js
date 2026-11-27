// The flight model: thrust, drag and lift from angle of attack, stall below flying speed, banked
// turns from lift, fuel burn and engine failure, G-load damage, and ground contact that tells a
// clean landing from a crash. Forward is the aircraft's -Z axis.
import * as THREE from 'three';
import { AIRCRAFT, LANDING, WORLD } from './config.js';
import { AIRFIELDS, groundHeight, onRunway, runwayLocal } from './heightfield.js';
import { clamp } from './noise.js';

const G = 9.81;
const tmpQ = new THREE.Quaternion();
const NO_WIND = new THREE.Vector3();
const AX = { x: new THREE.Vector3(1, 0, 0), y: new THREE.Vector3(0, 1, 0), z: new THREE.Vector3(0, 0, 1) };

export function createFlightState() {
  return {
    position: new THREE.Vector3(),
    quaternion: new THREE.Quaternion(),
    velocity: new THREE.Vector3(),
    controls: { pitch: 0, roll: 0, yaw: 0 },
    throttle: 0.6,
    fuel: 100, fuelMax: 100,
    damage: 0,
    ice: 0,          // 0..1 wing ice from flying in storm cloud above the freezing level
    turbulence: 0,
    gearDown: false,
    flaps: 0,
    brakes: false,
    engineOn: true,
    onGround: false,
    stalled: false,
    gLoad: 1,
    crashed: false,
    landed: false,
    touchdown: null,
    wind: new THREE.Vector3(),   // m/s the air moves over the ground
    time: 0,
    forward: new THREE.Vector3(0, 0, -1),
    up: new THREE.Vector3(0, 1, 0),
    right: new THREE.Vector3(1, 0, 0),
  };
}

/** Place the aircraft at a position, heading (radians, 0 = north/-z), speed and attitude. */
export function placeAircraft(state, { x, y, z, heading = 0, speed = 60, pitch = 0, roll = 0, onGround = false }) {
  state.position.set(x, y, z);
  const e = new THREE.Euler(pitch, -heading, -roll, 'YXZ');
  state.quaternion.setFromEuler(e);
  updateAxes(state);
  state.velocity.copy(state.forward).multiplyScalar(speed);
  state.onGround = onGround;
  state.crashed = false; state.landed = false; state.touchdown = null;
  state.damage = 0; state.stalled = false; state.engineOn = true; state.ice = 0; state.turbulence = 0;
}

function updateAxes(state) {
  state.forward.set(0, 0, -1).applyQuaternion(state.quaternion);
  state.up.set(0, 1, 0).applyQuaternion(state.quaternion);
  state.right.set(1, 0, 0).applyQuaternion(state.quaternion);
}

/** Speed through the air (what the wings feel and the airspeed dial shows), not over the ground. */
export function airspeed(state) { return state.onGround ? state.velocity.length() : state.velocity.clone().sub(state.wind).length(); }
export function heading(state) {
  const h = Math.atan2(state.forward.x, -state.forward.z);
  return (h + Math.PI * 2) % (Math.PI * 2);
}
export function pitchAngle(state) { return Math.asin(clamp(state.forward.y, -1, 1)); }
export function bankAngle(state) {
  // Roll about the nose: how far the wings' right axis dips below the horizon.
  return Math.atan2(-state.right.y, state.up.y);
}
export function verticalSpeed(state) { return state.velocity.y; }
export function altitudeAGL(state) { return state.position.y - Math.max(groundHeight(state.position.x, state.position.z), WORLD.seaLevel); }

function rotateLocal(state, axis, angle) {
  tmpQ.setFromAxisAngle(axis, angle);
  state.quaternion.multiply(tmpQ);
}

/** Advance the aircraft by dt seconds. Returns a list of events: 'touchdown', 'crash', 'stall', 'fuel-out'. */
export function stepFlight(state, dt) {
  const events = [];
  if (state.crashed) return events;
  state.time += dt;
  updateAxes(state);
  // Aerodynamics work in the moving air: subtract the wind now, add it back before moving.
  const wind = state.onGround ? NO_WIND : state.wind;
  state.velocity.sub(wind);
  const v = state.velocity.length();
  const vFwd = state.velocity.dot(state.forward);
  const damageFactor = 1 - state.damage * 0.45;

  // Control authority grows with airspeed; on the ground only the rudder steers.
  const eff = clamp(vFwd / 42, 0.12, 1.25) * damageFactor;
  const c = state.controls;
  if (!state.onGround) {
    rotateLocal(state, AX.x, c.pitch * AIRCRAFT.pitchRate * eff * dt);
    rotateLocal(state, AX.z, -c.roll * AIRCRAFT.rollRate * eff * dt);
    rotateLocal(state, AX.y, -c.yaw * AIRCRAFT.yawRate * eff * dt);
  } else {
    rotateLocal(state, AX.y, -(c.yaw + c.roll * 0.5) * 0.7 * clamp(vFwd / 15, 0, 1) * dt);
    if (vFwd > AIRCRAFT.stallSpeed * 0.92) rotateLocal(state, AX.x, Math.max(0, c.pitch) * 0.6 * dt);
  }
  updateAxes(state);

  // Angle of attack in the pitch plane.
  const vUp = state.velocity.dot(state.up);
  const aoa = Math.atan2(-vUp, Math.max(vFwd, 1));
  state.aoa = aoa;
  const stallSpeed = state.flaps ? AIRCRAFT.flapStallSpeed : AIRCRAFT.stallSpeed;
  const wasStalled = state.stalled;
  // Ice on the wings stalls them at a lower angle.
  const stallAoA = AIRCRAFT.stallAoA * (1 - 0.3 * state.ice);
  state.stalled = !state.onGround && (aoa > stallAoA || (vFwd < stallSpeed && altitudeAGL(state) > 4));
  if (state.stalled && !wasStalled) events.push('stall');

  // Fuel and engine.
  if (state.engineOn) {
    state.fuel -= (AIRCRAFT.idleBurn + AIRCRAFT.fuelBurn * state.throttle) * dt;
    if (state.fuel <= 0) { state.fuel = 0; state.engineOn = false; events.push('fuel-out'); }
  }
  const thrust = state.engineOn ? state.throttle * AIRCRAFT.maxThrust * (1 - state.damage * 0.3) : 0;

  const acc = new THREE.Vector3();
  acc.addScaledVector(state.forward, thrust);
  // Drag grows with speed squared, gear and flaps.
  const dragK = AIRCRAFT.dragCoeff + (state.gearDown ? AIRCRAFT.gearDrag : 0) + state.flaps * AIRCRAFT.flapDrag + state.damage * 0.0008 + state.ice * 0.0011;
  if (v > 0.01) acc.addScaledVector(state.velocity, -dragK * v);
  // Lift: rises with angle of attack until the stall, then collapses.
  let cl = clamp(aoa, -0.3, stallAoA) * 5.2 + 0.32 + state.flaps * 0.32;
  if (state.stalled) cl *= 0.45;
  cl *= 1 - 0.3 * state.ice;
  const lift = cl * AIRCRAFT.liftCoeff * vFwd * vFwd;
  acc.addScaledVector(state.up, lift);
  // Sideslip is damped, and the airflow pulls the velocity toward the nose (weathervaning).
  acc.addScaledVector(state.right, -state.velocity.dot(state.right) * 1.6);
  acc.y -= G;
  if (state.stalled) rotateLocal(state, AX.x, -0.55 * dt);

  // Load factor, felt through the wings.
  state.gLoad = lift / G;
  if (Math.abs(state.gLoad) > AIRCRAFT.maxG) state.damage = clamp(state.damage + (Math.abs(state.gLoad) - AIRCRAFT.maxG) * 0.03 * dt, 0, 1);

  state.velocity.addScaledVector(acc, dt);
  if (!state.onGround) {
    const speed = state.velocity.length();
    const align = clamp(1.4 * eff * dt, 0, 0.5);
    state.velocity.lerp(state.forward.clone().multiplyScalar(speed), align * 0.35);
  }
  if (state.velocity.length() > AIRCRAFT.maxSpeed * 1.25) state.velocity.setLength(AIRCRAFT.maxSpeed * 1.25);
  state.velocity.add(wind);
  state.position.addScaledVector(state.velocity, dt);

  groundContact(state, events, dt);
  if (state.damage >= 1 && !state.crashed) crash(state, events, 'Structural failure');
  return events;
}

function crash(state, events, reason) {
  state.crashed = true;
  state.crashReason = reason;
  state.velocity.set(0, 0, 0);
  events.push('crash');
}

function groundContact(state, events, dt) {
  const p = state.position;
  const ground = groundHeight(p.x, p.z);
  const field = AIRFIELDS.find((f) => onRunway(f, p.x, p.z));
  const surface = Math.max(ground, WORLD.seaLevel);
  const clearance = state.gearDown ? AIRCRAFT.gearHeight : AIRCRAFT.bellyHeight;
  if (p.y - clearance > surface) { state.onGround = false; return; }

  if (ground < WORLD.seaLevel) { crash(state, events, 'Ditched in the sea'); return; }
  const sink = -state.velocity.y;
  const bank = Math.abs(bankAngle(state));
  const pitch = pitchAngle(state);
  const flatEnough = ground > WORLD.seaLevel && (field || Math.abs(groundHeight(p.x + 15, p.z) - groundHeight(p.x - 15, p.z)) < 2.5);
  if (!state.onGround) {
    const ok = state.gearDown && flatEnough && sink < LANDING.maxSinkRate && bank < LANDING.maxBank && pitch < LANDING.maxPitch && pitch > -0.12;
    if (!ok) {
      const reason = !state.gearDown ? 'Belly landing: gear was up' : sink >= LANDING.maxSinkRate ? `Hit too hard (${sink.toFixed(1)} m/s sink)` : bank >= LANDING.maxBank ? 'Wingtip caught the ground' : !flatEnough ? 'Flew into the terrain' : 'Nose-first impact';
      crash(state, events, reason);
      return;
    }
    state.onGround = true;
    const local = field ? runwayLocal(field, p.x, p.z) : null;
    state.touchdown = { sink, field: field ? field.id : null, along: local ? local.along : 0, across: local ? local.across : 0, speed: state.velocity.length(), time: state.time };
    events.push('touchdown');
  }
  p.y = surface + clearance;
  if (state.velocity.y < 0) state.velocity.y = 0;
  // Rolling: friction, brakes, and the wheels keep the plane tracking its nose.
  const fwd = new THREE.Vector3(state.forward.x, 0, state.forward.z).normalize();
  const speed = Math.max(0, state.velocity.dot(fwd));
  const decel = (state.brakes ? 6.5 : 0.6) * dt;
  const newSpeed = Math.max(0, speed - decel);
  state.velocity.set(fwd.x * newSpeed, state.velocity.y, fwd.z * newSpeed);
  // Settle the attitude toward level on the wheels.
  const e = new THREE.Euler().setFromQuaternion(state.quaternion, 'YXZ');
  e.z *= Math.max(0, 1 - 4 * dt);
  if (newSpeed < AIRCRAFT.stallSpeed * 0.92) e.x = e.x * Math.max(0, 1 - 3 * dt) + 0.06 * Math.min(1, 3 * dt);
  state.quaternion.setFromEuler(e);
  if (!field && newSpeed > 8) state.damage = clamp(state.damage + dt * 0.08, 0, 1);
  if (newSpeed < 0.5 && state.touchdown && !state.landed) { state.landed = true; events.push('stopped'); }
}
