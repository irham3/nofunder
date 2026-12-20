import { defineConfig } from "vite";

export default defineConfig({ root: "web", base: "./", build: { outDir: "../dist",
    // three.js is large; two chunks download side by side and stay cacheable.
    rolldownOptions: { output: { codeSplitting: { groups: [{ name: "three", test: /node_modules[\\/]three[\\/]/, maxSize: 400_000 }] } } }, emptyOutDir: true } });
