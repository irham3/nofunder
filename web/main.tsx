import { hydrateRoot } from "react-dom/client";
import { App } from "./app.tsx";
import { Recovery } from "./ui.tsx";
import "./style.css";

const root = document.getElementById("root");
if (root) hydrateRoot(root, <Recovery><App /></Recovery>);
