import { useState } from "react";
import { Search } from "lucide-react";
import ProjectSearchDialog from "./ProjectSearchDialog";

// Header search button: opens the app-wide project search. Styled by the header
// that renders it, so the phone bar and the desktop tabs bar each keep their look.
export default function ProjectSearchButton({ className, iconClassName }) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        className={className}
        onClick={() => setOpen(true)}
        title="Search projects"
        aria-label="Search projects"
      >
        <Search className={iconClassName} />
      </button>
      <ProjectSearchDialog open={open} onOpenChange={setOpen} />
    </>
  );
}