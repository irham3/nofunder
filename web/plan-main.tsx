import { MotionConfig } from "motion/react";
import { hydrateRoot } from "react-dom/client";
import { PlanPage } from "./plan.tsx";
import { Recovery } from "./ui.tsx";
import "./style.css";

const root = document.getElementById("root");
if (root) hydrateRoot(root, <MotionConfig reducedMotion="user"><Recovery><PlanPage /></Recovery></MotionConfig>);
