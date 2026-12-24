// The hero: cars are wallets, hoses are payments, the closed tank is the private balance.
import gsap from "gsap";
import {
  BufferGeometry, CanvasTexture, CatmullRomCurve3, CapsuleGeometry, CircleGeometry, Color, CylinderGeometry, DirectionalLight, ExtrudeGeometry, Group,
  HemisphereLight, Material, Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D, PCFShadowMap, PerspectiveCamera, PlaneGeometry, Raycaster,
  Scene, ShadowMaterial, Shape, SphereGeometry, SRGBColorSpace, TorusGeometry, TubeGeometry, Vector2, Vector3, WebGLRenderer,
} from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";

export type Source = "wallet" | "station";
export type TagName = "yours" | "tank" | "pump" | "a" | "b" | "c";

const INK = "#161511", CREAM = "#fff6e0", AMBER = "#e8a13a", TEAL = "#0f5c60", RED = "#c2321b", GLASS = "#22393c", STONE = "#d08a28";

const mat = (color: string, roughness = 0.6, metalness = 0): MeshStandardMaterial => new MeshStandardMaterial({ color, roughness, metalness });

function mesh(geometry: BufferGeometry, material: Material, x = 0, y = 0, z = 0): Mesh {
  const m = new Mesh(geometry, material);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}
const box = (w: number, h: number, d: number, color: string, r = 0.08, rough = 0.6): Mesh => mesh(new RoundedBoxGeometry(w, h, d, 4, Math.min(r, w / 2, h / 2, d / 2)), mat(color, rough));
const at = <T extends Object3D>(object: T, x: number, y: number, z: number): T => {
  object.position.set(x, y, z);
  return object;
};

/** A side profile with softened corners, pushed out to a width. */
function prism(points: [number, number][], depth: number, color: string, soft = 0.12, rough = 0.45): Mesh {
  const shape = new Shape();
  const v = points.map(([x, y]) => new Vector2(x, y));
  v.forEach((p, i) => {
    const before = v[(i + v.length - 1) % v.length] ?? p;
    const after = v[(i + 1) % v.length] ?? p;
    const a = p.clone().add(before.clone().sub(p).setLength(Math.min(soft, before.distanceTo(p) / 2)));
    const b = p.clone().add(after.clone().sub(p).setLength(Math.min(soft, after.distanceTo(p) / 2)));
    if (i === 0) shape.moveTo(a.x, a.y);
    else shape.lineTo(a.x, a.y);
    shape.quadraticCurveTo(p.x, p.y, b.x, b.y);
  });
  shape.closePath();
  const bevel = 0.06;
  const geometry = new ExtrudeGeometry(shape, { depth: depth - bevel * 2, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 4, curveSegments: 6 });
  geometry.translate(0, 0, -(depth - bevel * 2) / 2);
  return mesh(geometry, mat(color, rough));
}

function painted(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void): CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const c = canvas.getContext("2d");
  if (c) {
    c.textAlign = "center";
    c.textBaseline = "middle";
    draw(c);
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}
const face = (px: number): string => `900 ${px}px "Overpass Variable"`;

function decal(text: string, size: number, back: string, front: string): Mesh {
  const map = painted(256, 256, (c) => {
    c.fillStyle = back;
    c.beginPath();
    c.arc(128, 128, 126, 0, 7);
    c.fill();
    c.fillStyle = front;
    c.font = face(text.length > 1 ? 104 : 190);
    c.fillText(text, 128, 142);
  });
  const m = new Mesh(new CircleGeometry(size, 40), new MeshStandardMaterial({ map, roughness: 0.6 }));
  m.receiveShadow = true;
  return m;
}

/** A brand's logo on a dark plate. Unlit, so sun and shade cannot change its colours. */
function plate(logo: HTMLImageElement, geometry: BufferGeometry, w: number, h: number, size: number, rim = 0): Mesh {
  const map = painted(w, h, (c) => {
    c.fillStyle = CREAM;
    c.fillRect(0, 0, w, h);
    c.fillStyle = INK;
    c.fillRect(rim, rim, w - rim * 2, h - rim * 2);
    c.drawImage(logo, (w - size) / 2, (h - size) / 2, size, size);
  });
  return new Mesh(geometry, new MeshBasicMaterial({ map }));
}

type Kind = "hatch" | "van" | "pickup" | "sedan";
interface Vehicle { group: Group; body: Group; wheels: Group[]; filler: Vector3 }

