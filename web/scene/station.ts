import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { RectAreaLightUniformsLib } from "three/addons/lights/RectAreaLightUniformsLib.js";
import type { Reflector } from "three/addons/objects/Reflector.js";
import { makeCar, type Car } from "./car.ts";
import type { Layout, StationState, View } from "./state.ts";
import { drawnTexture, makeHose, makePuddles, makeRain, makeSky, makeSurroundings, noiseTexture, sequence, type Hose } from "./surfaces.ts";

export interface Logos {
  bnb: CanvasImageSource;
  near: CanvasImageSource;
}
/** Things a label can be pinned to. */
export type Landmark = "you" | "tank";

const ORANGE = 0xff7a1a;
const WHITE = 0xeef1f5;
/** The middle of each bay. A bay is six metres wide. */
const BAYS = [3, 9, 15] as const;
const PUMP = -2.12;
const DISTANCE = 24;
const EYE = 3.7;
const DISPLAY = '"Red Hat Display Variable"';
const MONO = '"Red Hat Mono Variable"';

const v = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);
const standard = (color: number, metalness: number, roughness: number, extra: THREE.MeshStandardMaterialParameters = {}): THREE.MeshStandardMaterial =>
  new THREE.MeshStandardMaterial({ color, metalness, roughness, ...extra });
const paint = (color: number): THREE.MeshPhysicalMaterial =>
  new THREE.MeshPhysicalMaterial({ color, metalness: 0.55, roughness: 0.38, clearcoat: 1, clearcoatRoughness: 0.06 });

