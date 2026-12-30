import { useEffect, useMemo, useState } from "react";
import { Search, CornerDownLeft, Archive } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { usePaneNavigate } from "@/lib/paneSearch";
import { createPageUrl } from "@/utils";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";

const MAX_RESULTS = 40;

// App-wide project search: type a project, client, address or contact and jump
// straight to that project's page from whatever page you are on.
export default function ProjectSearchDialog({ open, onOpenChange }) {
  const navigate = usePaneNavigate();
  const [term, setTerm] = useState("");
  const [projects, setProjects] = useState(null);

  // Loaded once per session, the first time the search is opened
  useEffect(() => {
    if (!open || projects) return;
    let cancelled = false;
    base44.entities.Project.list("-updated_date", 500)
      .then((res) => { if (!cancelled) setProjects(Array.isArray(res) ? res : res?.items || []); })
      .catch((error) => {
        console.error("Failed to load projects for search:", error);
        if (!cancelled) setProjects([]);
      });
    return () => { cancelled = true; };
  }, [open, projects]);

  const query = term.trim().toLowerCase();
  const results = useMemo(() => {
    if (!query || !projects) return [];
    const matches = projects.filter((project) =>
      [
        project.project_name,
        project.client_name,
        project.address,
        project.home_owner?.name,
        project.contractor?.name,
        project.designer?.name,
      ]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(query))
    );
    // Live projects first, then archived ones
    return matches
      .sort((a, b) => Number(!!a.archived) - Number(!!b.archived))
      .slice(0, MAX_RESULTS);
  }, [projects, query]);

  const handleOpenChange = (next) => {
    if (!next) setTerm("");
    onOpenChange(next);
  };

  const pick = (project) => {
    setTerm("");
    onOpenChange(false);
    navigate(createPageUrl("ProjectDetails") + "?id=" + project.id);
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-w-lg gap-0 p-0">
        <DialogTitle className="sr-only">Search projects</DialogTitle>

        <div className="flex items-center gap-2 border-b border-slate-200 px-3 py-2.5">
          <Search className="h-4 w-4 flex-shrink-0 text-slate-400" />
          <Input
            autoFocus
            value={term}
            onChange={(e) => setTerm(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && results[0]) pick(results[0]);
            }}
            placeholder="Search projects, clients or addresses…"
            className="h-8 border-0 px-0 shadow-none focus-visible:ring-0"
          />
        </div>

        <div className="max-h-[60vh] overflow-y-auto">
          {!query ? (
            <p className="px-4 py-6 text-center text-sm text-slate-500">
              Type a project, client, address or contact name.
            </p>
          ) : projects === null ? (
            <p className="px-4 py-6 text-center text-sm text-slate-500">Loading projects…</p>
          ) : results.length === 0 ? (
            <p className="px-4 py-6 text-center text-sm text-slate-500">
              No projects match “{term.trim()}”.
            </p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {results.map((project) => {
                const detail = [project.client_name, project.address].filter(Boolean).join(" · ");
                return (
                  <li key={project.id}>
                    <button
                      type="button"
                      onClick={() => pick(project)}
                      className="flex w-full items-center gap-3 px-4 py-2.5 text-left transition-colors hover:bg-slate-50 active:bg-slate-100"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-slate-900">{project.project_name}</p>
                        {detail && <p className="truncate text-xs text-slate-500">{detail}</p>}
                      </div>
                      {project.archived && (
                        <span className="flex flex-shrink-0 items-center gap-1 rounded-full border border-slate-200 bg-slate-100 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                          <Archive className="h-3 w-3" /> Archived
                        </span>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {query && results.length > 0 && (
          <div className="flex items-center gap-1.5 border-t border-slate-200 px-4 py-2 text-[11px] text-slate-500">
            <CornerDownLeft className="h-3 w-3" />
            <span>Enter opens the first result</span>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}