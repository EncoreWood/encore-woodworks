import { format } from "date-fns";
import { Clock } from "lucide-react";
import { resolveItemSpec, sizeRows } from "@/components/production/missingItemSpec";
import { totalQty } from "@/components/production/missingItemSizes";

/**
 * The readable part of one item, shared by Shop Production → Missing and a room's
 * Pickup / Missing list so both show the same thing: headline, job/room/cabinet,
 * material, finish, quantity, every recorded size, notes and who reported it.
 *
 * Every value is read from the record (or, for material/finish only, from its
 * exact linked card) — nothing is inferred from a title, and a value that was
 * never recorded says so.
 */
export default function MissingItemCardBody({ item, linkedCard, showCabinet = true, photos, children }) {
  const spec = resolveItemSpec(item, linkedCard);
  const sizes = sizeRows(item);
  const qty = totalQty(item);

  const specs = [
    { label: spec.materialLabel || "Material", entry: spec.material, empty: "Not specified" },
    { label: "Finish", entry: spec.finish, empty: "Not specified" },
    { label: "Quantity", entry: qty != null && qty !== "" ? { value: String(qty) } : null, empty: "Not recorded" },
  ];

  return (
    <>
      {/* Headline */}
      <div className="flex items-start gap-2">
        <span className={`mt-1.5 h-2.5 w-2.5 flex-shrink-0 rounded-full ${item.statusDot}`} />
        <div className="min-w-0 flex-1">
          <h4 className="text-sm font-semibold leading-snug text-slate-900 break-words">{item.title}</h4>
          <p className="mt-0.5 text-[11px] leading-snug text-slate-500 break-words">
            {item.project_name || "No job"}
            {item.room_name ? ` · ${item.room_name}` : ""}
            {showCabinet && item.cabinet_name ? ` · Cabinet ${item.cabinet_name}` : ""}
          </p>
        </div>
      </div>

      {/* Labelled specs — the recorded value, or a clearly marked card default */}
      <dl className="mt-2 grid grid-cols-1 gap-x-4 gap-y-1.5 sm:grid-cols-3">
        {specs.map(({ label, entry, empty }) => (
          <div key={label} className="min-w-0">
            <dt className="text-[10px] font-bold uppercase tracking-wide text-slate-400">{label}</dt>
            <dd className="text-sm leading-snug break-words">
              {entry ? (
                <>
                  <span className="font-semibold text-slate-900">{entry.value}</span>
                  {entry.fromCard && <span className="ml-1 text-[10px] font-semibold text-amber-700">card default</span>}
                </>
              ) : (
                <span className="text-sm italic text-slate-400">{empty}</span>
              )}
            </dd>
          </div>
        ))}
      </dl>

      {/* Every size on its own line */}
      {sizes.length > 0 && (
        <div className="mt-2">
          <p className="text-[10px] font-bold uppercase tracking-wide text-slate-400">
            Sizes{sizes.length > 1 ? ` (${sizes.length})` : ""}
          </p>
          <ul className="mt-0.5 space-y-0.5">
            {sizes.map((s, i) => (
              <li key={i} className="text-xs leading-snug text-slate-700 break-words">
                {s.qty != null && <span className="font-semibold text-slate-900">{s.qty}@ </span>}
                {s.text || "Size not recorded"}
              </li>
            ))}
          </ul>
        </div>
      )}

      {children}

      {photos}

      {/* Notes, including any recorded partial-receipt line */}
      {item.notes && (
        <div className="mt-2">
          <p className="text-[10px] font-bold uppercase tracking-wide text-slate-400">Note</p>
          <p className="text-xs leading-snug text-slate-600 whitespace-pre-wrap break-words">{item.notes}</p>
        </div>
      )}

      {(item.reported_at || item.reported_by || item.confirmed_names?.length > 0 || item.ordered_by || item.resolved_date) && (
        <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-slate-400">
          {(item.reported_at || item.reported_by) && (
            <span className={`flex items-center gap-1 ${item.stale ? "font-medium text-amber-600" : ""}`}>
              <Clock className="h-3 w-3 flex-shrink-0" />
              {item.reported_at ? format(new Date(item.reported_at), "MMM d, h:mm a") : "—"}
              {item.reported_by ? <>{" "}by <span className="font-medium text-slate-600">{item.reported_by}</span></> : null}
            </span>
          )}
          {item.confirmed_names?.length > 0 && (
            <span className="text-blue-600">{item.confirmed_names.length} confirmed</span>
          )}
          {item.ordered_by && (
            <span className="text-yellow-700">Ordered by {item.ordered_by} on {item.ordered_date}</span>
          )}
          {item.resolved_date && <span className="text-green-700">Completed {item.resolved_date}</span>}
        </div>
      )}
    </>
  );
}