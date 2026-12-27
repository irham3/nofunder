import { renderToString, renderToStaticMarkup } from "react-dom/server";
import { App } from "./app.tsx";
import { MotionConfig } from "motion/react";
import { Guide } from "./guide.tsx";
import { PlanPage } from "./plan.tsx";

/** Each page as HTML, so it reads without JavaScript. */
export const PAGES: Record<string, () => string> = {
  "/index.html": () => renderToString(<App />),
  "/plan.html": () => renderToString(<MotionConfig reducedMotion="user"><PlanPage /></MotionConfig>),
  "/guide.html": () => renderToStaticMarkup(<Guide />),
};
