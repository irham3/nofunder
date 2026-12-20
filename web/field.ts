// The hero diagram: your wallet pays into one confidential balance, and new wallets are paid out of it
// at other heights and other times. No line runs from one side to the other.

const INK = "#e9e7df";
const ACCENT = "#e8a13a";
const FRAME_MS = 1000 / 30;

interface Scene {
  context: CanvasRenderingContext2D;
  width: number;
  height: number;
  narrow: boolean;
}

function line({ context }: Scene, y: number, from: number, to: number, alpha: number): void {
  context.globalAlpha = alpha;
  context.fillStyle = INK;
  context.fillRect(from, Math.round(y), to - from, 2);
}

function packet({ context }: Scene, x: number, y: number, colour: string): void {
  context.globalAlpha = 1;
  context.fillStyle = colour;
  context.fillRect(x - 9, y - 4, 18, 10);
}

/** A wallet node. `gas` fills it from the centre: a drop lands, then slowly runs down. */
function node({ context }: Scene, x: number, y: number, radius: number, colour: string, gas: number): void {
  context.globalAlpha = 1;
  context.fillStyle = colour;
  context.strokeStyle = colour;
  context.lineWidth = 2;
  context.beginPath();
  context.arc(x, y, radius, 0, Math.PI * 2);
  context.stroke();
  context.beginPath();
  context.arc(x, y, radius * gas, 0, Math.PI * 2);
  context.fill();
}

function label({ context, narrow }: Scene, text: string, x: number, y: number, colour: string): void {
  context.globalAlpha = 1;
  context.fillStyle = colour;
  context.textAlign = "center";
  context.font = `600 ${narrow ? 12 : 15}px "Atkinson Hyperlegible Next Variable", sans-serif`;
  context.fillText(text, x, y);
}

function draw(scene: Scene, seconds: number): void {
  const { context, width, height, narrow } = scene;
  context.clearRect(0, 0, width, height);
  // Faint ledger ruling across the whole width: the public record everything sits on.
  for (let y = 24; y < height; y += 48) line(scene, y, 0, width, 0.045);

  const you = width * (narrow ? 0.12 : 0.55);
  const bar = width * (narrow ? 0.46 : 0.73);
  const wallets = width * (narrow ? 0.86 : 0.91);
  const radius = narrow ? 11 : 20;
  const inY = height * 0.64;
  const outs = [0.2, 0.42, 0.8];

  line(scene, inY, you, bar, 0.7);
  packet(scene, you + ((seconds / 5) % 1) * (bar - you), inY + 1, ACCENT);
  node(scene, you, inY, radius * 1.3, ACCENT, 1);
  label(scene, "your wallet", you, inY + radius * 1.3 + 24, INK);

  for (const [index, share] of outs.entries()) {
    const y = height * share;
    line(scene, y, bar, wallets, 0.7);
    // Each wallet runs on its own clock.
    const travel = (seconds / (8 + index * 2.6) + index * 0.37) % 1;
    if (travel < 0.3) packet(scene, bar + (travel / 0.3) * (wallets - bar), y + 1, INK);
    node(scene, wallets, y, radius, INK, travel < 0.3 ? 0 : 1 - (travel - 0.3) / 0.7);
  }
  label(scene, "new wallets", wallets, height * 0.8 + radius + 24, INK);

  const half = narrow ? 10 : 18;
  context.globalAlpha = 1;
  context.fillStyle = ACCENT;
  context.beginPath();
  context.roundRect(bar - half, height * 0.08, half * 2, height * 0.8, half);
  context.fill();
  label(scene, "confidential balance", bar, height * 0.88 + 26, ACCENT);
}

/** Runs the scene while it is on screen; a single still frame when motion is reduced. */
export function startField(canvas: HTMLCanvasElement): void {
  const context = canvas.getContext("2d");
  if (!context) return;
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  const scene: Scene = { context, width: 0, height: 0, narrow: false };
  let visible = true;
  let frame = 0;
  let drawnAt = 0;

  const tick = (now: number): void => {
    frame = 0;
    if (now - drawnAt >= FRAME_MS) {
      drawnAt = now;
      draw(scene, still.matches ? 7 : now / 1000);
    }
    if (visible && !still.matches) frame = requestAnimationFrame(tick);
  };
  const wake = (): void => {
    drawnAt = -FRAME_MS;
    if (!frame) frame = requestAnimationFrame(tick);
  };

  new ResizeObserver(() => {
    const ratio = Math.min(devicePixelRatio, 2);
    scene.width = canvas.clientWidth;
    scene.height = canvas.clientHeight;
    scene.narrow = scene.width < 700;
    canvas.width = scene.width * ratio;
    canvas.height = scene.height * ratio;
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    wake();
  }).observe(canvas);
  new IntersectionObserver(([entry]) => {
    visible = entry?.isIntersecting ?? true;
    if (visible) wake();
  }).observe(canvas);
  still.addEventListener("change", wake);
}
