import { cp, mkdir, rm } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import esbuild from "esbuild";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, "..");
const distDir = path.join(rootDir, "dist");

const entryPoints = [
  {
    in: path.join(rootDir, "src/background/service-worker.ts"),
    out: path.join(distDir, "background/service-worker.js")
  },
  {
    in: path.join(rootDir, "src/content/index.ts"),
    out: path.join(distDir, "content/content.js")
  },
  {
    in: path.join(rootDir, "src/popup/index.ts"),
    out: path.join(distDir, "popup/index.js")
  },
  {
    in: path.join(rootDir, "src/options/index.ts"),
    out: path.join(distDir, "options/index.js")
  }
];

await rm(distDir, { recursive: true, force: true });
await mkdir(path.join(distDir, "background"), { recursive: true });
await mkdir(path.join(distDir, "content"), { recursive: true });
await mkdir(path.join(distDir, "popup"), { recursive: true });
await mkdir(path.join(distDir, "options"), { recursive: true });

await Promise.all(
  entryPoints.map(({ in: entry, out }) =>
    esbuild.build({
      entryPoints: [entry],
      bundle: true,
      format: "esm",
      outfile: out,
      target: "chrome114",
      platform: "browser",
      sourcemap: true
    })
  )
);

await Promise.all([
  cp(path.join(rootDir, "manifest.json"), path.join(distDir, "manifest.json")),
  cp(path.join(rootDir, "src/popup/popup.html"), path.join(distDir, "popup/popup.html")),
  cp(path.join(rootDir, "src/options/options.html"), path.join(distDir, "options/options.html"))
]);

