import { renderToString } from "react-dom/server";
import { App } from "./app.tsx";

/** The page as HTML, so it reads without JavaScript. */
export const render = (): string => renderToString(<App />);
