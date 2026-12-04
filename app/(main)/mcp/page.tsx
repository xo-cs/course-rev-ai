import type { Metadata } from "next";
import { Tari } from "@/components/tari/Tari";
import { CopyUrl } from "./CopyUrl";

export const metadata: Metadata = { title: "Tari anywhere (MCP)" };

const TOOLS = [
  ["search_courses", "Search 207 courses by name, program, year, type, days and workload, with review stats."],
  ["get_course_reviews", "Reviews and stats for one course (quality, difficulty, workload, would take again, top tags). No reviewer identities."],
  ["check_timetable", "Clashes, eligibility remarks (e.g. Freshman ONLY) and the credit limit for a list of sections."],
  ["plan_semester", "Up to 3 clash-free plans from the same planner as the app, re-checked by the validators, with calendar events."],
  ["export_timetable_ics", "Weekly recurring events (Asia/Seoul) plus an .ics file and download link."],
] as const;

const DEMO_PROMPT =
  "Use Tari to plan a 15-credit semester for a 3rd-year AI & Big Data student with Fridays free. Check the plan for clashes, show me the reviews of the lowest-rated course in it, then add the plan to my calendar as weekly events.";

function Step({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <li className="flex gap-3">
      <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-black text-sm font-semibold text-white">{n}</span>
      <div className="min-w-0">
        <p className="font-semibold">{title}</p>
        <div className="mt-1 space-y-1 text-[15px] text-neutral-700">{children}</div>
      </div>
    </li>
  );
}

const Code = ({ children }: { children: React.ReactNode }) => <code className="rounded bg-neutral-100 px-1.5 py-0.5 font-mono text-[13px] text-black">{children}</code>;

export default function McpPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 pb-16 pt-6 sm:px-8 sm:pt-10">
      <header className="flex items-center gap-4">
        <span className="tari-halo size-[104px] shrink-0">
          <Tari size={88} mood="happy" />
        </span>
        <div>
          <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">Tari anywhere</h1>
          <p className="mt-1 text-[15px] text-neutral-600">Use Tari&apos;s course tools from any AI app that supports remote MCP servers.</p>
        </div>
      </header>

      <section className="mt-8 rounded-3xl border border-black p-5">
        <h2 className="text-lg font-semibold">Server URL</h2>
        <p className="mt-1 text-sm text-neutral-600">Streamable HTTP. No sign-in. Read-only.</p>
        <CopyUrl />
      </section>

      <section className="mt-8">
        <h2 className="text-xl font-semibold">Tools</h2>
        <ul className="mt-3 divide-y divide-neutral-200 rounded-2xl border border-neutral-200">
          {TOOLS.map(([name, desc]) => (
            <li key={name} className="px-4 py-3">
              <p className="font-mono text-sm font-semibold">{name}</p>
              <p className="mt-0.5 text-[15px] text-neutral-700">{desc}</p>
            </li>
          ))}
        </ul>
      </section>

      <section className="mt-8">
        <h2 className="text-xl font-semibold">Connect it</h2>
        <ol className="mt-4 space-y-5">
          <Step n={1} title="Claude (claude.ai or the desktop app)">
            <p>
              Settings → Connectors → <strong>Add custom connector</strong>. Name it &quot;Tari&quot; and paste the URL above. Then turn it on for a chat from the
              tools menu.
            </p>
          </Step>
          <Step n={2} title="Claude Code">
            <p>
              <Code>claude mcp add --transport http tari &lt;URL&gt;</Code>
            </p>
          </Step>
          <Step n={3} title="ChatGPT, Cursor and other MCP clients">
            <p>Add a custom connector / remote MCP server and paste the URL. For stdio-only clients use <Code>npx -y mcp-remote &lt;URL&gt;</Code>.</p>
          </Step>
          <Step n={4} title="Test it with the MCP Inspector">
            <p>
              <Code>npx @modelcontextprotocol/inspector</Code>, choose <strong>Streamable HTTP</strong>, paste the URL, Connect, then List Tools.
            </p>
          </Step>
        </ol>
      </section>

      <section className="mt-8 rounded-3xl bg-neutral-100 p-5">
        <h2 className="text-lg font-semibold">Try this prompt</h2>
        <p className="mt-2 text-[15px] leading-relaxed">&ldquo;{DEMO_PROMPT}&rdquo;</p>
        <p className="mt-3 text-sm text-neutral-600">
          If the AI app has a calendar connector, it can create the weekly events from <Code>calendar_events</Code>. Otherwise open the <Code>ics_download</Code> link
          and import the file into any calendar.
        </p>
      </section>

      <section className="mt-8 text-sm text-neutral-600">
        <h2 className="text-base font-semibold text-black">Privacy and limits</h2>
        <ul className="mt-2 list-disc space-y-1 pl-5">
          <li>Read-only: the tools only read the Spring 2025 catalog and reviews. Nothing about you is stored on the server.</li>
          <li>Reviewer names are never returned. Many reviews are sample reviews written for this demo.</li>
          <li>Rate limited to 60 requests per minute per IP.</li>
        </ul>
      </section>
    </div>
  );
}
