import { useGSAP } from "@gsap/react";
import NumberFlow from "@number-flow/react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useRef, useState, type JSX } from "react";
import { LOGO } from "./ui.tsx";

gsap.registerPlugin(ScrollTrigger, useGSAP);

const STEPS = [
  { title: "You deposit once", body: "Your 0.01 BNB goes into a private balance held by NEAR Intents", level: 0.01 },
  { title: "Nofunder waits", body: "20 to 90 minutes, picked at random, so the timing says less", level: 0.01 },
  { title: "Each new wallet gets gas", body: "0.002 BNB each, in random order, whenever one runs low", level: 0.0037 },
] as const;
const LEVELS = [0.01, 0.0079, 0.0058, 0.0037];
const height = (bnb: number): number => (bnb / 0.01) * 150;
const PIPES = { B: "M320 300V236H352V150", A: "M320 300V250H140V150", C: "M320 300V250H528V150" } as const;

const smallCar = (x: number, body: string, letter: string): JSX.Element => (
  <g transform={`translate(${x} 84)`} key={letter}>
    <path d="M22 24 32 4q2-4 7-4h32q5 0 7 4l10 20z" fill="#22393c" />
    <path d="M0 54V32q0-7 8-8h88q10 0 10 9v21z" fill={body} />
    <circle cx="53" cy="38" r={letter.length > 1 ? 13 : 11} fill="#161511" />
    <text x="53" y={letter.length > 1 ? 41.5 : 43.5} textAnchor="middle" fontSize={letter.length > 1 ? 9 : 15} fontWeight="900" fill="#fff6e0">{letter}</text>
    <circle className={`lamp lamp-${letter}`} cx="94" cy="36" r="5" fill="#161511" />
    {[24, 82].map((c) => <circle key={c} cx={c} cy="55" r="11" fill="#161511" stroke="#fff6e0" strokeWidth="3" />)}
  </g>
);

