import { Check, Copy } from "@phosphor-icons/react";
import { Fragment, useEffect, useState, type JSX } from "react";
import { DOWNLOAD, INSTALL, Segments, type System } from "./ui.tsx";

const SYSTEMS = [["macos", "macOS"], ["linux", "Linux"], ["windows", "Windows"]] as const;
const FILES: Record<System, readonly (readonly [label: string, file: string])[]> = {
  macos: [["Apple silicon", "nofunder-macos-arm64.tar.gz"], ["Intel", "nofunder-macos-x64.tar.gz"]],
  linux: [["x64", "nofunder-linux-x64.tar.gz"], ["arm64", "nofunder-linux-arm64.tar.gz"]],
  windows: [["x64", "nofunder-windows-x64.zip"]],
};
const COPY_LABEL = { ready: "Copy", copied: "Copied", failed: "Select it" } as const;

function guess(): System {
  const agent = navigator.userAgent;
  if (/Windows/.test(agent)) return "windows";
  return /Linux|Android/.test(agent) ? "linux" : "macos";
}

/** The real install line for the visitor's system, and what to type after it. */
export function Start(): JSX.Element {
  const [system, setSystem] = useState<System>("macos");
  const [state, setState] = useState<keyof typeof COPY_LABEL>("ready");
  useEffect(() => setSystem(guess()), []);
  const copy = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(INSTALL[system]);
      setState("copied");
    } catch (error) {
      console.warn(error);
      setState("failed");
    }
    setTimeout(() => setState("ready"), 1800);
  };
  const Icon = state === "copied" ? Check : Copy;
  return (
    <div className="start" id="install">
      <div className="start-bar">
        <Segments legend="Your system" options={SYSTEMS} value={system} onChange={setSystem} />
        <button className="copy" onClick={() => void copy()} aria-label="Copy the install command"><Icon size={17} weight="bold" aria-hidden="true" /><span role="status">{COPY_LABEL[state]}</span></button>
      </div>
      <pre tabIndex={0} aria-label="Install command"><code>{INSTALL[system].split(/(?<=\w\/)/).map((part) => <Fragment key={part}>{part}<wbr /></Fragment>)}</code></pre>
      <p>Then type the start command it prints. The keeper’s page opens in your browser</p>
      <p className="ready">You need a NEAR Intents key and about 0.01 BNB. <a href="./guide.html#need">What to prepare</a></p>
      <p className="files">Or download: {FILES[system].map(([label, file]) => <a key={file} href={`${DOWNLOAD}/${file}`}>{label}</a>)}</p>
    </div>
  );
}
