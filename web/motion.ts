import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Lenis from "lenis";
import "lenis/dist/lenis.css";
import { animate, stagger } from "motion";

gsap.registerPlugin(ScrollTrigger);

const length = (_: number, path: SVGPathElement): number => path.getTotalLength();

/** Draws the direct links first and the shared route after them, at the pace the reader scrolls. */
function drawLedgers(): void {
  const paths = document.querySelectorAll<SVGPathElement>(".ledgers .edges path");
  gsap.set(paths, { strokeDasharray: length });
  gsap.fromTo(
    paths,
    { strokeDashoffset: length },
    { strokeDashoffset: 0, ease: "none", stagger: 0.3, scrollTrigger: { trigger: ".ledgers", start: "top 85%", end: "top 35%", scrub: true } },
  );
}

export function startMotion(): void {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  const lenis = new Lenis({ anchors: true });
  lenis.on("scroll", ScrollTrigger.update);
  gsap.ticker.add((time) => lenis.raf(time * 1000));
  gsap.ticker.lagSmoothing(0);

  animate(".pitch > *", { opacity: [0, 1], y: [8, 0] }, { delay: stagger(0.06), duration: 0.35 });

  drawLedgers();
}
