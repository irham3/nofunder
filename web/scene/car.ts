import * as THREE from "three";

type Point = readonly [x: number, y: number];
type Profile = (x: number) => number;
export type CarKind = "sedan" | "wagon" | "hatch";
export interface CarMaterials {
  glass: THREE.Material;
  trim: THREE.Material;
  tyre: THREE.Material;
  rim: THREE.Material;
}
export interface Car {
  body: THREE.Group;
  lamp: THREE.MeshBasicMaterial;
  /** Where a hose plugs in, measured from the middle of the car. */
  port: THREE.Vector3;
}

/** A smooth line through the points, which must run left to right. */
function curve(points: readonly Point[]): Profile {
  const last = points.length - 1;
  const at = (i: number): Point => points[THREE.MathUtils.clamp(i, 0, last)] ?? [0, 0];
  const slope = (i: number): number => (at(i + 1)[1] - at(i - 1)[1]) / (at(i + 1)[0] - at(i - 1)[0]);
  return (x) => {
    if (x <= at(0)[0]) return at(0)[1];
    const i = points.findIndex(([end]) => x <= end);
    if (i < 0) return at(last)[1];
    const [x0, y0] = at(i - 1);
    const [x1, y1] = at(i);
    const width = x1 - x0;
    const t = (x - x0) / width;
    const t2 = t * t;
    const t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * y0 + (t3 - 2 * t2 + t) * width * slope(i - 1) + (3 * t2 - 2 * t3) * y1 + (t3 - t2) * width * slope(i);
  };
}

interface Loft {
  from: number;
  to: number;
  top: Profile;
  bottom: Profile;
  half: Profile;
  /** 2 is an ellipse; higher is boxier. */
  power?: number;
  /** How far the sides lean in towards the top. */
  lean?: number;
  steps?: number;
  grow?: number;
}
const RING = 40;

