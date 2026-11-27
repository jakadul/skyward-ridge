// Storm cells: towering dark clouds with rain under them. Inside a cell the air is rough (gusts that
// lift, drop and roll the aircraft) and wet; above the freezing level the wings collect ice, which
// costs lift, adds drag and lowers the stall angle (flight.js reads state.ice). Ice sheds slowly in
// clear air below the freezing level. Missions list their cells in missions.js `storms`.
import * as THREE from 'three';
import { groundHeight } from './heightfield.js';
import { makeRandom } from './noise.js';

export const FREEZING_LEVEL = 1100;   // metres above sea level where rain turns to ice on the wings

export function createWeather(scene) {
  const group = new THREE.Group();
  scene.add(group);
  let cells = [];
  let gustT = 0;
  let bolts = [];
  let flashT = 2;
  const flashMats = [];
  const gust = { lift: 0, roll: 0 };

  function clear() {
    for (const c of [...group.children]) { group.remove(c); c.traverse((o) => { if (o.geometry) o.geometry.dispose(); }); }
    cells = [];
    bolts = [];
    flashMats.length = 0;
  }

  /** A jagged lightning bolt from the cloud base to the ground, hidden until it strikes. */
  function makeBolt(c, rand, ground) {
    const pts = [];
    let x = c.x + (rand() - 0.5) * c.r * 0.6, z = c.z + (rand() - 0.5) * c.r * 0.6;
    for (let y = c.base; y > ground; y -= 45) {
      pts.push(new THREE.Vector3(x, y, z));
      x += (rand() - 0.5) * 60; z += (rand() - 0.5) * 60;
    }
    pts.push(new THREE.Vector3(x, ground, z));
    const tube = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.1), pts.length * 3, 3.2, 5, false);
    const bolt = new THREE.Mesh(tube, new THREE.MeshBasicMaterial({ color: 0xe8f0ff }));
    const halo = new THREE.Mesh(tube.clone().scale(1, 1, 1), new THREE.MeshBasicMaterial({ color: 0x8fb0ff, transparent: true, opacity: 0.35, depthWrite: false }));
    halo.scale.set(1.004, 1, 1.004);
    const g2 = new THREE.Group(); g2.add(bolt, halo); g2.visible = false;
    return g2;
  }

  /** Strike lightning in cell i now (the screenshot scenes call it to catch a strike). */
  function strike(i = 0, seconds = 0.18) {
    const b = bolts[i];
    if (!b) return;
    b.visible = true; b.userData.until = seconds;
    for (const m of flashMats) m.emissive.setHex(0x3a4766);
  }

  /** Build the clouds and rain for a mission's storm cells. */
  function setCells(list = []) {
    clear();
    const rand = makeRandom(91);
    const cloudMat = new THREE.MeshLambertMaterial({ color: 0x6b7587, emissive: 0x141a26, transparent: true, opacity: 0.86, depthWrite: false });
    const darkMat = new THREE.MeshLambertMaterial({ color: 0x3c4352, emissive: 0x0e121a, transparent: true, opacity: 0.92, depthWrite: false });
    flashMats.push(cloudMat, darkMat);
    const rainMat = new THREE.LineBasicMaterial({ color: 0x9fb3c8, transparent: true, opacity: 0.35 });
    for (const c of list) {
      const base = Math.max(groundHeight(c.x, c.z), 0);
      const cell = new THREE.Group();
      const puff = new THREE.SphereGeometry(1, 10, 8);
      for (let k = 0; k < 26; k += 1) {
        const a = rand() * Math.PI * 2, d = rand() * c.r * 0.8;
        const y = c.base + rand() * (c.top - c.base);
        const size = c.r * (0.28 + rand() * 0.3) * (1 - (y - c.base) / (c.top - c.base) * 0.4);
        const m = new THREE.Mesh(puff, y < c.base + (c.top - c.base) * 0.3 ? darkMat : cloudMat);
        m.position.set(c.x + Math.cos(a) * d, y, c.z + Math.sin(a) * d);
        m.scale.set(size, size * 0.7, size);
        cell.add(m);
      }
      // Rain: streaks from the cloud base to the ground.
      const pts = [];
      for (let k = 0; k < 420; k += 1) {
        const a = rand() * Math.PI * 2, d = Math.sqrt(rand()) * c.r * 0.85;
        const x = c.x + Math.cos(a) * d, z = c.z + Math.sin(a) * d;
        const y = base + rand() * (c.base - base);
        pts.push(x, y, z, x - 6, y - 40, z + 3);
      }
      const rain = new THREE.BufferGeometry();
      rain.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
      cell.add(new THREE.LineSegments(rain, rainMat));
      const bolt = makeBolt(c, rand, base);
      cell.add(bolt);
      bolts.push(bolt);
      group.add(cell);
      cells.push(c);
    }
  }

  /** How deep the aircraft is in a cell: 0 clear air, 1 the storm's core. */
  function exposure(p) {
    let best = 0, nearest = null, nearestD = Infinity;
    for (const c of cells) {
      const d = Math.hypot(p.x - c.x, p.z - c.z);
      const edge = Math.max(0, d - c.r);
      if (edge < nearestD) { nearestD = edge; nearest = c; }
      if (d < c.r * 1.15 && p.y < c.top + 120) best = Math.max(best, Math.min(1, (1.15 - d / c.r) / 0.6));
    }
    return { depth: best, nearest, nearestD };
  }

  /** Apply turbulence and icing to the aircraft for one step; returns what the HUD shows. */
  function update(state, dt) {
    if (!cells.length) { state.ice = Math.max(0, (state.ice || 0) - dt * 0.03); return null; }
    // Lightning: a strike somewhere every few seconds, the clouds lit from inside while it lasts.
    flashT -= dt;
    if (flashT <= 0) { flashT = 3 + Math.random() * 5; strike(Math.floor(Math.random() * bolts.length)); }
    let lit = false;
    for (const b of bolts) {
      if (!b.visible) continue;
      b.userData.until -= dt;
      if (b.userData.until <= 0) b.visible = false; else lit = true;
    }
    if (!lit) for (const m of flashMats) m.emissive.lerp(new THREE.Color(m === flashMats[0] ? 0x141a26 : 0x0e121a), Math.min(1, dt * 8));
    const { depth, nearest, nearestD } = exposure(state.position);
    gustT -= dt;
    if (gustT <= 0) {
      gustT = 0.35 + Math.random() * 0.5;
      gust.lift = (Math.random() * 2 - 1) * 7 * depth;
      gust.roll = (Math.random() * 2 - 1) * 0.5 * depth;
    }
    if (!state.onGround && depth > 0) {
      state.velocity.y += gust.lift * dt;
      const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), gust.roll * dt);
      state.quaternion.multiply(q);
    }
    const freezing = state.position.y > FREEZING_LEVEL;
    if (depth > 0 && freezing) state.ice = Math.min(1, (state.ice || 0) + dt * 0.045 * depth);
    else state.ice = Math.max(0, (state.ice || 0) - dt * (freezing ? 0.008 : 0.03));
    state.turbulence = depth;
    const level = depth > 0.66 ? 'SEVERE' : depth > 0.33 ? 'MODERATE' : depth > 0 ? 'LIGHT' : 'NONE';
    return { depth, level, ice: state.ice, freezing, nearestKm: nearest ? nearestD / 1000 : null, inside: depth > 0 };
  }

  return { setCells, clear, update, strike, get cells() { return cells; } };
}
