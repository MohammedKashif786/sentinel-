import { build } from "esbuild";
import { fileURLToPath } from "node:url";
import path from "node:path";

const here = path.dirname(fileURLToPath(import.meta.url));
const outfile = path.resolve(here, "../../sentinelml-site/js/topology3d.js");

await build({
  entryPoints: [path.resolve(here, "src/main.tsx")],
  outfile,
  bundle: true,
  format: "esm",
  target: ["es2020"],
  jsx: "automatic",
  minify: true,
  legalComments: "none",
  define: {
    "process.env.NODE_ENV": '"production"',
  },
  banner: {
    js: "/* SentinelML 3D topology stage — built from tools/topology3d. Do not edit directly. */",
  },
});

console.log(`Built ${outfile}`);
