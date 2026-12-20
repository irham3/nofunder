// The meter beside the three steps: an example run with the keeper's real drop size.
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { animate } from "motion";

gsap.registerPlugin(ScrollTrigger);

const still = matchMedia("(prefers-reduced-motion: reduce)");

export function startStory(): void {
  const balance = document.querySelector("#meter-balance");
  const clock = document.querySelector("#meter-clock");
  const fill = document.querySelector<HTMLElement>(".meter-fill");
  const steps = [...document.querySelectorAll<HTMLElement>(".step")];
  const slots = [...document.querySelectorAll(".slots li")];
  if (!balance || !clock || !fill) throw new Error("story markup is missing");

  let shown = 0;
  const show = (step: HTMLElement): void => {
    for (const other of steps) other.toggleAttribute("data-current", other === step);
    const target = Number(step.dataset.balance);
    clock.textContent = step.dataset.clock ?? "";
    for (const [index, slot] of slots.entries()) slot.toggleAttribute("data-funded", index < Number(step.dataset.funded));
    fill.style.transform = `scaleX(${target / 0.01})`;
    const write = (value: number): void => {
      shown = value;
      balance.textContent = value.toFixed(4);
    };
    if (still.matches) write(target);
    else animate(shown, target, { duration: 0.4, onUpdate: write });
  };

  for (const step of steps) {
    ScrollTrigger.create({ trigger: step, start: "top center", end: "bottom center", onToggle: (self) => void (self.isActive && show(step)) });
  }
  if (steps[0]) show(steps[0]);
}
