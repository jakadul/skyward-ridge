// Builds the island the player flies over: a flat-shaded heightfield coloured by height and slope,
// the sea, the two runways with painted markings and approach lights, forests, a harbour town and
// a lighthouse, all from heightfield.js so what you see is what you can hit.
import * as THREE from 'three';
import { WORLD } from './config.js';
import { AIRFIELDS, groundHeight, slopeAt, airfieldInfluence, runwayPoint } from './heightfield.js';
import { makeRandom, makeNoise, smoothstep } from './noise.js';

const tint = makeNoise(WORLD.seed + 7);

const PALETTE = {
  sand: new THREE.Color(0xd8c48e),
  grass: new THREE.Color(0x6f9a45),
  meadow: new THREE.Color(0x8fb257),
  forest: new THREE.Color(0x3f6b34),
  rock: new THREE.Color(0x857a6d),
  scree: new THREE.Color(0x9c9284),
  snow: new THREE.Color(0xf4f6f8),
  tarmacApron: new THREE.Color(0x7d8f5a),
};

function groundColor(x, z, h, out) {
  const slope = slopeAt(x, z);
  const n = tint.fbm(x / 420, z / 420, 3);
  if (h < 14) out.copy(PALETTE.sand);
  else {
    out.copy(PALETTE.grass).lerp(PALETTE.meadow, n);
    out.lerp(PALETTE.forest, smoothstep(0.45, 0.75, tint.fbm(x / 900 + 3, z / 900 - 2, 3)) * smoothstep(620, 300, h));
    out.lerp(PALETTE.rock, smoothstep(0.45, 0.85, slope) * 0.9);
    out.lerp(PALETTE.scree, smoothstep(560, 760, h) * 0.7);
    out.lerp(PALETTE.snow, smoothstep(800, 900, h + n * 60) * smoothstep(1.2, 0.5, slope));
  }
  for (const field of AIRFIELDS) {
    const t = airfieldInfluence(field, x, z, 80);
    if (t > 0) out.lerp(PALETTE.tarmacApron, t * 0.8);
  }
  const shade = 0.92 + n * 0.16;
  out.multiplyScalar(shade);
  return out;
}

function buildGround() {
  const geo = new THREE.PlaneGeometry(WORLD.size, WORLD.size, WORLD.segments, WORLD.segments);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i), z = pos.getZ(i);
    const h = groundHeight(x, z);
    pos.setY(i, h);
    groundColor(x, z, h, c);
    colors[i * 3] = c.r; colors[i * 3 + 1] = c.g; colors[i * 3 + 2] = c.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'ground';
  return mesh;
}

function buildSea() {
  const geo = new THREE.PlaneGeometry(WORLD.size * 4, WORLD.size * 4, 1, 1);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshPhongMaterial({ color: 0x2b6f9b, specular: 0x9fd3ff, shininess: 60, transparent: true, opacity: 0.92 });
  const sea = new THREE.Mesh(geo, mat);
  sea.position.y = WORLD.seaLevel + 0.5;
  // A lighter shelf ring where the beach meets the water.
  const shelf = new THREE.Mesh(
    new THREE.RingGeometry(WORLD.size * 0.31, WORLD.size * 0.47, 96),
    new THREE.MeshBasicMaterial({ color: 0x4fa3b8, transparent: true, opacity: 0.35, depthWrite: false }),
  );
  shelf.rotation.x = -Math.PI / 2;
  shelf.position.y = WORLD.seaLevel + 0.7;
  const group = new THREE.Group();
  group.add(sea, shelf);
  group.userData.seaMaterial = mat;
  return group;
}

