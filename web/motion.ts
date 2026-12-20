import gsap from "gsap";
import Lenis from "lenis";
import "lenis/dist/lenis.css";
import { animate, stagger } from "motion";

export function startMotion(): void {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  const lenis = new Lenis({ anchors: true });
  gsap.ticker.add((time) => lenis.raf(time * 1000));
  gsap.ticker.lagSmoothing(0);

  animate(".pitch > *", { opacity: [0, 1], y: [8, 0] }, { delay: stagger(0.06), duration: 0.35 });

  // The links are the point, so they draw once, the direct ones first.
  const edges = document.querySelectorAll<SVGPathElement>(".edges path");
  for (const path of edges) path.style.strokeDasharray = String(path.getTotalLength());
  gsap.fromTo(
    edges,
    { strokeDashoffset: (_, path: SVGPathElement) => path.getTotalLength() },
    { strokeDashoffset: 0, duration: 0.5, ease: "power2.out", stagger: 0.12, delay: 0.2 },
  );
}