type Size = readonly [width: number, height: number, depth: number];
type Place = readonly [x: number, y: number, z: number];
function box(parent: THREE.Object3D, [width, height, depth]: Size, material: THREE.Material, place: Place, radius = 0): THREE.Mesh {
  const geometry = radius > 0 ? new RoundedBoxGeometry(width, height, depth, 4, radius) : new THREE.BoxGeometry(width, height, depth);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(...place);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

interface Pump {
  pen: CanvasRenderingContext2D | null;
  texture: THREE.CanvasTexture;
  /** What the screen shows, so it is only drawn again when it changes. */
  shown: string;
}
interface Bay {
  car: Car;
  pump: Pump;
  panel: THREE.MeshBasicMaterial;
  area: THREE.RectAreaLight;
  spot: THREE.SpotLight;
}
interface Tween {
  length: number;
  elapsed: number;
  step: (t: number) => void;
  done: () => void;
}
interface Hoses {
  inlet: Hose;
  drops: Hose[];
  direct: Hose[];
}

/** A filling station at dusk. Its state is set from outside; it only draws. */
export class Station {
  paused = false;
  layout: Layout;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly surroundings: THREE.WebGLRenderTarget;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(30, 1, 0.1, 200);
  private readonly materials = {
    steel: standard(0xaeb3ba, 0.95, 0.34),
    slab: standard(0x33373d, 0.75, 0.42),
    white: standard(0xc9ccd1, 0.25, 0.45),
    trim: standard(0x0b0c0e, 0.3, 0.5),
    glass: new THREE.MeshPhysicalMaterial({ color: 0x07090b, metalness: 0.2, roughness: 0.05, clearcoat: 1 }),
    tyre: standard(0x0c0d0e, 0, 0.85),
    rim: standard(0x9da2a9, 1, 0.28),
  };
  private readonly sky = makeSky();
  private readonly rain = makeRain(sequence(23));
  private readonly puddles: Reflector;
  private readonly shopGlow = new THREE.MeshBasicMaterial();
  private readonly moon = new THREE.DirectionalLight(0xc6cfdd, 1);
  private readonly fill = new THREE.HemisphereLight(0xaeb6c2, 0x1a1b1e, 0.55);
  private readonly yard = new THREE.SpotLight(0xe9eef7, 120, 18, 0.7, 0.9, 1.7);
  private readonly fog = new THREE.Fog(0x24272c, 34, 95);
  private readonly bays: Bay[];
  private readonly you: Car;
  private readonly tank = new THREE.Group();
  private readonly level: THREE.Mesh;
  private readonly pipes = new THREE.Group();
  private readonly tweens = new Set<Tween>();
  private readonly logos: Logos;
  private hoses: Hoses;
  private view: View | null = null;
  private time = 0;

  constructor(canvas: HTMLCanvasElement, logos: Logos, layout: Layout) {
    this.logos = logos;
    this.layout = layout;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    RectAreaLightUniformsLib.init();
    this.surroundings = makeSurroundings(this.renderer);
    this.scene.environment = this.surroundings.texture;
    this.scene.environmentIntensity = 0.5;
    this.scene.fog = this.fog;

    this.moon.position.set(-14, 9, 14);
    this.scene.add(this.sky.mesh, this.rain.lines, this.moon, this.fill, this.yard, this.yard.target, this.tank, this.pipes);
    this.buildTown();
    this.puddles = this.buildGround();
    this.level = this.buildTank();
    this.bays = this.buildCanopy();
    this.you = makeCar("sedan", paint(0xd5d8dc), this.materials);
    this.scene.add(this.you.body);
    this.hoses = this.arrange(layout);
  }

  /** Town and shop are setting: they stand for nothing, so they stay dark. */
  private buildTown(): void {
    const random = sequence(7);
    const wall = new THREE.MeshBasicMaterial({ color: 0x1a1c20, fog: false });
    const window = new THREE.MeshBasicMaterial({ color: 0x565b62, fog: false });
    for (let i = 0; i < 46; i++) {
      const height = 1.2 + random() * random() * 4.6;
      const x = -78 + i * 3.8 + random() * 2;
      box(this.scene, [2 + random() * 4, height, 1], wall, [x, height / 2, -70]);
      if (random() < 0.35) continue;
      for (let lit = 0; lit < 3; lit++) box(this.scene, [0.16, 0.2, 0.1], window, [x + random() * 2 - 1, 0.6 + random() * height * 0.8, -69.4]);
    }
    box(this.scene, [17, 3.3, 3], standard(0x24272b, 0.1, 0.8), [9.4, 1.65, -10]);
    box(this.scene, [17.4, 0.28, 3.5], standard(0x3a3e44, 0.4, 0.5), [9.4, 3.4, -9.9]);
    for (let i = 0; i < 6; i++) box(this.scene, [2.38, 1.9, 0.06], this.shopGlow, [3.2 + i * 2.45, 1.35, -8.47]);
    const goods = new THREE.MeshBasicMaterial({ color: 0x1d2023 });
    for (let i = 0; i < 27; i++) {
      const [x, y] = [2.8 + (i % 9) * 1.66, 0.72 + Math.floor(i / 9) * 0.42];
      box(this.scene, [1.3, 0.03, 0.04], goods, [x, y, -8.42]);
      for (let item = 0; item < 6; item++) {
        if (random() > 0.25) box(this.scene, [0.1 + random() * 0.1, 0.14 + random() * 0.18, 0.04], goods, [x - 0.5 + item * 0.2, y + 0.11, -8.42]);
      }
    }
  }

  private buildGround(): Reflector {
    const grain = noiseTexture(512, 11);
    const bumps = grain.clone();
    bumps.repeat.set(26, 18);
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(240, 160), standard(0x2b2e33, 0, 0.82, { bumpMap: bumps, bumpScale: 1.6, envMapIntensity: 0.35 }));
    ground.rotation.x = -Math.PI / 2;
    ground.position.z = -30;
    ground.receiveShadow = true;
    const puddles = makePuddles(grain);
    this.scene.add(ground, puddles);
    const chalk = new THREE.MeshStandardMaterial({ color: 0x9da1a7, roughness: 0.7, transparent: true, opacity: 0.55 });
    for (const x of [0, 6, 12, 18]) {
      const line = new THREE.Mesh(new THREE.PlaneGeometry(0.1, 5.4), chalk);
      line.rotation.x = -Math.PI / 2;
      line.position.set(x, 0.006, 1.6);
      this.scene.add(line);
    }
    return puddles;
  }

  /** The private balance: a closed steel vessel with a sight glass. */
  private buildTank(): THREE.Mesh {
    const { steel, slab, trim } = this.materials;
    const profile = [[0, 0.5], [0.55, 0.52], [0.85, 0.68], [0.98, 0.95], [1, 1.2], [1, 3.35], [0.97, 3.6], [0.82, 3.84], [0.5, 4.02], [0, 4.08]] as const;
    const outline = new THREE.SplineCurve(profile.map(([x, y]) => new THREE.Vector2(x, y))).getPoints(70);
    const shell = new THREE.Mesh(new THREE.LatheGeometry(outline, 72), standard(0x9a9fa6, 0.92, 0.36));
    shell.castShadow = true;
    shell.receiveShadow = true;
    this.tank.add(shell);
    for (const y of [1.12, 2.24, 3.36]) {
      const band = new THREE.Mesh(new THREE.TorusGeometry(1.004, 0.022, 8, 72), steel);
      band.rotation.x = Math.PI / 2;
      band.position.y = y;
      this.tank.add(band);
    }
    for (let i = 0; i < 4; i++) {
      const angle = Math.PI / 4 + (i * Math.PI) / 2;
      box(this.tank, [0.12, 0.95, 0.12], slab, [Math.cos(angle) * 0.78, 0.47, Math.sin(angle) * 0.78]);
    }
    const badge = drawnTexture(180, 180, (pen) => pen.drawImage(this.logos.near, 0, 0, 180, 180));
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.62), new THREE.MeshBasicMaterial({ map: badge, toneMapped: false, color: 0xd8d8d8 }));
    plate.position.set(-0.22, 2.3, 1.03);
    this.tank.add(plate);
    box(this.tank, [0.16, 1.9, 0.1], trim, [0.5, 2.25, 0.92], 0.04);
    const level = box(this.tank, [0.07, 1.7, 0.05], new THREE.MeshBasicMaterial({ color: 0xe9edf2 }), [0.5, 2.25, 0.97], 0.02);
    level.castShadow = false;
    return level;
  }

  private buildCanopy(): Bay[] {
    const { white, trim, steel } = this.materials;
    const roof = new THREE.Group();
    roof.position.z = -1.9;
    this.scene.add(roof);
    box(roof, [18.1, 0.62, 6], white, [9.05, 4.86, -0.6], 0.05);
    box(roof, [17.9, 0.06, 5.8], trim, [9.05, 4.53, -0.6]);
    const name = drawnTexture(2976, 100, (pen) => {
      pen.fillStyle = "#c3c6cb";
      pen.fillRect(0, 0, 2976, 100);
      const shade = pen.createLinearGradient(0, 0, 0, 100);
      shade.addColorStop(0, "#fff5");
      shade.addColorStop(0.3, "#fff0");
      shade.addColorStop(1, "#0004");
      pen.fillStyle = shade;
      pen.fillRect(0, 0, 2976, 100);
      pen.fillStyle = "#0002";
      for (let seam = 0; seam < 2976; seam += 480) pen.fillRect(seam, 0, 3, 100);
      pen.fillStyle = "#15171a";
      pen.textBaseline = "middle";
      pen.font = `800 62px ${DISPLAY}`;
      pen.fillText("Nofunder", 68, 54);
    });
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(18, 0.6), standard(0xffffff, 0.2, 0.5, { map: name }));
    sign.position.set(9.05, 4.86, 2.405);
    roof.add(sign);
    for (const x of [0.45, 6, 12, 17.55]) box(roof, [0.3, 4.5, 0.36], steel, [x, 2.25, 0.1], 0.04);

    const bodies = [["sedan", 0x54595f], ["wagon", 0x3e4247], ["hatch", 0x6b7077]] as const;
    return bodies.map(([kind, color], i) => {
      const x = BAYS[i] ?? 0;
      const panel = new THREE.MeshBasicMaterial();
      for (const z of [-1.4, 1.2]) box(roof, [4.2, 0.05, 0.5], panel, [x, 4.49, z]).castShadow = false;
      const area = new THREE.RectAreaLight(0xf3f6ff, 7, 4.2, 1.1);
      area.position.set(x, 4.44, 1.5);
      area.rotation.x = -Math.PI / 2;
      const spot = new THREE.SpotLight(0xf3f6ff, 105, 14, 0.92, 0.9, 1.7);
      spot.position.set(x, 4.4, 2.2);
      spot.target.position.set(x, 0, 2.6);
      spot.castShadow = true;
      spot.shadow.mapSize.set(1024, 1024);
      spot.shadow.radius = 5;
      spot.shadow.bias = -0.0006;
      spot.shadow.normalBias = 0.02;
      roof.add(area, spot, spot.target);
      const car = makeCar(kind, paint(color), this.materials);
      car.body.position.set(x + 0.75, 0, 0.75);
      this.scene.add(car.body);
      return { car, pump: this.buildPump(x + PUMP), panel, area, spot };
    });
  }

  private buildPump(x: number): Pump {
    const { slab, glass, steel, trim } = this.materials;
    const group = new THREE.Group();
    group.position.set(x, 0, -0.35);
    this.scene.add(group);
    box(group, [1.5, 0.16, 1.3], standard(0x5b6067, 0.1, 0.8), [0.05, 0.08, 0], 0.05);
    box(group, [1, 2.25, 0.62], slab, [0, 1.28, 0], 0.07);
    box(group, [0.88, 1.02, 0.04], glass, [0, 1.76, 0.31], 0.02);
    box(group, [0.88, 0.62, 0.03], steel, [0, 0.72, 0.31], 0.02);
    box(group, [0.14, 0.5, 0.2], trim, [0.58, 1.2, 0.1], 0.03);
    box(group, [0.1, 0.32, 0.12], steel, [0.62, 1.28, 0.22], 0.03).rotation.z = -0.25;
    let pen: CanvasRenderingContext2D | null = null;
    const texture = drawnTexture(352, 400, (context) => {
      pen = context;
    });
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.84, 0.955), new THREE.MeshBasicMaterial({ map: texture, toneMapped: false }));
    screen.position.set(0, 1.76, 0.336);
    group.add(screen);
    return { pen, texture, shown: "" };
  }

  private showAmount(pump: Pump, bnb: number): void {
    const text = bnb.toFixed(4).slice(1);
    if (!pump.pen || pump.shown === text) return;
    pump.shown = text;
    pump.pen.fillStyle = "#08090b";
    pump.pen.fillRect(0, 0, 352, 400);
    pump.pen.fillStyle = text === ".0000" ? "#6d737b" : "#ff7a1a";
    pump.pen.textAlign = "center";
    pump.pen.font = `600 82px ${MONO}`;
    pump.pen.fillText(text, 176, 128);
    pump.pen.font = `700 46px ${DISPLAY}`;
    pump.pen.fillText("BNB", 176, 196);
    pump.pen.drawImage(this.logos.bnb, 130, 246, 92, 92);
    pump.texture.needsUpdate = true;
  }

  /** On phones your car and the tank stand in front of the roof, because there is no room beside it. */
  setLayout(layout: Layout): void {
    if (layout === this.layout) return;
    this.layout = layout;
    for (const { mesh } of [this.hoses.inlet, ...this.hoses.drops, ...this.hoses.direct]) {
      mesh.removeFromParent();
      mesh.geometry.dispose();
      for (const material of [mesh.material].flat()) material.dispose();
    }
    this.pipes.clear();
    this.hoses = this.arrange(layout);
  }

  private arrange(layout: Layout): Hoses {
    const wide = layout === "wide";
    const you = this.you.body.position.set(wide ? -5.15 : 5.2, 0, wide ? 1.2 : 9.4);
    this.tank.position.set(wide ? -1.45 : 12.6, 0, wide ? -0.6 : 9);
    this.tank.scale.setScalar(wide ? 1 : 0.6);
    this.yard.position.set(wide ? -5 : 7, 8, wide ? 6 : 12);
    this.yard.target.position.set(wide ? -4 : 8, 0, wide ? 0 : 5.5);
    if (wide) this.buildPipes();

    const hose = (points: THREE.Vector3[], color: number, radius: number): Hose => {
      const made = makeHose(points, color, radius);
      this.scene.add(made.mesh);
      return made;
    };
    const ports = this.bays.map(({ car }) => car.port.clone().add(car.body.position));
    this.renderer.shadowMap.needsUpdate = true;
    return {
      inlet: hose(
        wide
          ? [v(you.x + 2.02, 0.62, you.z), v(you.x + 2.25, 0.3, you.z + 0.1), v(-2.7, 0.06, 1.1), v(-1.9, 0.1, 0.75), v(-1.62, 0.5, 0.25), v(-1.55, 0.75, 0.15)]
          : [v(you.x + 2.05, 0.62, 9.4), v(you.x + 2.5, 0.15, 9.6), v(9.2, 0.07, 9.8), v(11.4, 0.1, 9.7), v(12.4, 0.42, 9.3)],
        WHITE, 0.05,
      ),
      drops: ports.map((port, i) => {
        const x = (BAYS[i] ?? 0) - 1.5;
        return hose([v(x, 1.42, -0.1), v(x + 0.02, 1.1, 0.3), v(x - 0.06, 0.42, 1), v(x + 0.1, 0.3, 1.5), v(port.x - 0.22, 0.62, port.z + 0.5), v(port.x - 0.02, port.y, port.z + 0.02)], ORANGE, 0.045);
      }),
      direct: ports.map((port, i) => {
        const lane = wide ? 2.55 + (2 - i) * 0.42 : 3 + (2 - i) * 0.7;
        const start = wide ? v(you.x + 1.95, 0.66, you.z + 0.1 * i) : v(you.x + 0.6 + i * 0.5, 0.95, you.z - 0.9);
        return hose([
          start,
          v(start.x + 0.35, 0.22, start.z + (wide ? 0.6 : -0.3)),
          v(start.x + (wide ? 1.3 : 0.8), 0.09, lane),
          v((start.x + port.x) / 2 + (wide ? 1 : 0), 0.09, lane + 0.1),
          v(port.x - 0.9, 0.09, lane),
          v(port.x - 0.3, 0.4, port.z + 0.7),
          v(port.x - 0.02, port.y, port.z + 0.02),
        ], WHITE, 0.05);
      }),
    };
  }

  /** The steel line from the vessel, under the roof, down to each pump. */
  private buildPipes(): void {
    const runs = [
      [v(-1.45, 4.1, -1.2), v(-1.45, 4.3, -1.5), v(-1.2, 4.32, -1.5), v(16, 4.32, -1.5)],
      ...BAYS.map((x) => [v(x + PUMP, 4.32, -1.5), v(x + PUMP, 4.25, -0.4), v(x + PUMP, 2.3, -0.4)]),
    ];
    for (const points of runs) {
      const pipe = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points, false, "catmullrom", 0.05), 40, 0.05, 10), this.materials.steel);
      pipe.castShadow = true;
      this.pipes.add(pipe);
    }
  }

  /** One metre at the front of the bays is exactly `unit` pixels, so a table on the page can stand on the roof. */
  setView(view: View): void {
    const { x0, unit, ground, width, height } = view;
    if (this.view?.width !== width || this.view.height !== height) this.renderer.setSize(width, height, false);
    this.view = view;
    const { camera } = this;
    const near = 0.5;
    const scale = near / DISTANCE;
    const left = -x0 / unit;
    const right = (width - x0) / unit;
    const eye = (left + right) / 2;
    camera.position.set(eye, EYE, DISTANCE);
    camera.near = near;
    camera.projectionMatrix.makePerspective((left - eye) * scale, (right - eye) * scale, (ground / unit - EYE) * scale, ((ground - height) / unit - EYE) * scale, near, 200, camera.coordinateSystem);
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    camera.updateMatrixWorld();
  }

  /** Where a label belongs on the canvas: above the object, or on the ground in front of it on phones. */
  locate(landmark: Landmark): { x: number; y: number } {
    const { x, z } = landmark === "you" ? this.you.body.position : this.tank.position;
    const above = landmark === "you" ? 1.62 : 4.2;
    const point = (this.layout === "wide" ? v(x, above, z) : v(x, 0, z + 1.1)).project(this.camera);
    return { x: ((point.x + 1) / 2) * (this.view?.width ?? 0), y: ((1 - point.y) / 2) * (this.view?.height ?? 0) };
  }

  set({ power, night, level, inlet, you, drops, direct }: StationState): void {
    this.sky.night.value = night;
    this.moon.intensity = 0.8 - 0.55 * night;
    this.fill.intensity = 0.42 - 0.22 * night;
    this.shopGlow.color.setScalar(0.115 - 0.05 * night);
    this.fog.color.setRGB(0.026 - 0.022 * night, 0.028 - 0.024 * night, 0.033 - 0.028 * night);
    const height = Math.max(0.001, level);
    this.level.scale.y = height;
    this.level.position.y = 1.4 + 0.85 * height;
    this.hoses.inlet.fill.value = inlet;
    this.you.lamp.color.setScalar(you);
    this.bays.forEach(({ car, pump, panel, area, spot }, i) => {
      const [paid, sent] = [drops[i] ?? 0, direct[i] ?? 0];
      panel.color.setScalar(0.07 + power * 2.4);
      area.intensity = 0.4 + 10 * power;
      spot.intensity = 3 + 330 * power;
      car.lamp.color.setScalar(0.03 + 0.97 * Math.max(0, paid * 3 - 2, sent * 3 - 2));
      this.showAmount(pump, 0.002 * paid);
      const [fromPump, fromYou] = [this.hoses.drops[i], this.hoses.direct[i]];
      if (fromPump) fromPump.fill.value = paid;
      if (!fromYou) return;
      fromYou.fill.value = sent;
      fromYou.mesh.visible = sent > 0;
    });
  }

  /** Calls `step` with 0 to 1. Resolves at the end, or as soon as something else takes over. */
  tween(length: number, step: (t: number) => void): Promise<void> {
    return new Promise((done) => this.tweens.add({ length, elapsed: 0, step, done }));
  }

  stop(): void {
    for (const tween of this.tweens) tween.done();
    this.tweens.clear();
    for (const { pulse } of [...this.hoses.drops, ...this.hoses.direct]) pulse.value = -1;
  }

  /** Follows one payment back from the new wallet to whoever sent it. */
  async trace(wallet: number, direct: boolean): Promise<void> {
    const pulse = (direct ? this.hoses.direct : this.hoses.drops)[wallet]?.pulse;
    if (!pulse) return;
    await this.tween(direct ? 1100 : 750, (t) => {
      pulse.value = t < 1 ? 1 - THREE.MathUtils.smoothstep(t, 0, 1) : -1;
    });
  }

  draw(seconds: number): void {
    for (const tween of this.tweens) {
      tween.elapsed += seconds * 1000;
      const t = Math.min(1, tween.elapsed / tween.length);
      tween.step(t);
      if (t < 1) continue;
      this.tweens.delete(tween);
      tween.done();
    }
    if (!this.paused) {
      this.time += seconds;
      this.rain.time.value = this.time;
      for (const { time } of [this.hoses.inlet, ...this.hoses.drops, ...this.hoses.direct]) time.value = this.time;
    }
    this.renderer.render(this.scene, this.camera);
  }

  dispose(): void {
    this.stop();
    this.scene.traverse((object) => {
      if (!(object instanceof THREE.Mesh || object instanceof THREE.LineSegments)) return;
      object.geometry.dispose();
      for (const material of [object.material].flat()) {
        for (const value of Object.values(material)) if (value instanceof THREE.Texture) value.dispose();
        material.dispose();
      }
    });
    this.puddles.dispose();
    this.surroundings.dispose();
    this.renderer.dispose();
  }
}
