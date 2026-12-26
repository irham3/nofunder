import { renderToString, renderToStaticMarkup } from "react-dom/server";
import { App } from "./app.tsx";
import { Guide } from "./guide.tsx";

/** Each page as HTML, so it reads without JavaScript. */
export const PAGES: Record<string, () => string> = {
  "/index.html": () => renderToString(<App />),
  "/guide.html": () => renderToStaticMarkup(<Guide />),
};
