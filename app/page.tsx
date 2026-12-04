// Landing page ("/"). The app itself lives under /reviews, /courses, /calendar, /forum, /projects.
import type { Metadata } from "next";
import Link from "next/link";
import { HeroTari, SignInButton, WatchTari } from "@/components/landing/LandingClient";
import "@/components/landing/landing.css";
import { Tari } from "@/components/tari/Tari";
import { courses, programs, sectionIndex } from "@/lib/catalog";

export const metadata: Metadata = {
  title: { absolute: "CourseRevAI · Tari, your AI agent for the whole semester" },
  description: "Choose courses, ask about campus life, and plan team projects with Tari, an AI agent for Woosong University students.",
};

const SECTION_COUNT = Object.values(sectionIndex()).reduce((n, c) => n + c.sections.length, 0);

const NAV = [
  ["#how", "How it works"],
  ["#choose", "Choose"],
  ["#ask", "Ask"],
  ["#collaborate", "Collaborate"],
  ["#anywhere", "Tari anywhere"],
] as const;

function Stars({ n }: { n: number }) {
  return (
    <span aria-label={`${n} of 5 stars`} className="tracking-tight">
      {"★★★★★".slice(0, n)}
      <span className="text-neutral-300">{"★★★★★".slice(n)}</span>
    </span>
  );
}

function Feature({ id, n, title, line, children, flip }: { id: string; n: string; title: string; line: string; children: React.ReactNode; flip?: boolean }) {
  return (
    <section id={id} className="mx-auto grid max-w-6xl items-center gap-8 px-5 py-14 sm:px-8 md:grid-cols-2 md:gap-14 md:py-20">
      <div className={flip ? "md:order-2" : ""}>
        <p className="text-sm font-semibold tracking-wide text-neutral-500">
          <span className="mr-1.5 inline-flex h-7 w-7 items-center justify-center rounded-full bg-black text-[15px] text-white">{n}</span>
          {title}
        </p>
        <h2 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl">{line}</h2>
      </div>
      <div className={flip ? "md:order-1" : ""}>{children}</div>
    </section>
  );
}

/** Small mock of the real UI (not a screenshot), so it stays sharp and light on phones. */
function Mock({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <figure className="lp-card overflow-hidden" aria-label={label}>
      <div className="flex items-center gap-1.5 border-b border-neutral-200 px-4 py-2.5">
        <span className="h-2.5 w-2.5 rounded-full bg-neutral-300" />
        <span className="h-2.5 w-2.5 rounded-full bg-neutral-300" />
        <span className="h-2.5 w-2.5 rounded-full bg-neutral-300" />
        <span className="ml-2 min-w-0 flex-1 truncate text-xs text-neutral-500">{label}</span>
        <span className="rounded-full border border-neutral-300 px-2 py-0.5 text-[11px] font-semibold text-neutral-500">Sample</span>
      </div>
      <div className="space-y-3 p-4 text-[14px]">{children}</div>
    </figure>
  );
}

