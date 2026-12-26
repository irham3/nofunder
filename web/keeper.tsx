import { ArrowUUpLeft, Check, Coins, Copy, Fingerprint, Key } from "@phosphor-icons/react";
import { useCallback, useEffect, useState, type FormEvent, type JSX, type ReactNode } from "react";
import { api, createAgent, depositNote, KeeperError, scanUrl, stepOf, STEPS, type Snapshot } from "./keeper-api.ts";
import { KeeperSwitch, Room, type Entry } from "./office.tsx";
import { LETTERS } from "./rehearsal.ts";
import { PORTAL } from "./ui.tsx";

const POLL_MS = 15_000;
/** From this step on there is a balance to show. */
const FUNDED = 3;

function logOf({ drops, wallets }: Snapshot): Entry[] {
  if (drops.length === 0) return [{ id: "none", content: "No payments yet" }];
  return drops.toReversed().map(({ at, wallet, status, txHash }) => {
    const letter = LETTERS[wallets.findIndex((w) => w.address === wallet)];
    const text = `${new Date(at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })} ${letter ? `Wallet ${letter}` : "Return"}: ${status === "SUCCESS" ? "0.002 BNB paid" : status.toLowerCase().replaceAll("_", " ")}`;
    return { id: `${at}-${wallet}`, content: txHash ? <a href={scanUrl("tx", txHash)} rel="noreferrer">{text}</a> : text };
  });
}

interface StepProps {
  busy: boolean;
  act: (work: () => Promise<unknown>) => void;
}

const read = (submit: (form: FormData) => void) => (event: FormEvent<HTMLFormElement>): void => {
  event.preventDefault();
  submit(new FormData(event.currentTarget));
};

function ConnectKey({ busy, act }: StepProps): JSX.Element {
  return (
    <form className="setup" onSubmit={read((form) => act(() => api("/api/key", { key: String(form.get("key")) })))}>
      <h2>Connect your partner key</h2>
      <p>NEAR Intents gives each user a key. Make one in the <a href={PORTAL} rel="noreferrer">partner portal</a> and paste it here</p>
      <label htmlFor="key">Partner key</label>
      <input id="key" name="key" type="password" required minLength={8} autoComplete="off" spellCheck={false} />
      <p>It is saved in a file only your user can read, and sent to nobody but NEAR Intents</p>
      <button type="submit" className="button" disabled={busy}><Key size={20} weight="bold" aria-hidden="true" />{busy ? "Checking the key" : "Check and save the key"}</button>
    </form>
  );
}

function SignRules({ busy, act, rpId, onSigned }: StepProps & { rpId: string; onSigned: () => void }): JSX.Element {
  const supported = "PublicKeyCredential" in window;
  return (
    <form className="setup" onSubmit={read((form) => act(() => createAgent(rpId, form, onSigned)))}>
      <h2>List your new wallets and sign</h2>
      <p>Your passkey signs these rules: BNB only, only to the addresses below, 0.002 BNB at a time, at most 6 times a day</p>
      <label htmlFor="wallets">New wallets, one address per line, up to 5</label>
      <textarea id="wallets" name="wallets" rows={5} required spellCheck={false} autoComplete="off" />
      <label htmlFor="return">Where leftover BNB can return to, optional</label>
      <input id="return" name="returnAddress" spellCheck={false} autoComplete="off" aria-describedby="return-note" />
      <p id="return-note">This address will be tied to the route in public, so do not use your main wallet. It cannot be added later</p>
      <button type="submit" className="button" disabled={busy || !supported}>
        <Fingerprint size={20} weight="bold" aria-hidden="true" />{supported ? "Create a passkey and sign" : "This browser has no passkey support. Try another one"}
      </button>
    </form>
  );
}

function Deposit({ busy, act, deposit }: StepProps & { deposit: Snapshot["deposit"] }): JSX.Element {
  const [copied, setCopied] = useState(false);
  const ask = <button className="button" disabled={busy} onClick={() => act(() => api("/api/deposit", {}))}><Coins size={20} weight="bold" aria-hidden="true" />Get a deposit address</button>;
  if (!deposit) {
    return <div className="setup"><h2>Deposit BNB once</h2><p>Start small, about 0.01 BNB. This is real money on BNB Chain, and Nofunder has not been run with real funds yet</p>{ask}</div>;
  }
  const { open, note } = depositNote(deposit);
  const copy = async (): Promise<void> => {
    await navigator.clipboard.writeText(deposit.address);
    setCopied(true);
  };
  return (
    <div className="setup">
      <h2>{open ? "Send BNB to this address" : "Your deposit"}</h2>
      {open && <p className="address"><code>{deposit.address}</code><button className="quiet" onClick={() => act(copy)}>{copied ? <Check size={18} weight="bold" aria-hidden="true" /> : <Copy size={18} weight="bold" aria-hidden="true" />}{copied ? "Copied" : "Copy"}</button></p>}
      <p>{note}</p>
      {!open && ask}
    </div>
  );
}