function vehicle(kind: Kind, color: string, label = "", trim = CREAM): Vehicle {
  const group = new Group();
  const body = new Group();
  const W = 1.45;
  const long = kind === "sedan" ? 1.65 : 1.35;
  const roof = (points: [number, number][], top: [number, number][], pillar: number): void => {
    body.add(prism(points, W - 0.16, GLASS, 0.1, 0.18), prism(top, W - 0.1, trim, 0.05));
    body.add(at(box(0.09, 0.55, W - 0.12, trim, 0.02), pillar, 1.28, 0));
  };
  if (kind === "van") {
    body.add(prism([[-1.4, 0.32], [-1.4, 0.98], [-0.92, 1.95], [1.4, 1.95], [1.4, 0.32]], W, color, 0.18));
    body.add(prism([[-1.2, 1.08], [-0.84, 1.76], [-0.3, 1.76], [-0.3, 1.08]], W + 0.03, GLASS, 0.06, 0.18));
    body.add(at(box(1.5, 0.1, 0.9, trim, 0.04), 0.4, 2.06, 0));
  } else if (kind === "pickup") {
    body.add(prism([[-1.4, 0.35], [-1.4, 0.98], [1.4, 0.98], [1.4, 0.35]], W, color, 0.14));
    roof([[-0.75, 0.95], [-0.45, 1.6], [0.25, 1.6], [0.32, 0.95]], [[-0.5, 1.56], [-0.44, 1.7], [0.28, 1.7], [0.3, 1.56]], 0.22);
    body.add(at(box(1.0, 0.18, W + 0.02, color, 0.05), 0.88, 1.03, 0), at(box(0.86, 0.12, W - 0.22, INK, 0.02), 0.88, 1.08, 0));
    body.add(at(box(0.5, 0.42, 0.55, STONE, 0.05), 0.75, 1.3, 0.2), at(box(0.42, 0.34, 0.5, CREAM, 0.05), 1.08, 1.26, -0.3));
  } else if (kind === "sedan") {
    body.add(prism([[-1.7, 0.35], [-1.72, 0.85], [-1.0, 1.0], [1.55, 1.0], [1.75, 0.85], [1.7, 0.35]], W + 0.05, color, 0.16));
    roof([[-0.75, 0.95], [-0.3, 1.55], [0.7, 1.55], [1.2, 0.95]], [[-0.36, 1.5], [-0.28, 1.65], [0.7, 1.65], [0.78, 1.5]], 0.22);
  } else {
    body.add(prism([[-1.36, 0.35], [-1.36, 0.88], [-0.9, 1.0], [1.3, 1.0], [1.36, 0.35]], W, color, 0.16));
    roof([[-0.78, 0.95], [-0.34, 1.62], [0.95, 1.62], [1.25, 0.95]], [[-0.4, 1.57], [-0.32, 1.72], [0.96, 1.72], [1.02, 1.57]], 0.28);
  }
  for (const end of [-1, 1]) body.add(at(box(0.16, 0.18, W + 0.1, trim, 0.06, 0.3), end * (long + 0.04), 0.45, 0));
  for (const side of [-0.48, 0.48]) {
    const lamp = mesh(new CylinderGeometry(0.13, 0.13, 0.08, 20), mat(CREAM, 0.2), -long - 0.03, 0.74, side);
    lamp.rotation.z = Math.PI / 2;
    body.add(lamp, at(box(0.06, 0.14, 0.24, RED, 0.02), long + 0.02, 0.76, side));
  }
  if (label) {
    const mark = decal(label, label.length > 1 ? 0.33 : 0.3, color === CREAM ? INK : CREAM, color === CREAM ? CREAM : INK);
    body.add(at(mark, kind === "van" ? 0.35 : -0.18, kind === "van" ? 1.15 : 0.68, W / 2 + 0.045));
  }
  const filler = new Vector3(long - 0.32, 0.78, W / 2 + 0.05);
  const cap = mesh(new CylinderGeometry(0.1, 0.1, 0.05, 20), mat(INK), filler.x, filler.y, filler.z);
  cap.rotation.x = Math.PI / 2;
  body.add(cap);
  const wheels: Group[] = [];
  for (const x of [-long * 0.62, long * 0.62]) for (const z of [-W / 2, W / 2]) {
    const wheel = new Group();
    const tyre = mesh(new CylinderGeometry(0.34, 0.34, 0.26, 28), mat(INK, 0.9));
    const hub = mesh(new CylinderGeometry(0.17, 0.17, 0.29, 20), mat(CREAM, 0.4));
    const bolt = mesh(new CylinderGeometry(0.035, 0.035, 0.31, 8), mat(INK), 0.1, 0, 0);
    tyre.add(hub, bolt);
    tyre.rotation.x = Math.PI / 2;
    wheel.add(tyre);
    wheel.position.set(x, 0.34, z);
    wheels.push(wheel);
    group.add(wheel);
  }
  group.add(body);
  return { group, body, wheels, filler };
}

