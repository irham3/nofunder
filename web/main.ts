import "@fontsource-variable/atkinson-hyperlegible-next";
import "@fontsource-variable/atkinson-hyperlegible-mono";
import "./style.css";
import { formatEther } from "viem/utils";
import { startMotion } from "./motion.ts";
import { startObserver } from "./observer.ts";
import { startStory } from "./story.ts";
import type { Hero, Path } from "./scene.ts";
import { startRehearsal } from "./rehearsal.ts";
import { createPasskey, forgetPasskey, passkeyMessage, signWithPasskey } from "./passkey.ts";

interface Snapshot {
  rpId: string;
  configured: boolean;
  ready: boolean;
  running: boolean;
  lastError?: string;
  available: string | null;
  returnAddress?: string;
  wallets: { address: string; wei: string }[];
  drops: { at: number; wallet: string; status: string; txHash?: string }[];
  deposit?: { address: string; minAmount: string | null; expiresAt: string | null; status: string };
}

function el<T extends HTMLElement>(id: string, type: new () => T): T {
  const found = document.getElementById(id);
  if (!(found instanceof type)) throw new Error(`missing #${id}`);
  return found;
}

const statusLine = el("status", HTMLElement);
const setupForm = el("setup", HTMLFormElement);
const runPanel = el("run", HTMLElement);
const toggle = el("toggle", HTMLButtonElement);
const returnButton = el("return-funds", HTMLButtonElement);

/** An error the keeper answered with, as opposed to no keeper answering at all. */
class KeeperError extends Error {}

let running = false;
let rpId = "";

async function api<T>(path: string, body?: object): Promise<T> {
  const response = await fetch(
    path,
    body && { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) },
  );
  const value: unknown = await response.json();
  if (!response.ok) {
    const message = typeof value === "object" && value && "error" in value ? String(value.error) : response.statusText;
    throw new KeeperError(message);
  }
  return value as T;
}

function rows(id: string, data: (string | Node)[][], empty: string): void {
  const body = el(id, HTMLTableSectionElement);
  if (data.length === 0) {
    const cell = document.createElement("td");
    cell.colSpan = 3;
    cell.className = "empty";
    cell.textContent = empty;
    const row = document.createElement("tr");
    row.append(cell);
    body.replaceChildren(row);
    return;
  }
  body.replaceChildren(
    ...data.map((cells) => {
      const row = document.createElement("tr");
      for (const cell of cells) row.appendChild(document.createElement("td")).append(cell);
      return row;
    }),
  );
}

function scanLink(kind: "address" | "tx", id: string, label = id): HTMLAnchorElement {
  const link = document.createElement("a");
  link.href = `https://bscscan.com/${kind}/${encodeURIComponent(id)}`;
  link.rel = "noreferrer";
  link.textContent = label;
  return link;
}

/** An address that is paid or closed must not invite another transfer. */
function depositText(deposit: NonNullable<Snapshot["deposit"]>): string {
  if (deposit.status !== "PENDING_DEPOSIT") return `Deposit status: ${deposit.status}. Do not send to that address again.`;
  const minimum = deposit.minAmount ? `${formatEther(BigInt(deposit.minAmount))} BNB` : "not stated";
  if (!deposit.expiresAt) return `Send BNB on BNB Chain to ${deposit.address}. Minimum: ${minimum}.`;
  const expires = new Date(deposit.expiresAt);
  if (expires.getTime() <= Date.now()) return "That deposit address has expired. Send nothing to it.";
  return `Send BNB on BNB Chain to ${deposit.address} before ${expires.toLocaleString()}. Minimum: ${minimum}.`;
}

