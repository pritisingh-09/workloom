import Link from "next/link";

const paths = [
  {
    number: "01",
    title: "Think it through",
    description:
      "Describe the situation in your own words and get a full conversation playbook: approach, message options and what might happen next.",
    href: "/sayless/new",
    cta: "Start a new conversation ↗",
  },
  {
    number: "02",
    title: "Rewrite in your browser",
    description:
      "Install Pip for Chrome, select any text you are writing on the web, and rewrite it with the right tone without leaving the page.",
    href: "/sayless/extension",
    cta: "Get the Chrome extension ↓",
  },
];

const platforms = [
  "WhatsApp",
  "Flock",
  "Slack",
  "Microsoft Teams",
  "Telegram",
  "Email",
  "Gmail",
  "SMS",
  "LinkedIn",
];

export default function SayLessOverviewPage() {
  return (
    <main className="mx-auto max-w-5xl px-6 py-10 md:px-10 md:py-12">
      <Link
        href="/"
        className="text-sm text-[#8d75bb] hover:text-[#6e559f]"
      >
        ← Back to Workloom
      </Link>

      <section className="mt-8">
        <p className="text-xs font-medium tracking-[0.18em] text-[#8d75bb]">
          SAYLESS
        </p>

        <h1 className="mt-4 text-3xl font-medium tracking-tight sm:text-4xl">
          Say what you mean.
        </h1>

        <p className="mt-3 max-w-2xl text-sm leading-7 text-[#77736d]">
          SayLess turns rough thoughts into clear, context-aware messages. Start
          with the situation, choose where you are sending it, and get wording
          you can paste straight into WhatsApp, Flock, Slack, Teams or email.
        </p>
      </section>

      <section className="mt-9 grid gap-5 sm:grid-cols-2">
        {paths.map((path) => (
          <Link
            key={path.number}
            href={path.href}
            className="group flex flex-col rounded-3xl border border-[#e9e5dd] bg-white p-6 shadow-sm transition duration-300 hover:-translate-y-1 hover:shadow-xl hover:shadow-[#342b48]/5 sm:p-8"
          >
            <span className="text-xs font-medium text-[#9b83c9]">
              {path.number}
            </span>
            <h2 className="mt-5 text-lg font-medium text-[#24231f]">
              {path.title}
            </h2>
            <p className="mt-3 text-sm leading-7 text-[#77736d]">
              {path.description}
            </p>
            <span className="mt-auto pt-7 text-sm font-medium text-[#51466b] transition group-hover:text-[#9b83c9]">
              {path.cta}
            </span>
          </Link>
        ))}
      </section>

      <section className="mt-10 rounded-3xl border border-[#e8e0f0] bg-[#f4f0f8] p-6 sm:p-9">
        <h2 className="text-lg font-medium text-[#24231f]">
          Works where you already talk
        </h2>
        <p className="mt-3 max-w-2xl text-sm leading-7 text-[#77736d]">
          Messages are written as plain text with no markdown, so they paste
          cleanly into every platform. Pick your format and SayLess matches the
          length, line breaks and tone that platform expects.
        </p>

        <div className="mt-6 flex flex-wrap gap-2">
          {platforms.map((platform) => (
            <span
              key={platform}
              className="rounded-full border border-[#e0d5ee] bg-white px-3 py-1.5 text-xs text-[#51466b]"
            >
              {platform}
            </span>
          ))}
        </div>
      </section>
    </main>
  );
}