function station(scene: Scene, bnb: HTMLImageElement): { pumpOut: Vector3; tankIn: Vector3; sign: Group; flags: Mesh[]; globe: Mesh; tank: Group } {
  const slab = box(14.5, 0.12, 8.2, "#efb04e", 0.06, 0.9);
  scene.add(at(slab, 3.2, 0.0, 1.0));
  // Canopy
  scene.add(at(box(11.4, 0.55, 4.2, TEAL, 0.24), 3.5, 4.25, -0.6), at(box(11.0, 0.16, 3.8, CREAM, 0.08), 3.5, 4.58, -0.6));
  const fascia = new Mesh(new PlaneGeometry(4.6, 0.46), new MeshStandardMaterial({ transparent: true, roughness: 0.7, map: painted(1280, 128, (c) => {
    c.fillStyle = CREAM;
    c.font = face(112);
    c.fillText("NOFUNDER", 640, 74);
  }) }));
  scene.add(at(fascia, 3.5, 4.25, 1.52));
  for (const x of [-1.35, 8.35]) scene.add(at(box(0.32, 4.1, 0.32, CREAM, 0.1), x, 2.05, -1.2), at(box(0.42, 0.7, 0.42, TEAL, 0.08), x, 0.4, -1.2));
  // Shop
  const shop = new Group();
  shop.add(at(box(8.4, 3.0, 2.6, CREAM, 0.1), 0, 1.5, 0), at(box(8.5, 0.9, 2.7, TEAL, 0.08), 0, 0.45, 0), at(box(8.8, 0.3, 3.0, RED, 0.12), 0, 3.1, 0));
  for (const x of [-2.9, -0.9, 3.0]) shop.add(at(box(1.7, 1.3, 0.1, GLASS, 0.05, 0.15), x, 1.85, 1.32));
  shop.add(at(box(1.1, 2.2, 0.12, INK, 0.05), 1.1, 1.15, 1.34), at(box(0.8, 1.2, 0.14, GLASS, 0.04, 0.15), 1.1, 1.5, 1.36));
  scene.add(at(shop, 4.4, 0, -4.4));
  // The shared pump
  const pump = new Group();
  pump.add(at(box(1.9, 0.24, 1.2, CREAM, 0.1), 0, 0.12, 0), at(box(1.02, 1.75, 0.66, INK, 0.16, 0.35), 0, 1.1, 0), at(box(1.1, 0.22, 0.74, AMBER, 0.08), 0, 1.98, 0));
  const dial = plate(bnb, new PlaneGeometry(0.8, 0.8), 512, 512, 330, 26);
  pump.add(at(dial, 0, 1.38, 0.345));
  const globe = mesh(new SphereGeometry(0.42, 32, 24), new MeshStandardMaterial({ color: CREAM, roughness: 0.25, emissive: new Color(CREAM), emissiveIntensity: 0.25 }), 0, 2.45, 0);
  globe.scale.z = 0.62;
  pump.add(globe, at(box(0.16, 0.5, 0.2, RED, 0.05), 0.6, 1.2, 0.1));
  pump.scale.setScalar(1.18);
  scene.add(at(pump, 2.0, 0, 3.3));
  // Road sign that turns
  const sign = new Group();
  sign.add(mesh(new CylinderGeometry(1.0, 1.0, 0.24, 48), mat(RED, 0.4)), mesh(new CylinderGeometry(0.82, 0.82, 0.28, 48), mat(INK, 0.5)));
  for (const child of sign.children) child.rotation.x = Math.PI / 2;
  for (const side of [1, -1]) {
    const face3 = plate(bnb, new CircleGeometry(0.8, 48), 512, 512, 320);
    face3.rotation.y = side > 0 ? 0 : Math.PI;
    sign.add(at(face3, 0, 0, side * 0.146));
  }
  scene.add(at(sign, 9.4, 6.6, -1.6), at(mesh(new CylinderGeometry(0.1, 0.13, 5.7, 16), mat(INK)), 9.4, 2.85, -1.6));
  // Pennants between canopy and sign
  const flags: Mesh[] = [];
  const colors = [RED, CREAM, TEAL];
  for (let i = 0; i < 9; i++) {
    const t = (i + 0.5) / 9;
    const cloth = new Shape([new Vector2(-0.16, 0), new Vector2(0.16, 0), new Vector2(0, -0.44)]);
    const flag = mesh(new ExtrudeGeometry(cloth, { depth: 0.02, bevelEnabled: false }), mat(colors[i % 3] ?? RED, 0.8), -1.9 + t * 11, 5.25 + (2 * t - 1) ** 2 * 0.6, 1.0 - t * 2);
    flags.push(flag);
  }
  scene.add(...flags);
  // The private balance: a closed tank, half sunk, with one pipe to the pump
  const tank = new Group();
  const shell = mesh(new CapsuleGeometry(0.82, 1.7, 12, 32), mat(TEAL, 0.35), 0, 0.28, 0);
  shell.rotation.z = Math.PI / 2;
  const inlet = mesh(new CylinderGeometry(0.2, 0.24, 0.36, 24), mat(RED, 0.4), 0.55, 1.2, 0);
  tank.add(shell, inlet, at(box(0.42, 0.36, 0.14, AMBER, 0.06, 0.3), -0.35, 0.55, 0.8));
  const shackle = mesh(new TorusGeometry(0.13, 0.045, 10, 24, Math.PI), mat(INK, 0.3), -0.35, 0.72, 0.8);
  tank.add(shackle);
  for (const x of [-0.75, 0.75]) {
    const band = mesh(new TorusGeometry(0.83, 0.045, 10, 40), mat(CREAM, 0.5), x, 0.28, 0);
    band.rotation.y = Math.PI / 2;
    tank.add(band);
  }
  scene.add(at(tank, 6.4, 0, 3.7));
  const pipe = mesh(new CylinderGeometry(0.12, 0.12, 2.3, 20), mat(TEAL, 0.35), 3.7, 0.2, 3.7);
  pipe.rotation.z = Math.PI / 2;
  tank.attach(pipe);
  return { pumpOut: new Vector3(2.72, 1.45, 3.2), tankIn: new Vector3(6.95, 1.4, 3.7), sign, flags, globe, tank };
}

