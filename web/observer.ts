// "What a stranger sees": the same three wallets, funded both ways, as public transactions.
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { animate, stagger } from "motion";

const still = matchMedia("(prefers-reduced-motion: reduce)");

interface View {
  rows: [from: string, to: string, amount: string][];
  linked: string;
  verdict: string;
}

const VIEWS: Record<string, View> = {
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

export function startObserver(): void {
  const form = document.querySelector<HTMLFormElement>("#observer");
  const body = document.querySelector("#observer-rows");
  const linked = document.querySelector("#observer-linked");
  const verdict = document.querySelector("#observer-verdict");
  if (!form || !body || !linked || !verdict) throw new Error("observer markup is missing");

  const show = (): void => {
    const view = VIEWS[String(new FormData(form).get("path"))];
    if (!view) return;
    body.replaceChildren(
      ...view.rows.map((cells) => {
        const row = document.createElement("tr");
        for (const cell of cells) row.appendChild(document.createElement("td")).textContent = cell;
        row.classList.toggle("mine", cells[0] === "your wallet");
        return row;
      }),
    );
    linked.textContent = view.linked;
    verdict.textContent = view.verdict;
    // The table changes height, which moves every trigger below it.
    ScrollTrigger.refresh();
    if (!still.matches) animate(body.querySelectorAll("tr"), { opacity: [0, 1], x: [-6, 0] }, { delay: stagger(0.05), duration: 0.25 });
  };
  form.addEventListener("change", show);
  show();
}
