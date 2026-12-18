/**
 * Small mesh builders for the design reference models. A mesh is a flat list of triangles with
 * one normal per corner, in millimetres. Pure: no React and no WebGL. Reached by tests.
 */
export type Vec3 = readonly [x: number, y: number, z: number];

export interface Mesh {
  positions: number[];
  normals: number[];
}

const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const unit = (a: Vec3): Vec3 => {
  const size = Math.hypot(...a) || 1;
  return [a[0] / size, a[1] / size, a[2] / size];
};

export const emptyMesh = (): Mesh => ({ positions: [], normals: [] });

function corner(mesh: Mesh, point: Vec3, normal: Vec3) {
  mesh.positions.push(...point);
  mesh.normals.push(...normal);
}

/** A flat four sided face. Without normals the face normal is used. */
export function quad(mesh: Mesh, a: Vec3, b: Vec3, c: Vec3, d: Vec3, normals?: readonly [Vec3, Vec3, Vec3, Vec3]) {
  const flat = unit(cross(sub(c, a), sub(d, b)));
  const [na, nb, nc, nd] = normals ?? [flat, flat, flat, flat];
  corner(mesh, a, na);
  corner(mesh, b, nb);
  corner(mesh, c, nc);
  corner(mesh, a, na);
  corner(mesh, c, nc);
  corner(mesh, d, nd);
}

/** All given meshes as one. */
export function join(...meshes: Mesh[]): Mesh {
  return { positions: meshes.flatMap((mesh) => mesh.positions), normals: meshes.flatMap((mesh) => mesh.normals) };
}

/** A mesh moved onto three axes and an origin. The axes are unit vectors. */
export function place(mesh: Mesh, origin: Vec3, axes: readonly [Vec3, Vec3, Vec3] = [[1, 0, 0], [0, 1, 0], [0, 0, 1]], size = 1): Mesh {
  const turn = (values: number[], shift: Vec3, scale: number) => {
    const out = new Array<number>(values.length);
    for (let index = 0; index < values.length; index += 3)
      for (let axis = 0; axis < 3; axis += 1)
        out[index + axis] = shift[axis] + scale * (values[index] * axes[0][axis] + values[index + 1] * axes[1][axis] + values[index + 2] * axes[2][axis]);
    return out;
  };
  return { positions: turn(mesh.positions, origin, size), normals: turn(mesh.normals, [0, 0, 0], 1) };
}

/** The mesh mirrored in the plane y = 0. */
export const mirrorY = (mesh: Mesh): Mesh => place(mesh, [0, 0, 0], [[1, 0, 0], [0, -1, 0], [0, 0, 1]]);

export function box(size: Vec3, centre: Vec3 = [0, 0, 0]): Mesh {
  const [x, y] = [size[0] / 2, size[1] / 2];
  return extrude([[-x, -y], [x, -y], [x, y], [-x, y]], size[2], centre);
}

/** A convex outline in x and y, given a depth along z round the centre. */
export function extrude(outline: ReadonlyArray<readonly [number, number]>, depth: number, centre: Vec3 = [0, 0, 0]): Mesh {
  const mesh = emptyMesh();
  const at = ([x, y]: readonly [number, number], z: number): Vec3 => [centre[0] + x, centre[1] + y, centre[2] + z];
  const half = depth / 2;
  outline.forEach((point, index) => {
    const next = outline[(index + 1) % outline.length];
    quad(mesh, at(point, -half), at(next, -half), at(next, half), at(point, half));
    if (index === 0 || index === outline.length - 1) return;
    for (const z of [-half, half]) {
      const normal: Vec3 = [0, 0, Math.sign(z)];
      for (const item of [outline[0], point, next]) corner(mesh, at(item, z), normal);
    }
  });
  return mesh;
}

/** A point on a circle round the x axis. Angle 0 points along z, a quarter turn along y. */
export const onRing = (x: number, radius: number, angle: number): Vec3 => [x, radius * Math.sin(angle), radius * Math.cos(angle)];