function landscape(scene: Scene): Group {
  const mesa = (x: number, z: number, w: number, h: number): void => {
    scene.add(at(prism([[-w, 0], [-w * 0.78, h], [w * 0.7, h], [w, 0]], 3, "#d9902e", 0.5, 1), x, -0.05, z));
  };
  mesa(16, -15, 5, 3.4);
  const cactus = (x: number, z: number, s: number): void => {
    const g = new Group();
    g.add(at(box(0.36, 1.9, 0.36, TEAL, 0.18, 0.9), 0, 0.95, 0), at(box(0.7, 0.26, 0.26, TEAL, 0.13, 0.9), 0.38, 0.9, 0), at(box(0.26, 0.75, 0.26, TEAL, 0.13, 0.9), 0.66, 1.2, 0));
    g.add(at(box(0.6, 0.24, 0.24, TEAL, 0.12, 0.9), -0.34, 1.15, 0), at(box(0.24, 0.55, 0.24, TEAL, 0.12, 0.9), -0.56, 1.36, 0));
    g.scale.setScalar(s);
    scene.add(at(g, x, 0, z));
  };
  cactus(11.6, -2.6, 1.15);
  cactus(-3.3, -2.6, 0.9);
  // Road
  const road = new Mesh(new PlaneGeometry(90, 3.5), mat("#2a2822", 0.95));
  road.rotation.x = -Math.PI / 2;
  road.receiveShadow = true;
  scene.add(at(road, 0, 0.012, 8));
  for (let x = -40; x < 45; x += 2.6) scene.add(at(box(1.2, 0.02, 0.13, CREAM, 0.01), x, 0.02, 8));
  for (const z of [6.2, 9.8]) scene.add(at(box(90, 0.1, 0.16, CREAM, 0.04), 0, 0.03, z));
  const clouds = new Group();
  for (const [x, y, z, s] of [[2.5, 8.6, -12, 1], [12.5, 7.3, -13, 1.3]] as const) {
    const cloud = new Group();
    for (const [dx, r] of [[-1.1, 0.55], [-0.35, 0.85], [0.55, 0.7], [1.2, 0.45]] as const) {
      const puff = mesh(new SphereGeometry(r, 24, 16), new MeshStandardMaterial({ color: CREAM, roughness: 1, emissive: new Color(CREAM), emissiveIntensity: 0.35 }), dx, r * 0.4, 0);
      puff.castShadow = false;
      cloud.add(puff);
    }
    cloud.scale.setScalar(s);
    clouds.add(at(cloud, x, y, z));
  }
  scene.add(clouds);
  return clouds;
}

