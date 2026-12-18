/**
 * The roller and stopper of the design references, built from the dimensions on their pages, and
 * the pole to house scene of the installation guide. The shapes are for viewing. They are not the
 * print files. Pure: no React. Reached by tests.
 */
import { box, cut, disc, extrude, join, lathe, mirrorY, onRing, place, tube, unit, type Mesh, type Vec3 } from './mesh.ts';

/** Roller dimensions in millimetres, as the Geometry details list them. */
export const ROLLER = {
  length: 200,
  bodyRadius: 30,
  wall: 1.6,
  endRadius: 20,
  shoulder: 25,
  mouthRadius: 13,
  passageRadius: 10,
  bandEnd: 33,
  grooves: [35, 165],
  holes: [45, 112, 155],
  supportAt: 100,
  hubKeyAt: 106,
} as const;

type Profile = Array<readonly [number, number]>;
const { PI } = Math;
/** The model is centred on the cable, so x runs from minus 100 to 100. */
const X0 = -ROLLER.length / 2;
const shift = (profile: Profile): Profile => profile.map(([x, r]) => [x + X0, r] as const);
/** The same profile seen from the other end. */
const flip = (profile: Profile): Profile => profile.map(([x, r]) => [ROLLER.length - x, r] as const).reverse();

/** A round topped wall of a tie groove: 2 mm wide and 1.5 mm high. */
const lip = (from: number): Profile => {
  const r = ROLLER.bodyRadius;
  return [[from, r], [from, r + 0.5], [from + 0.3, r + 1.2], [from + 1, r + 1.5], [from + 1.7, r + 1.2], [from + 2, r + 0.5], [from + 2, r]];
};

function rollerOuter(): Profile {
  const { endRadius, shoulder, bodyRadius, length, grooves } = ROLLER;
  return shift([[0, endRadius], [shoulder, bodyRadius], ...grooves.flatMap((at) => [...lip(at - 7), ...lip(at + 5)]), [length - shoulder, bodyRadius], [length, endRadius]]);
}

/** One printed half: skin, flat bases, end guides with ribs, the midpoint support and the sockets. */
function rollerHalf(): Mesh {
  const { endRadius, shoulder, bodyRadius, wall, length, mouthRadius, passageRadius, bandEnd, supportAt, grooves } = ROLLER;
  const cavity = bodyRadius - wall;
  const skinIn = shift([[2, endRadius + 0.8 - wall], [shoulder, cavity], [length - shoulder, cavity], [length - 2, endRadius + 0.8 - wall]]);
  const skinOut = shift([[2, endRadius + 0.8], [shoulder, bodyRadius], [length - shoulder, bodyRadius], [length - 2, endRadius + 0.8]]);
  const guideIn: Profile = [[0, mouthRadius], [1, 11.2], [3, passageRadius], [bandEnd, passageRadius], [bandEnd + 2, 11.2], [bandEnd + 3, mouthRadius]];
  const guideOut: Profile = [[0, endRadius], [1, endRadius], [3, passageRadius + 2], [bandEnd, passageRadius + 2], [bandEnd + 2, 12.6], [bandEnd + 3, mouthRadius + 0.6]];
  const parts: Mesh[] = [lathe(rollerOuter(), 0, PI, 40), lathe(skinIn, 0, PI, 40), cut(skinOut, skinIn, 0), cut(skinOut, skinIn, PI)];
  for (const turned of [false, true]) {
    const own = (profile: Profile) => shift(turned ? flip(profile) : profile);
    const x = (value: number) => X0 + (turned ? length - value : value);
    parts.push(
      lathe([[x(0), endRadius], [x(0), mouthRadius]], 0, PI, 40),
      lathe([[x(2), endRadius], [x(2), passageRadius + 2]], 0, PI, 40),
      lathe(own(guideIn), 0, PI, 32),
      lathe(own(guideOut).filter(([, r]) => r < endRadius), 0, PI, 32),
      cut(own(guideOut), own(guideIn), 0),
      cut(own(guideOut), own(guideIn), PI),
    );
    // Two of the four diagonal ribs of this end stand on each half.
    for (const angle of [PI / 4, (3 * PI) / 4]) parts.push(rib(x(2), x(bandEnd), passageRadius + 1.8, (at) => Math.min(cavity, endRadius - wall + ((bodyRadius - endRadius) * Math.abs(at - x(0))) / shoulder), angle, 3));
  }
  // The midpoint support: a ring, the hub round the cable and the spokes between them.
  const [from, to] = [X0 + supportAt - 2, X0 + supportAt + 2];
  const ring = (inner: number, outer: number) => [
    lathe([[from, outer], [from, inner], [to, inner], [to, outer]], 0, PI, 32),
    cut([[from, outer], [to, outer]], [[from, inner], [to, inner]], 0),
    cut([[from, outer], [to, outer]], [[from, inner], [to, inner]], PI),
  ];
  parts.push(...ring(24.4, cavity), ...ring(passageRadius, passageRadius + 2), lathe([[from, passageRadius + 2], [to, passageRadius + 2]], 0, PI, 32));
  for (const angle of [0.06, PI / 4, PI / 2, (3 * PI) / 4, PI - 0.06]) parts.push(rib(from, to, passageRadius + 1.8, () => 24.6, angle, angle < 0.1 || angle > 3 ? 1.5 : 3));
  // Female sockets on the seam, each with a gusset back to the shell.
  for (const station of [grooves[0] + 4, grooves[1] - 4])
    for (const side of [1, -1]) {
      const z = side * (cavity - 2.6);
      parts.push(box([6, 5, 4.6], [X0 + station, 2.7, z]), place(extrude([[0, 0], [5.5, 0], [0, 5.5]], 4.35), [X0 + station, 5.2, z + side * 2], [[0, 0, -side], [0, 1, 0], [1, 0, 0]]));
    }
  return join(...parts);
}

