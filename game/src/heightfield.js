// The island's shape as pure math: ground height at any (x, z), the airfields carved flat into it,
// and slope. The renderer, the flight model's ground contact and the tree scatter all ask here.
import { WORLD } from './config.js';
import { makeNoise, smoothstep, lerp } from './noise.js';

const noise = makeNoise(WORLD.seed);
const HALF = WORLD.size / 2;

/**
 * Airfields: centre, runway heading (radians, 0 = runway points north / -z), half-length,
 * half-width and elevation. Harbor Field sits by the south coast; Upper Meadow is a high strip
 * behind the ridge.
 */
export const AIRFIELDS = [
  { id: 'harbor', name: 'Harbor Field', x: 800, z: 4720, heading: Math.PI, halfLength: 640, halfWidth: 22, elev: 28, number: '36' },
  { id: 'meadow', name: 'Upper Meadow', x: -1850, z: -2250, heading: -0.3, halfLength: 380, halfWidth: 16, elev: 365, number: '20', margin: 520 },
];

function rawHeight(x, z) {
  const nx = x / 2900, nz = z / 2900;
  const broad = noise.fbm(nx + 11.3, nz - 4.7, 5);
  const ridge = noise.ridged(x / 1900 - 3.1, z / 1900 + 8.2, 5);
  let h = Math.pow(broad * 0.55 + ridge * 0.6, 1.75) * 1500 - 120;
  // A central massif so the ridge reads as one range, with the north peaks highest.
  const d = Math.hypot(x + 600, z + 900) / HALF;
  h += (1 - smoothstep(0.0, 0.75, d)) * 260;
  // The island falls into the sea toward the map edge.
  const edge = Math.hypot(x, z) / (HALF * 0.9);
  const fall = smoothstep(0.62, 1.0, edge);
  return h * (1 - fall) - fall * 160;
}

/** 0 outside the airfield, 1 on the runway and its apron, blending over `margin` metres. */
export function airfieldInfluence(field, x, z, margin = field.margin ?? 260) {
  const dx = x - field.x, dz = z - field.z;
  const c = Math.cos(field.heading), s = Math.sin(field.heading);
  const along = -dx * s - dz * c;        // metres along the runway (north-positive)
  const across = dx * c - dz * s;
  const ax = Math.max(0, Math.abs(along) - field.halfLength - 60);
  const cx = Math.max(0, Math.abs(across) - field.halfWidth - 110);
  const dist = Math.hypot(ax, cx);
  return 1 - smoothstep(0, margin, dist);
}

export function groundHeight(x, z) {
  let h = rawHeight(x, z);
  for (const field of AIRFIELDS) {
    const t = airfieldInfluence(field, x, z);
    if (t > 0) h = lerp(h, field.elev, t);
  }
  return h;
}

/** Height of whatever the aircraft would hit: ground or sea. */
export function surfaceHeight(x, z) {
  return Math.max(groundHeight(x, z), WORLD.seaLevel);
}

export function slopeAt(x, z) {
  const e = 12;
  const hx = groundHeight(x + e, z) - groundHeight(x - e, z);
  const hz = groundHeight(x, z + e) - groundHeight(x, z - e);
  return Math.hypot(hx, hz) / (2 * e);
}

/** Runway-local coordinates of a point: along (+ toward the runway's heading) and across. */
export function runwayLocal(field, x, z) {
  const dx = x - field.x, dz = z - field.z;
  const c = Math.cos(field.heading), s = Math.sin(field.heading);
  return { along: -dx * s - dz * c, across: dx * c - dz * s };
}

export function onRunway(field, x, z) {
  const p = runwayLocal(field, x, z);
  return Math.abs(p.along) <= field.halfLength && Math.abs(p.across) <= field.halfWidth + 4;
}

/** World point at runway-local (along, across). */
export function runwayPoint(field, along, across = 0) {
  const c = Math.cos(field.heading), s = Math.sin(field.heading);
  return { x: field.x - along * s + across * c, z: field.z - along * c - across * s };
}

export const MAP_HALF = HALF;
