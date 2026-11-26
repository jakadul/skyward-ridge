// The Fire Line sortie: a forest fire burning across a ridge above Harbor Field. The pilot skims
// the sea to scoop water (low, slow, gear up), climbs back to the ridge and drops the load on the
// flames with X. Each fire cell has a strength that water knocks down; the sortie is won when the
// line is mostly out. Flames, smoke, the scoop spray and the falling water are all particles.
import * as THREE from 'three';
import { groundHeight } from './heightfield.js';
import { makeRandom } from './noise.js';

export const FIRE_CENTRE = { x: 1700, z: 2600 };
const CELLS = 16;
const SCOOP_RATE = 0.22;         // tank fraction per second while skimming
const DROP_SECONDS = 1.6;
const HIT_RADIUS = 75;
const FLAME_GEO = new THREE.ConeGeometry(5, 18, 7, 1, true).translate(0, 9, 0);
const FLAME_INNER = new THREE.MeshBasicMaterial({ color: 0xffd04a, transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending });
const FLAME_OUTER = new THREE.MeshBasicMaterial({ color: 0xff6a1e, transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending });

export function createFireLine(scene, effects) {
  const random = makeRandom(2611);
  const cells = [];
  for (let i = 0; i < CELLS; i += 1) {
    const a = random() * Math.PI * 2, r = 60 + random() * 320;
    const x = FIRE_CENTRE.x + Math.cos(a) * r * 1.3, z = FIRE_CENTRE.z + Math.sin(a) * r * 0.8;
    // A few warm lights across the line (not one per cell, to keep the shaders cheap).
    const glow = i % 4 === 0 ? new THREE.PointLight(0xff7a2a, 0, 380, 1.4) : null;
    if (glow) { glow.position.set(x, groundHeight(x, z) + 14, z); scene.add(glow); }
    // Solid flame tongues and a scorched patch, so the line reads as fire from a distance.
    const y = groundHeight(x, z);
    const flames = new THREE.Group();
    for (let k = 0; k < 5; k += 1) {
      const cone = new THREE.Mesh(FLAME_GEO, k % 2 ? FLAME_OUTER : FLAME_INNER);
      cone.position.set((random() - 0.5) * 34, 0, (random() - 0.5) * 34);
      cone.userData.base = 0.7 + random() * 0.6;
      flames.add(cone);
    }
    flames.position.set(x, y, z);
    scene.add(flames);
    const scorch = new THREE.Mesh(new THREE.CircleGeometry(38, 18), new THREE.MeshBasicMaterial({ color: 0x2a1d14, transparent: true, opacity: 0.75, depthWrite: false }));
    scorch.rotation.x = -Math.PI / 2;
    scorch.position.set(x, y + 0.8, z);
    scene.add(scorch);
    cells.push({ x, z, y, strength: 1, glow, flames, scorch });
  }
  const water = [];
  let tank = 0, dropping = 0, drops = 0, hits = 0, emitClock = 0;

  const alive = () => cells.filter((c) => c.strength > 0.05).length;

  function scoopable(state) {
    const ground = groundHeight(state.position.x, state.position.z);
    const agl = state.position.y - Math.max(ground, 0);
    return ground < -2 && agl < 9 && !state.gearDown && state.velocity.length() < 62;
  }

  function drop(state) {
    if (tank < 0.15 || dropping > 0) return false;
    dropping = DROP_SECONDS; drops += 1;
    return true;
  }

  function update(dt, state, time) {
    // Scoop.
    const scooping = scoopable(state) && tank < 1;
    if (scooping) {
      tank = Math.min(1, tank + SCOOP_RATE * dt);
      if (Math.random() < 0.8) effects.emit(state.position.clone().addScaledVector(state.forward, -3).setY(1), new THREE.Vector3((Math.random() - 0.5) * 6, 4 + Math.random() * 4, (Math.random() - 0.5) * 6), 0xe8f6ff, 2.2, 0.9, 2.5);
    }
    // Release: a curtain of water that keeps the aircraft's forward speed and falls.
    if (dropping > 0) {
      dropping -= dt;
      const flow = Math.min(tank, dt / DROP_SECONDS);
      tank -= flow;
      for (let k = 0; k < 3; k += 1) {
        const p = state.position.clone().addScaledVector(state.up, -1.2).add(new THREE.Vector3((Math.random() - 0.5) * 3, 0, (Math.random() - 0.5) * 3));
        const v = state.velocity.clone().multiplyScalar(0.9).add(new THREE.Vector3((Math.random() - 0.5) * 3, -2, (Math.random() - 0.5) * 3));
        water.push({ p, v, life: 0, load: flow / 3 });
        effects.emit(p, v, 0xd6f0ff, 1.4, 1.1, 1.6);
      }
    }
    for (let i = water.length - 1; i >= 0; i -= 1) {
      const w = water[i];
      w.life += dt;
      w.v.y -= 9.81 * dt; w.v.multiplyScalar(1 - 0.35 * dt);
      w.p.addScaledVector(w.v, dt);
      const ground = Math.max(groundHeight(w.p.x, w.p.z), 0);
      if (w.p.y <= ground || w.life > 12) {
        for (const c of cells) {
          const d = Math.hypot(c.x - w.p.x, c.z - w.p.z);
          if (d < HIT_RADIUS && c.strength > 0) { c.strength = Math.max(0, c.strength - w.load * 5.5 * (1 - d / HIT_RADIUS)); hits += 1; }
        }
        effects.emit(new THREE.Vector3(w.p.x, ground + 2, w.p.z), new THREE.Vector3(0, 3, 0), 0xeef4f6, 5, 1.6, 2.5);
        water.splice(i, 1);
      }
    }
    // Flames and smoke from every burning cell.
    emitClock += dt;
    const rate = 1 / 14;
    while (emitClock > rate) {
      emitClock -= rate;
      for (const c of cells) {
        if (c.strength <= 0.05) continue;
        const base = new THREE.Vector3(c.x + (Math.random() - 0.5) * 50, c.y + 2, c.z + (Math.random() - 0.5) * 50);
        if (Math.random() < 0.7 * c.strength) effects.emit(base, new THREE.Vector3((Math.random() - 0.5) * 2, 7 + Math.random() * 8, (Math.random() - 0.5) * 2), Math.random() < 0.5 ? 0xff7a1e : 0xffc046, 16 + Math.random() * 14, 1.1, 1.4, true);
        if (Math.random() < 0.22 * c.strength) effects.emit(base.clone().setY(c.y + 26), new THREE.Vector3(4 + Math.random() * 3, 10 + Math.random() * 6, 2), 0x7a6f66, 26 + Math.random() * 16, 4.5, 3);
      }
    }
    for (const c of cells) {
      c.flames.visible = c.strength > 0.05;
      c.flames.children.forEach((f, k) => {
        const flick = 0.8 + 0.35 * Math.sin(time * (7 + k) + c.x * 0.1 + k);
        f.scale.set(1, f.userData.base * flick * (0.4 + 0.6 * c.strength) * 1.6, 1);
      });
      c.scorch.material.color.set(c.strength > 0.05 ? 0x2a1d14 : 0x4a4a46);
      if (c.glow) c.glow.intensity = c.strength > 0.05 ? (2.5 + Math.sin(time * 9 + c.x) * 0.8) * c.strength * 60 : 0;
    }
  }

  function clear() {
    for (const c of cells) { if (c.glow) scene.remove(c.glow); scene.remove(c.flames, c.scorch); }
    water.length = 0;
  }

  return {
    update, drop, clear, scoopable,
    get tank() { return tank; },
    get drops() { return drops; },
    get hits() { return hits; },
    get alive() { return alive(); },
    get total() { return CELLS; },
    get fraction() { return 1 - alive() / CELLS; },
    fillTank(v) { tank = v; },
    /** Put out the first n cells and count earlier drops, as a sortie already under way would. */
    stage(out, earlierDrops) { cells.slice(0, out).forEach((c) => { c.strength = 0; }); drops += earlierDrops; },
  };
}
