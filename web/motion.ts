import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Lenis from "lenis";
import "lenis/dist/lenis.css";
import { animate, stagger } from "motion";

gsap.registerPlugin(ScrollTrigger);

export function startMotion(): void {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  const lenis = new Lenis({ anchors: true });
  lenis.on("scroll", ScrollTrigger.update);
  gsap.ticker.add((time) => lenis.raf(time * 1000));
  gsap.ticker.lagSmoothing(0);

  animate(".pitch > *", { opacity: [0, 1], y: [8, 0] }, { delay: stagger(0.06), duration: 0.35 });

}
