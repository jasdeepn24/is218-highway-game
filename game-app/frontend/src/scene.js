import * as THREE from 'three';
import { createCarFactory } from './car.js';

function randomSource(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function canvasTexture(size, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  draw(canvas.getContext('2d'), size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function carShadow() {
  return canvasTexture(64, (context, size) => {
    const middle = size / 2;
    const gradient = context.createRadialGradient(middle, middle, 7, middle, middle, middle);
    gradient.addColorStop(0, '#0e1015');
    gradient.addColorStop(0.5, '#0e1015b3');
    gradient.addColorStop(1, '#0e101500');
    context.fillStyle = gradient;
    context.fillRect(0, 0, size, size);
  });
}

function matte(color, options) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.96, ...options });
}

function addMesh(scene, geometry, material, x, y, z) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(x, y, z);
  scene.add(mesh);
}

function addInstances(scene, geometry, material, placements) {
  const mesh = new THREE.InstancedMesh(geometry, material, placements.length);
  const transform = new THREE.Object3D();
  placements.forEach(({ x, y, z, width = 1, height = 1, color, rotation = 0 }, index) => {
    transform.position.set(x, y, z);
    transform.scale.set(width, height, width);
    transform.rotation.y = rotation;
    transform.updateMatrix();
    mesh.setMatrixAt(index, transform.matrix);
    if (color !== undefined) mesh.setColorAt(index, new THREE.Color(color));
  });
  scene.add(mesh);
}

// One repeating eight-meter tile. Mipmaps filter distant paint together with the asphalt.
function roadTexture(anisotropy) {
  const texture = canvasTexture(512, (ctx, size) => {
    const random = randomSource(218);
    const pixels = ctx.createImageData(size, size);
    for (let i = 0; i < pixels.data.length; i += 4) {
      const grain = Math.round(58 + random() * 10);
      pixels.data[i] = grain;
      pixels.data[i + 1] = grain + 2;
      pixels.data[i + 2] = grain + 5;
      pixels.data[i + 3] = 255;
    }
    ctx.putImageData(pixels, 0, 0);
    function stripe(x, width, length, color) {
      ctx.fillStyle = color;
      ctx.fillRect(((x - width / 2) / 13.6 + 0.5) * size,
        (1 - length / 8) * size / 2, width / 13.6 * size, length / 8 * size);
    }
    stripe(-5.25, 0.15, 8, '#c9ac66');
    stripe(5.25, 0.15, 8, '#dcdad0');
    for (const x of [-1.75, 1.75]) stripe(x, 0.15, 3.75, '#deddd2');
  });
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.y = 240 / 8;
  texture.anisotropy = Math.min(8, anisotropy);
  return texture;
}

function addRoad(scene, asphalt) {
  const ground = new THREE.PlaneGeometry(420, 320).rotateX(-Math.PI / 2);
  addMesh(scene, ground, matte(0x729364), 0, -0.085, -120);
  addMesh(scene, new THREE.PlaneGeometry(13.6, 240).rotateX(-Math.PI / 2),
    matte(0xffffff, { map: asphalt }), 0, 0, -100);

  const shoulder = matte(0x89958a);
  const steel = matte(0x8c9396);
  for (const side of [-1, 1]) {
    addMesh(scene, new THREE.BoxGeometry(0.54, 0.028, 240), shoulder, side * 6.8, -0.008, -100);
    addMesh(scene, new THREE.BoxGeometry(0.17, 0.17, 240), steel, side * 7.04, 0.52, -100);
  }

  const track = new THREE.Group();
  const posts = [];
  for (let z = 14; z > -220; z -= 8) {
    for (const side of [-1, 1]) {
      posts.push({ x: side * 7.06, y: 0.205, z });
    }
  }
  addInstances(track, new THREE.BoxGeometry(0.12, 0.58, 0.13), steel, posts);
  scene.add(track);
  return track;
}

const SCENERY_PERIOD = 56;

