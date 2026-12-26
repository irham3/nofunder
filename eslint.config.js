import js from "@eslint/js";
import tseslint from "typescript-eslint";

export default tseslint.config(
  { ignores: ["dist", "dist-keeper", "release", "node_modules", "graphify-out"] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
);
