import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  REPEAT_FREQS,
  WEEKDAY_NAMES,
  defaultRepeat,
  formatKeyLabel,
  nextOccurrences,
  normalizeRepeat,
  repeatSummary,
  shiftKey,
  validateRepeat,
} from "@/lib/calendarRepeats";

// The shared Repeat control used by the Calendar's type-specific Add and Edit
// dialogs. It only describes a rule: nothing is written here, and "Does not
// repeat" stores nothing at all.
const FREQ_OPTIONS = [
  { value: "none", label: "Does not repeat" },
  { value: "daily", label: "Daily" },
  { value: "weekdays", label: "Weekdays (Mon-Fri)" },
  { value: "weekly", label: "Weekly" },
  { value: "monthly", label: "Monthly" },
  { value: "yearly", label: "Yearly" },
];

const UNITS = {
  daily: ["day", "days"],
  weekly: ["week", "weeks"],
  monthly: ["month", "months"],
  yearly: ["year", "years"],
};

const END_OPTIONS = [
  { value: "never", label: "Never" },
  { value: "on", label: "On date" },
  { value: "after", label: "After N" },
];

export default function RepeatField({
  idPrefix = "repeat",
  anchorDate,
  value,
  onChange,
  className = "",
}) {
  const freq = value?.freq && REPEAT_FREQS.includes(value.freq) ? value.freq : "none";
  const rule = normalizeRepeat(value, anchorDate);
  const { error } = validateRepeat(value, anchorDate);
  const ends = value?.ends || "never";
  const interval = Number(value?.interval) > 0 ? Number(value.interval) : 1;

  const patch = (next) => onChange({ ...(value || {}), ...next });

  const changeFreq = (nextFreq) => {
    if (nextFreq === "none") {
      onChange(null);
      return;
    }
    onChange(defaultRepeat(nextFreq, anchorDate));
  };

  const preview =
    freq === "none" || error || !anchorDate
      ? []
      : nextOccurrences(value, anchorDate, shiftKey(anchorDate, 1), 3);

  return (
    <div className={`space-y-2 ${className}`}>
      <div>
        <Label htmlFor={`${idPrefix}-freq`}>Repeat</Label>
        <Select value={freq} onValueChange={changeFreq}>
          <SelectTrigger id={`${idPrefix}-freq`} className="mt-1 h-10 w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {FREQ_OPTIONS.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {freq === "none" ? (
        <p className="text-[11px] leading-snug text-slate-500">
          Happens once, on its own date.
        </p>
      ) : (
        <>
          {freq !== "weekdays" && (
            <div className="flex items-center gap-2">
              <span className="text-xs text-slate-600">Every</span>
              <Input
                type="number"
                inputMode="numeric"
                min={1}
                max={52}
                value={interval}
                onChange={(event) => patch({ interval: event.target.value })}
                className="h-9 w-16"
                aria-label="Repeat interval"
              />
              <span className="text-xs text-slate-600">
                {interval === 1 ? UNITS[freq][0] : UNITS[freq][1]}
              </span>
            </div>
          )}

          {freq === "weekly" && (
            <div>
              <Label htmlFor={`${idPrefix}-weekday`} className="text-xs font-semibold text-slate-600">
                On
              </Label>
              <Select
                value={String(rule?.weekday ?? 0)}
                onValueChange={(next) => patch({ weekday: Number(next) })}
              >
                <SelectTrigger id={`${idPrefix}-weekday`} className="mt-1 h-10 w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {WEEKDAY_NAMES.map((name, index) => (
                    <SelectItem key={name} value={String(index)}>
                      {name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          {freq === "monthly" && (
            <div>
              <Label htmlFor={`${idPrefix}-monthday`} className="text-xs font-semibold text-slate-600">
                Day of month
              </Label>
              <Select
                value={String(rule?.month_day ?? 1)}
                onValueChange={(next) => patch({ month_day: Number(next) })}
              >
                <SelectTrigger id={`${idPrefix}-monthday`} className="mt-1 h-10 w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {Array.from({ length: 31 }, (_, index) => index + 1).map((day) => (
                    <SelectItem key={day} value={String(day)}>
                      {day}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {Number(rule?.month_day) > 28 && (
                <p className="mt-1 text-[11px] leading-snug text-slate-500">
                  Months without day {rule?.month_day} are skipped, not moved to another day.
                </p>
              )}
            </div>
          )}

          <div>
            <Label className="text-xs font-semibold text-slate-600">Ends</Label>
            <div className="mt-1 grid grid-cols-3 gap-1.5">
              {END_OPTIONS.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => patch({ ends: option.value })}
                  aria-pressed={ends === option.value}
                  className={`h-9 rounded-md border text-xs font-medium transition-colors ${
                    ends === option.value
                      ? "border-slate-800 bg-slate-800 text-white"
                      : "border-slate-300 bg-white text-slate-600 hover:border-slate-400"
                  }`}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>

          {ends === "on" && (
            <div>
              <Label htmlFor={`${idPrefix}-until`} className="text-xs font-semibold text-slate-600">
                Last date
              </Label>
              <Input
                id={`${idPrefix}-until`}
                type="date"
                value={value?.until || ""}
                min={anchorDate || undefined}
                onChange={(event) => patch({ until: event.target.value })}
                className="mt-1 h-10"
              />
            </div>
          )}

          {ends === "after" && (
            <div>
              <Label htmlFor={`${idPrefix}-count`} className="text-xs font-semibold text-slate-600">
                Number of occurrences
              </Label>
              <Input
                id={`${idPrefix}-count`}
                type="number"
                inputMode="numeric"
                min={1}
                max={500}
                value={value?.count ?? 1}
                onChange={(event) => patch({ count: event.target.value })}
                className="mt-1 h-10 w-24"
              />
            </div>
          )}

          {error ? (
            <p className="text-[11px] font-medium leading-snug text-rose-600">{error}</p>
          ) : (
            <p className="text-[11px] leading-snug text-slate-500">
              {repeatSummary(value, anchorDate)}
              {preview.length > 0 && (
                <span className="text-slate-400">
                  {" · next: "}
                  {preview.map(formatKeyLabel).join(", ")}
                </span>
              )}
            </p>
          )}
        </>
      )}
    </div>
  );
}