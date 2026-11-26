// Particle effects that tell the player what happened: a fireball and debris when the plane hits,
// dark smoke trailing from a damaged engine, white wingtip vortices in hard turns and dust puffs
// from the tyres at touchdown.
import * as THREE from 'three';

function softDot() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(32, 32, 2, 32, 32, 30);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad; g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function createEffects(scene) {
  const texture = softDot();
  const particles = [];
  const pool = [];

  function spawn(pos, vel, color, size, life, grow = 1.5, additive = false) {
    let sprite = pool.pop();
    if (!sprite) sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false }));
    sprite.material.color.set(color);
    sprite.material.blending = additive ? THREE.AdditiveBlending : THREE.NormalBlending;
    sprite.material.opacity = 1;
    sprite.position.copy(pos);
    sprite.scale.setScalar(size);
    scene.add(sprite);
    particles.push({ sprite, vel: vel.clone(), life, age: 0, size, grow });
  }

  function explosion(pos) {
    for (let i = 0; i < 70; i += 1) {
      const dir = new THREE.Vector3(Math.random() - 0.5, Math.random() * 0.9, Math.random() - 0.5).normalize();
      spawn(pos, dir.multiplyScalar(10 + Math.random() * 30), i < 35 ? 0xffa53a : 0xff5a1f, 6 + Math.random() * 8, 1.2 + Math.random(), 3, true);
    }
    for (let i = 0; i < 50; i += 1) {
      const dir = new THREE.Vector3(Math.random() - 0.5, 0.6 + Math.random(), Math.random() - 0.5);
      spawn(pos, dir.multiplyScalar(4 + Math.random() * 8), 0x2b2b2b, 10 + Math.random() * 10, 4 + Math.random() * 3, 4);
    }
  }

  function smoke(pos, intensity) {
    if (Math.random() > intensity) return;
    spawn(pos, new THREE.Vector3((Math.random() - 0.5) * 2, 2, (Math.random() - 0.5) * 2), 0x3a3a3a, 2.5, 2.5, 4);
  }

  function vortex(pos) {
    spawn(pos, new THREE.Vector3(), 0xffffff, 0.9, 0.6, 1.2);
  }

  function dust(pos) {
    for (let i = 0; i < 14; i += 1) {
      spawn(pos, new THREE.Vector3((Math.random() - 0.5) * 6, 1 + Math.random() * 2, (Math.random() - 0.5) * 6), 0xcbbd9a, 2, 1.4, 3);
    }
  }

  function update(dt) {
    for (let i = particles.length - 1; i >= 0; i -= 1) {
      const p = particles[i];
      p.age += dt;
      const t = p.age / p.life;
      if (t >= 1) {
        scene.remove(p.sprite);
        pool.push(p.sprite);
        particles.splice(i, 1);
        continue;
      }
      p.sprite.position.addScaledVector(p.vel, dt);
      p.vel.multiplyScalar(1 - 0.9 * dt);
      p.sprite.scale.setScalar(p.size * (1 + t * p.grow));
      p.sprite.material.opacity = 1 - t;
    }
  }

  function clear() {
    for (const p of particles) { scene.remove(p.sprite); pool.push(p.sprite); }
    particles.length = 0;
  }

  return { explosion, smoke, vortex, dust, update, clear, emit: spawn };
}
