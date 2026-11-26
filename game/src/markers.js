// What the mission puts in the sky: glowing rings (the next one pulses amber, cleared ones turn
// green), tall light columns over patrol beacons and the destination runway, and a ring-pass test
// that checks the flight path actually crossed the ring's disc.
import * as THREE from 'three';
import { groundHeight } from './heightfield.js';

const RING_RADIUS = 24;

export function createMarkers(scene) {
  const group = new THREE.Group();
  scene.add(group);
  let rings = [];
  let beacons = [];

  function clear() {
    for (const child of [...group.children]) group.remove(child);
    rings = []; beacons = [];
  }

  function setRings(list) {
    list.forEach((r, i) => {
      const next = list[i + 1] || list[i - 1];
      const dir = new THREE.Vector3(next.x - r.x, next.y - r.y, next.z - r.z);
      if (!list[i + 1]) dir.negate();
      dir.normalize();
      const mesh = new THREE.Group();
      const torus = new THREE.Mesh(
        new THREE.TorusGeometry(RING_RADIUS, 1.6, 10, 40),
        new THREE.MeshBasicMaterial({ color: 0xffb02e, transparent: true, opacity: 0.95 }),
      );
      const glow = new THREE.Mesh(
        new THREE.TorusGeometry(RING_RADIUS, 4.2, 8, 40),
        new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0.25, blending: THREE.AdditiveBlending, depthWrite: false }),
      );
      // Little chevrons around the ring point the way through.
      for (let k = 0; k < 4; k += 1) {
        const chev = new THREE.Mesh(new THREE.ConeGeometry(1.6, 3.5, 3), new THREE.MeshBasicMaterial({ color: 0xffffff }));
        const a = k * Math.PI / 2 + Math.PI / 4;
        chev.position.set(Math.cos(a) * (RING_RADIUS + 5), Math.sin(a) * (RING_RADIUS + 5), 0);
        chev.rotation.x = Math.PI / 2;
        torus.add(chev);
      }
      mesh.add(torus, glow);
      mesh.position.set(r.x, r.y, r.z);
      mesh.lookAt(r.x + dir.x, r.y + dir.y, r.z + dir.z);
      group.add(mesh);
      rings.push({ ...r, mesh, torus, glow, normal: dir, state: 'pending' });
    });
  }

  function addColumn(x, z, color, height = 900) {
    const base = Math.max(groundHeight(x, z), 0);
    const col = new THREE.Mesh(
      new THREE.CylinderGeometry(9, 9, height, 16, 1, true),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.28, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
    );
    col.position.set(x, base + height / 2, z);
    group.add(col);
    return col;
  }

  function setBeacons(list) {
    beacons = list.map((b) => ({ ...b, column: addColumn(b.x, b.z, 0x6fe3ff), state: 'pending' }));
  }

  function setDestination(field) {
    if (!field) return;
    addColumn(field.x, field.z, 0x7dff9a, 600);
  }

  /** Did the segment a->b pass through ring i's disc? */
  function crossedRing(i, a, b) {
    const r = rings[i];
    if (!r) return false;
    const c = new THREE.Vector3(r.x, r.y, r.z);
    const da = a.clone().sub(c).dot(r.normal);
    const db = b.clone().sub(c).dot(r.normal);
    if (da > 0 || db < 0) return false;
    const t = da / (da - db);
    const hit = a.clone().lerp(b, t);
    return hit.distanceTo(c) <= RING_RADIUS + 1.5;
  }

  function update(time, nextIndex) {
    rings.forEach((r, i) => {
      if (r.state === 'cleared') {
        r.torus.material.color.set(0x4dff88);
        r.torus.material.opacity = Math.max(0.15, r.torus.material.opacity - 0.01);
        r.glow.material.opacity = 0;
      } else if (r.state === 'missed') {
        r.torus.material.color.set(0xff4d4d);
        r.torus.material.opacity = 0.3;
        r.glow.material.opacity = 0;
      } else if (i === nextIndex) {
        const pulse = 0.5 + 0.5 * Math.sin(time * 5);
        r.glow.material.opacity = 0.25 + pulse * 0.35;
        r.mesh.scale.setScalar(1 + pulse * 0.04);
        r.torus.material.color.set(0xffb02e);
      } else {
        r.glow.material.opacity = 0.08;
        r.mesh.scale.setScalar(1);
        r.torus.material.color.set(0xd9c27a);
        r.torus.material.opacity = 0.6;
      }
    });
    beacons.forEach((b, i) => {
      b.column.material.opacity = b.state === 'cleared' ? 0.06 : i === nextIndex ? 0.3 + 0.12 * Math.sin(time * 4) : 0.14;
      if (b.state === 'cleared') b.column.material.color.set(0x7dff9a);
    });
  }

  return { clear, setRings, setBeacons, setDestination, crossedRing, update, get rings() { return rings; }, get beacons() { return beacons; } };
}