function Steps({ current }: { current: number }): JSX.Element {
  return (
    <ol className="steps" aria-label="Setup">
      {STEPS.map((name, i) => <li key={name} data-done={i < current || undefined} aria-current={i === current ? "step" : undefined}><b>{i < current ? <Check size={16} weight="bold" aria-label="Done" /> : i + 1}</b>{name}</li>)}
    </ol>
  );
}

/** The real keeper, read from the server on this computer: four steps, then one screen. */
export function Keeper(): JSX.Element {
  const [state, setState] = useState<Snapshot | null>(null);
  const [problem, setProblem] = useState("");
  const [progress, setProgress] = useState("Looking for the keeper");
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async (): Promise<void> => {
    try {
      setState(await api<Snapshot>("/api/state"));
      setProgress("");
      setProblem("");
    } catch (error) {
      setProgress("");
      setProblem(error instanceof KeeperError ? error.message : "The keeper is not running. Start it in your terminal with: nofunder");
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
  const run = async (work: () => Promise<unknown>): Promise<void> => {
    setBusy(true);
    try {
      await work();
      await refresh();
    } catch (error) {
      const { passkeyMessage } = await import("./passkey.ts");
      setProgress("");
      setProblem(passkeyMessage(error) ?? (error instanceof Error ? error.message : "That did not work"));
    } finally {
      setBusy(false);
    }
  };
  const act = (work: () => Promise<unknown>): void => void run(work);

  const step = state ? stepOf(state) : 0;
  const done = step === STEPS.length;
  const heading = (
    <div className="desk-head">
      <h1>{!done ? "Set up your keeper" : state?.running ? "Your keeper is on" : "Your keeper is off"}</h1>
      <p role="status">{progress}</p>
      <p role="alert">{problem || state?.lastError}</p>
    </div>
  );
  if (!state) return heading;

  const keeperSwitch = <KeeperSwitch on={state.running} disabled={busy} label={state.running ? "Keeper on" : "Keeper off"} onChange={(running) => act(() => api("/api/keeper", { running }))} />;
  let panel: ReactNode = null;
  if (step === 0) panel = <ConnectKey busy={busy} act={act} />;
  if (step === 1) panel = <SignRules busy={busy} act={act} rpId={state.rpId} onSigned={() => setProgress("Creating the agent on NEAR")} />;
  if (step === 2) panel = <Deposit busy={busy} act={act} deposit={state.deposit} />;
  if (step === FUNDED) panel = <div className="setup"><h2>Turn the keeper on</h2><p>It checks your wallets every 30 seconds and pays an empty one after a random wait. Leave the terminal open and the computer awake</p>{keeperSwitch}</div>;

  const controls = (
    <>
      {done && keeperSwitch}
      {done && <button className="button second" disabled={busy} onClick={() => act(() => api("/api/deposit", {}))}><Coins size={20} weight="bold" aria-hidden="true" />Get a deposit address</button>}
      {state.returnAddress && <button className="button second" disabled={busy} onClick={() => act(() => api("/api/return", {}))}><ArrowUUpLeft size={20} weight="bold" aria-hidden="true" />Return 0.002 BNB</button>}
    </>
  );
  const wallets = state.wallets.map(({ address, wei }) => ({ address, wei: BigInt(wei), href: scanUrl("address", address) }));
  return (
    <>
      {heading}
      {!done && <div className="guide"><Steps current={step} />{panel}</div>}
      {done && state.deposit && <p className="deposit">{depositNote(state.deposit).open && <code>{state.deposit.address}</code>} {depositNote(state.deposit).note}</p>}
      {step >= FUNDED && <Room wallets={wallets} tank={state.available === null ? null : BigInt(state.available)} controls={controls} entries={logOf(state)} />}
    </>
  );
}
