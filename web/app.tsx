import { useGSAP } from "@gsap/react";
import { List, Pause, Play, X } from "@phosphor-icons/react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Lenis from "lenis";
import { MotionConfig } from "motion/react";
import { useEffect, useRef, useState, type JSX } from "react";
import { Hero } from "./hero.tsx";
import { Limits } from "./limits.tsx";
import { Night } from "./night.tsx";
import { Nights } from "./nights.tsx";
import { Office } from "./office.tsx";
import { Rules } from "./rules.tsx";
import { Footer, Run } from "./run.tsx";
import { Mark } from "./ui.tsx";
import { prefersCalm } from "./use-station.ts";
import { Ways } from "./ways.tsx";

gsap.registerPlugin(ScrollTrigger, useGSAP);

const LINKS = [["#how", "How a night goes"], ["#rules", "Rules"], ["#try", "Planner"], ["#office", "The app"], ["#limits", "Limits"]] as const;

function Header({ paused, onPause }: { paused: boolean; onPause: () => void }): JSX.Element {
  const [open, setOpen] = useState(false);
  const motionLabel = paused ? "Play motion" : "Pause motion";
  const MotionIcon = paused ? Play : Pause;
  const MenuIcon = open ? X : List;
  return (
    <header onKeyDown={(event) => event.key === "Escape" && setOpen(false)}>
      <div className="wrap">
        <a href="#top" className="brand"><Mark />Nofunder</a>
        <nav id="menu" aria-label="Page" data-open={open || undefined}>{LINKS.map(([href, text]) => <a key={href} href={href} onClick={() => setOpen(false)}>{text}</a>)}</nav>
        <button className="icon" onClick={onPause} aria-label={motionLabel} title={motionLabel}><MotionIcon size={17} weight="fill" /></button>
        <a className="button" href="#run">Run it yourself</a>
        <button className="icon menu" onClick={() => setOpen(!open)} aria-expanded={open} aria-controls="menu" aria-label="Menu"><MenuIcon size={24} weight="bold" /></button>
      </div>
    </header>
  );
}

function useSmoothScroll(): void {
  useEffect(() => {
    if (prefersCalm()) return;
    const lenis = new Lenis({ anchors: true, lerp: 0.12 });
    const tick = (time: number): void => lenis.raf(time * 1000);
    lenis.on("scroll", ScrollTrigger.update);
    gsap.ticker.add(tick);
    gsap.ticker.lagSmoothing(0);
    return () => {
      gsap.ticker.remove(tick);
      lenis.destroy();
    };
  }, []);
}

/** Working panels rise into place once. The first screen never waits for it. */
const PANELS = ".head, .bench, .plan, .compare, .room, .views, .more, .run-in";

export function App(): JSX.Element {
  const [paused, setPaused] = useState(false);
  const main = useRef<HTMLElement>(null);
  useSmoothScroll();
  useGSAP(() => {
    if (!prefersCalm()) {
      for (const panel of gsap.utils.toArray<HTMLElement>(PANELS)) {
        gsap.from(panel, { y: 36, opacity: 0, duration: 0.8, ease: "power3.out", clearProps: "all", scrollTrigger: { trigger: panel, start: "top 88%", once: true } });
      }
    }
    // Opened details and late fonts move everything below them.
    const watch = new ResizeObserver(() => ScrollTrigger.refresh());
    if (main.current) watch.observe(main.current);
    return () => watch.disconnect();
  }, { scope: main });
  return (
    <MotionConfig reducedMotion="user">
      <a className="skip" href="#how">Skip to content</a>
      <Header paused={paused} onPause={() => setPaused(!paused)} />
      <main ref={main}><Hero paused={paused} /><Night paused={paused} /><Rules /><Nights /><Ways /><Office /><Limits /><Run /></main>
      <Footer />
    </MotionConfig>
  );
}
