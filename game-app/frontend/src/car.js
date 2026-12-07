import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Each section describes an eight-sided cross section: depth, half-width, bottom, top.
function bodyShell(sections, shoulder = 0.83) {
  const vertices = [];
  const indices = [];
  for (const [z, width, bottom, top] of sections) {
    const bevel = (top - bottom) * 0.25;
    for (const [x, y] of [
      [-width * 0.82, bottom], [width * 0.82, bottom], [width, bottom + bevel],
      [width, top - bevel], [width * shoulder, top], [-width * shoulder, top],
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
  // Separate end caps keep the nose and tail crisp under directional light.
  const cap = vertices.length / 3;
  vertices.push(...vertices.slice(0, 24), ...vertices.slice(rear * 3, rear * 3 + 24));
  for (let i = 1; i < 7; i++) indices.push(cap, cap + i + 1, cap + i,
    cap + 8, cap + 8 + i, cap + 8 + i + 1);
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
  for (const part of parts) part.deleteAttribute('uv'); // Solid finishes use no UV maps.
  const geometry = mergeGeometries(parts);
  for (const part of parts) part.dispose();
  return geometry;
}

export function createCarFactory(shadowTexture) {
  const rubber = new THREE.MeshStandardMaterial({ color: 0x16191b, roughness: 0.96 });
  const alloy = new THREE.MeshStandardMaterial({ color: 0xabb4b9, roughness: 0.39 });
  const glass = new THREE.MeshPhongMaterial({ color: 0xffffff, vertexColors: true, specular: 0x9dbdcf, shininess: 72 });
  const trim = new THREE.MeshStandardMaterial({ color: 0x222a30, roughness: 0.7 });
  const tail = new THREE.MeshStandardMaterial({ color: 0xbd2229, emissive: 0xe01e24, emissiveIntensity: 0.46 });
  const light = new THREE.MeshStandardMaterial({ color: 0xd6e0e2, emissive: 0x9aabbb, emissiveIntensity: 0.23 });
  const shadow = new THREE.MeshBasicMaterial({
    map: shadowTexture, transparent: true, opacity: 0.83, depthWrite: false, polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  const shadowPlane = new THREE.PlaneGeometry(2.65, 4.5).rotateX(-Math.PI / 2).translate(0, 0.028, 0);
  const tireGeometry = wheels(0.31, 0.22, 0.74);
  // The dark wheel face shows through the open spaces between the spokes.
  const spokes = [];
  for (const side of [-1, 1]) {
    for (const z of [-1.03, 1.03]) {
      const face = side * 0.858;
      spokes.push(new THREE.RingGeometry(0.174, 0.209, 16)
        .rotateY(side * Math.PI / 2).translate(face, 0.31, z));
      for (let i = 0; i < 5; i++) {
        const angle = i * Math.PI * 2 / 5;
        spokes.push(new THREE.BoxGeometry(0.024, 0.19, 0.042).rotateX(angle)
          .translate(face, 0.31 + Math.cos(angle) * 0.094, z + Math.sin(angle) * 0.094));
      }
    }
  }
  const rimGeometry = mergeParts(spokes);
  const trimGeometry = mergeParts([
    bodyShell([[1.49, 0.79, 0.28, 0.44], [1.65, 0.72, 0.32, 0.45]]),
    bodyShell([[-1.67, 0.67, 0.31, 0.44], [-1.47, 0.80, 0.27, 0.46]]),
    box(1.31, 0.14, 0.042, 0, 0.67, 1.647),
    ...[-1, 1].map(side => box(0.17, 0.09, 0.20, side * 0.80, 0.96, -0.40)),
  ]);
  function lamp(side, z, width, height) {
    return new THREE.BoxGeometry(width, height, 0.046)
      .rotateZ(side * 0.065).translate(side * 0.47, 0.69, z);
  }
  const tailGeometry = mergeParts([-1, 1].map(side => lamp(side, 1.669, 0.35, 0.062)));
  const lightGeometry = mergeParts([
    box(0.27, 0.103, 0.032, 0, 0.535, 1.655),
    ...[-1, 1].map(side => lamp(side, -1.654, 0.34, 0.07)),
  ]);
  function lowerBody() {
    return bodyShell([
      [-1.65, 0.68, 0.34, 0.73], [-1.53, 0.78, 0.30, 0.76],
      [-1.12, 0.86, 0.29, 0.83], [-0.70, 0.84, 0.28, 0.87],
      [0, 0.82, 0.27, 0.83], [0.90, 0.87, 0.28, 0.9],
      [1.39, 0.84, 0.29, 0.86], [1.64, 0.75, 0.33, 0.76],
    ]);
  }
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
    bodyShell([[1.22, 0.65, 0.95, 0.975], [1.40, 0.79, 0.97, 1.01],
      [1.51, 0.76, 0.99, 1.025]]),
    ...[-1, 1].map(side => box(0.09, 0.16, 0.14, side * 0.48, 0.9, 1.39)),
  ]);
  const truckCab = bodyShell([[-1.44, 0.7, 0.76, 1.0], [-1.12, 0.68, 0.8, 1.57],
    [-0.53, 0.7, 0.8, 1.57], [-0.49, 0.7, 0.8, 1.48]]);
  // Tint rises from the dark window seals toward the sky on the upper glass.
  const sill = new THREE.Color(0x26383f);
  const reflection = new THREE.Color(0x7797a6);
  for (const glazing of [...cabins, truckCab]) {
    glazing.computeBoundingBox();
    const { min, max } = glazing.boundingBox;
    const position = glazing.attributes.position;
    const colors = [];
    const tint = new THREE.Color();
    for (let i = 0; i < position.count; i++) {
      const height = (position.getY(i) - min.y) / (max.y - min.y);
      tint.lerpColors(sill, reflection, height * height);
      colors.push(tint.r, tint.g, tint.b);
    }
    glazing.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  }
  const cargoBox = bodyShell([[-0.45, 0.78, 0.78, 1.85], [1.52, 0.78, 0.78, 1.85]], 0.98);
  const truckDetails = mergeParts([
    box(1.4, 0.09, 0.65, 0, 1.59, -0.83),
    box(1.35, 0.12, 0.04, 0, 1.04, 1.53),
    box(0.028, 0.98, 0.025, 0, 1.33, 1.53),
    ...[-1, 1].flatMap(side => [
      box(0.025, 0.84, 0.035, side * 0.35, 1.31, 1.54),
      box(0.025, 0.07, 1.92, side * 0.78, 0.91, 0.53),
    ]),
  ]);
  const cargoFinish = new THREE.MeshStandardMaterial({ color: 0xbec9c9, roughness: 0.67 });
  const frames = [0, 1].map(style => [-1, 1].map(side =>
    new THREE.BoxGeometry(0.042, style ? 0.55 : 0.41, 0.064)
      .rotateZ(side * 0.13).translate(side * (style ? 0.635 : 0.59), style ? 1.13 : 1.08, 0.13)));
  const paintedShells = [
    mergeParts([lowerBody(), roofs[0].clone(), spoiler, ...frames[0].map(g => g.clone())]),
    ...roofs.map((roof, i) => mergeParts([lowerBody(), roof, ...frames[i]])),
    mergeParts([lowerBody(), truckDetails]),
  ];
  const playerPaint = new THREE.MeshPhongMaterial({ color: 0xe88c36, specular: 0x84776c, shininess: 72 });
  const paint = [0x507d9a, 0xaa544a, 0x63867a, 0x776e85, 0xd0b779].map(color =>
    new THREE.MeshPhongMaterial({ color, specular: 0x56575c, shininess: 42 }));

  return (trafficId = null) => {
    const style = trafficId === null ? 0 : trafficId % 2;
    const finish = trafficId === null ? playerPaint : paint[trafficId % paint.length];
    const isTruck = trafficId !== null && trafficId % 3 === 1;
    const upperBody = isTruck
      ? [[truckCab, glass], [cargoBox, cargoFinish]]
      : [[cabins[style], glass]];
    const shell = paintedShells[trafficId === null ? 0 : isTruck ? 3 : 1 + style];
    const group = new THREE.Group();
    for (const [geometry, material] of [
      [shadowPlane, shadow], [shell, finish], ...upperBody,
      [tireGeometry, rubber], [rimGeometry, alloy], [trimGeometry, trim],
      [tailGeometry, tail], [lightGeometry, light],
    ]) group.add(new THREE.Mesh(geometry, material));
    if (trafficId === null) group.userData.paint = playerPaint;
    return group;
  };
}