function render(snapshot: Snapshot): void {
  el("offline", HTMLElement).hidden = true;
  running = snapshot.running;
  rpId = snapshot.rpId;
  setupForm.hidden = snapshot.ready || !snapshot.configured;
  runPanel.hidden = !snapshot.ready;
  statusLine.textContent = !snapshot.configured
    ? "Read-only: add your partner API key to .env and restart."
    : (snapshot.lastError ?? (!snapshot.ready ? "No agent yet." : running ? "Keeper is running." : "Keeper is paused."));
  toggle.textContent = running ? "Pause keeper" : "Start keeper";
  returnButton.hidden = !snapshot.returnAddress;
  el("available", HTMLElement).textContent =
    snapshot.available === null ? "unknown" : `${formatEther(BigInt(snapshot.available))} BNB`;

  const { deposit } = snapshot;
  el("deposit-info", HTMLElement).textContent = deposit ? depositText(deposit) : "";

  rows("wallet-rows", snapshot.wallets.map((w) => [scanLink("address", w.address), formatEther(BigInt(w.wei))]), "No wallets listed.");
  rows(
    "drop-rows",
    snapshot.drops.toReversed().map((d) => [
      new Date(d.at).toLocaleString(),
      scanLink("address", d.wallet),
      d.txHash ? scanLink("tx", d.txHash, d.status) : d.status,
    ]),
    "No drops yet. The first one comes after a random wait.",
  );
}

async function refresh(): Promise<void> {
  try {
    render(await api<Snapshot>("/api/state"));
  } catch (error) {
    const answered = error instanceof KeeperError;
    statusLine.textContent = answered ? error.message : "Keeper not running.";
    el("offline", HTMLElement).hidden = answered;
  }
}

async function createAgent(form: FormData): Promise<void> {
  const passkey = await createPasskey(rpId);
  let options: PublicKeyCredentialRequestOptionsJSON;
  try {
    ({ options } = await api<{ options: PublicKeyCredentialRequestOptionsJSON }>("/api/setup", {
      credentialId: passkey.id,
      publicKey: passkey.publicKey,
      wallets: String(form.get("wallets")).split(/\s+/).filter(Boolean),
      returnAddress: String(form.get("returnAddress")).trim(),
    }));
  } catch (error) {
    // Nothing is signed yet, so this passkey can never own an agent.
    await forgetPasskey(rpId, passkey.id);
    throw error;
  }
  const credential = await signWithPasskey(options);
  statusLine.textContent = "Creating the agent on NEAR…";
  await api("/api/setup/submit", { credential });
}

/** Runs one user action with the control locked, and shows why it failed if it does. */
async function act(button: HTMLElement | null, work: () => Promise<unknown>): Promise<void> {
  if (button instanceof HTMLButtonElement) button.disabled = true;
  try {
    await work();
    await refresh();
  } catch (error) {
    statusLine.textContent = passkeyMessage(error) ?? (error instanceof Error ? error.message : "That did not work.");
  } finally {
    if (button instanceof HTMLButtonElement) button.disabled = false;
  }
}

/** Loads the 3D scene after the page, so it never delays the text. */
function startHero(): void {
  const canvas = document.querySelector<HTMLCanvasElement>(".scene");
  const fallback = document.querySelector<HTMLImageElement>(".fallback");
  const tags = [...document.querySelectorAll<HTMLElement>(".tag")];
  if (!canvas || !fallback) return;
  let path: Path = "direct";
  let hero: Hero | undefined;
  startObserver((next) => {
    path = next;
    hero?.set(next);
  });
  void import("./scene.ts")
    .then(({ startScene }) => {
      hero = startScene(canvas, tags, path);
    })
    .catch(() => {
      // No WebGL: show the mark instead of an empty stage.
      canvas.hidden = true;
      fallback.hidden = false;
      for (const tag of tags) tag.hidden = true;
    });
}

setupForm.addEventListener("submit", (event) => {
  event.preventDefault();
  void act(event.submitter, () => createAgent(new FormData(setupForm)));
});
const depositButton = el("deposit", HTMLButtonElement);
depositButton.addEventListener("click", () => void act(depositButton, () => api("/api/deposit", {})));
toggle.addEventListener("click", () => void act(toggle, () => api("/api/keeper", { running: !running })));
returnButton.addEventListener("click", () => void act(returnButton, () => api("/api/return", {})));

if (!("PublicKeyCredential" in window)) {
  const sign = el("sign", HTMLButtonElement);
  sign.disabled = true;
  sign.textContent = "This browser has no passkey support";
}
startHero();
startStory();
startRehearsal();
startMotion();
void refresh();
setInterval(() => {
  if (!document.hidden) void refresh();
}, 15_000);