function addScenery(scene) {
  const random = randomSource(46);
  const trunks = [];
  const crowns = [];
  const greens = [0x416e54, 0x355f4a, 0x587954, 0x637e56];
  for (const side of [-1, 1]) {
    for (let i = 0; i < 17; i++) {
      const x = side * (9.8 + random() * 23);
      const depth = (i + random()) * SCENERY_PERIOD / 17;
      const height = 3.4 + random() * 5;
      const width = 0.82 + random() * 0.82;
      const color = greens[Math.floor(random() * greens.length)];
      const rotation = random() * Math.PI;
      for (let start = 20; start > -224; start -= SCENERY_PERIOD) {
        const z = start - depth;
        trunks.push({ x, y: height * 0.33, z, height });
        crowns.push({ x, y: height * 0.43, z, width, height, color, rotation });
        crowns.push({ x, y: height * 0.61, z, width: width * 0.78, height: height * 0.87, color, rotation });
        crowns.push({ x, y: height * 0.80, z, width: width * 0.56, height: height * 0.71, color, rotation });
      }
    }
  }
  const scenery = new THREE.Group();
  addInstances(scenery, new THREE.CylinderGeometry(0.08, 0.14, 0.67, 5), matte(0x7a5339), trunks);
  addInstances(scenery, new THREE.ConeGeometry(1.15, 0.56, 5), matte(0xffffff, { flatShading: true }), crowns);
  scene.add(scenery);
  return scenery;
}

// Two overlapping ridgelines keep a stable horizon while the nearby trees scroll.
function addMountains(scene) {
  const random = randomSource(218);
  const peaks = [];
  for (const z of [-185, -141]) {
    for (let x = -250; x <= 250; x += 23) {
      const valley = Math.min(1, Math.abs(x) / 65);
      peaks.push({
        x: x + random() * 13, y: -1, z: z - random() * 9,
        width: 27 + random() * 19, height: 9 + valley * (17 + random() * 25),
        rotation: random() * Math.PI, color: z < -150 ? 0x6793b3 : 0x647f76,
      });
    }
  }
  const peak = new THREE.ConeGeometry(1, 1, 5).translate(0, 0.5, 0);
  addInstances(scene, peak, matte(0xffffff, { flatShading: true }), peaks);
}

export function createScene(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0xc4d9df, 68, 250);
  const camera = new THREE.PerspectiveCamera(58, 1, 0.1, 280);

  scene.add(new THREE.HemisphereLight(0xe9f6ff, 0xb7ad9b, 1.5));
  const sun = new THREE.DirectionalLight(0xfff0dc, 1.85);
  sun.position.set(-18, 21, 9);
  scene.add(sun);

  addMountains(scene);
  const asphalt = roadTexture(renderer.capabilities.getMaxAnisotropy());
  const track = addRoad(scene, asphalt);
  const scenery = addScenery(scene);
  const car = createCarFactory(carShadow());
  const player = car();
  scene.add(player);
  const traffic = new Map();

  function resize() {
    renderer.setSize(window.innerWidth, window.innerHeight);
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.fov = 58 + 20 * Math.max(0, 1 - camera.aspect);
    camera.updateProjectionMatrix();
  }
  window.addEventListener('resize', resize);
  resize();

  let followX = 0;
  let previousGame;
  const active = new Set();
  return (game, elapsed, previous, blend, impact) => {
    const x = THREE.MathUtils.lerp(previous.x, game.x, blend);
    const distance = THREE.MathUtils.lerp(previous.distance, game.distance, blend);
    const steer = THREE.MathUtils.lerp(previous.steer, game.steer, blend);
    const recoil = impact * Math.sin((1 - impact) * Math.PI * 2);
    player.position.x = x;
    player.rotation.y = -steer * 0.09;
    player.rotation.x = recoil * 0.12;
    player.rotation.z = recoil * 0.055;
    if (game !== previousGame) followX = game.x;
    previousGame = game;
    followX += (x - followX) * (1 - Math.exp(-9 * elapsed));
    // Pull back on narrow screens so adjacent lanes still enter the view ahead.
    const setback = 7.35 + Math.max(0, 1 - camera.aspect) * 6;
    camera.position.set(followX, 2.55 + recoil * 0.08, setback + recoil * 0.24);
    camera.lookAt(followX, 0.65, -14);
    asphalt.offset.y = (distance % 8) / 8;
    track.position.z = distance % 8;
    scenery.position.z = distance % SCENERY_PERIOD;

    active.clear();
    for (const obstacle of game.obstacles) active.add(obstacle.id);
    for (const [id, mesh] of traffic) {
      if (!active.has(id)) {
        scene.remove(mesh);
        traffic.delete(id);
      }
    }
    for (const obstacle of game.obstacles) {
      if (!traffic.has(obstacle.id)) {
        const vehicle = car(obstacle.id);
        traffic.set(obstacle.id, vehicle);
        scene.add(vehicle);
      }
      const z = THREE.MathUtils.lerp(previous.trafficZ.get(obstacle.id) ?? obstacle.z, obstacle.z, blend);
      traffic.get(obstacle.id).position.set(obstacle.x, 0, z);
    }
    renderer.render(scene, camera);
  };
}