interface Hose { curve: CatmullRomCurve3; tube: Mesh<TubeGeometry, MeshStandardMaterial>; nozzle: Group; beads: Mesh[]; state: { shown: number } }

/** Leaves a filler cap, lies on the ground, and climbs to the next one. */
function hose(from: Vector3, to: Vector3, color: string, lane: number): Hose {
  const a = from.clone().add(new Vector3(0.35, -0.55, 0.2));
  const points = [from, a, new Vector3(from.x + (to.x - from.x) * 0.35 + 0.3, 0.16, lane), new Vector3(from.x + (to.x - from.x) * 0.75, 0.16, lane - 0.15), to.clone().add(new Vector3(-0.12, -0.32, 0.55)), to];
  const curve = new CatmullRomCurve3(points, false, "centripetal");
  const tube = new Mesh(new TubeGeometry(curve, 140, 0.085, 12), mat(color, 0.4));
  tube.castShadow = true;
  const nozzle = new Group();
  nozzle.add(at(box(0.16, 0.16, 0.4, CREAM, 0.05, 0.3), 0, 0, 0.12), at(box(0.12, 0.3, 0.14, color, 0.04), 0, -0.16, 0.24));
  nozzle.position.copy(to);
  const beads = [0, 1, 2].map(() => mesh(new SphereGeometry(0.13, 16, 12), new MeshStandardMaterial({ color: AMBER, roughness: 0.3, emissive: new Color(AMBER), emissiveIntensity: 0.4 })));
  return { curve, tube, nozzle, beads, state: { shown: 0 } };
}

export interface Hero {
  setSource: (source: Source) => void;
  follow: (index: number) => Promise<void>;
  dispose: () => void;
}