/** A canvas texture with threshold piano keys, the runway number, centre dashes and edge lines. */
function runwayTexture(field) {
  const canvas = document.createElement('canvas');
  canvas.width = 256; canvas.height = 2048;
  const g = canvas.getContext('2d');
  g.fillStyle = '#3b3e42'; g.fillRect(0, 0, 256, 2048);
  for (let i = 0; i < 2500; i += 1) {
    g.fillStyle = `rgba(${Math.random() < 0.5 ? '255,255,255' : '0,0,0'},0.04)`;
    g.fillRect(Math.random() * 256, Math.random() * 2048, 3, 3);
  }
  g.fillStyle = '#f2f2ee';
  g.fillRect(8, 0, 6, 2048); g.fillRect(242, 0, 6, 2048);
  for (let y = 300; y < 1750; y += 90) g.fillRect(124, y, 8, 50);
  for (const end of [0, 1]) {
    g.save();
    if (end === 1) { g.translate(256, 2048); g.rotate(Math.PI); }
    for (let k = 0; k < 8; k += 1) g.fillRect(24 + k * 27, 30, 14, 110);
    g.font = 'bold 92px sans-serif'; g.textAlign = 'center';
    // The approach end (canvas top) is read by pilots flying toward the far end, so it carries the
    // reciprocal of the canvas-up direction: field.number goes on the end drawn upside down.
    const num = end === 1 ? field.number : String((Number(field.number) + 18 - 1) % 36 + 1).padStart(2, '0');
    g.fillText(num, 128, 250);
    g.fillRect(40, 420, 70, 26); g.fillRect(146, 420, 70, 26);
    g.restore();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function buildRunway(field) {
  const group = new THREE.Group();
  const length = field.halfLength * 2, width = field.halfWidth * 2;
  const segs = 40;
  const geo = new THREE.PlaneGeometry(width, length, 1, segs);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i += 1) {
    const across = pos.getX(i), along = -pos.getZ(i);
    const p = runwayPoint(field, along, across);
    pos.setXYZ(i, p.x, groundHeight(p.x, p.z) + 0.25, p.z);
  }
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ map: runwayTexture(field) }));
  group.add(mesh);

  // Approach lights: a row of bright bulbs leading in from the approach end, and edge lights.
  const bulbGeo = new THREE.SphereGeometry(1.1, 6, 4);
  const white = new THREE.MeshBasicMaterial({ color: 0xfff6d8 });
  const red = new THREE.MeshBasicMaterial({ color: 0xff4a3a });
  const green = new THREE.MeshBasicMaterial({ color: 0x5dff7a });
  const lights = [];
  for (let k = 1; k <= 10; k += 1) lights.push([field.halfLength + k * 30, 0, white]);
  for (let a = -field.halfLength; a <= field.halfLength; a += 60) {
    lights.push([a, field.halfWidth + 3, white]);
    lights.push([a, -field.halfWidth - 3, white]);
  }
  for (let c = -field.halfWidth; c <= field.halfWidth; c += 6) {
    lights.push([field.halfLength + 2, c, green]);
    lights.push([-field.halfLength - 2, c, red]);
  }
  for (const [along, across, mat] of lights) {
    const p = runwayPoint(field, along, across);
    const b = new THREE.Mesh(bulbGeo, mat);
    b.position.set(p.x, Math.max(groundHeight(p.x, p.z), 0.5) + 1.2, p.z);
    group.add(b);
  }
  // Windsock and a hangar beside the runway so it reads as an airfield from far away.
  const side = runwayPoint(field, field.halfLength * 0.4, field.halfWidth + 70);
  const hy = groundHeight(side.x, side.z);
  const hangar = new THREE.Mesh(new THREE.BoxGeometry(46, 16, 36), new THREE.MeshLambertMaterial({ color: 0xd2d6db }));
  hangar.position.set(side.x, hy + 8, side.z);
  hangar.rotation.y = field.heading;
  const roof = new THREE.Mesh(new THREE.CylinderGeometry(18, 18, 46, 12, 1, false, 0, Math.PI), new THREE.MeshLambertMaterial({ color: 0x9a3b32 }));
  roof.rotation.z = Math.PI / 2;
  roof.position.y = 8;
  hangar.add(roof);
  group.add(hangar);
  const sockPos = runwayPoint(field, field.halfLength * 0.7, -field.halfWidth - 40);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 10, 6), new THREE.MeshLambertMaterial({ color: 0xdddddd }));
  pole.position.set(sockPos.x, groundHeight(sockPos.x, sockPos.z) + 5, sockPos.z);
  const sock = new THREE.Mesh(new THREE.ConeGeometry(1.2, 6, 8, 1, true), new THREE.MeshLambertMaterial({ color: 0xff7b1c, side: THREE.DoubleSide }));
  sock.rotation.z = -Math.PI / 2;
  sock.position.set(3, 4.5, 0);
  pole.add(sock);
  group.add(pole);
  return group;
}

