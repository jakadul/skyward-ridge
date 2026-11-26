// The Supply Drop sortie: three mountain villages cut off by the storm need crates. The pilot
// lines up on each target circle and releases a crate with X; it falls, its parachute opens and it
// drifts with the wind to the ground. Each crate scores by how close it lands to a target.
import * as THREE from 'three';
import { groundHeight } from './heightfield.js';

export const VILLAGES = [
  { name: 'Fernhollow', x: -1500, z: 1700 },
  { name: 'Highmoor', x: -900, z: 2600 },
  { name: 'Westcombe', x: -3200, z: -600 },
];

function targetMesh() {
  const g = new THREE.Group();
  const rings = [[34, 40, 0xffffff], [22, 28, 0xff5a3c], [8, 14, 0xffffff]];
  for (const [a, b, c] of rings) {
    const m = new THREE.Mesh(new THREE.RingGeometry(a, b, 40), new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide, transparent: true, opacity: 0.9, depthWrite: false }));
    m.rotation.x = -Math.PI / 2;
    g.add(m);
  }
  const smoke = new THREE.Mesh(new THREE.CylinderGeometry(3, 6, 120, 10, 1, true), new THREE.MeshBasicMaterial({ color: 0xff7a3c, transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false }));
  smoke.position.y = 60;
  g.add(smoke);
  return g;
}

function crateMesh() {
  const g = new THREE.Group();
  const box = new THREE.Mesh(new THREE.BoxGeometry(2, 1.6, 2), new THREE.MeshLambertMaterial({ color: 0x8d6e43 }));
  const chute = new THREE.Mesh(new THREE.SphereGeometry(5, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0xff7043, side: THREE.DoubleSide }));
  chute.position.y = 9; chute.visible = false;
  const lines = new THREE.Mesh(new THREE.ConeGeometry(4.6, 8, 8, 1, true), new THREE.MeshBasicMaterial({ color: 0xffffff, wireframe: true }));
  lines.position.y = 5; lines.rotation.x = Math.PI; lines.visible = false;
  g.add(box, chute, lines);
  return { g, chute, lines };
}

export function createAirdrop(scene) {
  const targets = VILLAGES.map((v) => {
    const mesh = targetMesh();
    mesh.position.set(v.x, groundHeight(v.x, v.z) + 0.6, v.z);
    scene.add(mesh);
    return { ...v, mesh, crate: null, miss: null };
  });
  const crates = [];
  let aboard = 3;

  function drop(state) {
    if (aboard <= 0) return false;
    aboard -= 1;
    const { g, chute, lines } = crateMesh();
    g.position.copy(state.position).addScaledVector(state.up, -2);
    scene.add(g);
    crates.push({ g, chute, lines, v: state.velocity.clone(), age: 0, landed: false });
    return true;
  }

  function update(dt, state, onLand) {
    for (const c of crates) {
      if (c.landed) continue;
      c.age += dt;
      const open = c.age > 1.2;
      c.chute.visible = c.lines.visible = open;
      // Free fall, then the canopy bleeds speed and lets the wind carry it.
      const drag = open ? 1.4 : 0.08;
      c.v.x += (state.wind.x - c.v.x) * Math.min(1, drag * dt);
      c.v.z += (state.wind.z - c.v.z) * Math.min(1, drag * dt);
      c.v.y += (-9.81 - (open ? c.v.y * 1.6 : 0)) * dt;
      if (open && c.v.y < -6) c.v.y = -6;
      c.g.position.addScaledVector(c.v, dt);
      const ground = Math.max(groundHeight(c.g.position.x, c.g.position.z), 0);
      if (c.g.position.y <= ground + 0.8) {
        c.g.position.y = ground + 0.8; c.landed = true; c.chute.visible = c.lines.visible = false;
        let best = null, bestD = Infinity;
        for (const t of targets) {
          const d = Math.hypot(t.x - c.g.position.x, t.z - c.g.position.z);
          if (d < bestD) { bestD = d; best = t; }
        }
        const points = bestD < 8 ? 1000 : bestD < 25 ? 700 : bestD < 60 ? 400 : bestD < 150 ? 120 : 0;
        if (best && points > 0 && !best.crate) best.crate = { distance: bestD, points };
        onLand(best, bestD, points);
      }
    }
  }

  function clear() {
    for (const t of targets) scene.remove(t.mesh);
    for (const c of crates) scene.remove(c.g);
  }

  return {
    targets, drop, update, clear,
    get aboard() { return aboard; },
    get done() { return aboard === 0 && crates.every((c) => c.landed); },
    get score() { return targets.reduce((s, t) => s + (t.crate ? t.crate.points : 0), 0); },
  };
}