export default function Landing() {
  return (
    <div className="lp-root min-h-dvh bg-white text-[#0a0a0a]">
      {/* top bar */}
      <header className="sticky top-0 z-30 border-b border-neutral-200 bg-white/90 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center gap-6 px-5 sm:px-8">
          <Link href="/" className="text-lg font-bold tracking-tight">
            CourseRevAI
          </Link>
          <nav aria-label="Sections" className="hidden flex-1 gap-5 text-sm text-neutral-600 lg:flex">
            {NAV.map(([href, label]) => (
              <a key={href} href={href} className="hover:text-black">
                {label}
              </a>
            ))}
          </nav>
          <div className="ml-auto lg:ml-0">
            <SignInButton programs={programs} />
          </div>
        </div>
      </header>

      <main>
        {/* hero */}
        <section className="lp-hero">
          <div className="mx-auto grid max-w-6xl items-center gap-8 px-5 pb-14 pt-6 sm:px-8 md:grid-cols-[1.15fr_1fr] md:pb-20 md:pt-16">
            <div className="order-2 md:order-1">
              <p className="text-sm font-semibold text-neutral-600">Time + Review = Tari</p>
              <h1 className="mt-3 text-[2.6rem] font-bold leading-[1.05] tracking-tight sm:text-6xl">Your AI agent for the whole semester</h1>
              <p lang="ko" className="mt-3 text-xl font-medium text-neutral-700 sm:text-2xl">
                한 학기를 함께하는 AI 에이전트
              </p>
              <p className="mt-5 max-w-xl text-[17px] text-neutral-700">
                Tari reads real reviews and the real timetable, plans your semester, answers campus questions, and finds a time your whole team is free.
              </p>
              <div className="mt-7 flex flex-wrap gap-3">
                <SignInButton programs={programs} className="h-12 px-6" />
                <a href="#how" className="lp-btn-outline inline-flex h-12 items-center rounded-full px-6 text-[15px] font-semibold transition-colors">
                  See how Tari works
                </a>
              </div>
            </div>
            <div className="order-1 md:order-2">
              <HeroTari />
            </div>
          </div>
        </section>

        {/* watch Tari work */}
        <section id="how" className="mx-auto max-w-4xl px-5 py-14 sm:px-8 md:py-20">
          <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">Watch Tari work</h2>
          <p className="mt-2 text-[17px] text-neutral-700">Not a chatbot guessing. An agent that checks its own work and fixes it before you see a plan.</p>
          <div className="mt-6">
            <WatchTari />
          </div>
          <p className="mt-2 text-xs text-neutral-500">Replay of a sample run. In the app, tap &quot;How I got this&quot; under any plan to see the real steps.</p>
        </section>

        <div className="border-t border-neutral-200" />

        <Feature id="choose" n="1" title="Choose" line="Real reviews and a semester planner that never invents a course.">
          <Mock label="Reviews · Semester planner">
            <div className="rounded-xl border border-neutral-200 p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold">Statistics</span>
                <Stars n={4} />
              </div>
              <p className="mt-1 text-neutral-600">&quot;Weekly quizzes, fair midterm. Start the project early.&quot;</p>
              <p className="mt-1 text-xs text-neutral-500">Workload: medium · Year 2 · AI &amp; Big Data</p>
            </div>
            <div className="rounded-xl border border-black p-3">
              <div className="flex items-center justify-between">
                <span className="font-semibold">Plan A</span>
                <span className="text-xs">15 credits · no Friday</span>
              </div>
              <div className="mt-2 grid grid-cols-3 gap-2 text-center">
                {[
                  ["4.2", "quality"],
                  ["2.6", "workload"],
                  ["4", "days"],
                ].map(([v, l]) => (
                  <div key={l} className="rounded-lg bg-neutral-100 py-1.5">
                    <div className="font-bold">{v}</div>
                    <div className="text-[11px] text-neutral-500">{l}</div>
                  </div>
                ))}
              </div>
            </div>
          </Mock>
        </Feature>

        <Feature id="ask" n="2" title="Ask" line="A campus forum where Tari answers in your language." flip>
          <Mock label="Forum · Campus Life Q&A">
            <div className="rounded-xl border border-neutral-200 p-3">
              <p className="font-semibold">Where can I print near the library? @Tari</p>
              <div className="mt-2 flex items-start gap-2 rounded-lg bg-neutral-100 p-2.5">
                <Tari size={28} crop="face" look={{}} />
                <p className="text-neutral-700">The 1st floor of the library has printers. Bring your student card to pay.</p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <span className="rounded-full border border-neutral-300 px-3 py-1">English</span>
              <span lang="ko" className="rounded-full border border-neutral-300 px-3 py-1">
                한국어
              </span>
              <span lang="ru" className="rounded-full border border-neutral-300 px-3 py-1">
                Русский
              </span>
            </div>
            <p className="text-xs text-neutral-500">Dorms · Food · Clubs boards, AI-screened posts, points for helpful answers.</p>
          </Mock>
        </Feature>

        <Feature id="collaborate" n="3" title="Collaborate" line="Team scheduler and project rooms: one meeting time that fits everyone.">
          <Mock label="Project room · Vision project team">
            <div className="rounded-xl border border-black p-3">
              <p className="font-semibold">Tuesday 15:00–16:00</p>
              <ul className="mt-1 text-neutral-600">
                <li>· Everyone is free (4 people)</li>
                <li>· Right after Mina&apos;s class in the same building</li>
              </ul>
              <span className="mt-2 inline-flex h-8 items-center rounded-full bg-black px-3 text-xs font-semibold text-white">Set as team meeting</span>
            </div>
            <div className="flex items-center gap-2 rounded-xl border border-neutral-200 p-3">
              <span className="rounded-md border border-neutral-400 px-1.5 text-[11px] font-bold">PDF</span>
              <span className="min-w-0 flex-1 truncate">meeting-notes.pdf</span>
              <span className="text-xs text-neutral-500">members only</span>
            </div>
          </Mock>
        </Feature>

        {/* Tari anywhere */}
        <section id="anywhere" className="mx-auto max-w-6xl px-5 py-10 sm:px-8">
          <div className="lp-card flex flex-col items-start gap-4 p-6 sm:flex-row sm:items-center sm:p-8">
            <Tari size={72} crop="face" look={{ ears: "headphones" }} />
            <div className="flex-1">
              <h2 className="text-2xl font-bold tracking-tight">Tari anywhere</h2>
              <p className="mt-1 text-neutral-700">Our MCP server brings Tari&apos;s course and timetable tools into other AI assistants.</p>
            </div>
            <Link href="/mcp" className="lp-btn-outline inline-flex h-11 items-center rounded-full px-5 text-[15px] font-semibold">
              How to connect
            </Link>
          </div>
        </section>

        {/* numbers */}
        <section aria-label="Numbers" className="mx-auto max-w-6xl px-5 py-10 sm:px-8">
          <dl className="grid grid-cols-3 divide-x divide-neutral-200 rounded-3xl bg-neutral-100 py-6 text-center">
            {[
              [courses.length, "courses"],
              [SECTION_COUNT, "sections"],
              [programs.length, "programs"],
            ].map(([v, l]) => (
              <div key={l}>
                <dt className="sr-only">{l}</dt>
                <dd className="text-3xl font-bold tabular-nums sm:text-5xl">{v}</dd>
                <dd className="mt-1 text-sm text-neutral-600">{l}</dd>
              </div>
            ))}
          </dl>
        </section>

        {/* trust */}
        <section aria-label="Why you can trust Tari" className="mx-auto max-w-6xl px-5 py-10 sm:px-8">
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[
              ["No invented courses", "Every plan is checked against the real catalog before you see it."],
              ["AI review screening", "Reviews and posts are checked for insults and personal data."],
              ["Anonymous yet accountable", "Post anonymously; reports and points keep it fair."],
              ["Demo data labeled", "Sample reviews and posts are marked as samples."],
            ].map(([t, d]) => (
              <li key={t} className="rounded-2xl border border-neutral-200 p-4">
                <p className="font-semibold">✓ {t}</p>
                <p className="mt-1 text-sm text-neutral-600">{d}</p>
              </li>
            ))}
          </ul>
        </section>

        {/* final CTA */}
        <section className="mx-auto max-w-6xl px-5 pb-16 pt-6 sm:px-8">
          <div className="flex flex-col items-center rounded-3xl bg-black px-6 py-12 text-center text-white">
            <h2 className="text-3xl font-bold tracking-tight sm:text-5xl">Meet Tari</h2>
            <p className="mt-2 text-neutral-300">No password. Just your name, major and year.</p>
            <SignInButton programs={programs} variant="outline" label="Meet Tari" className="mt-6 h-12 px-7 text-black" />
          </div>
        </section>
      </main>

      <footer className="border-t border-neutral-200">
        <div className="mx-auto flex max-w-6xl flex-col gap-2 px-5 py-8 text-sm text-neutral-600 sm:flex-row sm:items-center sm:justify-between sm:px-8">
          <p>Naomi · Khurshid · Hyun Ji-in · Hemanth</p>
          <p>SolAIM 2026 · Agentic AI</p>
        </div>
      </footer>
    </div>
  );
}
