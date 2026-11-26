// The Larkspur LS-4, the player's two-seat sport plane, modelled from primitives: tapered fuselage,
// cowling and spinner, a spinning prop, wings with moving ailerons, tail with elevator and rudder,
// a glazed canopy, retractable gear and nav lights. Forward is -Z, up is +Y, right is +X.
import * as THREE from 'three';
import { surfaceHeight } from './heightfield.js';

const CREAM = 0xf2ecdc, RED = 0xc8312b, NAVY = 0x22324a, METAL = 0x9aa3ad;

function mat(color, opts = {}) {
  return new THREE.MeshPhongMaterial({ color, shininess: 40, flatShading: true, ...opts });
}

function tailNumberTexture() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#f2ecdc'; g.fillRect(0, 0, 256, 128);
  g.fillStyle = '#c8312b'; g.fillRect(0, 0, 256, 34);
  g.fillStyle = '#22324a'; g.font = 'bold 54px sans-serif'; g.textAlign = 'center';
  g.fillText('LS-4', 128, 98);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function wingPanel(span, rootChord, tipChord, thickness) {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.lineTo(span, (rootChord - tipChord) * 0.35);
  shape.lineTo(span, (rootChord - tipChord) * 0.35 + tipChord);
  shape.lineTo(0, rootChord);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.05, bevelSegments: 1 });
  geo.rotateX(Math.PI / 2);   // shape's Y becomes +Z (chord runs front to back)
  return geo;
}

