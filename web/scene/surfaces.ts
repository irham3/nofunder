import * as THREE from "three";
import { Reflector } from "three/addons/objects/Reflector.js";

/** A repeatable random sequence, so the scene looks the same on every visit. */
export function sequence(seed: number): () => number {
  let state = seed;
  return () => (state = (state * 16_807) % 2_147_483_647) / 2_147_483_647;
}

export function drawnTexture(width: number, height: number, draw: (pen: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const pen = canvas.getContext("2d");
  if (pen) draw(pen);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

const OCTAVES = [[4, 0.5], [9, 0.27], [22, 0.14], [64, 0.09]] as const;
const smooth = (t: number): number => t * t * (3 - 2 * t);

/** Tiled value noise. Red holds broad patches for the puddles, green fine grain for the asphalt. */
export function noiseTexture(size: number, seed: number): THREE.DataTexture {
  const random = sequence(seed);
  const patches = new Float32Array(size * size);
  for (const [cells, weight] of OCTAVES) {
    const grid = Float32Array.from({ length: cells * cells }, random);
    const at = (x: number, y: number): number => grid[(y % cells) * cells + (x % cells)] ?? 0;
    for (let i = 0; i < patches.length; i++) {
      const x = ((i % size) / size) * cells;
      const y = (Math.floor(i / size) / size) * cells;
      const [left, up] = [Math.floor(x), Math.floor(y)];
      const [across, down] = [smooth(x - left), smooth(y - up)];
      const near = at(left, up) * (1 - across) + at(left + 1, up) * across;
      const far = at(left, up + 1) * (1 - across) + at(left + 1, up + 1) * across;
      patches[i] = (patches[i] ?? 0) + weight * (near * (1 - down) + far * down);
    }
  }
  const data = new Uint8Array(size * size * 4);
  patches.forEach((patch, i) => data.set([patch * 255, random() * 255, patch * 255, 255], i * 4));
  const texture = new THREE.DataTexture(data, size, size);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 8;
  texture.needsUpdate = true;
  return texture;
}

/** The sky behind the town, from dusk (0) to night (1). */
export function makeSky(): { mesh: THREE.Mesh; night: { value: number } } {
  const night = { value: 0 };
  const material = new THREE.ShaderMaterial({
    fog: false,
    depthWrite: false,
    uniforms: { night },
    vertexShader: `varying float h;
      void main() { h = position.y + 180.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
    fragmentShader: `uniform float night; varying float h;
      void main() {
        vec3 low = mix(vec3(.105, .108, .116), vec3(.03, .033, .04), night);
        vec3 high = mix(vec3(.014, .0155, .019), vec3(.012, .013, .016), night);
        gl_FragColor = vec4(mix(low, high, pow(smoothstep(0., 34., h), .62)), 1.);
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(700, 360), material);
  mesh.position.set(6, 181.2, -80);
  return { mesh, night };
}

/** Steel, glass and paint reflect this: a dark sky with three long lamps. */
export function makeSurroundings(renderer: THREE.WebGLRenderer): THREE.WebGLRenderTarget {
  const room = new THREE.Scene();
  room.add(new THREE.Mesh(new THREE.SphereGeometry(40, 32, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide,
    vertexShader: `varying float h;
      void main() { h = normalize(position).y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
    fragmentShader: `varying float h;
      void main() {
        vec3 c = mix(vec3(.30, .31, .33), vec3(.045, .05, .06), smoothstep(0., .5, h));
        gl_FragColor = vec4(mix(c, vec3(.02), smoothstep(0., -.08, h)), 1.);
      }`,
  })));
  const lamp = new THREE.MeshBasicMaterial({ color: new THREE.Color(9, 9, 9.27) });
  for (const z of [-3, 1.2, 5]) {
    const strip = new THREE.Mesh(new THREE.BoxGeometry(16, 0.1, 0.8), lamp);
    strip.position.set(0, 7, z);
    room.add(strip);
  }
  const generator = new THREE.PMREMGenerator(renderer);
  const target = generator.fromScene(room, 0.015);
  generator.dispose();
  return target;
}

/** A blurred mirror that shows through where the asphalt is wet. */
export function makePuddles(grain: THREE.Texture): Reflector {
  const mirror = new Reflector(new THREE.PlaneGeometry(90, 40), {
    textureWidth: 1024,
    textureHeight: 512,
    clipBias: 0.002,
    multisample: 0,
    shader: {
      name: "Puddles",
      uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null }, grain: { value: grain } },
      vertexShader: `uniform mat4 textureMatrix; varying vec4 p; varying vec3 w;
        void main() {
          p = textureMatrix * vec4(position, 1.);
          w = (modelMatrix * vec4(position, 1.)).xyz;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
        }`,
      fragmentShader: `uniform sampler2D tDiffuse, grain; varying vec4 p; varying vec3 w;
        void main() {
          float wet = smoothstep(.40, .62, texture2D(grain, w.xz * vec2(.045, .075)).r);
          float rough = texture2D(grain, w.xz * .8).g - .5;
          vec2 at = p.xy / p.w + vec2(rough * .004, rough * .012) * (1.6 - wet);
          float jitter = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - .5;
          vec3 c = vec3(0.); float total = 0.;
          for (int i = -4; i <= 4; i++) {
            float o = float(i) + jitter, k = exp(-o * o * .12);
            c += texture2D(tDiffuse, at + vec2(0., o * mix(.0085, .0018, wet))).rgb * k;
            total += k;
          }
          float edge = smoothstep(45., 26., abs(w.x - 6.)) * smoothstep(-22., -14., w.z);
          gl_FragColor = vec4(c / total, mix(.16, .62, wet) * edge);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    },
  });
  for (const material of [mirror.material].flat()) {
    material.transparent = true;
    material.depthWrite = false;
  }
  mirror.rotation.x = -Math.PI / 2;
  mirror.position.set(6, 0.012, -2);
  return mirror;
}

/** The last drops of rain, still falling past the edge of the roof. */
export function makeRain(random: () => number): { lines: THREE.LineSegments; time: { value: number } } {
  const count = 260;
  const position = new Float32Array(count * 6);
  const drop = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    const [x, y, z, pace] = [-14 + random() * 42, random() * 9, 1 + random() * 3, random()];
    position.set([x, y, z, x, y + 0.22, z], i * 6);
    drop.set([pace, y, pace, y], i * 4);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(position, 3));
  geometry.setAttribute("drop", new THREE.BufferAttribute(drop, 2));
  const time = { value: 0 };
  const lines = new THREE.LineSegments(geometry, new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { time },
    // Both ends of a drop wrap to the top together.
    vertexShader: `attribute vec2 drop; uniform float time; varying float a;
      void main() {
        vec3 p = position;
        p.y += mod(drop.y - time * (7. + drop.x * 3.), 9.) - drop.y;
        a = .10 + .10 * drop.x;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.);
      }`,
    fragmentShader: "varying float a; void main() { gl_FragColor = vec4(.8, .85, .9, a); }",
  }));
  lines.frustumCulled = false;
  return { lines, time };
}

export interface Hose {
  mesh: THREE.Mesh;
  /** How much of the hose is running, 0 to 1. */
  fill: { value: number };
  /** Where a traced payment is, 0 to 1. Below zero it is hidden. */
  pulse: { value: number };
  time: { value: number };
}

/** A rubber hose that lights up from its first point as money runs through it. */
export function makeHose(points: THREE.Vector3[], color: number, radius: number): Hose {
  const [fill, pulse, time] = [{ value: 0 }, { value: -1 }, { value: 0 }];
  const material = new THREE.ShaderMaterial({
    fog: false,
    uniforms: { fill, pulse, time, tint: { value: new THREE.Color(color) } },
    vertexShader: `varying vec2 u; varying vec3 n;
      void main() { u = uv; n = normalize(normalMatrix * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
    fragmentShader: `uniform float fill, pulse, time; uniform vec3 tint; varying vec2 u; varying vec3 n;
      void main() {
        float rim = pow(max(dot(n, normalize(vec3(-.2, .9, .5))), 0.), 3.);
        float run = .5 + .5 * smoothstep(.55, 1., sin((u.x * 9. - time * 2.2) * 3.1416));
        vec3 rubber = vec3(.035, .038, .043) + rim * .16;
        vec3 lit = tint * (.62 + .25 * n.y + .38 * run) + rim * .12;
        vec3 c = mix(rubber, lit, step(u.x, fill));
        c = mix(c, vec3(1.), smoothstep(.05, .0, abs(u.x - pulse)) * step(0., pulse));
        gl_FragColor = vec4(c, 1.);
        #include <colorspace_fragment>
      }`,
  });
  const path = new THREE.CatmullRomCurve3(points, false, "centripetal");
  return { mesh: new THREE.Mesh(new THREE.TubeGeometry(path, 90, radius, 10), material), fill, pulse, time };
}
