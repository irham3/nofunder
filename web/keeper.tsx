import { ArrowUUpLeft, Check, Coins, Copy, Fingerprint, Key } from "@phosphor-icons/react";
import { useCallback, useEffect, useState, type FormEvent, type JSX, type ReactNode } from "react";
import { api, createAgent, depositNote, KeeperError, scanUrl, stepOf, STEPS, type Snapshot } from "./keeper-api.ts";
import { KeeperSwitch, Room, type Entry } from "./office.tsx";
import { LETTERS, short } from "./rehearsal.ts";
import { PORTAL } from "./ui.tsx";

const POLL_MS = 15_000;
/** From this step on there is a balance to show. */
const FUNDED = 3;

const OUTCOME: Record<string, string> = { SUCCESS: "0.002 BNB paid", REFUNDED: "not paid, the BNB is back in your balance", FAILED: "did not go through" };

function logOf({ drops, wallets, paying }: Snapshot): Entry[] {
  const nameOf = (address: string): string => {
    const letter = LETTERS[wallets.findIndex((wallet) => wallet.address === address)];
    return letter ? `Wallet ${letter}` : "Return";
  };
  const now: Entry[] = paying ? [{ id: "paying", content: `${nameOf(paying.wallet)}: ${paying.unknown ? "outcome not known yet, still asking" : "0.002 BNB on its way"}` }] : [];
  if (drops.length === 0 && !paying) return [{ id: "none", content: "No payments yet" }];
  return [...now, ...drops.toReversed().map(({ at, wallet, status, txHash }) => {
    const text = `${new Date(at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })} ${nameOf(wallet)}: ${OUTCOME[status] ?? "not finished"}`;
    return { id: `${at}-${wallet}`, content: txHash ? <a href={scanUrl("tx", txHash)} rel="noreferrer">{text}</a> : text };
  })];
}

/** Only messages written for the owner reach the page. */
function messageOf(error: unknown): string {
  if (error instanceof KeeperError) return error.message;
  console.error(error);
  if (error instanceof DOMException && error.name === "TimeoutError") return "The keeper took too long to answer. Look at the logbook before you try again";
  if (error instanceof TypeError) return "The keeper is not running. Start it in your terminal with: nofunder";
  return error instanceof Error ? error.message : "That did not work. Try again";
}

/** What the page cannot read right now, and what that means for the money. */
function outage({ nearDown, chainDown, ready }: Snapshot): string {
  if (nearDown) return "NEAR Intents does not answer. Your balance is safe there, and the keeper goes on by itself once it does";
  if (chainDown && ready) return "BNB Chain does not answer, so the wallet balances are unknown. Nothing is paid until they can be read";
  return "";
}

interface StepProps {
  problem: string;
  busy: boolean;
  act: (work: () => Promise<unknown>) => void;
}

const read = (submit: (form: FormData) => void) => (event: FormEvent<HTMLFormElement>): void => {
  event.preventDefault();
  submit(new FormData(event.currentTarget));
};

/** Why the last press failed, right beside the button that was pressed. */
const Problem = ({ children }: { children: string }): JSX.Element => <p role="alert" id="problem" className="problem">{children}</p>;

function ConnectKey({ busy, act, problem, again }: StepProps & { again: boolean }): JSX.Element {
  return (
    <form className="setup" onSubmit={read((form) => act(() => api("/api/key", { key: String(form.get("key")) })))}>
      <h2>{again ? "Your partner key stopped working" : "Connect your partner key"}</h2>
      {again
        ? <p>It was revoked or ran out. Your balance and rules are safe, and nothing new is paid until you add one. Make it in the same account of the <a href={PORTAL} rel="noreferrer">partner portal</a></p>
        : <p>The key is your access to NEAR Intents, which holds your private balance. Make one in the <a href={PORTAL} rel="noreferrer">partner portal</a> and paste it here</p>}
      <label htmlFor="key">Partner key</label>
      <input id="key" name="key" type="password" required minLength={8} autoComplete="off" spellCheck={false} aria-describedby="problem" aria-invalid={problem !== ""} />
      <Problem>{problem}</Problem>
      <p>It is saved in a file only your user can read, and sent to nobody but NEAR Intents</p>
      <button type="submit" className="button" disabled={busy}><Key size={20} weight="bold" aria-hidden="true" />{busy ? "Checking the key" : "Check and save the key"}</button>
    </form>
  );
}

function SignRules({ busy, act, problem, rpId, onSigned }: StepProps & { rpId: string; onSigned: () => void }): JSX.Element {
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
      <Problem>{problem}</Problem>
      <button type="submit" className="button" disabled={busy || !supported}>
        <Fingerprint size={20} weight="bold" aria-hidden="true" />{supported ? "Create a passkey and sign" : "This browser has no passkey support. Try another one"}
      </button>
    </form>
  );
}

const Creating = (): JSX.Element => (
  <div className="setup">
    <h2>NEAR is creating your agent</h2>
    <p>Your signature is in. This takes up to a few minutes, and you can close this page. Keep the terminal open. No money is involved yet</p>
  </div>
);

