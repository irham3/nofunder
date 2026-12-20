// "What a stranger sees": the same three wallets, funded both ways, as public transactions.
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { animate, stagger } from "motion";
import type { Path } from "./scene.ts";

const still = matchMedia("(prefers-reduced-motion: reduce)");

interface View {
  rows: [from: string, to: string, amount: string][];
  linked: string;
  verdict: string;
}

const VIEWS: Record<Path, View> = {
  direct: {
    rows: [
      ["your wallet", "new wallet A", "0.002"],
      ["your wallet", "new wallet B", "0.002"],
      ["your wallet", "new wallet C", "0.002"],
    ],
    linked: "3 of 3",
    verdict: "All three share a first funder, and it is you. Grouping them takes no guesswork.",
  },
  nofunder: {
    rows: [
      ["your wallet", "route deposit address", "0.01"],
      ["shared address (expected)", "new wallet B", "0.002"],
      ["shared address (expected)", "new wallet A", "0.002"],
      ["shared address (expected)", "new wallet C", "0.002"],
    ],
    linked: "0 of 3",
    verdict: "No transfer joins you to them. Someone matching amounts and timing can still guess, and NEAR sees both sides.",
  },
};

type Listener = (path: Path) => void;

/** Keeps both switches, the table and the score on the same path. */
export function startObserver(listener: Listener): void {
  const forms = [...document.querySelectorAll<HTMLFormElement>("form.switch")];
  const body = document.querySelector("#observer-rows");
  const scores = document.querySelectorAll(".linked");
  const verdict = document.querySelector("#observer-verdict");
  if (forms.length === 0 || !body || !verdict) throw new Error("observer markup is missing");

  const show = (path: Path): void => {
    const view = VIEWS[path];
    for (const form of forms) {
      for (const radio of form.querySelectorAll<HTMLInputElement>("input")) radio.checked = radio.value === path;
    }
    body.replaceChildren(
      ...view.rows.map((cells) => {
        const row = document.createElement("tr");
        for (const cell of cells) row.appendChild(document.createElement("td")).textContent = cell;
        row.classList.toggle("mine", cells[0] === "your wallet");
        return row;
      }),
    );
    for (const score of scores) score.textContent = view.linked;
    verdict.textContent = view.verdict;
    document.documentElement.dataset.path = path;
    listener(path);
    // The table changes height, which moves every trigger below it.
    ScrollTrigger.refresh();
    if (!still.matches) animate(body.querySelectorAll("tr"), { opacity: [0, 1], x: [-6, 0] }, { delay: stagger(0.05), duration: 0.25 });
  };

  let touched = false;
  for (const form of forms) {
    form.addEventListener("change", () => {
      touched = true;
      show(new FormData(form).get("path") === "nofunder" ? "nofunder" : "direct");
    });
  }
  show("direct");
  // Play the change once, so a visitor who touches nothing still sees it.
  if (!still.matches) setTimeout(() => void (touched || show("nofunder")), 2600);
}
