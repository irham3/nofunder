import { ArrowRight, MagnifyingGlass } from "@phosphor-icons/react";
import { motion } from "motion/react";
import { ToggleGroup } from "radix-ui";
import { useEffect, useRef, useState, type JSX } from "react";
import type { Hero as HeroScene, Source, TagName } from "./scene.ts";
import { formatEther, parseEther } from "viem/utils";
import { MAX_SPEND } from "../src/core/policy.ts";
import { Logo, LOGO, press, Roll } from "./ui.tsx";

const NEW = ["A", "B", "C"] as const;
/** What a 0.01 BNB deposit still holds after three drops at the most each may cost. */
const LEFT = formatEther(parseEther("0.01") - MAX_SPEND * BigInt(NEW.length));
const STILL: Record<Source, { src: string; alt: string }> = {
  wallet: { src: "./hero-wallet.jpg", alt: "Red hoses run from your wallet, drawn as a red car, to three new wallets" },
  station: { src: "./hero-nofunder.jpg", alt: "Your wallet fills a closed tank. A separate BNB pump fuels three new wallets" },
};

async function loadPicture(src: string): Promise<HTMLImageElement> {
  const picture = new Image();
  picture.src = src;
  await picture.decode();
  return picture;
}

function useScene(source: Source, onPick: (index: number) => void) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const slot = useRef<HTMLDivElement>(null);
  const tags = useRef<Partial<Record<TagName, HTMLElement>>>({});
  const scene = useRef<HeroScene | null>(null);
  const latest = useRef({ source, onPick });
  const [live, setLive] = useState(false);
  useEffect(() => {
    latest.current = { source, onPick };
  });
  useEffect(() => {
    // Without WebGL the still picture stays, and nothing heavy is downloaded.
    if (!document.createElement("canvas").getContext("webgl2")) return;
    let gone = false;
    // The page reads and works before the 3D code arrives; the still picture holds its place.
    void Promise.all([import("./scene.ts"), loadPicture(LOGO.bnb), document.fonts.load('900 40px "Overpass Variable"')])
      .then(([{ startHero }, bnb]) => {
        if (gone || !canvas.current || !slot.current) return;
        scene.current = startHero(canvas.current, slot.current, tags.current, latest.current.source, bnb, (i) => latest.current.onPick(i));
        setLive(true);
      })
      .catch(() => setLive(false));
    return () => {
      gone = true;
      scene.current?.dispose();
      scene.current = null;
    };
  }, []);
  return { canvas, slot, tags, scene, live };
}

export function Hero(): JSX.Element {
  const [source, setSource] = useState<Source>("station");
  const [traced, setTraced] = useState<readonly number[]>([]);
  const run = useRef(0);
  const trace = async (index: number): Promise<void> => {
    const mine = ++run.current;
    await scene.current?.follow(index);
    if (run.current === mine) setTraced((all) => (all.includes(index) ? all : [...all, index]));
  };
  const { canvas, slot, tags, scene, live } = useScene(source, (i) => void trace(i));
  const change = (next: string): void => {
    if (next !== "wallet" && next !== "station") return;
    run.current++;
    setSource(next);
    setTraced([]);
    scene.current?.setSource(next);
  };
  const direct = source === "wallet";
  const payer = direct ? "Your wallet" : "NEAR Intents";
  const last = traced.at(-1);
  const verdict = direct ? "Your wallet paid 3 of 3 directly" : "Your wallet paid 0 of 3 directly";
  const tag = (name: TagName) => (node: HTMLElement | null) => {
    if (node) tags.current[name] = node;
  };
  return (
    <section className="hero" id="top" data-source={source}>
      <canvas ref={canvas} aria-hidden="true" hidden={!live} />
      <div className="slot" ref={slot}>{!live && <img src={STILL[source].src} alt={STILL[source].alt} width={1142} height={1142} fetchPriority="high" />}</div>
      <div className="tags" aria-hidden="true" hidden={!live}>
        <span ref={tag("yours")} className="tag tag-red">Your wallet</span>
        <span ref={tag("tank")} className="tag tag-teal tag-tank" data-off={direct || undefined}><Logo of="near" /><span>Your private balance<b>{LEFT} BNB left after fees</b></span></span>
        <span ref={tag("pump")} className="tag" data-off={direct || undefined}>{!direct && last !== undefined ? "Trail stops here" : "Nofunder pays"}</span>
        {NEW.map((letter, i) => <span key={letter} ref={tag(i === 0 ? "a" : i === 1 ? "b" : "c")} className="tag tag-cream">Wallet {letter}<b>0.002 BNB</b></span>)}
      </div>
      <div className="hero-copy">
        <h1>Fund a new BNB wallet without linking it to your main one</h1>
        <p>Anyone can look up who first sent a wallet gas. Deposit once into your private balance at NEAR Intents, and Nofunder pays from there</p>
      </div>
      <div className="console">
        <ToggleGroup.Root type="single" value={source} onValueChange={change} className="grades" aria-label="Compare two ways to pay for gas">
          <ToggleGroup.Item value="wallet" asChild><motion.button {...press} className="grade red">Paid by your wallet</motion.button></ToggleGroup.Item>
          <ToggleGroup.Item value="station" asChild><motion.button {...press} className="grade teal">Paid by Nofunder</motion.button></ToggleGroup.Item>
        </ToggleGroup.Root>
        <div className="record">
          <h2><Logo of="bnb" />What a stranger sees on BNB Chain</h2>
          <p className="result" role="status"><Roll id={verdict}>{verdict}</Roll></p>
          <ul>
            {!direct && <li className="record-in"><span className="payer">Your wallet</span><ArrowRight size={18} weight="bold" aria-label="to" /><span><Logo of="near" />NEAR Intents</span><b>0.01 BNB</b></li>}
            {NEW.map((letter, i) => (
              <li key={letter}>
                <button onClick={() => void trace(i)} data-hit={last === i || undefined} aria-label={`Trace who paid wallet ${letter}`}>
                  <span className="payer">{!direct && <Logo of="near" />}{payer}</span><ArrowRight size={18} weight="bold" aria-hidden="true" /><span><i>Wallet </i>{letter}</span><b>0.002 BNB</b><MagnifyingGlass size={18} weight="bold" aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
          <p className="record-note">Amounts and times stay public. <a href="#limits">What that means</a></p>
        </div>
      </div>
    </section>
  );
}
