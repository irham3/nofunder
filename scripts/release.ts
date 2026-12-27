import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { chmodSync, cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { build } from "vite";
import pkg from "../package.json" with { type: "json" };

/** Builds release/: one archive per system with its own Node.js inside, the checksums and the installers. */
const ROOT = join(import.meta.dirname, "..");
const OUT = join(ROOT, "release");
const WORK = join(OUT, "work");
const NODE = "v24.24.0";
const name = `nofunder-v${pkg.version}`;

/** The checksums come from https://nodejs.org/dist/v24.24.0/SHASUMS256.txt */
const SYSTEMS = [
  { id: "macos-arm64", node: "darwin-arm64.tar.gz", sha256: "a729e07b7a04780eaf657544ab0a6d6c25a64a06f835cbc4caf50d9fe4126e14" },
  { id: "macos-x64", node: "darwin-x64.tar.gz", sha256: "584e8ea7a28ae61bd74d550c23883026b6febf7c0def35588a0ff62128875272" },
  { id: "linux-arm64", node: "linux-arm64.tar.gz", sha256: "b6f6681e3560e4d61ffbcd6686e25640624276f4b6b28015647bbeee0fb9a5a8" },
  { id: "linux-x64", node: "linux-x64.tar.gz", sha256: "dde10a3a9dc4b3a942ecd0aef322dd9ed3ad869eebe7988cfba8101efd6ea937" },
  { id: "windows-x64", node: "win-x64.zip", sha256: "97cde0e6f2bfc44422cdb37ea507ca06f257b8bd70852ee532d44684e46561fc" },
] as const;
type System = (typeof SYSTEMS)[number];

const sha256 = (path: string): string => createHash("sha256").update(readFileSync(path)).digest("hex");

/** Everything except the runtime and the start command is the same on every system. */
async function buildApp(app: string): Promise<void> {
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
  cpSync(join(ROOT, "LICENSE"), join(app, "LICENSE"));
  writeFileSync(join(app, "VERSION"), `${pkg.version}\n`);
}

/** Puts nodejs.org's own binary and license into runtime/. */
async function addRuntime(system: System, app: string): Promise<void> {
  const file = `node-${NODE}-${system.node}`;
  const download = join(WORK, file);
  const response = await fetch(`https://nodejs.org/dist/${NODE}/${file}`);
  if (!response.ok) throw new Error(`${file}: nodejs.org answered ${response.status}`);
  writeFileSync(download, Buffer.from(await response.arrayBuffer()));
  if (sha256(download) !== system.sha256) throw new Error(`${file}: checksum mismatch`);
  const [folder, windows] = [file.replace(/\.(tar\.gz|zip)$/, ""), system.node.endsWith(".zip")];
  const binary = windows ? "node.exe" : "bin/node";
  const wanted = [`${folder}/${binary}`, `${folder}/LICENSE`];
  if (windows) execFileSync("unzip", ["-q", download, ...wanted, "-d", WORK]);
  else execFileSync("tar", ["-xzf", download, "-C", WORK, ...wanted]);
  mkdirSync(join(app, "runtime"));
  cpSync(join(WORK, folder, binary), join(app, "runtime", windows ? "node.exe" : "node"));
  cpSync(join(WORK, folder, "LICENSE"), join(app, "runtime/LICENSE"));
}

async function pack(system: System, common: string): Promise<string> {
  const parent = join(WORK, system.id);
  const app = join(parent, name);
  const windows = system.id.startsWith("windows");
  const command = join(app, "bin", windows ? "nofunder.cmd" : "nofunder");
  cpSync(common, app, { recursive: true });
  mkdirSync(join(app, "bin"));
  cpSync(join(ROOT, "scripts", windows ? "nofunder.cmd" : "nofunder.sh"), command);
  chmodSync(command, 0o755);
  await addRuntime(system, app);
  const archive = `nofunder-${system.id}.${windows ? "zip" : "tar.gz"}`;
  if (windows) execFileSync("zip", ["-qr", join(OUT, archive), name], { cwd: parent });
  else execFileSync("tar", ["-czf", join(OUT, archive), "--no-xattrs", name], { cwd: parent, env: { ...process.env, COPYFILE_DISABLE: "1" } });
  return archive;
}

rmSync(OUT, { recursive: true, force: true });
mkdirSync(WORK, { recursive: true });
const common = join(WORK, "common");
await buildApp(common);
const archives: string[] = [];
for (const system of SYSTEMS) archives.push(await pack(system, common));
writeFileSync(join(OUT, "SHA256SUMS"), archives.map((archive) => `${sha256(join(OUT, archive))}  ${archive}\n`).join(""));
for (const installer of ["install.sh", "install.ps1"]) cpSync(join(ROOT, "scripts", installer), join(OUT, installer));
rmSync(WORK, { recursive: true });
console.log(`release/: ${[...archives, "SHA256SUMS", "install.sh", "install.ps1"].join(", ")}`);
