// The hero's picture of the route: deposits disappear into one confidential balance, and equal-sized
// drops leave it on other rows at other times, so no line joins a sender to a wallet.

const INK = "#e9e7df";
const ACCENT = "#e8a13a";
const GROUND = "#0b0c0b";
const FRAME_MS = 1000 / 30;

interface Scene {
  context: CanvasRenderingContext2D;
  width: number;
  height: number;
  narrow: boolean;
}

/** Stable per-row number in [0, 1), so the scene is the same on every load. */
const spread = (row: number, salt: number): number => (row * 0.618 + salt * 0.377) % 1;

function lane({ context, width }: Scene, y: number, from: number, to: number, alpha: number): void {
  context.globalAlpha = alpha;
  context.fillStyle = INK;
  context.fillRect(from * width, Math.round(y), (to - from) * width, 1);
}

function packet({ context }: Scene, x: number, y: number, colour: string, alpha: number): void {
  context.globalAlpha = alpha;
  context.fillStyle = colour;
  context.fillRect(x - 8, y - 3, 16, 7);
}

/** A new wallet: hollow until a drop lands, then holding gas that slowly runs down. */
function wallet({ context }: Scene, x: number, y: number, gas: number): void {
  context.globalAlpha = 1;
  context.fillStyle = INK;
  context.strokeStyle = INK;
  context.beginPath();
  context.arc(x, y, 7, 0, Math.PI * 2);
  context.stroke();
  context.beginPath();
  context.arc(x, y, 7 * gas, 0, Math.PI * 2);
  context.fill();
}

function draw(scene: Scene, seconds: number): void {
  const { context, width, height, narrow } = scene;
  const rows = narrow ? 5 : 11;
  const gap = height / (rows + 1);
  const left = narrow ? 0.34 : 0.62;
  const right = left + (narrow ? 0.3 : 0.14);
  const end = narrow ? 0.9 : 0.93;
  const mine = Math.floor(rows / 2);
  context.clearRect(0, 0, width, height);

  for (let row = 0; row < rows; row++) {
    const y = gap * (row + 1);
    // Behind the headline the rows stay faint, so the text keeps its contrast.
    const quiet = narrow ? 0.14 : 0.07;
    lane(scene, y, 0, left, quiet);
    const period = 9 + spread(row, 1) * 7;
    const phase = (seconds / period + spread(row, 2)) % 1;
    // Two transfers per row, half a period apart; the first one on your row is your deposit.
    for (const [index, offset] of [0, 0.5].entries()) {
      const x = ((phase + offset) % 1) * left * width;
      const behindText = !narrow && x < width * 0.48;
      const yours = row === mine && index === 0;
      packet(scene, x, y, yours ? ACCENT : INK, behindText ? (yours ? 0.5 : 0.16) : yours ? 1 : 0.6);
    }

    // Out rows sit between the in rows: nothing continues straight through.
    const out = y + gap / 2;
    lane(scene, out, right, end, 0.28);
    const wait = 11 + spread(row, 3) * 9;
    const travel = (seconds / wait + spread(row, 4)) % 1;
    if (travel < 0.35) packet(scene, (right + (travel / 0.35) * (end - right)) * width, out, INK, 0.9);
    wallet(scene, end * width + 10, out, travel < 0.35 ? 0 : 1 - (travel - 0.35) / 0.65);
  }

  const x = left * width;
  const w = (right - left) * width;
  context.globalAlpha = 1;
  context.fillStyle = GROUND;
  context.fillRect(x, gap * 0.4, w, height - gap * 0.8);
  context.strokeStyle = ACCENT;
  context.strokeRect(x + 0.5, gap * 0.4 + 0.5, w - 1, height - gap * 0.8 - 1);
  // Ruled like a ledger page that has had its entries left out.
  for (let y = gap * 0.4 + 10; y < height - gap * 0.5; y += 10) lane(scene, y, left + 0.012, right - 0.012, 0.09);
  context.globalAlpha = 1;
  context.fillStyle = ACCENT;
  context.textAlign = "center";
  context.font = `600 ${narrow ? 12 : 15}px "Atkinson Hyperlegible Next Variable", sans-serif`;
  context.fillText("confidential balance", x + w / 2, height - gap * 0.7);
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