function Deposit({ busy, act, problem, deposit, returnAddress }: StepProps & Pick<Snapshot, "deposit" | "returnAddress">): JSX.Element {
  const final = returnAddress
    ? `A deposit cannot be undone. What is left can only go to ${short(returnAddress)}, 0.002 BNB at a time`
    : "A deposit cannot be undone or taken back, because you signed no return address. It can only pay your new wallets";
  const [copied, setCopied] = useState(false);
  const ask = <button className="button" disabled={busy} onClick={() => act(() => api("/api/deposit", {}))}><Coins size={20} weight="bold" aria-hidden="true" />Get a deposit address</button>;
  if (!deposit) {
    return <div className="setup"><h2>Deposit BNB once</h2><p>This is real BNB on BNB Chain. Start small: about 0.01 BNB covers four payments, each with up to 5% route fee. The first real payment with Nofunder is still to come</p><p>{final}</p><Problem>{problem}</Problem>{ask}</div>;
  }
  const { open, note } = depositNote(deposit);
  const copy = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(deposit.address);
    } catch (error) {
      throw new Error("Your browser blocked copying. Select the address and copy it by hand", { cause: error });
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };
  return (
    <div className="setup">
      <h2>{open ? "Send BNB to this address" : "Your deposit"}</h2>
      {open && <p className="address"><code>{deposit.address}</code><button className="quiet" onClick={() => act(copy)}>{copied ? <Check size={18} weight="bold" aria-hidden="true" /> : <Copy size={18} weight="bold" aria-hidden="true" />}{copied ? "Copied" : "Copy"}</button></p>}
      <p>{note}</p>
      {open && <p>{final}</p>}
      <Problem>{problem}</Problem>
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
  /** Kept apart from `problem`, so a poll does not wipe the answer to what the owner just did. */
  const [offline, setOffline] = useState("");
  const [progress, setProgress] = useState("Looking for the keeper");
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async (): Promise<void> => {
    try {
      setState(await api<Snapshot>("/api/state"));
      setProgress("");
      setOffline("");
    } catch (error) {
      setProgress("");
      setOffline(error instanceof KeeperError ? error.message : "The keeper is not running. Start it in your terminal with: nofunder");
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
    setProblem("");
    try {
      await work();
      await refresh();
    } catch (error) {
      const { passkeyMessage } = await import("./passkey.ts");
      setProgress("");
      setProblem(passkeyMessage(error) ?? messageOf(error));
      await refresh();
    } finally {
      setBusy(false);
    }
  };
  const act = (work: () => Promise<unknown>): void => void run(work);

  const step = state ? stepOf(state) : 0;
  const done = step === STEPS.length;
  const again = state?.keyRefused === true;
  const heading = (
    <div className="desk-head">
      <h1>{!done ? "Set up your keeper" : state?.running ? "Your keeper is on" : "Your keeper is off"}</h1>
      <p role="status">{progress}</p>
      <p role="alert">{offline || (step >= FUNDED && !again && problem) || state?.lastError || (state && outage(state))}</p>
    </div>
  );
  if (!state) return heading;

  const keeperSwitch = <KeeperSwitch on={state.running} disabled={busy} label={state.running ? "Keeper on" : "Keeper off"} onChange={(running) => act(() => api("/api/keeper", { running }))} />;
  const shared = { busy, act, problem };
  let panel: ReactNode = null;
  if (step === 0) panel = <ConnectKey {...shared} again={again} />;
  if (step === 1) panel = state.creating ? <Creating /> : <SignRules {...shared} rpId={state.rpId} onSigned={() => setProgress("Creating the agent on NEAR")} />;
  if (step === 2) panel = <Deposit {...shared} deposit={state.deposit} returnAddress={state.returnAddress} />;
  if (step === FUNDED) panel = <div className="setup"><h2>Turn the keeper on</h2><p>It checks your wallets every 30 seconds and pays an empty one after a random wait. Leave the terminal open and the computer awake</p>{keeperSwitch}</div>;

  const controls = (
    <>
      {done && keeperSwitch}
      {done && <button className="button second" disabled={busy} onClick={() => act(() => api("/api/deposit", {}))}><Coins size={20} weight="bold" aria-hidden="true" />Get a deposit address</button>}
      {state.returnAddress && <button className="button second" disabled={busy || state.paying !== null} onClick={() => act(() => api("/api/return", {}))}><ArrowUUpLeft size={20} weight="bold" aria-hidden="true" />Return 0.002 BNB</button>}
      {state.returnAddress && <p>A return is public and cannot be undone. It goes to {short(state.returnAddress)}</p>}
    </>
  );
  const wallets = state.wallets.map(({ address, wei }) => ({ address, wei: wei === null ? null : BigInt(wei), href: scanUrl("address", address) }));
  return (
    <>
      {heading}
      {again && step > 0 && <ConnectKey {...shared} again />}
      {!done && !(again && step > 0) && <div className="guide"><Steps current={step} />{panel}</div>}
      {done && state.deposit && <p className="deposit">{depositNote(state.deposit).open && <code>{state.deposit.address}</code>} {depositNote(state.deposit).note}</p>}
      {step >= FUNDED && <Room wallets={wallets} tank={state.available === null ? null : BigInt(state.available)} controls={controls} entries={logOf(state)} />}
    </>
  );
}