/** A flat plate between two radii at one angle, following the shell on its outer edge. */
function rib(from: number, to: number, inner: number, outer: (x: number) => number, angle: number, thickness: number): Mesh {
  const steps = 8;
  const across = onRing(0, thickness / 2, angle + PI / 2);
  const parts: Mesh[] = [];
  for (const side of [1, -1]) {
    const mesh = cut(
      Array.from({ length: steps + 1 }, (_, i) => [from + ((to - from) * i) / steps, outer(from + ((to - from) * i) / steps)] as const),
      Array.from({ length: steps + 1 }, (_, i) => [from + ((to - from) * i) / steps, inner] as const),
      angle,
    );
    parts.push(place(mesh, [0, across[1] * side, across[2] * side]));
  }
  // The end faces close the plate.
  for (const x of [from, to]) parts.push(place(box([0.05, outer(x) - inner, thickness]), onRing(x, (outer(x) + inner) / 2, angle), [[1, 0, 0], unit(onRing(0, 1, angle)), unit(across)]));
  return join(...parts);
}

/** The three rows of drainage holes of one half, drawn as dark discs on both sides of the wall. */
function rollerHoles(): Mesh {
  const { bodyRadius, wall, holes } = ROLLER;
  return join(
    ...holes.flatMap((at) =>
      [PI / 4, PI / 2, (3 * PI) / 4].flatMap((angle) => [bodyRadius + 0.08, bodyRadius - wall - 0.08].map((radius) => disc(onRing(X0 + at, radius, angle), onRing(0, 1, angle), 1.5))),
    ),
  );
}

/** The loose keys: four on the seam and one beside the hub. */
function rollerKeys(): Mesh {
  const { grooves, bodyRadius, wall, hubKeyAt, passageRadius } = ROLLER;
  const z = bodyRadius - wall - 2.6;
  const key = (at: number, side: number) => box([3, 5.7, 1.4], [X0 + at, 0, side]);
  return join(...[grooves[0] + 4, grooves[1] - 4].flatMap((at) => [key(at, z), key(at, -z)]), key(hubKeyAt, passageRadius + 3));
}

/** A metal band in a groove, with its locking head on top. */
function rollerTie(at: number): Mesh {
  const r = ROLLER.bodyRadius;
  const band: Profile = [[-2.4, r + 0.1], [-2.4, r + 1], [2.4, r + 1], [2.4, r + 0.1]];
  return join(lathe(band.map(([x, radius]) => [x + at + X0, radius] as const), 0, 2 * PI, 64), box([7, 5, 8], [at + X0, r + 2.2, 0]));
}

const once = <T>(build: () => T) => {
  let value: T | undefined;
  return () => (value ??= build());
};

/** The meshes of the roller. They are built on first use and then shared. */
export const rollerMeshes = once(() => {
  const half = rollerHalf();
  const holes = rollerHoles();
  return {
    halfA: half,
    halfB: mirrorY(half),
    holesA: holes,
    holesB: mirrorY(holes),
    keys: rollerKeys(),
    cable: box([260, 2, 1.2]),
    flatCable: box([250, 2, 5.2]),
    ties: join(...ROLLER.grooves.map(rollerTie)),
  };
});

