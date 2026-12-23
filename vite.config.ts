import { createServer, defineConfig, type Plugin } from "vite";

const MARKER = "<!--app-->";

/** Draws the page into index.html at build time, so it reads without JavaScript. */
function prerender(): Plugin {
  return {
    name: "prerender",
    apply: "build",
    transformIndexHtml: {
      order: "pre",
      async handler(html) {
        if (!html.includes(MARKER)) throw new Error(`index.html lost its ${MARKER} marker`);
        const server = await createServer({ root: "web", configFile: false, appType: "custom", server: { middlewareMode: true, ws: false }, optimizeDeps: { noDiscovery: true } });
        try {
          const page = await server.ssrLoadModule("/prerender.tsx");
          return html.replace(MARKER, () => String(page.render()));
        } finally {
          await server.close();
        }
      },
    },
  };
}

export default defineConfig({
  root: "web",
  base: "./",
  plugins: [prerender()],
  build: {
    outDir: "../dist",
    emptyOutDir: true,
    // Large libraries download side by side and stay cacheable.
    rolldownOptions: {
      // React libraries mark files "use client" for server frameworks. This page has no server components.
      onLog: (level, log, report) => {
        if (log.code !== "MODULE_LEVEL_DIRECTIVE") report(level, log);
      },
      output: { codeSplitting: { groups: [{ name: "three", test: /node_modules[\\/]three[\\/]/, maxSize: 400_000 }, { name: "react", test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/ }] } },
    },
  },
});