export function How(): JSX.Element {
  const root = useRef<HTMLElement>(null);
  const [step, setStep] = useState(0);
  const [level, setLevel] = useState(0.01);

  useGSAP(() => {
    const media = gsap.matchMedia();
    media.add("(prefers-reduced-motion: reduce)", () => {
      gsap.set(".fuel", { attr: { y: 480 - height(0.0037), height: height(0.0037) } });
      gsap.set(".lamp", { attr: { fill: "#e8a13a" } });
      gsap.set(".flow", { strokeDashoffset: 0 });
      setStep(2);
      setLevel(0.0037);
    });
    media.add("(prefers-reduced-motion: no-preference)", () => {
      const line = gsap.timeline({
        defaults: { ease: "none" },
        scrollTrigger: {
          trigger: root.current, start: "top top", end: "bottom bottom", scrub: 0.4,
          onUpdate: ({ progress }) => {
            setStep(progress < 0.22 ? 0 : progress < 0.44 ? 1 : 2);
            setLevel(LEVELS[progress < 0.5 ? 0 : progress < 0.68 ? 1 : progress < 0.86 ? 2 : 3] ?? 0.01);
          },
        },
      });
      line.fromTo(".fuel", { attr: { y: 440, height: 40 } }, { attr: { y: 480 - height(0.01), height: height(0.01) }, duration: 2.2 }, 0)
        .fromTo(".inlet", { strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: 1.2 }, 0)
        .to(".inlet", { strokeDashoffset: -1, duration: 0.8 }, 1.4)
        .fromTo(".hand", { rotation: 0, svgOrigin: "560 400" }, { rotation: 660, svgOrigin: "560 400", duration: 2.2 }, 2.2);
      (["B", "A", "C"] as const).forEach((letter, i) => {
        const at = 4.4 + i * 1.8;
        const left = height(LEVELS[i + 1] ?? 0);
        line.fromTo(`.flow-${letter}`, { strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: 0.9 }, at)
          .to(".fuel", { attr: { y: 480 - left, height: left }, duration: 0.9 }, at)
          .to(`.lamp-${letter}`, { attr: { fill: "#e8a13a", r: 7 }, duration: 0.2 }, at + 0.8);
      });
      line.to({}, { duration: 0.2 });
    });
  }, { scope: root });

  return (
    <section className="under" id="how" ref={root} aria-labelledby="how-title">
      <div className="under-stage">
        <div className="under-copy">
          <h2 id="how-title">One deposit in, separate payments out</h2>
          <ol>
            {STEPS.map((s, i) => (
              <li key={s.title} data-on={i === step || undefined}>
                <h3>{s.title}</h3>
                <p>{s.body}</p>
              </li>
            ))}
          </ol>
        </div>
        <figure className="cutaway">
          <svg viewBox="-116 0 756 560" role="img" aria-label="Your wallet fills a closed tank, the private balance. The tank feeds wallets A, B and C through one BNB pump. The tank is held by NEAR Intents">
            <rect x="-900" y="-600" width="2440" height="750" fill="#e8a13a" />
            <rect x="-900" y="146" width="2440" height="14" fill="#fff6e0" />
            <path d="M-900 226q150-26 300 0t300 0 300 0 300 0 300 0 300 0 300 0 300 0V600H-900z" fill="#4a2812" />
            <path d="M-900 470q200-34 400 0t400 0 400 0 400 0 400 0 400 0V2400H-900z" fill="#38200f" />
            {[[40, 360, 15], [70, 512, 22], [604, 262, 13], [470, 530, 16], [196, 526, 10]].map(([x, y, r]) => <ellipse key={`${x}`} cx={x} cy={y} rx={r} ry={(r ?? 10) * 0.7} fill="#7a4a22" />)}
            <g fill="none" stroke="#161511" strokeWidth="20" strokeLinejoin="round">
              {Object.values(PIPES).map((d) => <path key={d} d={d} />)}
              <path d="M28 146V392H160" />
            </g>
            <g fill="none" stroke="#e8a13a" strokeWidth="9" strokeLinejoin="round">
              {Object.entries(PIPES).map(([k, d]) => <path key={k} d={d} className={`flow flow-${k}`} pathLength={1} strokeDasharray="1 1" />)}
              <path d="M28 146V392H160" className="inlet" pathLength={1} strokeDasharray="1 1" />
            </g>
            <rect x="8" y="134" width="40" height="16" rx="5" fill="#c2321b" />
            <rect x="136" y="296" width="368" height="196" rx="96" fill="#0f5c60" />
            <clipPath id="tank"><rect x="150" y="310" width="340" height="170" rx="84" /></clipPath>
            <g clipPath="url(#tank)">
              <rect x="150" y="310" width="340" height="170" fill="#0a3436" />
              <rect className="fuel" x="150" y={480 - height(0.01)} width="340" height={height(0.01)} fill="#e8a13a" />
            </g>
            <g transform="translate(228 424)">
              <g className="holder"><rect width="184" height="46" rx="6" fill="#fff6e0" />
              <image href={LOGO.near} x="9" y="8" width="30" height="30" />
              <text x="49" y="30" fontSize="20" fontWeight="800" fill="#161511">NEAR Intents</text></g>
            </g>
            <g className="yours">{smallCar(-108, "#c2321b", "YOU")}</g>
            {smallCar(80, "#fff6e0", "A")}
            {smallCar(480, "#fff6e0", "C")}
            <g transform="translate(296 34)">
              <circle cx="24" cy="2" r="17" fill="#fff6e0" />
              <rect x="0" y="18" width="48" height="98" rx="8" fill="#161511" />
              <rect x="-3" y="18" width="54" height="13" rx="6" fill="#c2321b" />
              <rect x="6" y="41" width="36" height="36" rx="3" fill="#161511" stroke="#fff6e0" strokeWidth="3" />
              <image href={LOGO.bnb} x="13" y="48" width="22" height="22" />
            </g>
            {smallCar(356, "#0f5c60", "B")}
            <circle cx="560" cy="400" r="44" fill="#fff6e0" stroke="#161511" strokeWidth="8" />
            {[0, 90, 180, 270].map((a) => <rect key={a} x="558" y="364" width="4" height="9" fill="#161511" transform={`rotate(${a} 560 400)`} />)}
            <path className="hand" d="M560 404V374" stroke="#c2321b" strokeWidth="6" strokeLinecap="round" />
          </svg>
          <figcaption><NumberFlow value={level} format={{ minimumFractionDigits: 4 }} /> BNB left in the tank</figcaption>
        </figure>
      </div>
    </section>
  );
}