/** Stopper dimensions in millimetres, as the Dimensions card lists them. */
export const STOPPER = { length: 22, width: 28, bar: 3, leg: 6, pad: [20, 20, 5], rim: 1, ribRadius: 1, tieChannel: 6, cable: [5.2, 2] } as const;

/** One L shaped bracket in front of the cable: its pad side faces minus z. */
function bracket(): Mesh {
  const { length, width, bar, leg, rim, ribRadius, tieChannel } = STOPPER;
  const face = bar / 2;
  const parts = [
    box([length, width, bar]),
    box([bar, width, leg], [length / 2 - bar / 2, 0, face + leg / 2]),
    // The small rim that locates the pad.
    box([length, 1, rim], [0, 10.7, -face - rim / 2]),
    box([length, 1, rim], [0, -10.7, -face - rim / 2]),
    box([0.8, 20.4, rim], [length / 2 - 0.4, 0, -face - rim / 2]),
    box([0.8, 20.4, rim], [-length / 2 + 0.4, 0, -face - rim / 2]),
  ];
  for (const x of [-1, 1].map((side) => side * (tieChannel / 2 + ribRadius) - 1.5))
    parts.push(
      tube([[x, -width / 2, face], [x, width / 2, face]], ribRadius, 12),
      ...[-1, 1].flatMap((side) => [tube([[x, (side * width) / 2, -face], [x, (side * width) / 2, face]], ribRadius, 12), disc([x, (side * width) / 2, -face], [0, 0, -1], ribRadius), disc([x, (side * width) / 2, face], [0, 0, 1], ribRadius)]),
    );
  return join(...parts);
}

/** A band round both brackets, one unit deep along z so the viewer can stretch it. */
function stopperTie(): Mesh {
  const [w, h, t] = [4.8, STOPPER.width / 2 + 0.3, 1.2];
  return join(box([w, t, 1], [-1.5, h + t / 2, 0]), box([w, t, 1], [-1.5, -h - t / 2, 0]), box([w, 2 * h + 2 * t, 0.03], [-1.5, 0, 0.5]), box([w, 2 * h + 2 * t, 0.03], [-1.5, 0, -0.5]));
}

export const stopperMeshes = once(() => {
  const front = bracket();
  return {
    bracketA: front,
    // The other bracket is the same part turned round the cable.
    bracketB: place(front, [0, 0, 0], [[1, 0, 0], [0, -1, 0], [0, 0, -1]]),
    pad: box([STOPPER.pad[0], STOPPER.pad[1], STOPPER.pad[2]]),
    cable: box([46, STOPPER.cable[0], STOPPER.cable[1]]),
    tie: stopperTie(),
  };
});

/** Distance of a pad and a bracket from the cable centre when the stopper is closed. */
export const STOPPER_CLOSED = { pad: STOPPER.cable[1] / 2 + STOPPER.pad[2] / 2, bracket: STOPPER.cable[1] / 2 + STOPPER.pad[2] + STOPPER.bar / 2 } as const;

/** Example scene in metres: a pole on the left and a house on the right. Not a measured site. */
const POLE_X = -6;
const HOUSE = { x: 6.3, width: 4.2, height: 4.4, depth: 4 };
const ATTACH: Vec3 = [-5.7, 6, 0];
const WALL: Vec3 = [HOUSE.x - HOUSE.width / 2, 4, 1.2];

/** The drop cable at a share of its way from the pole to the house. */
export function dropCable(share: number): Vec3 {
  const sag = 0.55 * 4 * share * (1 - share);
  return [ATTACH[0] + (WALL[0] - ATTACH[0]) * share, ATTACH[1] + (WALL[1] - ATTACH[1]) * share - sag, WALL[2] * share];
}

export const ROLLER_COUNT = 15;
const PITCH = 0.202;

