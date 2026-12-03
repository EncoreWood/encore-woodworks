import { useMemo } from "react";
import { format, differenceInMonths } from "date-fns";
import {
  Award, Briefcase, CalendarDays, CheckCircle2, Clock, DollarSign, Target, Thermometer, TrendingUp,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import GradeBadge from "@/components/productivity/GradeBadge";
import GoalSummary from "@/components/goals/GoalSummary";
import { SKILL_AREAS, SKILL_LABELS } from "./skillLevels";

function Tile({ icon: Icon, label, children, className = "" }) {
  return (
    <div className={`rounded-xl border border-slate-200 bg-white p-4 ${className}`}>
      <p className="text-xs font-medium uppercase tracking-wide text-slate-400 flex items-center gap-1.5">
        <Icon className="w-3.5 h-3.5" /> {label}
      </p>
      <div className="mt-2">{children}</div>
    </div>
  );
}

/** Breakdown page for one employee: productivity, skills, pay, hours, time off and tenure. */
export default function EmployeeBreakdown({ employee, timeEntries = [], productivity, checklist, grade, goals = [] }) {
  const time = useMemo(() => {
    const year = String(new Date().getFullYear());
    const ofType = (types) => timeEntries.filter((e) => types.includes(e.entry_type || "work"));
    const sum = (rows) => rows.reduce((s, e) => s + (e.hours_worked || 0), 0);
    const inYear = (rows) => rows.filter((e) => (e.date || "").startsWith(year));
    const dayCount = (rows) => new Set(rows.map((e) => e.date).filter(Boolean)).size;

    const work = ofType(["work"]);
    const vacation = ofType(["vacation", "pto"]);
    const sick = ofType(["sick"]);

    return {
      workedTotal: sum(work),
      workedYear: sum(inYear(work)),
      vacationHours: sum(vacation),
      vacationDays: dayCount(vacation),
      vacationDaysYear: dayCount(inYear(vacation)),
      sickHours: sum(sick),
      sickDays: dayCount(sick),
      sickDaysYear: dayCount(inYear(sick)),
    };
  }, [timeEntries]);

  const tenure = useMemo(() => {
    if (!employee?.hire_date) return null;
    const months = differenceInMonths(new Date(), new Date(employee.hire_date + "T12:00:00"));
    const years = Math.floor(months / 12);
    const rest = months % 12;
    const parts = [];
    if (years) parts.push(`${years} year${years !== 1 ? "s" : ""}`);
    if (rest) parts.push(`${rest} month${rest !== 1 ? "s" : ""}`);
    return parts.length ? parts.join(", ") : "Less than a month";
  }, [employee]);

  const payHistory = useMemo(
    () =>
      [...(employee?.pay_rate_history || [])].sort((a, b) =>
        (b.changed_at || "").localeCompare(a.changed_at || "")
      ),
    [employee]
  );

  const reviews = checklist?.reviews || 0;
  const ticks = (checklist?.lean || 0) + (checklist?.productive || 0) + (checklist?.clean || 0);
  const skillFor = (area) => employee?.skill_levels?.find((s) => s.area === area)?.level ?? 0;

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
      <Tile icon={TrendingUp} label="Productivity" className="sm:col-span-2">
        <div className="flex items-start gap-3">
          <GradeBadge grade={grade?.grade || "A"} score={grade?.score ?? 100} />
          <div className="min-w-0 space-y-0.5">
            <p className="text-sm text-slate-700">
              {productivity?.done || 0} tasks done · {productivity?.open || 0} open
              {productivity?.overdue > 0 ? ` · ${productivity.overdue} overdue` : ""} this week
            </p>
            <p className="text-xs text-slate-500 flex items-center gap-1">
              <CheckCircle2 className="w-3 h-3 text-emerald-600" />
              {reviews} End of Day review{reviews !== 1 ? "s" : ""} · {ticks}/{reviews * 3} daily checklist items
            </p>
          </div>
        </div>
      </Tile>

      <Tile icon={Target} label="Goals" className="sm:col-span-2">
        <GoalSummary goals={goals} />
      </Tile>

      <Tile icon={Award} label="Skill Levels">
        <div className="space-y-1">
          {SKILL_AREAS.map((area) => {
            const level = skillFor(area);
            return (
              <div key={area} className="flex items-center justify-between gap-2">
                <span className="text-xs text-slate-600">{area}</span>
                <div className="flex items-center gap-1">
                  {[1, 2, 3, 4, 5].map((i) => (
                    <span
                      key={i}
                      className={`w-2 h-2 rounded-full ${i <= level ? "bg-amber-500" : "bg-slate-200"}`}
                    />
                  ))}
                  <span className="text-[10px] text-slate-500 ml-1 w-20 text-right">
                    {SKILL_LABELS[level]}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </Tile>

      <Tile icon={DollarSign} label="Pay Rate">
        <div className="flex items-center gap-2">
          <Badge className="border-0 bg-blue-100 text-blue-700 capitalize">
            {employee?.pay_type || "hourly"}
          </Badge>
          <span className="text-lg font-bold text-slate-900">
            {employee?.pay_type === "salary"
              ? `$${(employee?.monthly_salary || 0).toLocaleString()} / mo`
              : `$${(employee?.hourly_rate || 0).toFixed(2)} / hr`}
          </span>
        </div>
        {payHistory.length > 0 && (
          <div className="mt-2 pt-2 border-t border-slate-100 space-y-1">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
              Previous rates
            </p>
            {payHistory.map((rate, index) => (
              <div key={index} className="flex items-center justify-between gap-2 text-xs">
                <span className="text-slate-600">
                  {rate.pay_type === "salary"
                    ? `$${(rate.monthly_salary || 0).toLocaleString()} / mo`
                    : `$${(rate.hourly_rate || 0).toFixed(2)} / hr`}
                </span>
                <span className="text-slate-400">
                  {rate.changed_at ? `Changed ${format(new Date(rate.changed_at), "MMM d, yyyy")}` : ""}
                </span>
              </div>
            ))}
          </div>
        )}
      </Tile>

      <Tile icon={Clock} label="Time Worked">
        <p className="text-lg font-bold text-slate-900">{time.workedTotal.toFixed(1)} hrs</p>
        <p className="text-xs text-slate-500">{time.workedYear.toFixed(1)} hrs this year</p>
      </Tile>

      <Tile icon={CalendarDays} label="Vacation Days Taken">
        <p className="text-lg font-bold text-slate-900">
          {time.vacationDays} day{time.vacationDays !== 1 ? "s" : ""}
        </p>
        <p className="text-xs text-slate-500">
          {time.vacationHours.toFixed(1)} hrs · {time.vacationDaysYear} day
          {time.vacationDaysYear !== 1 ? "s" : ""} this year
        </p>
      </Tile>

      <Tile icon={Thermometer} label="Sick Days Taken">
        <p className="text-lg font-bold text-slate-900">
          {time.sickDays} day{time.sickDays !== 1 ? "s" : ""}
        </p>
        <p className="text-xs text-slate-500">
          {time.sickHours.toFixed(1)} hrs · {time.sickDaysYear} day
          {time.sickDaysYear !== 1 ? "s" : ""} this year
        </p>
      </Tile>

      <Tile icon={Briefcase} label="With the Company">
        <p className="text-lg font-bold text-slate-900">{tenure || "Not set"}</p>
        {employee?.hire_date && (
          <p className="text-xs text-slate-500">
            Hired {format(new Date(employee.hire_date + "T12:00:00"), "MMM d, yyyy")}
          </p>
        )}
      </Tile>
    </div>
  );
}