export function buildAircraft() {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  // Fuselage: a tapered cylinder with a red cheat line and navy belly.
  const fuselage = new THREE.Mesh(new THREE.CylinderGeometry(0.78, 0.3, 7.2, 12), mat(CREAM));
  fuselage.rotation.x = -Math.PI / 2;
  fuselage.position.z = 0.4;
  body.add(fuselage);
  const stripe = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.32, 7.0, 12, 1, true, Math.PI * 0.42, Math.PI * 0.16), mat(RED, { side: THREE.DoubleSide }));
  stripe.rotation.x = -Math.PI / 2;
  stripe.position.z = 0.45;
  const stripe2 = stripe.clone();
  stripe2.rotation.y = Math.PI;
  body.add(stripe, stripe2);
  const cowl = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.8, 1.5, 12), mat(NAVY));
  cowl.rotation.x = -Math.PI / 2;
  cowl.position.z = -3.9;
  body.add(cowl);
  const spinner = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.8, 12), mat(RED, { shininess: 90 }));
  spinner.rotation.x = -Math.PI / 2;
  spinner.position.z = -4.95;
  body.add(spinner);

  // Propeller: two blades plus a faint disc that shows when it spins fast.
  const prop = new THREE.Group();
  prop.position.z = -4.75;
  const bladeGeo = new THREE.BoxGeometry(0.2, 1.35, 0.05);
  bladeGeo.translate(0, 0.72, 0);
  for (let k = 0; k < 2; k += 1) {
    const blade = new THREE.Mesh(bladeGeo, mat(0x2a2a2a));
    blade.rotation.z = k * Math.PI;
    blade.rotation.y = 0.25;
    prop.add(blade);
  }
  const disc = new THREE.Mesh(new THREE.CircleGeometry(1.45, 24), new THREE.MeshBasicMaterial({ color: 0x777777, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }));
  prop.add(disc);
  body.add(prop);

  // Canopy and pilot.
  const canopy = new THREE.Mesh(
    new THREE.SphereGeometry(0.62, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2),
    new THREE.MeshPhongMaterial({ color: 0x86b7dd, shininess: 120, specular: 0xffffff, transparent: true, opacity: 0.55 }),
  );
  canopy.scale.set(1, 0.95, 2.3);
  canopy.position.set(0, 0.45, -1.2);
  body.add(canopy);
  const pilot = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8), mat(0x3b3b3b));
  pilot.position.set(0, 0.72, -1.05);
  body.add(pilot);

  // Wings with dihedral, red tips, and ailerons on hinges.
  const ailerons = [];
  for (const side of [-1, 1]) {
    const wing = new THREE.Group();
    const panel = new THREE.Mesh(wingPanel(5.4, 1.9, 1.15, 0.16), mat(CREAM));
    panel.scale.x = side;
    wing.add(panel);
    const tip = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.2, 1.18), mat(RED));
    tip.position.set(side * 5.2, -0.08, 0.95);
    wing.add(tip);
    const hinge = new THREE.Group();
    hinge.position.set(side * 3.6, -0.08, 1.62);
    const aileron = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.1, 0.38), mat(CREAM));
    aileron.position.z = 0.19;
    hinge.add(aileron);
    wing.add(hinge);
    ailerons.push({ hinge, side });
    const navLight = new THREE.Mesh(new THREE.SphereGeometry(0.12, 6, 4), new THREE.MeshBasicMaterial({ color: side < 0 ? 0xff2a2a : 0x2aff5a }));
    navLight.position.set(side * 5.47, -0.05, 1.0);
    wing.add(navLight);
    wing.position.set(0, -0.35, -2.2);
    wing.rotation.z = side * 0.05;
    body.add(wing);
  }

  // Tail: stabiliser with elevator, fin with tail number and rudder.
  const stab = new THREE.Mesh(new THREE.BoxGeometry(3.9, 0.12, 0.85), mat(CREAM));
  stab.position.set(0, 0.05, 3.55);
  body.add(stab);
  const elevator = new THREE.Group();
  elevator.position.set(0, 0.05, 3.98);
  const elev = new THREE.Mesh(new THREE.BoxGeometry(3.7, 0.08, 0.4), mat(RED));
  elev.position.z = 0.2;
  elevator.add(elev);
  body.add(elevator);
  const finShape = new THREE.Shape();
  finShape.moveTo(0, 0); finShape.lineTo(1.5, 0); finShape.lineTo(1.25, 1.7); finShape.lineTo(0.55, 1.7); finShape.closePath();
  const finGeo = new THREE.ExtrudeGeometry(finShape, { depth: 0.12, bevelEnabled: false });
  finGeo.translate(0, 0, -0.06);
  finGeo.rotateY(Math.PI / 2);
  const finMaterials = [mat(CREAM), mat(CREAM)];
  const fin = new THREE.Mesh(finGeo, finMaterials);
  fin.position.set(0, 0.2, 3.95);
  body.add(fin);
  const plate = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.55), new THREE.MeshBasicMaterial({ map: tailNumberTexture(), side: THREE.DoubleSide }));
  plate.rotation.y = Math.PI / 2;
  plate.position.set(0.075, 0.75, 3.2);
  body.add(plate);
  const rudder = new THREE.Group();
  rudder.position.set(0, 0.25, 3.95);
  const rud = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.6, 0.42), mat(NAVY));
  rud.position.set(0, 0.8, 0.21);
  rudder.add(rud);
  body.add(rudder);
  const strobe = new THREE.Mesh(new THREE.SphereGeometry(0.1, 6, 4), new THREE.MeshBasicMaterial({ color: 0xffffff }));
  strobe.position.set(0, 2.0, 4.2);
  body.add(strobe);

  // Landing gear: two mains under the wing roots and a tail wheel.
  const gear = new THREE.Group();
  const strutGeo = new THREE.CylinderGeometry(0.07, 0.07, 1.3, 6);
  const wheelGeo = new THREE.CylinderGeometry(0.34, 0.34, 0.2, 12);
  wheelGeo.rotateZ(Math.PI / 2);
  for (const side of [-1, 1]) {
    const strut = new THREE.Mesh(strutGeo, mat(METAL));
    strut.position.set(side * 1.25, -0.95, -2.0);
    strut.rotation.z = side * 0.35;
    const wheel = new THREE.Mesh(wheelGeo, mat(0x1d1d1d));
    wheel.position.set(side * 1.48, -1.55, -2.0);
    const fairing = new THREE.Mesh(new THREE.SphereGeometry(0.4, 8, 6), mat(RED));
    fairing.scale.set(0.6, 0.75, 1.5);
    fairing.position.set(side * 1.48, -1.5, -2.0);
    gear.add(strut, wheel, fairing);
  }
  const tailWheel = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.1, 10).rotateZ(Math.PI / 2), mat(0x1d1d1d));
  tailWheel.position.set(0, -0.35, 3.9);
  gear.add(tailWheel);
  body.add(gear);

  let propAngle = 0;
  let gearT = 1;
  function update(dt, state) {
    const rpm = state.engineOn ? 0.25 + state.throttle * 0.75 : 0;
    propAngle += rpm * 60 * dt;
    prop.rotation.z = propAngle;
    disc.material.opacity = rpm > 0.3 ? 0.18 : 0;
    for (const { hinge, side } of ailerons) hinge.rotation.x = -side * state.controls.roll * 0.35;
    elevator.rotation.x = state.controls.pitch * 0.35;
    rudder.rotation.y = -state.controls.yaw * 0.4;
    const target = state.gearDown ? 1 : 0;
    gearT += Math.sign(target - gearT) * Math.min(Math.abs(target - gearT), dt * 0.8);
    gear.visible = gearT > 0.02;
    gear.scale.y = gearT;
    gear.position.y = (1 - gearT) * 0.6;
    strobe.visible = Math.floor(state.time * 1.2 % 1 * 10) === 0;
  }

  // A soft shadow on the ground beneath the aircraft, which shrinks and fades as it climbs, so the
  // height over the runway reads at a glance on approach.
  const shadowCanvas = document.createElement('canvas');
  shadowCanvas.width = shadowCanvas.height = 128;
  const sg = shadowCanvas.getContext('2d');
  sg.translate(64, 64);
  sg.fillStyle = 'rgba(0,0,0,0.55)';
  sg.filter = 'blur(3px)';
  sg.fillRect(-56, -6, 112, 12);              // wings
  sg.fillRect(-7, -40, 14, 84);               // fuselage
  sg.fillRect(-20, 30, 40, 7);                // tailplane
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(12, 12),
    new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(shadowCanvas), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.renderOrder = 1;
  root.userData.shadow = shadow;

  function placeShadow(state) {
    if (!shadow.parent && root.parent) root.parent.add(shadow);
    const ground = Math.max(surfaceHeight(state.position.x, state.position.z), 0.6);
    const height = state.position.y - ground;
    shadow.visible = root.visible && height < 160 && !state.crashed;
    shadow.position.set(state.position.x, ground + 0.35, state.position.z);
    shadow.rotation.z = -Math.atan2(state.forward.x, -state.forward.z);
    shadow.material.opacity = Math.max(0, 1 - height / 160);
  }

  return { root, body, update, placeShadow };
}