function buildForests(random) {
  const count = 5200;
  const cone = new THREE.ConeGeometry(5, 16, 6);
  cone.translate(0, 11, 0);
  const trunk = new THREE.CylinderGeometry(0.8, 1, 4, 5);
  trunk.translate(0, 2, 0);
  const crowns = new THREE.InstancedMesh(cone, new THREE.MeshLambertMaterial({ flatShading: true }), count);
  const trunks = new THREE.InstancedMesh(trunk, new THREE.MeshLambertMaterial({ color: 0x5a3f2a }), count);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3();
  const color = new THREE.Color();
  let placed = 0;
  for (let tries = 0; tries < count * 12 && placed < count; tries += 1) {
    const x = (random() - 0.5) * WORLD.size * 0.85;
    const z = (random() - 0.5) * WORLD.size * 0.85;
    const h = groundHeight(x, z);
    if (h < 18 || h > 640) continue;
    if (tint.fbm(x / 900 + 3, z / 900 - 2, 3) < 0.48) continue;
    if (slopeAt(x, z) > 0.75) continue;
    if (AIRFIELDS.some((f) => airfieldInfluence(f, x, z, 160) > 0.01)) continue;
    const scale = 0.7 + random() * 0.8;
    p.set(x, h - 0.5, z);
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), random() * Math.PI);
    s.set(scale, scale * (0.85 + random() * 0.4), scale);
    m.compose(p, q, s);
    crowns.setMatrixAt(placed, m);
    trunks.setMatrixAt(placed, m);
    color.setHSL(0.27 + random() * 0.06, 0.45 + random() * 0.15, 0.2 + random() * 0.1);
    crowns.setColorAt(placed, color);
    placed += 1;
  }
  crowns.count = placed; trunks.count = placed;
  const group = new THREE.Group();
  group.add(crowns, trunks);
  return group;
}

function buildTown(random) {
  const field = AIRFIELDS[0];
  const houses = 90;
  const body = new THREE.BoxGeometry(10, 7, 12);
  body.translate(0, 3.5, 0);
  const roof = new THREE.ConeGeometry(9, 5, 4);
  roof.rotateY(Math.PI / 4);
  roof.translate(0, 9.5, 0);
  const walls = new THREE.InstancedMesh(body, new THREE.MeshLambertMaterial(), houses);
  const roofs = new THREE.InstancedMesh(roof, new THREE.MeshLambertMaterial({ flatShading: true }), houses);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(1, 1, 1), p = new THREE.Vector3();
  const wall = new THREE.Color(), tile = new THREE.Color();
  let placed = 0;
  for (let tries = 0; tries < 2000 && placed < houses; tries += 1) {
    const pt = runwayPoint(field, (random() - 0.2) * 900, -field.halfWidth - 130 - random() * 260);
    const h = groundHeight(pt.x, pt.z);
    if (h < 3 || slopeAt(pt.x, pt.z) > 0.25) continue;
    p.set(pt.x, h, pt.z);
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), field.heading + (random() < 0.5 ? 0 : Math.PI / 2));
    m.compose(p, q, s);
    walls.setMatrixAt(placed, m); roofs.setMatrixAt(placed, m);
    wall.setHSL(0.1 + random() * 0.05, 0.25, 0.78 + random() * 0.12);
    tile.setHSL(0.02 + random() * 0.03, 0.55, 0.38 + random() * 0.1);
    walls.setColorAt(placed, wall); roofs.setColorAt(placed, tile);
    placed += 1;
  }
  walls.count = placed; roofs.count = placed;
  const group = new THREE.Group();
  group.add(walls, roofs);
  return group;
}

export const LIGHTHOUSE = { x: 2350, z: 5150 };

function buildLighthouse() {
  const group = new THREE.Group();
  const h = Math.max(groundHeight(LIGHTHOUSE.x, LIGHTHOUSE.z), 2);
  for (let k = 0; k < 6; k += 1) {
    const band = new THREE.Mesh(
      new THREE.CylinderGeometry(4.2 - k * 0.35, 4.5 - k * 0.35, 6, 12),
      new THREE.MeshLambertMaterial({ color: k % 2 ? 0xc8312b : 0xf4f1ea }),
    );
    band.position.y = h + 3 + k * 6;
    group.add(band);
  }
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(3, 10, 8), new THREE.MeshBasicMaterial({ color: 0xfff1a8 }));
  lamp.position.y = h + 39;
  group.add(lamp);
  group.position.set(LIGHTHOUSE.x, 0, LIGHTHOUSE.z);
  return group;
}

export function buildTerrain(scene) {
  const random = makeRandom(WORLD.seed + 99);
  scene.add(buildGround());
  const sea = buildSea();
  scene.add(sea);
  for (const field of AIRFIELDS) scene.add(buildRunway(field));
  scene.add(buildForests(random));
  scene.add(buildTown(random));
  scene.add(buildLighthouse());
  return { seaMaterial: sea.userData.seaMaterial };
}
