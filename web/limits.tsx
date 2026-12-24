import { useGSAP } from "@gsap/react";
import { Check, Clock, Copy, Eye, GithubLogo, LinkSimple } from "@phosphor-icons/react";
import gsap from "gsap";
import { motion } from "motion/react";
import { useRef, useState, type JSX } from "react";
import { Logo, press, REPO } from "./ui.tsx";

const ICON = { size: 54, weight: "bold", "aria-hidden": true } as const;
const SIGNS = [
  { sign: <Eye {...ICON} />, title: "Amounts are public", body: "Your deposit and every drop can be seen on chain. Close timing can link them" },
  { sign: <LinkSimple {...ICON} />, title: "Do not join them later", body: "Move money between two funded wallets and you link them yourself" },
  { sign: <Logo of="near" />, title: "NEAR sees both ends", body: "The balance is hidden from the public, not from the service that runs it" },
  { sign: <Clock {...ICON} />, title: "Still a beta", body: "No real drop has run yet. Start with an amount you can lose" },
] as const;

export function Limits(): JSX.Element {
  const root = useRef<HTMLElement>(null);
  useGSAP(() => {
    gsap.matchMedia().add("(prefers-reduced-motion: no-preference)", () => {
      gsap.utils.toArray<HTMLElement>(".diamond").forEach((sign, i) => {
        gsap.from(sign, { rotation: i % 2 ? 26 : -26, transformOrigin: "50% 100%", duration: 1.6, ease: "elastic.out(1, 0.35)", scrollTrigger: { trigger: root.current, start: "top 60%" }, delay: i * 0.1 });
      });
    });
  }, { scope: root });
  return (
    <section className="limits" id="limits" ref={root} aria-labelledby="limits-title">
      <h2 id="limits-title">What it does not hide</h2>
      <ul>
        {SIGNS.map(({ sign, title, body }) => (
          <li key={title}><div className="diamond">{sign}</div><div className="board"><h3>{title}</h3><p>{body}</p></div></li>
        ))}
      </ul>
    </section>
  );
}

const COMMANDS = `git clone ${REPO}\ncd nofunder && npm ci\ncp .env.example .env\nnpm run dev`;

export function Exit(): JSX.Element {
  const [copied, setCopied] = useState(false);
  const copy = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(COMMANDS);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };
  return (
    <footer>
      <div className="exit">
        <h2>Run it on your computer</h2>
        <pre tabIndex={0} aria-label="Commands to run Nofunder"><code>{COMMANDS}</code></pre>
        <div className="exit-row">
          <motion.button {...press} className="grade cream" onClick={() => void copy()}>{copied ? <Check size={22} weight="bold" /> : <Copy size={22} weight="bold" />}{copied ? "Copied" : "Copy commands"}</motion.button>
          <a className="grade teal" href={REPO}><GithubLogo size={22} weight="fill" />Read the code</a>
        </div>
        <p>Needs Node 24, a NEAR Intents partner key and about 0.01 BNB</p>
      </div>
      <ul className="built">
        <li><a href="https://www.bnbchain.org"><Logo of="bnb" />Built on BNB Chain</a></li>
        <li><a href="https://near-intents.org"><Logo of="near" />Uses NEAR Intents</a></li>
      </ul>
      <p>MIT licensed and unaudited. It moves real funds. Not for getting around airdrop rules</p>
      <p className="marks">Logos belong to their owners, who do not endorse Nofunder</p>
    </footer>
  );
}
