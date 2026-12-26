import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { chmodSync, cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { build } from "vite";
import pkg from "../package.json" with { type: "json" };

/** Builds release/: the archive, its checksum and the installer, ready to attach to a GitHub Release. */
const ROOT = join(import.meta.dirname, "..");
const OUT = join(ROOT, "release");
const name = `nofunder-v${pkg.version}`;
const app = join(OUT, name);

rmSync(OUT, { recursive: true, force: true });
execFileSync("npm", ["run", "build"], { cwd: ROOT, stdio: ["ignore", "ignore", "inherit"] });
await build({
  configFile: false,
  root: ROOT,
  publicDir: false,
  logLevel: "warn",
  ssr: { noExternal: true },
  build: { ssr: "src/server/main.ts", outDir: join(app, "lib"), target: "node24", license: { fileName: "THIRD-PARTY.md" }, rolldownOptions: { output: { entryFileNames: "main.mjs", codeSplitting: false } } },
});
// The keeper's page shows no pictures of the station.
cpSync(join(ROOT, "dist-keeper"), join(app, "page"), { recursive: true, filter: (path) => !/\/(station|og\.png|_headers)$/.test(path) });
mkdirSync(join(app, "bin"));
cpSync(join(ROOT, "scripts/nofunder.sh"), join(app, "bin/nofunder"));
chmodSync(join(app, "bin/nofunder"), 0o755);
cpSync(join(ROOT, "LICENSE"), join(app, "LICENSE"));
writeFileSync(join(app, "VERSION"), `${pkg.version}\n`);

const archive = `${name}.tar.gz`;
execFileSync("tar", ["-czf", archive, "--no-xattrs", name], { cwd: OUT, env: { ...process.env, COPYFILE_DISABLE: "1" } });
writeFileSync(join(OUT, "SHA256SUMS"), `${createHash("sha256").update(readFileSync(join(OUT, archive))).digest("hex")}  ${archive}\n`);
cpSync(join(ROOT, "scripts/install.sh"), join(OUT, "install.sh"));
rmSync(app, { recursive: true });
console.log(`release/${archive}, release/SHA256SUMS, release/install.sh`);