export const sceneMeshes = once(() => {
  const line = Array.from({ length: 161 }, (_, index) => dropCable(index / 160));
  const lengths = line.map((_, index) => (index ? Math.hypot(...([0, 1, 2].map((axis) => line[index][axis] - line[index - 1][axis]) as [number, number, number])) : 0));
  /** The place and direction on the cable at a distance from the pole, in metres. */
  const along = (metres: number) => {
    let index = 1;
    let left = metres;
    while (index < line.length - 1 && left > lengths[index]) left -= lengths[index++];
    const share = left / lengths[index];
    const [a, b] = [line[index - 1], line[index]];
    const x = unit([b[0] - a[0], b[1] - a[1], b[2] - a[2]]);
    const y = unit([-x[1], x[0], 0]);
    const z: Vec3 = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]];
    return { origin: [0, 1, 2].map((axis) => a[axis] + (b[axis] - a[axis]) * share) as unknown as Vec3, axes: [x, y, z] as const };
  };
  const shell = lathe(rollerOuter(), 0, PI, 12);
  const [bracketA, bracketB, pad] = [stopperMeshes().bracketA, stopperMeshes().bracketB, stopperMeshes().pad];
  const start = 0.75;
  const rowEnd = start + ROLLER_COUNT * PITCH;
  const put = (mesh: Mesh, metres: number, local: Vec3 = [0, 0, 0], turned = false) => {
    const { origin, axes } = along(metres);
    const [x, y, z] = axes;
    const at = [0, 1, 2].map((axis) => origin[axis] + (local[0] * x[axis] + local[1] * y[axis] + local[2] * z[axis]) / 1000) as unknown as Vec3;
    const back = (axis: Vec3): Vec3 => [-axis[0], -axis[1], -axis[2]];
    return place(mesh, at, turned ? [back(x), y, back(z)] : axes, 0.001);
  };
  const rollers = Array.from({ length: ROLLER_COUNT }, (_, index) => start + (index + 0.5) * PITCH);
  const stops = [
    { at: start - 0.016, turned: false },
    { at: rowEnd + 0.016, turned: true },
  ];
  const { x, width, height, depth } = HOUSE;
  const front = depth / 2;
  const roof = extrude([[-0.3 - depth / 2, 0], [depth / 2 + 0.3, 0], [0, 1.6]], width + 0.8);
  return {
    ground: box([17, 0.12, 6], [0.6, -0.06, 0]),
    pole: join(lathe([[0, 0.15], [7, 0.12]], 0, 2 * PI, 20)),
    house: box([width, height, depth], [x, height / 2, 0]),
    roof: place(roof, [x, height, 0], [[0, 0, 1], [0, 1, 0], [1, 0, 0]]),
    door: box([0.6, 2.4, 0.08], [x - 1.1, 1.2, front + 0.04]),
    glass: box([1.5, 1.2, 0.06], [x + 0.6, 2.3, front + 0.03]),
    frame: join(...[-0.78, 0, 0.78].map((dx) => box([0.08, 1.34, 0.12], [x + 0.6 + dx, 2.3, front + 0.04])), ...[-0.63, 0.63].map((dy) => box([1.64, 0.08, 0.12], [x + 0.6, 2.3 + dy, front + 0.04]))),
    cable: tube([...line, [WALL[0] - 0.03, 1, WALL[2]] as Vec3], 0.012, 6),
    coil: join(
      tube(Array.from({ length: 33 }, (_, i): Vec3 => [POLE_X + 0.2 + 0.3 * Math.cos((i / 32) * 2 * PI), 5.35 + 0.34 * Math.sin((i / 32) * 2 * PI), 0.18]), 0.02, 6),
      tube([[POLE_X, 6, 0.1], [POLE_X + 0.1, 5.72, 0.15], ATTACH], 0.015, 6),
      box([0.34, 0.1, 0.1], [POLE_X + 0.17, 6, 0]),
    ),
    clamp: box([0.1, 0.34, 0.1], [WALL[0] - 0.05, WALL[1], WALL[2]]),
    rollersA: join(...rollers.map((at) => put(shell, at))),
    rollersB: join(...rollers.map((at) => put(mirrorY(shell), at))),
    stoppersA: join(...stops.map((stop) => put(bracketA, stop.at, [0, 0, STOPPER_CLOSED.bracket], stop.turned))),
    stoppersB: join(...stops.map((stop) => put(bracketB, stop.at, [0, 0, -STOPPER_CLOSED.bracket], stop.turned))),
    pads: join(...stops.flatMap((stop) => [1, -1].map((side) => put(pad, stop.at, [0, 0, side * STOPPER_CLOSED.pad])))),
    rowCentre: along((start + rowEnd) / 2).origin,
    rowStart: along(start).origin,
  };
});

/** The pole is drawn upright from the x axis. */
export const POLE_AXES: readonly [Vec3, Vec3, Vec3] = [[0, 1, 0], [1, 0, 0], [0, 0, 1]];
export const poleMesh = once(() => place(sceneMeshes().pole, [POLE_X, 0, 0], POLE_AXES));
