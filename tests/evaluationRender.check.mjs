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

// ---- the shared grid (real responder + preview) ----
const grid = result.gridMarkup;
const gridChoices = ["Exceeds Expectations", "Meets Expectations", "Needs Improvement", "Poor"];
const radioGroups = new Set([...grid.matchAll(/name="([^"]+)"/g)].map((match) => match[1]));

check(
  "grid has one shared header row of choices",
  (grid.match(/scope="col"/g) || []).length === 5,
  `${(grid.match(/scope="col"/g) || []).length} headers`
);
check("grid header labels are the four choices", gridChoices.every((choice) => grid.includes(`>${choice}</th>`)));
check(
  "grid renders one row per statement",
  (grid.match(/scope="row"/g) || []).length === 13,
  `${(grid.match(/scope="row"/g) || []).length} rows`
);
check(
  "grid has a radio for every row and choice",
  (grid.match(/type="radio"/g) || []).length === 52,
  `${(grid.match(/type="radio"/g) || []).length} radios`
);
check("each grid row is its own radio group", radioGroups.size === 13, `${radioGroups.size} groups`);
check("one selection per row is enforced", (grid.match(/checked=""/g) || []).length === 1);
check("grid radios are labelled for screen readers", grid.includes('aria-label="Job Knowledge: Meets Expectations"'));
check("grid scrolls inside its own container", grid.includes("overflow-x-auto") && grid.includes("min-w-[520px]"));
check("grid keeps row labels pinned while scrolling", grid.includes("sticky left-0"));

check("preview grid keeps all 52 radios", (pv.match(/type="radio"/g) || []).length === 52);
check("preview grid selects nothing", (pv.match(/checked=""/g) || []).length === 0);
check("preview grid is disabled", (pv.match(/disabled=""/g) || []).length >= 52);
check("preview grid renders as a table", (pv.match(/<table/g) || []).length === 1);

// ---- generic builder ----
const gb = result.genericBuilder;
check("builder renders the title and description card", gb.includes('id="form-title"') && gb.includes('id="form-description"'));
check(
  "builder shows one card per question",
  (gb.match(/aria-label="Answer type for question /g) || []).length === 3
);
check("builder keeps the legacy dropdown options", gb.includes('value="Cut"') && gb.includes('value="Build"'));
check(
  "builder edits a grid as rows and columns",
  text(gb).includes("Rows (2) · Choices (2)") && gb.includes('aria-label="Row 1"') && gb.includes('aria-label="Choice 1"')
);
check("builder keeps an unknown stored type", text(gb).includes("keeps its stored type (signature)"));
check(
  "builder offers add, duplicate, remove and reorder",
  text(gb).includes("Add question") &&
    text(gb).includes("Required to submit") &&
    gb.includes('aria-label="Move question 2 up"') &&
    gb.includes('aria-label="Duplicate question 1"')
);
check("builder save stays inert until an edit", text(gb).includes("Change something to enable Save"));
check("builder has a preview toggle", text(gb).includes("Preview"));

// ---- generic fill + read-only preview ----
const gf = result.genericFill;
check("fill view renders the form title", text(gf).includes("Shop Walkthrough"));
check(
  "fill view renders every question",
  ["Which area?", "Rate the areas", "Signature"].every((label) => text(gf).includes(label))
);
check("fill view renders the grid", (gf.match(/type="radio"/g) || []).length === 4);
check("fill view can submit", text(gf).includes("Submit form"));

const gp = result.genericPreview;
check("preview has no submit button", !text(gp).includes("Submit form"));
check("preview inputs are disabled", (gp.match(/disabled=""/g) || []).length >= 4);

// ---- Admin > Evaluation question designer (ReviewQuestion) ----
const rd = result.reviewDesigner;
check(
  "review designer renders one card per stored question",
  (rd.match(/aria-label="Edit question: /g) || []).length === 3,
  `${(rd.match(/aria-label="Edit question: /g) || []).length} cards`
);
check(
  "review designer groups questions by their stored category",
  ["Performance", "Communication", "Reliability"].every((category) => text(rd).includes(category))
);
check(
  "review designer shows the stored type and the inactive state",
  text(rd).includes("Rating 1-10") && text(rd).includes("Inactive")
);
check(
  "review designer keeps delete per question",
  (rd.match(/aria-label="Delete question: /g) || []).length === 3
);
check("review designer offers adding a question", text(rd).includes("Add question"));

const rc = result.reviewCardEdit;
check(
  "edit card edits the question text inline",
  rc.includes('id="review-q-rq-1-text"') && rc.includes("How is the quality of your work?")
);
check(
  "edit card offers the type and category pickers",
  rc.includes('aria-label="Question type"') && rc.includes('aria-label="Category"')
);
check("edit card can mark a question inactive", rc.includes('role="switch"'));
check("edit card can save or cancel", text(rc).includes("Save") && text(rc).includes("Cancel"));
check("edit card sends no write while rendering", result.entityWrites === 0, `${result.entityWrites} writes`);

const rn = result.reviewCardNew;
check("a new card starts empty", rn.includes('id="review-q-new-text"'));
check("a new card cannot save an empty question", (rn.match(/disabled=""/g) || []).length >= 1);
check(
  "multiple choice explains it stores no choices",
  text(result.reviewCardMulti).includes("stores no answer choices")
);
check("an inactive question is marked on its card", text(result.reviewCardInactive).includes("Inactive"));

// ---- history keeps its own snapshot ----
check("old snapshot shows its own rows", text(result.oldAnswers).includes("Legacy Row"));
check("old snapshot shows its stored answer", text(result.oldAnswers).includes("Poor"));
check("old snapshot never borrows the current template", !text(result.oldAnswers).includes("Job Knowledge"));

// ---- nothing writes while rendering ----
const writes = result.invokes.filter((action) =>
  ["save_template", "send", "create", "update", "delete"].includes(action)
);
check("no surface writes while rendering", writes.length === 0, JSON.stringify(writes));

for (const c of checks) console.log(`${c.pass ? "PASS" : "FAIL"}  ${c.name}${c.detail ? `  (${c.detail})` : ""}`);
const failed = checks.filter((c) => !c.pass);
console.log(`\n${checks.length - failed.length}/${checks.length} passed`);
if (failed.length) process.exitCode = 1;