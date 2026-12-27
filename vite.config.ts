import { createServer, defineConfig, type Plugin } from "vite";

const MARKER = "<!--app-->";

/** Draws each page into its HTML file at build time, so it reads without JavaScript. */
function prerender(): Plugin {
  return {
    name: "prerender",
    apply: "build",
    transformIndexHtml: {
      order: "pre",
      async handler(html, { path }) {
        if (!html.includes(MARKER)) throw new Error(`${path} lost its ${MARKER} marker`);
        const server = await createServer({ root: "web", configFile: false, appType: "custom", server: { middlewareMode: true, ws: false }, optimizeDeps: { noDiscovery: true } });
        try {
          const { PAGES } = await server.ssrLoadModule("/prerender.tsx");
          return html.replace(MARKER, () => String(PAGES[path]()));
        } finally {
          await server.close();
        }
      },
    },
  };
}

/** Two builds: the public site, and with `--mode keeper` the page the local keeper serves. */
export default defineConfig(({ mode }) => {
  const keeper = mode === "keeper";
  return {
    root: "web",
    base: "./",
    plugins: keeper ? [] : [prerender()],
    build: {
      outDir: keeper ? "../dist-keeper" : "../dist",
      emptyOutDir: true,
      license: { fileName: "THIRD-PARTY.md" },
      rolldownOptions: {
        input: keeper ? "web/keeper.html" : ["web/index.html", "web/plan.html", "web/guide.html"],
        // React libraries mark files "use client" for server frameworks. This page has no server components.
        onLog: (level, log, report) => {
          if (log.code !== "MODULE_LEVEL_DIRECTIVE") report(level, log);
        },
        output: { codeSplitting: { groups: [{ name: "react", test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/ }] } },
      },
    },
  };
});