export function startHero(canvas: HTMLCanvasElement, slot: HTMLElement, tags: Partial<Record<TagName, HTMLElement>>, first: Source, bnb: HTMLImageElement, onPick: (index: number) => void): Hero {
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  const scene = new Scene();
  scene.add(new HemisphereLight("#fff8e6", "#e0a04a", 1.9));
  const sun = new DirectionalLight("#fff3d8", 2.7);
  sun.position.set(-5, 15, 11);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -14, right: 16, top: 13, bottom: -13, near: 1, far: 45 });
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.03;
  scene.add(sun);
  const ground = new Mesh(new PlaneGeometry(140, 90), new ShadowMaterial({ color: "#7a4406", opacity: 0.32 }));
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  const place = station(scene, bnb);
  const clouds = landscape(scene);
  const guests = [vehicle("hatch", CREAM, "A", TEAL), vehicle("van", TEAL, "B"), vehicle("pickup", CREAM, "C", RED)];
  guests.forEach((g, i) => scene.add(at(g.group, 0.2 + i * 3.3, 0.06, 0.1)));
  const yours = vehicle("sedan", RED, "YOU");
  const HOME = new Vector3(-2.1, 0.06, 3.7);
  scene.add(at(yours.group, HOME.x, HOME.y, HOME.z));
  const targets = guests.map((g) => g.group.position.clone().add(g.filler));
  const yourOut = HOME.clone().add(yours.filler);
  const hoses: Record<Source, Hose[]> = {
    wallet: targets.map((to, i) => hose(yourOut, to, RED, 3.0 + i * 0.72)),
    station: targets.map((to, i) => hose(place.pumpOut, to, INK, 2.1 + i * 0.35)),
  };
  const deposit = hose(yourOut, place.tankIn, RED, 5.0);
  const all = [...hoses.wallet, ...hoses.station, deposit];
  for (const h of all) scene.add(h.tube, h.nozzle, ...h.beads);

  const anchors: Record<TagName, Vector3> = {
    yours: HOME.clone().add(new Vector3(-0.1, 1.95, 0)),
    tank: new Vector3(6.5, 0, 4.75),
    pump: new Vector3(2, 0.1, 4.05),
    a: new Vector3(0.2, 2.15, 0.1),
    b: new Vector3(3.5, 2.4, 0.1),
    c: new Vector3(6.8, 2.15, 0.1),
  };
  const tracer = new Group();
  tracer.add(mesh(new SphereGeometry(0.24, 24, 18), new MeshStandardMaterial({ color: CREAM, emissive: new Color(CREAM), emissiveIntensity: 0.6 })), mesh(new TorusGeometry(0.36, 0.05, 10, 32), mat(INK)));
  tracer.visible = false;
  scene.add(tracer);

  const still = matchMedia("(prefers-reduced-motion: reduce)");
  const camera = new PerspectiveCamera(26, 1, 1, 120);
  const look = new Vector3(3.1, 2.0, 2);
  const drift = { x: 0, y: 0, px: 0, py: 0 };
  let source: Source = first;
  let visible = true;
  let frame = 0;
  const area = { x: 0, y: 0, w: 1, h: 1 };
  let hovered = -1;
  let story: gsap.core.Timeline | undefined;
  let chase: gsap.core.Timeline | undefined;

  const fit = (): void => {
    const whole = canvas.getBoundingClientRect();
    const room = slot.getBoundingClientRect();
    const w = Math.max(room.width, 1);
    const h = Math.max(room.height, 1);
    renderer.setSize(whole.width, whole.height, false);
    Object.assign(area, { x: canvas.offsetLeft, y: canvas.offsetTop, w: whole.width, h: whole.height });
    camera.aspect = w / h;
    camera.setViewOffset(w, h, whole.left - room.left, whole.top - room.top, whole.width, whole.height);
    camera.updateProjectionMatrix();
  };
  const wake = (): void => {
    if (!frame) frame = requestAnimationFrame(render);
  };
  const showHose = (h: Hose, seconds: number, offset: number): void => {
    const total = h.tube.geometry.index?.count ?? 0;
    h.tube.geometry.setDrawRange(0, Math.floor((total * h.state.shown) / 72) * 72);
    h.tube.visible = h.state.shown > 0.01;
    h.nozzle.visible = h.state.shown > 0.01;
    h.nozzle.position.copy(h.curve.getPointAt(Math.min(h.state.shown, 1)));
    h.beads.forEach((bead, i) => {
      const t = (seconds * 0.22 + i / 3 + offset) % 1;
      bead.visible = h.state.shown > 0.99 && !tracer.visible;
      bead.position.copy(h.curve.getPointAt(t));
    });
  };
  /** Real names, as page text pinned to the objects, so they stay sharp at any size. */
  const placeTags = (): void => {
    for (const [name, anchor] of Object.entries(anchors)) {
      const tag = tags[name as TagName];
      if (!tag) continue;
      const p = anchor.clone().project(camera);
      tag.style.transform = `translate(${(area.x + ((p.x + 1) / 2) * area.w).toFixed(1)}px, ${(area.y + ((1 - p.y) / 2) * area.h).toFixed(1)}px) translate(-50%, ${name === "pump" || name === "tank" ? "0" : "-100%"})`;
    }
  };
  const render = (now: number): void => {
    frame = 0;
    const s = still.matches ? 0 : now / 1000;
    all.forEach((h, i) => showHose(h, s, i * 0.17));
    place.sign.rotation.y = still.matches ? 0 : Math.sin(s * 0.7) * 0.75;
    place.flags.forEach((f, i) => { f.rotation.x = Math.sin(s * 3.2 + i * 0.9) * 0.35; });
    guests.forEach((g, i) => {
      g.body.position.y = Math.sin(s * 9 + i * 2) * 0.012 + (hovered === i ? 0.07 : 0);
    });
    clouds.position.x = Math.sin(s * 0.06) * 1.6;
    drift.x += (drift.px - drift.x) * 0.05;
    drift.y += (drift.py - drift.y) * 0.05;
    const half = Math.tan((camera.fov / 2) * (Math.PI / 180));
    const narrow = camera.aspect < 1.3;
    look.set(narrow ? 2.9 : 3.1, 2.6, 2);
    const distance = Math.max((narrow ? 7.4 : 6.9) / (half * camera.aspect), 5.5 / half);
    const yaw = -0.2 + drift.x * 0.16;
    const pitch = 0.37 - drift.y * 0.07;
    camera.position.set(look.x + Math.sin(yaw) * Math.cos(pitch) * distance, look.y + Math.sin(pitch) * distance, look.z + Math.cos(yaw) * Math.cos(pitch) * distance);
    camera.lookAt(look);
    tracer.children[1]?.lookAt(camera.position);
    placeTags();
    renderer.render(scene, camera);
    if (visible && !still.matches) wake();
  };

  const hideTracer = (): void => {
    chase?.kill();
    tracer.visible = false;
  };
  const plug = (list: Hose[], shown: number): gsap.core.Tween => gsap.to(list.map((h) => h.state), { shown, duration: shown ? 0.9 : 0.4, stagger: 0.12, ease: shown ? "power2.out" : "power2.in" });

  const setSource = (next: Source): void => {
    source = next;
    hideTracer();
    story?.kill();
    const direct = next === "wallet";
    if (still.matches) {
      for (const h of all) h.state.shown = direct === hoses.wallet.includes(h) ? 1 : 0;
      wake();
      return;
    }
    // Paid in first, paid out second: the order the money really moves.
    story = direct
      ? gsap.timeline().add(plug([...hoses.station, deposit], 0), 0).add(plug(hoses.wallet, 1), 0.6)
      : gsap.timeline().add(plug(hoses.wallet, 0), 0).add(plug([deposit], 1), 0.6)
        .to(place.tank.scale, { y: 1.12, duration: 0.18, yoyo: true, repeat: 3 }, 1.5)
        .add(plug(hoses.station, 1), 2.1);
    wake();
  };

  const follow = (index: number): Promise<void> => {
    const chosen = hoses[source][index];
    hideTracer();
    if (!chosen || still.matches) return Promise.resolve();
    // Finish the change first, so the hose is there to follow.
    story?.progress(1);
    const state = { t: 1 };
    tracer.visible = true;
    return new Promise((done) => {
      chase = gsap.timeline()
        .to(state, { t: 0, duration: 1.7, ease: "power1.inOut", onUpdate: () => { tracer.position.copy(chosen.curve.getPointAt(state.t)); } })
        .add(() => { tracer.visible = false; done(); })
        .to(source === "wallet" ? yours.body.position : place.globe.scale, source === "wallet" ? { z: 0.08, duration: 0.08, yoyo: true, repeat: 5 } : { x: 1.25, y: 1.25, duration: 0.16, yoyo: true, repeat: 3 });
    });
  };

  const ray = new Raycaster();
  const pick = (event: PointerEvent): number => {
    const r = canvas.getBoundingClientRect();
    ray.setFromCamera(new Vector2(((event.clientX - r.left) / r.width) * 2 - 1, 1 - ((event.clientY - r.top) / r.height) * 2), camera);
    return guests.findIndex((g) => ray.intersectObject(g.group, true).length > 0);
  };
  const move = (event: PointerEvent): void => {
    const r = canvas.getBoundingClientRect();
    drift.px = (event.clientX - r.left) / r.width - 0.5;
    drift.py = (event.clientY - r.top) / r.height - 0.5;
    hovered = pick(event);
    canvas.style.cursor = hovered >= 0 ? "pointer" : "";
  };
  const click = (event: PointerEvent): void => {
    const index = pick(event);
    if (index >= 0) onPick(index);
  };
  canvas.addEventListener("pointermove", move);
  canvas.addEventListener("click", click);
  const sizes = new ResizeObserver(() => { fit(); wake(); });
  sizes.observe(canvas);
  sizes.observe(slot);
  const seen = new IntersectionObserver(([entry]) => {
    visible = entry?.isIntersecting ?? true;
    if (visible) wake();
  });
  seen.observe(canvas);
  fit();
  // The first picture is already complete; only a change of payer is acted out.
  for (const h of all) h.state.shown = (first === "wallet") === hoses.wallet.includes(h) ? 1 : 0;
  wake();

  return {
    setSource,
    follow,
    dispose: () => {
      cancelAnimationFrame(frame);
      story?.kill();
      chase?.kill();
      sizes.disconnect();
      seen.disconnect();
      canvas.removeEventListener("pointermove", move);
      canvas.removeEventListener("click", click);
      scene.traverse((o) => {
        if (o instanceof Mesh) o.geometry.dispose();
      });
      renderer.dispose();
    },
  };
}
