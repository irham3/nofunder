import { ArrowUUpLeft, Coins, Fingerprint } from "@phosphor-icons/react";
import { motion } from "motion/react";
import { useCallback, useEffect, useState, type FormEvent, type JSX } from "react";
import { api, createAgent, depositText, KeeperError, scanUrl, statusText, type Snapshot } from "./keeper-api.ts";
import { KeeperSwitch, Room, type Entry } from "./office.tsx";
import { LETTERS } from "./rehearsal.ts";
import { press } from "./ui.tsx";

const POLL_MS = 15_000;

function logOf({ drops, wallets }: Snapshot): Entry[] {
  if (drops.length === 0) return [{ id: "none", content: "No drops yet. The first waits" }];
  return drops.toReversed().map(({ at, wallet, status, txHash }) => {
    const letter = LETTERS[wallets.findIndex((w) => w.address === wallet)];
    const text = `${new Date(at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })} ${letter ? `Wallet ${letter}` : "Return"}: ${status}`;
    return { id: `${at}-${wallet}`, content: txHash ? <a href={scanUrl("tx", txHash)} rel="noreferrer">{text}</a> : text };
  });
}

function SetupForm({ busy, onSubmit }: { busy: boolean; onSubmit: (form: FormData) => void }): JSX.Element {
  const [supported, setSupported] = useState(true);
  useEffect(() => setSupported("PublicKeyCredential" in window), []);
  const submit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    onSubmit(new FormData(event.currentTarget));
  };
  return (
    <form className="setup" onSubmit={submit}>
      <label htmlFor="wallets">New wallets to keep fuelled, one per line, up to 5</label>
      <textarea id="wallets" name="wallets" rows={5} required spellCheck={false} autoComplete="off" />
      <label htmlFor="return">Return address for leftover BNB, optional. Pick one you do not mind tying to this</label>
      <input id="return" name="returnAddress" spellCheck={false} autoComplete="off" />
      <p>Your passkey signs these rules: BNB only, only to the addresses above, 0.002 BNB per drop, at most 6 a day</p>
      <motion.button {...press} type="submit" className="grade red" disabled={busy || !supported}>
        <Fingerprint size={24} weight="bold" />{supported ? "Create passkey and sign the rules" : "This browser has no passkey support"}
      </motion.button>
    </form>
  );
}

/** The real keeper, read from the server on this computer. */
export function Live(): JSX.Element {
  const [state, setState] = useState<Snapshot | null>(null);
  const [message, setMessage] = useState("Looking for the keeper…");
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async (): Promise<void> => {
    try {
      const next = await api<Snapshot>("/api/state");
      setState(next);
      setMessage(statusText(next));
    } catch (error) {
      setMessage(error instanceof KeeperError ? error.message : "Keeper not running. Start it with npm run dev.");
    }
  }, []);
  useEffect(() => {
    void refresh();
    const timer = setInterval(() => {
      if (!document.hidden) void refresh();
    }, POLL_MS);
    return () => clearInterval(timer);
  }, [refresh]);

  /** Runs one action with the controls locked, and says why it failed if it does. */
  const act = async (work: () => Promise<unknown>): Promise<void> => {
    setBusy(true);
    try {
      await work();
      await refresh();
    } catch (error) {
      const { passkeyMessage } = await import("./passkey.ts");
      setMessage(passkeyMessage(error) ?? (error instanceof Error ? error.message : "That did not work."));
    } finally {
      setBusy(false);
    }
  };

  const status = <p className="keeper-status" role="status">{message}</p>;
  if (!state) return status;
  if (!state.ready) {
    const setup = (form: FormData): void => void act(() => createAgent(state.rpId, form, () => setMessage("Creating the agent on NEAR…")));
    return <>{status}{state.configured && <SetupForm busy={busy} onSubmit={setup} />}</>;
  }
  const controls = (
    <>
      <KeeperSwitch on={state.running} disabled={busy} label={state.running ? "Keeper on" : "Keeper off"} onChange={(running) => void act(() => api("/api/keeper", { running }))} />
      <motion.button {...press} className="grade cream" disabled={busy} onClick={() => void act(() => api("/api/deposit", {}))}><Coins size={22} weight="bold" />Get a deposit address</motion.button>
      {state.returnAddress && <motion.button {...press} className="grade cream" disabled={busy} onClick={() => void act(() => api("/api/return", {}))}><ArrowUUpLeft size={22} weight="bold" />Return one drop</motion.button>}
    </>
  );
  const wallets = state.wallets.map(({ address, wei }) => ({ address, wei: BigInt(wei), href: scanUrl("address", address) }));
  return (
    <>
      {status}
      {state.deposit && <p className="deposit">{depositText(state.deposit)}</p>}
      <Room wallets={wallets} tank={state.available === null ? null : BigInt(state.available)} controls={controls} entries={logOf(state)} />
    </>
  );
}
