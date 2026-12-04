import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Each section describes an eight-sided cross section: depth, half-width, bottom, top.
function bodyShell(sections) {
  const vertices = [];
  const indices = [];
  for (const [z, width, bottom, top] of sections) {
    const bevel = (top - bottom) * 0.25;
    for (const [x, y] of [
      [-width * 0.82, bottom], [width * 0.82, bottom], [width, bottom + bevel],
      [width, top - bevel], [width * 0.83, top], [-width * 0.83, top],
      [-width, top - bevel], [-width, bottom + bevel],
    ]) vertices.push(x, y, z);
  }
  for (let row = 0; row < sections.length - 1; row++) {
    for (let i = 0; i < 8; i++) {
      const a = row * 8 + i;
      const b = row * 8 + (i + 1) % 8;
      indices.push(a, b, b + 8, a, b + 8, a + 8);
    }
  }
  const rear = (sections.length - 1) * 8;
  for (let i = 1; i < 7; i++) indices.push(0, i + 1, i, rear, rear + i, rear + i + 1);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function box(w, h, d, x, y, z) {
  return new THREE.BoxGeometry(w, h, d).translate(x, y, z);
}

function wheels(radius, width, offset) {
  const parts = [];
  for (const side of [-1, 1]) {
    for (const z of [-1.03, 1.03]) {
      parts.push(new THREE.CylinderGeometry(radius, radius, width, 16)
        .rotateZ(Math.PI / 2).translate(side * offset, 0.31, z));
    }
  }
  return mergeParts(parts);
}

function mergeParts(parts) {
  const geometry = mergeGeometries(parts);
  for (const part of parts) part.dispose();
  return geometry;
}

export function createCarFactory(shadowTexture) {
  const rubber = new THREE.MeshStandardMaterial({ color: 0x16191b, roughness: 0.96 });
  const alloy = new THREE.MeshStandardMaterial({ color: 0xabb4b9, roughness: 0.39 });
  const glass = new THREE.MeshPhongMaterial({ color: 0x384c58, specular: 0x8daec2, shininess: 55 });
  const trim = new THREE.MeshStandardMaterial({ color: 0x222a30, roughness: 0.7 });
  const tail = new THREE.MeshStandardMaterial({ color: 0xbd2229, emissive: 0xe01e24, emissiveIntensity: 0.46 });
  const light = new THREE.MeshStandardMaterial({ color: 0xd6e0e2, emissive: 0x9aabbb, emissiveIntensity: 0.23 });
  const shadow = new THREE.MeshBasicMaterial({
    map: shadowTexture, transparent: true, opacity: 0.83, depthWrite: false, polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  const shadowPlane = new THREE.PlaneGeometry(2.65, 4.5).rotateX(-Math.PI / 2).translate(0, 0.028, 0);
  const tireGeometry = wheels(0.31, 0.22, 0.74);
  const rimGeometry = wheels(0.185, 0.045, 0.851);
  const trimGeometry = mergeParts([
    box(1.33, 0.13, 0.095, 0, 0.35, 1.61),
    box(1.08, 0.13, 0.078, 0, 0.36, -1.64),
    box(0.26, 0.14, 0.036, 0, 0.57, 1.654),
    box(0.2, 0.09, 0.21, -0.82, 0.98, -0.41),
    box(0.2, 0.09, 0.21, 0.82, 0.98, -0.41),
  ]);
  const tailGeometry = mergeParts([-1, 1].map(side =>
    box(0.37, 0.09, 0.035, side * 0.48, 0.68, 1.65)));
  const lightGeometry = mergeParts([
    box(0.21, 0.085, 0.03, 0, 0.57, 1.677),
    ...[-1, 1].map(side => box(0.34, 0.085, 0.035, side * 0.48, 0.66, -1.66)),
  ]);
  const body = bodyShell([
    [-1.65, 0.71, 0.30, 0.67], [-1.41, 0.84, 0.26, 0.78], [-0.66, 0.85, 0.28, 0.87],
    [0.64, 0.87, 0.28, 0.88], [1.38, 0.86, 0.26, 0.85], [1.64, 0.77, 0.3, 0.77],
  ]);
  const cabins = [
    bodyShell([[-0.77, 0.67, 0.79, 0.85], [-0.28, 0.59, 0.82, 1.30],
      [0.41, 0.61, 0.83, 1.29], [1.22, 0.67, 0.81, 0.86]]),
    bodyShell([[-0.77, 0.69, 0.8, 0.85], [-0.31, 0.64, 0.83, 1.43],
      [0.74, 0.66, 0.84, 1.4], [1.28, 0.71, 0.81, 0.90]]),
  ];
  const roofs = [
    bodyShell([[-0.37, 0.51, 1.24, 1.26], [-0.25, 0.55, 1.28, 1.32],
      [0.38, 0.56, 1.27, 1.31], [0.52, 0.54, 1.2, 1.24]]),
    bodyShell([[-0.38, 0.56, 1.37, 1.40], [-0.27, 0.61, 1.40, 1.45],
      [0.70, 0.62, 1.38, 1.43], [0.84, 0.59, 1.32, 1.36]]),
  ];
  const spoiler = mergeParts([
    box(1.55, 0.09, 0.27, 0, 0.99, 1.39),
    ...[-1, 1].map(side => box(0.09, 0.16, 0.14, side * 0.48, 0.9, 1.39)),
  ]);
  const truckCab = bodyShell([[-1.44, 0.7, 0.76, 1.0], [-1.12, 0.68, 0.8, 1.57],
    [-0.53, 0.7, 0.8, 1.57], [-0.49, 0.7, 0.8, 1.48]]);
  const cargoBox = bodyShell([[-0.45, 0.78, 0.78, 1.85], [1.52, 0.78, 0.78, 1.85]]);
  const truckDetails = mergeParts([
    box(1.4, 0.09, 0.65, 0, 1.59, -0.83),
    box(1.35, 0.12, 0.04, 0, 1.04, 1.53),
    box(0.035, 0.84, 0.04, 0, 1.33, 1.53),
  ]);
  const cargoFinish = new THREE.MeshStandardMaterial({ color: 0xdae8da, flatShading: true });
  const paint = [0xe88c36, 0x507d9a, 0xaa544a, 0x63867a, 0x776e85, 0xd0b779].map(color =>
    new THREE.MeshPhongMaterial({ color, specular: 0x56575c, shininess: 42 }));

  return (trafficId = null) => {
    const style = trafficId === null ? 0 : trafficId % 2;
    const finish = trafficId === null ? paint[0] : paint[1 + trafficId % (paint.length - 1)];
    const isTruck = trafficId !== null && trafficId % 3 === 1;
    const upperBody = isTruck
      ? [[truckCab, glass], [cargoBox, cargoFinish], [truckDetails, finish]]
      : [[roofs[style], finish], [cabins[style], glass]];
    if (trafficId === null) upperBody.push([spoiler, finish]);
    const group = new THREE.Group();
    for (const [geometry, material] of [
      [shadowPlane, shadow], [body, finish], ...upperBody,
      [tireGeometry, rubber], [rimGeometry, alloy], [trimGeometry, trim],
      [tailGeometry, tail], [lightGeometry, light],
    ]) group.add(new THREE.Mesh(geometry, material));
    return group;
  };
}
