// The hero in 3D: your wallet, the confidential balance, and three new wallets.
// "Direct" lays a rail from you to each of them. "Nofunder" breaks every rail at the vault.
import {
  AmbientLight, CatmullRomCurve3, CircleGeometry, Color, CylinderGeometry, DirectionalLight, Group, Mesh,
  MeshStandardMaterial, PerspectiveCamera, PlaneGeometry, Scene, ShadowMaterial, TorusGeometry, TubeGeometry, Vector3, WebGLRenderer,
} from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";

export type Path = "direct" | "nofunder";

const INK = new Color("#141511");
const IVORY = new Color("#fbf7ea");
const AMBER = new Color("#e8a13a");
const RED = new Color("#b3361b");

const paint = (color: Color, roughness = 0.45): MeshStandardMaterial => new MeshStandardMaterial({ color, roughness, metalness: 0.15 });

function solid(geometry: CylinderGeometry | RoundedBoxGeometry | TorusGeometry, material: MeshStandardMaterial): Mesh {
  const mesh = new Mesh(geometry, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

interface Rail {
  curve: CatmullRomCurve3;
  mesh: Mesh<TubeGeometry, MeshStandardMaterial>;
  coin: Mesh;
  period: number;
}

const COIN = new CylinderGeometry(0.52, 0.52, 0.18, 40);

function rail(points: Vector3[], color: Color, coin: Color, period: number): Rail {
  const curve = new CatmullRomCurve3(points, false, "catmullrom", 0.2);
  const mesh = new Mesh(new TubeGeometry(curve, 90, 0.07, 10), paint(color));
  mesh.castShadow = true;
  const token = solid(COIN, paint(coin, 0.3));
  return { curve, mesh, coin: token, period };
}

const HOME = new Vector3(-4.6, 0.5, 0.9);
const ENDS = [new Vector3(4.4, 0.35, -2.8), new Vector3(5, 0.35, 0.2), new Vector3(4.2, 0.35, 3)];
const lift = (a: Vector3, b: Vector3, height: number): Vector3 => a.clone().lerp(b, 0.5).setY(height);

function wallet(position: Vector3, radius: number, body: Color): { group: Group; fill: Mesh } {
  const group = new Group();
  group.position.copy(position);
  const base = solid(new CylinderGeometry(radius, radius, 0.55, 48), paint(body));
  const rim = solid(new TorusGeometry(radius * 0.72, 0.09, 12, 48), paint(body === INK ? AMBER : INK));
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.3;
  const fill = new Mesh(new CircleGeometry(radius * 0.6, 40), paint(AMBER, 0.3));
  fill.rotation.x = -Math.PI / 2;
  fill.position.y = 0.29;
  group.add(base, rim, fill);
  return { group, fill };
}

function build(scene: Scene) {
  scene.add(new AmbientLight(0xffffff, 1.5));
  const sun = new DirectionalLight(0xffffff, 2.4);
  sun.position.set(-5, 11, 6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -11, right: 11, top: 11, bottom: -11 });
  sun.shadow.radius = 6;
  scene.add(sun);

  const floor = new Mesh(new PlaneGeometry(60, 60), new ShadowMaterial({ opacity: 0.22 }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  const you = wallet(HOME, 1.05, INK);
  const targets = ENDS.map((end) => wallet(end, 0.72, IVORY));
  scene.add(you.group, ...targets.map((t) => t.group));

  const vault = new Group();
  const block = solid(new RoundedBoxGeometry(1.5, 3.6, 5.6, 6, 0.28), paint(INK, 0.3));
  block.position.y = 1.8;
  const seam = solid(new RoundedBoxGeometry(1.56, 0.16, 5.66, 4, 0.05), paint(AMBER, 0.2));
  seam.position.y = 2.6;
  vault.add(block, seam);
  scene.add(vault);

  const direct = ENDS.map((end, i) => rail([HOME, lift(HOME, end, 1.7), end], RED, RED, 3.4 + i * 0.5));
  const inbound = rail([HOME, lift(HOME, new Vector3(-0.7, 0, 0), 1.2), new Vector3(-0.7, 0.9, 0)], INK, IVORY, 3.2);
  const outbound = ENDS.map((end, i) => {
    const exit = new Vector3(0.7, [2.9, 1.9, 1.1][i] ?? 1.5, [-1.9, -0.2, 1.8][i] ?? 0);
    return rail([exit, lift(exit, end, exit.y + 0.5), end], INK, IVORY, 4.6 + i * 1.7);
  });
  const rails = [...direct, inbound, ...outbound];
  for (const r of rails) scene.add(r.mesh, r.coin);
  return { vault, direct, hidden: [inbound, ...outbound], rails, targets, anchors: [HOME, new Vector3(0, 5.5, 0), ENDS[2] ?? HOME] };
}

/** Draws the rail up to `shown` (0 to 1) and runs its coin along the drawn part. */
function run(r: Rail, shown: number, seconds: number, offset: number): number {
  const total = r.mesh.geometry.index?.count ?? 0;
  r.mesh.geometry.setDrawRange(0, Math.floor((total * shown) / 60) * 60);
  const travel = (seconds / r.period + offset) % 1;
  const progress = Math.min(travel / 0.6, 1);
  r.coin.visible = shown > 0.98 && travel < 0.6;
  r.coin.position.copy(r.curve.getPoint(progress)).y += 0.24;
  r.coin.rotation.set(seconds * 2.2, 0, 0.5);
  return travel;
}

export interface Hero {
  set: (path: Path) => void;
}

export function startScene(canvas: HTMLCanvasElement, labels: HTMLElement[], initial: Path): Hero {
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.shadowMap.enabled = true;
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  const scene = new Scene();
  const camera = new PerspectiveCamera(30, 1, 0.1, 100);
  const world = build(scene);
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  const look = new Vector3(0, 0.9, 0);
  const pointer = { x: 0, y: 0 };
  const eased = { x: 0, y: 0 };
  let goal = initial === "nofunder" ? 1 : 0;
  let mix = goal;
  let visible = true;
  let frame = 0;
  let last = 0;

  const render = (now: number): void => {
    frame = 0;
    const seconds = still.matches ? 1.4 : now / 1000;
    const step = still.matches ? 1 : Math.min((now - last) / 900, 0.05);
    last = now;
    mix += Math.sign(goal - mix) * Math.min(Math.abs(goal - mix), step);
    const eas = mix * mix * (3 - 2 * mix);
    // The vault grows out of the floor; the floor only catches shadows, so it cannot hide a sunken one.
    world.vault.visible = eas > 0.01;
    world.vault.scale.y = Math.max(eas, 0.01);
    world.direct.forEach((r, i) => run(r, Math.max(1 - eas * 2, 0), seconds, i * 0.33));
    world.hidden.forEach((r, i) => {
      const travel = run(r, Math.max(eas * 2 - 1, 0), seconds, i * 0.27);
      const target = world.targets[i - 1];
      // A wallet fills when its coin lands and drains until the next one.
      if (target && eas > 0.9) target.fill.scale.setScalar(travel < 0.6 ? 0.05 : 1 - (travel - 0.6) * 2.2);
    });
    if (eas < 0.5) for (const t of world.targets) t.fill.scale.setScalar(1);

    eased.x += (pointer.x - eased.x) * 0.06;
    eased.y += (pointer.y - eased.y) * 0.06;
    const distance = 19 * Math.max(1, 1.35 / camera.aspect);
    camera.position.set(eased.x * 2.4, distance * 0.55 - eased.y, distance * 0.83);
    camera.lookAt(look);
    renderer.render(scene, camera);

    const points = [world.anchors[0], world.anchors[1], world.anchors[2]];
    labels.forEach((label, i) => {
      const point = points[i]?.clone();
      if (!point) return;
      if (i !== 1) point.y -= 1.1;
      point.project(camera);
      label.style.transform = `translate(-50%, 0) translate(${((point.x + 1) / 2) * canvas.clientWidth}px, ${((1 - point.y) / 2) * canvas.clientHeight}px)`;
      label.style.opacity = i === 1 ? String(eas) : "1";
    });
    if (visible && !still.matches) frame = requestAnimationFrame(render);
  };
  const wake = (): void => {
    if (!frame) frame = requestAnimationFrame(render);
  };

  new ResizeObserver(() => {
    renderer.setSize(canvas.clientWidth, canvas.clientHeight, false);
    camera.aspect = canvas.clientWidth / Math.max(canvas.clientHeight, 1);
    camera.updateProjectionMatrix();
    wake();
  }).observe(canvas);
  new IntersectionObserver(([entry]) => {
    visible = entry?.isIntersecting ?? true;
    if (visible) wake();
  }).observe(canvas);
  canvas.addEventListener("pointermove", (event) => {
    pointer.x = event.offsetX / canvas.clientWidth - 0.5;
    pointer.y = event.offsetY / canvas.clientHeight - 0.5;
  });
  still.addEventListener("change", wake);

  return {
    set: (path) => {
      goal = path === "nofunder" ? 1 : 0;
      wake();
    },
  };
}
