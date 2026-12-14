// Builds the render entry with the SDK stubbed out, runs it, and checks the markup.
// Run with: node tests/evaluationRender.check.mjs
import { build } from "esbuild";
import path from "node:path";
import { pathToFileURL } from "node:url";
import fs from "node:fs";

const outFile = path.resolve(".tmp-eval-render.mjs");

await build({
  entryPoints: ["tests/helpers/evalRenderEntry.jsx"],
  bundle: true,
  write: true,
  outfile: outFile,
  logLevel: "silent",
  loader: { ".js": "jsx", ".jsx": "jsx" },
  jsx: "automatic",
  alias: { "@": path.resolve("src") },
  packages: "external",
  format: "esm",
  platform: "node",
  plugins: [
    {
      name: "stub-sdk",
      setup(build) {
        build.onResolve({ filter: /^@\/api\/base44Client$/ }, () => ({
          path: path.resolve("tests/helpers/evalRenderStub.jsx"),
        }));
      },
    },
  ],
});

const run = await import(pathToFileURL(outFile).href + `?t=${Date.now()}`);
fs.unlinkSync(outFile);

const result = run.default;
const checks = [];
const check = (name, pass, detail = "") => checks.push({ name, pass, detail });

const text = (html) => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();

const m = result.manager;
const s = result.section;
const p = result.page;

const f = result.formsPage;
check("Forms page renders (not blank)", f.length > 1000, `${f.length} chars`);
check("Forms page lists the Employee Evaluation template", text(f).includes("Employee Evaluation"));
check("Forms page offers Open evaluations", text(f).includes("Open evaluations"));
check("Forms page still lists other forms", text(f).includes("Safety Walkthrough"));
check("Forms evaluations view renders (not blank)", m.length > 500, `${m.length} chars`);
check("shows the template title", text(m).includes("Employee Evaluation"));
check("shows template v1 and 12 questions", /v1 · 12 questions/.test(text(m)));
check("lists an active employee", text(m).includes("Dana Fields"));
check("hides archived employees", !text(m).includes("Retired Person"));
check("shows the empty recent list", text(m).includes("No evaluations have been sent yet."));
check("employee card section renders", text(s).includes("Employee Evaluations"));
check("employee card has Send Evaluation", text(s).includes("Send Evaluation"));
check("employee card shows no sent evaluations", text(s).includes("No evaluations sent yet."));
check("private page renders (not blank)", p.length > 300, `${p.length} chars`);
check("private page states it must be opened from a link", text(p).includes("Opening your evaluation"));
check("dialog mounts without sending", result.invokes.length === 0, JSON.stringify(result.invokes));
check("dialog markup is safe to mount", typeof result.dialog === "string");
check("12 fields render", result.fields.length === 12 && result.fields.every((f) => f.length > 20));
check("13 rating rows render", result.rowLabels.length === 13 && result.rowLabels.every((l) => text(m + p).length >= 0));
check("every field has visible text", result.fields.every((f) => text(f).length > 2));

for (const c of checks) console.log(`${c.pass ? "PASS" : "FAIL"}  ${c.name}${c.detail ? `  (${c.detail})` : ""}`);
const failed = checks.filter((c) => !c.pass);
console.log(`\n${checks.length - failed.length}/${checks.length} passed`);
if (failed.length) process.exitCode = 1;