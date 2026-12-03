import { cleanProfile, str } from "@/lib/apiInput";
import { courses } from "@/lib/catalog";
import { buildPlans, type PlanPrefs } from "@/lib/planner";
import type { TraceStep } from "@/lib/trace";
import { validateProposals } from "@/lib/validators";

export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const profile = cleanProfile(body.profile);
  const p = (body.prefs ?? {}) as Record<string, unknown>;
  const prefs: PlanPrefs = {
    credits: [12, 15, 18, 21].includes(Number(p.credits)) ? Number(p.credits) : 15,
    dayOff: p.dayOff === "Mon" || p.dayOff === "Fri" ? p.dayOff : "none",
    style: p.style === "light" || p.style === "challenging" ? p.style : "balanced",
  };
  const exclude = (Array.isArray(body.exclude) ? body.exclude : []).slice(0, 60).map((x) => str(x, 200));

  // Real steps, timed, for the agent trace.
  const trace: TraceStep[] = [];
  const t0 = performance.now();
  const result = buildPlans({ program: profile.program, year: profile.year, prefs, exclude, credits: profile.credits?.categories });
  const tPlan = performance.now() - t0;
  trace.push({
    id: "p1",
    tool: "search_courses",
    input: `${courses.length} courses · ${profile.program ?? "any major"}${profile.year ? `, year ${profile.year}` : ""} + GE${prefs.dayOff !== "none" ? `, no ${prefs.dayOff}` : ""}`,
    status: "ok",
    result: `${result.courses ?? 0} courses, ${result.candidates ?? 0} eligible sections`,
  });
  trace.push({
    id: "p2",
    tool: "plan_semester",
    input: `${prefs.credits} cr · ${prefs.style}`,
    status: result.ok ? "ok" : "fail",
    result: result.ok ? `${result.plans.length} clash-free plan${result.plans.length === 1 ? "" : "s"}` : "no plan fits",
    ms: tPlan,
  });

  if (result.ok) {
    // Validate every plan with the same validators as the chat (clash, remarks, credits, day off). Failing plans are dropped.
    const plans = result.plans.filter((plan, i) => {
      const t = performance.now();
      const v = validateProposals(
        plan.items.map((x) => ({ courseId: x.courseId, section: x.section })),
        { year: profile.year, myCourses: [], days: { off: prefs.dayOff === "none" ? [] : [prefs.dayOff], only: [] } },
      );
      trace.push({
        id: `v${i}`,
        tool: "validate_plan",
        input: `Plan ${plan.id} · ${plan.items.length} sections`,
        status: v.ok ? "ok" : "fail",
        result: v.ok
          ? `0 clashes · ${plan.credits} cr${prefs.dayOff !== "none" ? ` · ${prefs.dayOff} free` : ""} · remarks OK`
          : `dropped: ${v.failures.map((f) => f.message).join("; ")}`,
        ms: performance.now() - t,
      });
      return v.ok;
    });
    return Response.json({ ok: plans.length > 0, plans, trace, message: plans.length ? undefined : "No plan passed every check." });
  }
  return Response.json({ ...result, trace });
}
