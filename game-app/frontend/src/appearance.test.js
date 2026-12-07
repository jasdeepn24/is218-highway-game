import { expect, it } from 'vitest';
import { createCarFactory } from './car.js';
import { paints } from './appearance.js';

it('repaints only the coupe and shares traffic meshes across spawns', () => {
  const vehicle = createCarFactory(null);
  const player = vehicle();
  const firstTruck = vehicle(1);
  const nextTruck = vehicle(31);
  expect(player.userData.paint.color.getHex()).toBe(paints.orange);
  const trafficColors = firstTruck.children.map(mesh => mesh.material.color.getHex());
  for (const color of Object.values(paints)) {
    player.userData.paint.color.setHex(color);
    expect(firstTruck.children.map(mesh => mesh.material.color.getHex())).toEqual(trafficColors);
  }
  firstTruck.children.forEach((mesh, i) => {
    expect(nextTruck.children[i].geometry).toBe(mesh.geometry);
    expect(nextTruck.children[i].material).toBe(mesh.material);
  });
});
