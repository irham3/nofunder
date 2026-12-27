import { createRoot } from "react-dom/client";
import { MotionConfig } from "motion/react";
import { Keeper } from "./keeper.tsx";
import { Mark, Recovery } from "./ui.tsx";
import "./style.css";

/** The page the keeper serves on the owner's own computer. The public site does not include it. */
const root = document.getElementById("root");
if (root) {
  createRoot(root).render(
    <MotionConfig reducedMotion="user">
      <header><div className="wrap"><a href="/" className="brand"><Mark />Nofunder</a><p className="here">Runs on this computer</p></div></header>
      <main className="desk wrap"><Recovery><Keeper /></Recovery></main>
    </MotionConfig>,
  );
}
