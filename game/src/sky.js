// The sky over the island: a gradient dome with a soft sun, matching fog, sun and sky lights, and
// drifting cumulus built from procedural puff sprites so terrain and sky share one painted style.
import * as THREE from 'three';
import { SKY, WORLD } from './config.js';
import { makeRandom } from './noise.js';
import { groundHeight } from './heightfield.js';

function puffTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const g = canvas.getContext('2d');
  const grad = g.createRadialGradient(64, 64, 4, 64, 64, 62);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.45, 'rgba(250,252,255,0.85)');
  grad.addColorStop(1, 'rgba(235,242,250,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function buildSky(scene) {
  const sunDir = new THREE.Vector3(...SKY.sunDir).normalize();
  scene.background = new THREE.Color(SKY.horizon);
  scene.fog = new THREE.Fog(SKY.horizon, SKY.fogNear, SKY.fogFar);

  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(20000, 32, 16),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        zenith: { value: new THREE.Color(SKY.zenith) },
        horizon: { value: new THREE.Color(SKY.horizon) },
        sunDir: { value: sunDir },
      },
      vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); vec4 p = modelViewMatrix*vec4(position,1.0); gl_Position = projectionMatrix*p; }',
      fragmentShader: `uniform vec3 zenith; uniform vec3 horizon; uniform vec3 sunDir; varying vec3 vDir;
        void main(){
          float h = clamp(vDir.y, 0.0, 1.0);
          vec3 col = mix(horizon, zenith, pow(h, 0.55));
          float s = max(dot(normalize(vDir), sunDir), 0.0);
          col += vec3(1.0,0.92,0.75) * (pow(s, 900.0) * 1.6 + pow(s, 12.0) * 0.18);
          if (vDir.y < 0.0) col = horizon;
          gl_FragColor = vec4(col, 1.0);
        }`,
    }),
  );
  dome.renderOrder = -1;
  dome.frustumCulled = false;
  scene.add(dome);

  scene.add(new THREE.HemisphereLight(0xd8e8ff, 0x7d8a5a, 1.45));
  const sun = new THREE.DirectionalLight(0xfff1d6, 1.75);
  sun.position.copy(sunDir).multiplyScalar(5000);
  scene.add(sun);

  const clouds = new THREE.Group();
  const tex = puffTexture();
  const random = makeRandom(WORLD.seed + 3);
  const mats = [0.92, 0.85, 0.78].map((o) => new THREE.SpriteMaterial({ map: tex, transparent: true, opacity: o, depthWrite: false, fog: true }));
  for (let c = 0; c < 70; c += 1) {
    const cx = (random() - 0.5) * WORLD.size * 1.3;
    const cz = (random() - 0.5) * WORLD.size * 1.3;
    const base = Math.max(1150, groundHeight(cx, cz) + 380) + random() * 300;
    const puffs = 5 + Math.floor(random() * 7);
    for (let p = 0; p < puffs; p += 1) {
      const sprite = new THREE.Sprite(mats[p % 3]);
      const size = 180 + random() * 260;
      sprite.scale.set(size, size * 0.62, 1);
      sprite.position.set(cx + (random() - 0.5) * 420, base + random() * 90 + (p < 2 ? 60 : 0), cz + (random() - 0.5) * 300);
      clouds.add(sprite);
    }
  }
  scene.add(clouds);
  return { clouds, sunDir };
}
