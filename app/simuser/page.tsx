import Link from "next/link";

const metrics = [
  { label: "Total simulations", value: "0", note: "Across all test runs" },
  { label: "Products tested", value: "0", note: "Unique products" },
  { label: "Issues identified", value: "0", note: "Potential usability issues" },
  { label: "Personas simulated", value: "0", note: "AI and custom personas" },
];

export default function SimUserDashboard() {
  return (
    <main className="min-h-screen bg-[#faf9f6] text-[#292720]">
      <header className="border-b border-[#e9e5dd] bg-white">
        <div className="mx-auto flex h-[76px] max-w-[1440px] items-center justify-between px-6 md:px-10">
          <Link href="/" className="text-xl font-semibold tracking-tight">
            workloom<span className="text-[#9b83c9]">.</span>
          </Link>

          <div className="flex items-center gap-3">
            <span className="hidden text-xs text-[#99948b] sm:block">
              PRODUCT RESEARCH
            </span>
            <span className="rounded-full border border-[#e6e0ef] bg-[#f5f1fa] px-3 py-1.5 text-xs font-medium text-[#8069a9]">
              SimUser
            </span>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-[1440px] px-6 py-10 md:px-10 md:py-14">
        <div className="mx-auto max-w-3xl text-center">
          <p className="text-[11px] font-semibold tracking-[0.24em] text-[#927bb9]">
            YOUR RESEARCH WORKSPACE
          </p>

          <h1 className="mt-5 text-4xl font-medium tracking-tight sm:text-5xl">
            Understand your users.
            <br />
            <span className="text-[#9b83c9]">Before they get stuck.</span>
          </h1>

          <p className="mx-auto mt-5 max-w-xl text-[15px] leading-7 text-[#77736d]">
            Create usability tests, explore product journeys with AI personas,
            and turn potential friction into actionable product insights.
          </p>

          <Link
            href="/simuser/new"
            className="mt-8 inline-flex items-center gap-3 rounded-full bg-[#292720] px-7 py-3.5 text-sm font-medium text-white transition hover:bg-[#514b40]"
          >
            <span>＋</span>
            New UAT
            <span>→</span>
          </Link>

          <p className="mt-3 text-xs text-[#aaa49a]">
            Set up a product test in a few simple steps
          </p>
        </div>

        <section className="mt-16">
          <div className="mb-5 flex items-center justify-between">
            <div>
              <p className="text-[11px] font-semibold tracking-[0.2em] text-[#927bb9]">
                AT A GLANCE
              </p>
              <h2 className="mt-2 text-xl font-medium tracking-tight">
                Research overview
              </h2>
            </div>
            <span className="text-xs text-[#aaa49a]">All time</span>
          </div>

          <div className="grid grid-cols-2 border-y border-[#e8e4dc] sm:grid-cols-4">
            {metrics.map((metric, index) => (
              <div
                key={metric.label}
                className={`px-4 py-6 sm:px-6 ${
                  index !== 0 ? "sm:border-l sm:border-[#e8e4dc]" : ""
                } ${index > 1 ? "border-t border-[#e8e4dc] sm:border-t-0" : ""}`}
              >
                <p className="text-sm text-[#77736d]">{metric.label}</p>
                <p className="mt-3 text-3xl font-medium tracking-tight tabular-nums">
                  {metric.value}
                </p>
                <p className="mt-1 text-xs text-[#aaa49a]">{metric.note}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="mt-14">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-[11px] font-semibold tracking-[0.2em] text-[#927bb9]">
                YOUR WORKSPACE
              </p>
              <h2 className="mt-2 text-xl font-medium tracking-tight">
                Recent activity
              </h2>
            </div>

            <span className="text-xs text-[#aaa49a]">
              Latest test runs
            </span>
          </div>

          <div className="mt-5 overflow-hidden border-y border-[#e8e4dc]">
            <div className="grid grid-cols-[1.5fr_1fr_0.8fr_0.7fr] gap-4 bg-[#f3f1ec] px-5 py-3 text-[10px] font-semibold tracking-[0.13em] text-[#918b80] max-sm:grid-cols-[1.5fr_1fr]">
              <span>TEST / PRODUCT</span>
              <span>LAST RUN</span>
              <span className="max-sm:hidden">PERSONAS</span>
              <span className="max-sm:hidden">STATUS</span>
            </div>

            <div className="flex min-h-[210px] flex-col items-center justify-center px-5 py-10 text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-full border border-[#e6e0ef] bg-[#f5f1fa] text-xl text-[#927bb9]">
                ↗
              </div>
              <h3 className="mt-4 text-sm font-medium">
                Your research starts here
              </h3>
              <p className="mt-2 max-w-sm text-sm leading-6 text-[#99948b]">
                Your completed simulations will appear here. Create your first
                UAT to start building your research history.
              </p>
              <Link
                href="/simuser/new"
                className="mt-5 text-sm font-medium text-[#8069a9] transition hover:text-[#9b83c9]"
              >
                Create your first test →
              </Link>
            </div>
          </div>
        </section>

        <section className="mt-14 grid gap-5 md:grid-cols-2">
          <div className="border border-[#e8e4dc] bg-white p-6 md:p-7">
            <p className="text-[10px] font-semibold tracking-[0.2em] text-[#927bb9]">
              HOW IT WORKS
            </p>
            <h3 className="mt-3 text-lg font-medium">
              From product idea to user insight.
            </h3>
            <p className="mt-2 text-sm leading-6 text-[#77736d]">
              Define your product, build test scenarios, simulate different
              user perspectives, and review potential usability friction.
            </p>
            <Link
              href="/simuser/new"
              className="mt-5 inline-block text-sm font-medium text-[#8069a9] hover:text-[#9b83c9]"
            >
              Start a UAT →
            </Link>
          </div>

          <div className="border border-[#e8e4dc] bg-[#f1eef6] p-6 md:p-7">
            <p className="text-[10px] font-semibold tracking-[0.2em] text-[#8069a9]">
              A NOTE ON AI RESEARCH
            </p>
            <h3 className="mt-3 text-lg font-medium">
              Simulated perspectives, clearly labelled.
            </h3>
            <p className="mt-2 text-sm leading-6 text-[#71687e]">
              AI personas generate research hypotheses, not feedback from real
              participants. Validate important findings with actual users.
            </p>
          </div>
        </section>

        <footer className="mt-16 flex flex-col justify-between gap-3 border-t border-[#e8e4dc] pt-6 text-xs text-[#aaa49a] sm:flex-row">
          <Link href="/" className="hover:text-[#8069a9]">
            ← Back to Workloom
          </Link>
          <span>SimUser · Less friction. Better research.</span>
        </footer>
      </div>
    </main>
  );
}
