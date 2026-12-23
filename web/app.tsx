import { GithubLogo, List, X } from "@phosphor-icons/react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Lenis from "lenis";
import { MotionConfig } from "motion/react";
import { Dialog } from "radix-ui";
import { useEffect, useState, type JSX } from "react";
import { Mark } from "./art.tsx";
import { Day } from "./day.tsx";
import { Hero } from "./hero.tsx";
import { How } from "./how.tsx";
import { Exit, Limits } from "./limits.tsx";
import { Office } from "./office.tsx";
import { Rules } from "./rules.tsx";
import { REPO } from "./ui.tsx";

const LINKS = [["#how", "How it works"], ["#try", "Timing"], ["#rules", "Rules"], ["#office", "The app"], ["#limits", "Limits"]] as const;

function Header(): JSX.Element {
  const [open, setOpen] = useState(false);
  return (
    <header>
      <a href="#top" className="brand"><Mark />Nofunder</a>
      <nav aria-label="Page">{LINKS.map(([href, text]) => <a key={href} href={href}>{text}</a>)}</nav>
      <a className="repo" href={REPO} aria-label="Nofunder on GitHub"><GithubLogo size={24} weight="fill" /></a>
      <Dialog.Root open={open} onOpenChange={setOpen}>
        <Dialog.Trigger className="menu" aria-label="Open menu"><List size={26} weight="bold" /></Dialog.Trigger>
        <Dialog.Portal>
          <Dialog.Content className="sheet" aria-describedby={undefined}>
            <Dialog.Title>Go to</Dialog.Title>
            {LINKS.map(([href, text]) => <a key={href} href={href} onClick={() => setOpen(false)}>{text}</a>)}
            <a href={REPO}>Source on GitHub</a>
            <Dialog.Close className="menu" aria-label="Close menu"><X size={26} weight="bold" /></Dialog.Close>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </header>
  );
}

function useSmoothScroll(): void {
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const lenis = new Lenis({ anchors: true });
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

export function App(): JSX.Element {
  useSmoothScroll();
  return (
    <MotionConfig reducedMotion="user">
      <a className="skip" href="#how">Skip to content</a>
      <Header />
      <main><Hero /><How /><Day /><Rules /><Office /><Limits /></main>
      <Exit />
    </MotionConfig>
  );
}