/** A closed skin over rounded cross-sections, from the back of the car to the front. */
function loft({ from, to, top, bottom, half, power = 4, lean = 0, steps = 56, grow = 1 }: Loft): THREE.BufferGeometry {
  const position: number[] = [];
  const index: number[] = [];
  const bend = (value: number): number => Math.sign(value) * Math.abs(value) ** (2 / power);
  for (let i = 0; i <= steps; i++) {
    const x = from + ((to - from) * i) / steps;
    const middle = (top(x) + bottom(x)) / 2;
    const height = Math.max(0.001, (top(x) - bottom(x)) / 2);
    for (let j = 0; j < RING; j++) {
      const angle = (j / RING) * Math.PI * 2;
      const y = bend(Math.sin(angle));
      position.push(x, middle + y * height * grow, bend(Math.cos(angle)) * half(x) * grow * (1 - (lean * (y + 1)) / 2));
    }
  }
  for (let i = 0; i < steps; i++) {
    for (let j = 0; j < RING; j++) {
      const a = i * RING + j;
      const b = i * RING + ((j + 1) % RING);
      index.push(a, a + RING, b, b, a + RING, b + RING);
    }
  }
  for (const row of [0, steps]) {
    const x = row === 0 ? from : to;
    const centre = position.length / 3;
    position.push(x, (top(x) + bottom(x)) / 2, 0);
    for (let j = 0; j < RING; j++) {
      const a = row * RING + j;
      const b = row * RING + ((j + 1) % RING);
      index.push(centre, row === 0 ? a : b, row === 0 ? b : a);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

interface Shape {
  back: number;
  front: number;
  body: readonly Point[];
  cabin: { from: number; to: number; roof: readonly Point[] };
  roofPanel: { from: number; to: number };
  pillars: readonly number[];
}
const SHAPES: Record<CarKind, Shape> = {
  sedan: {
    back: -2.15, front: 2.12,
    body: [[-2.15, 0.6], [-2.1, 0.84], [-1.9, 0.95], [-1.2, 0.98], [0.7, 0.94], [1.5, 0.84], [1.98, 0.7], [2.12, 0.5]],
    cabin: { from: -1.75, to: 1.28, roof: [[-1.75, 0.9], [-1.05, 1.28], [-0.35, 1.42], [0.2, 1.39], [0.72, 1.18], [1.28, 0.86]] },
    roofPanel: { from: -0.95, to: 0.42 }, pillars: [-0.28],
  },
  wagon: {
    back: -2.1, front: 2.1,
    body: [[-2.1, 0.6], [-2.06, 0.92], [-1.9, 1], [-1.2, 1.02], [0.7, 0.98], [1.5, 0.88], [1.95, 0.74], [2.1, 0.5]],
    cabin: { from: -2, to: 1.3, roof: [[-2, 0.9], [-1.78, 1.36], [-1.1, 1.52], [-0.2, 1.54], [0.35, 1.46], [0.82, 1.22], [1.3, 0.9]] },
    roofPanel: { from: -1.72, to: 0.55 }, pillars: [-0.2, -1.15],
  },
  hatch: {
    back: -1.92, front: 1.95,
    body: [[-1.92, 0.6], [-1.88, 0.88], [-1.7, 0.97], [-1.1, 1], [0.7, 0.96], [1.4, 0.87], [1.8, 0.74], [1.95, 0.5]],
    cabin: { from: -1.78, to: 1.2, roof: [[-1.78, 0.9], [-1.4, 1.3], [-0.75, 1.47], [0.05, 1.46], [0.65, 1.2], [1.2, 0.88]] },
    roofPanel: { from: -1.3, to: 0.36 }, pillars: [-0.3],
  },
};
const SIDES = [-1, 1] as const;

function makeWheel(side: number, materials: CarMaterials): THREE.Group {
  const wheel = new THREE.Group();
  const tyre = new THREE.Mesh(new THREE.TorusGeometry(0.275, 0.07, 14, 44), materials.tyre);
  tyre.scale.z = 1.5;
  tyre.position.z = side * 0.05;
  tyre.castShadow = true;
  const dish = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.06, 36), materials.trim);
  dish.rotation.x = Math.PI / 2;
  dish.position.z = side * 0.07;
  const lip = new THREE.Mesh(new THREE.TorusGeometry(0.232, 0.014, 8, 40), materials.rim);
  lip.position.z = side * 0.115;
  wheel.add(tyre, dish, lip);
  const spokeShape = new THREE.BoxGeometry(0.2, 0.022, 0.03);
  for (let i = 0; i < 10; i++) {
    const angle = (i / 10) * Math.PI * 2;
    const spoke = new THREE.Mesh(spokeShape, materials.rim);
    spoke.position.set(Math.cos(angle) * 0.125, Math.sin(angle) * 0.125, side * 0.11);
    spoke.rotation.z = angle + 0.16;
    wheel.add(spoke);
  }
  return wheel;
}

export function makeCar(kind: CarKind, paint: THREE.Material, materials: CarMaterials): Car {
  const { back, front, body, cabin, roofPanel, pillars } = SHAPES[kind];
  const group = new THREE.Group();
  const top = curve(body);
  const bottom = curve([[back, 0.42], [back + 0.5, 0.29], [front - 0.5, 0.27], [front, 0.38]]);
  const half = curve([[back, 0.6], [back + 0.22, 0.8], [back + 0.9, 0.89], [front - 0.9, 0.89], [front - 0.3, 0.77], [front, 0.52]]);
  const roof = curve(cabin.roof);
  const add = (geometry: THREE.BufferGeometry, material: THREE.Material): THREE.Mesh => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  };
  const windows = { top: roof, bottom: () => 0.72, half: (x: number) => half(x) * 0.9, power: 4.6, lean: 0.27 };

  add(loft({ from: back, to: front, top, bottom, half, power: 3.6 }), paint);
  add(loft({ from: back + 0.5, to: front - 0.5, top: () => 0.42, bottom: () => 0.25, half: (x) => half(x) * 1.004, power: 7 }), materials.trim);
  add(loft({ ...windows, from: cabin.from, to: cabin.to }), materials.glass);
  add(loft({ ...roofPanel, top: (x) => roof(x) + 0.014, bottom: (x) => roof(x) - 0.06, half: (x) => half(x) * 0.665, power: 3 }), paint);
  for (const x of pillars) add(loft({ ...windows, from: x - 0.045, to: x + 0.045, grow: 1.006, steps: 2 }), materials.trim);
  for (const x of [-1.02, 0.02, 0.98]) add(loft({ from: x, to: x + 0.013, top: (at) => Math.min(top(at), 0.95), bottom: () => 0.42, half: (at) => half(at) * 1.002, power: 3.6, steps: 1 }), materials.trim);

  const lamp = new THREE.MeshBasicMaterial({ color: 0x30343a });
  for (const [x, width] of [[front - 0.075, 0.92], [back + 0.045, 1.02]] as const) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.035, width), lamp);
    bar.position.set(x, 0.69, 0);
    group.add(bar);
  }
  for (const side of SIDES) {
    for (const x of [back + 0.82, front - 0.78]) {
      const arch = add(new THREE.CylinderGeometry(0.41, 0.41, 0.02, 40), materials.trim);
      arch.castShadow = false;
      arch.rotation.x = Math.PI / 2;
      arch.position.set(x, 0.36, side * 0.885);
      const wheel = makeWheel(side, materials);
      wheel.position.set(x, 0.345, side * 0.8);
      group.add(wheel);
    }
    const corner = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.035, 0.03), lamp);
    corner.position.set(front - 0.24, 0.7, side * 0.735);
    corner.rotation.y = side * 0.42;
    group.add(corner);
    const mirror = add(new THREE.SphereGeometry(0.09, 16, 10), paint);
    mirror.scale.set(1.1, 0.7, 1.1);
    mirror.position.set(0.78, 1, side * 0.9);
  }
  for (const x of [-0.85, 0.2]) {
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.022, 0.02), materials.rim);
    handle.position.set(x, 0.84, 0.872);
    group.add(handle);
  }
  return { body: group, lamp, port: new THREE.Vector3(back + 0.42, 0.86, 0.84) };
}
