/**
 * Writes a model of the design pages as a binary STL file, the format CAD tools and slicers open.
 * The meshes are the ones the 3D viewer draws, in millimetres. Pure, so tests can reach it.
 */
import type { Mesh } from './mesh.ts';

const HEADER_BYTES = 80;
const TRIANGLE_BYTES = 50;

export function buildStl(mesh: Mesh, name: string): ArrayBuffer {
  const triangles = mesh.positions.length / 9;
  const file = new ArrayBuffer(HEADER_BYTES + 4 + triangles * TRIANGLE_BYTES);
  const view = new DataView(file);
  // The header must not start with "solid", which marks a text STL.
  for (const [index, letter] of [...`FALCON viewing model, millimetres: ${name}`].slice(0, HEADER_BYTES).entries()) view.setUint8(index, letter.charCodeAt(0) & 0x7f);
  view.setUint32(HEADER_BYTES, triangles, true);
  for (let triangle = 0; triangle < triangles; triangle += 1) {
    const at = HEADER_BYTES + 4 + triangle * TRIANGLE_BYTES;
    const corner = (index: number, axis: number) => mesh.positions[triangle * 9 + index * 3 + axis];
    const [u, v] = [1, 2].map((index) => [0, 1, 2].map((axis) => corner(index, axis) - corner(0, axis)));
    const normal = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const size = Math.hypot(...normal) || 1;
    normal.forEach((value, axis) => view.setFloat32(at + axis * 4, value / size, true));
    for (let index = 0; index < 3; index += 1) for (let axis = 0; axis < 3; axis += 1) view.setFloat32(at + 12 + index * 12 + axis * 4, corner(index, axis), true);
  }
  return file;
}

/** Saves a model as an STL file on the computer of the user. */
export function downloadStl(mesh: Mesh, name: string) {
  const url = URL.createObjectURL(new Blob([buildStl(mesh, name)], { type: 'model/stl' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `${name}.stl`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