/** A profile of x and radius turned round the x axis between two angles. */
export function lathe(profile: ReadonlyArray<readonly [x: number, radius: number]>, from = 0, to = 2 * Math.PI, steps = 48): Mesh {
  const mesh = emptyMesh();
  for (let index = 1; index < profile.length; index += 1) {
    const [[x0, r0], [x1, r1]] = [profile[index - 1], profile[index]];
    const size = Math.hypot(x1 - x0, r1 - r0) || 1;
    const normal = (angle: number): Vec3 => [-(r1 - r0) / size, ((x1 - x0) / size) * Math.sin(angle), ((x1 - x0) / size) * Math.cos(angle)];
    for (let step = 0; step < steps; step += 1) {
      const [a, b] = [from + ((to - from) * step) / steps, from + ((to - from) * (step + 1)) / steps];
      quad(mesh, onRing(x0, r0, a), onRing(x1, r1, a), onRing(x1, r1, b), onRing(x0, r0, b), [normal(a), normal(a), normal(b), normal(b)]);
    }
  }
  return mesh;
}

/** The flat cut of a turned wall at one angle, between two profiles with the same x values. */
export function cut(outer: ReadonlyArray<readonly [number, number]>, inner: ReadonlyArray<readonly [number, number]>, angle: number): Mesh {
  const mesh = emptyMesh();
  for (let index = 1; index < outer.length; index += 1)
    quad(mesh, onRing(outer[index - 1][0], outer[index - 1][1], angle), onRing(outer[index][0], outer[index][1], angle), onRing(inner[index][0], inner[index][1], angle), onRing(inner[index - 1][0], inner[index - 1][1], angle));
  return mesh;
}

/** A small disc that faces away from the x axis, for example a drainage hole. */
export function disc(centre: Vec3, facing: Vec3, radius: number, steps = 14): Mesh {
  const mesh = emptyMesh();
  const normal = unit(facing);
  const side = unit(cross(normal, Math.abs(normal[0]) > 0.9 ? [0, 1, 0] : [1, 0, 0]));
  const up = cross(normal, side);
  const at = (angle: number): Vec3 => [0, 1, 2].map((axis) => centre[axis] + radius * (Math.cos(angle) * side[axis] + Math.sin(angle) * up[axis])) as unknown as Vec3;
  for (let step = 0; step < steps; step += 1) {
    corner(mesh, centre, normal);
    corner(mesh, at((step / steps) * 2 * Math.PI), normal);
    corner(mesh, at(((step + 1) / steps) * 2 * Math.PI), normal);
  }
  return mesh;
}

/** A round wire along a path. */
export function tube(path: readonly Vec3[], radius: number, steps = 10): Mesh {
  const mesh = emptyMesh();
  const rings = path.map((point, index) => {
    const along = unit(sub(path[Math.min(path.length - 1, index + 1)], path[Math.max(0, index - 1)]));
    const side = unit(cross(along, Math.abs(along[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]));
    const up = cross(along, side);
    return Array.from({ length: steps + 1 }, (_, step) => {
      const angle = (step / steps) * 2 * Math.PI;
      const normal = [0, 1, 2].map((axis) => Math.cos(angle) * side[axis] + Math.sin(angle) * up[axis]) as unknown as Vec3;
      return { normal, point: [0, 1, 2].map((axis) => point[axis] + radius * normal[axis]) as unknown as Vec3 };
    });
  });
  for (let index = 1; index < rings.length; index += 1)
    for (let step = 0; step < steps; step += 1) {
      const [a, b, c, d] = [rings[index - 1][step], rings[index][step], rings[index][step + 1], rings[index - 1][step + 1]];
      quad(mesh, a.point, b.point, c.point, d.point, [a.normal, b.normal, c.normal, d.normal]);
    }
  return mesh;
}

export interface ModelView {
  /** Turn round the upright axis, radians. */
  yaw: number;
  /** Tilt, radians. Above zero looks from above. */
  pitch: number;
  /** 1 fits the model. */
  zoom: number;
  centre: Vec3;
}

/** The point as the viewer sees it: x to the right, y up and z toward the viewer. */
export function toView(view: ModelView, point: Vec3): Vec3 {
  const [x, y, z] = sub(point, view.centre);
  const [cy, sy, cp, sp] = [Math.cos(view.yaw), Math.sin(view.yaw), Math.cos(view.pitch), Math.sin(view.pitch)];
  const depth = -x * sy + z * cy;
  return [x * cy + z * sy, y * cp - depth * sp, y * sp + depth * cp];
}
