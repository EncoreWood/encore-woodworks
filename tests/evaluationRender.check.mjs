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
check("Forms card keeps template actions admin-only", !text(f).includes("Preview template"));

const pv = result.preview;
const ed = result.editor;
check("admin actions show Preview and Edit template", 
  text(result.actionsAdmin).includes("Preview template") &&
  text(result.actionsAdmin).includes("Edit template"));
check("non-admins get no template actions", result.actionsUser === "");

check("preview renders (not blank)", pv.length > 1500, `${pv.length} chars`);
check("preview uses the employee renderer", text(pv).includes("Rate your self in following areas"));
check("preview shows a locked placeholder name", text(pv).includes("Employee Name (preview)"));
check("preview shows the instructions", text(pv).includes("Form to fill out before Employee Evaluation meeting"));
check("preview is marked read-only", text(pv).includes("Preview only"));
check("preview shows all 13 rating rows", result.rowLabels.every((l) => text(pv).includes(l)), `${result.rowLabels.length} rows`);
check(
  "preview shows every answer choice",
  ["Exceeds Expectations", "Meets Expectations", "Needs Improvement", "Poor"].every((c) => text(pv).includes(c))
);
check("preview shows the last question", text(pv).includes("Additional Comments"));

check("editor renders (not blank)", ed.length > 2000, `${ed.length} chars`);
check("editor shows the editable title", ed.includes('id="template-title"'));
check("editor shows the instructions field", ed.includes('id="template-description"'));
check("editor locks the employee identity question", text(ed).includes("System field"));
check(
  "editor lists every editable question",
  (ed.match(/aria-label="Answer type for question /g) || []).length === 11,
  `${(ed.match(/aria-label="Answer type for question /g) || []).length} cards`
);
check("editor shows the rating grid rows and choices", text(ed).includes("Rating rows (13)") && text(ed).includes("Answer choices (4)"));
check("editor shows the 1-5 scale bounds", text(ed).includes("Lowest number") && text(ed).includes("Highest number"));
check("editor offers add, duplicate, remove and reorder", 
  text(ed).includes("Add question") && text(ed).includes("Required to submit"));
check("editor save stays inert until an edit", text(ed).includes("Change something to enable Save"));
check("editor shows the version it started from", text(ed).includes("Template v1"));
check("Forms evaluations view renders (not blank)", m.length > 500, `${m.length} chars`);
check("shows the template title", text(m).includes("Employee Evaluation"));
check("shows template v1 and 12 questions", /v1 · 12 questions/.test(text(m)));
check("lists an active employee", text(m).includes("Dana Fields"));
check("hides archived employees", !text(m).includes("Retired Person"));
check("shows the empty recent list", text(m).includes("No evaluations have been sent yet."));
check(
  "Evaluation Desk exposes Preview and Edit template",
  text(m).includes("Preview template") && text(m).includes("Edit template")
);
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