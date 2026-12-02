import Link from "next/link";

export default function SayLessExtensionPage() {
  return (
    <main className="min-h-screen bg-[#faf9f6] px-6 py-12 text-[#292720]">
      <div className="mx-auto max-w-4xl">
        <Link
          href="/"
          className="text-sm text-[#8d75bb] hover:underline"
        >
          ← Back to Workloom
        </Link>

        <section className="mt-16 text-center">
          <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-[28px] border border-[#e5dcef] bg-white text-4xl shadow-sm">
            ✿
          </div>

          <p className="mt-8 text-xs font-semibold uppercase tracking-[0.25em] text-[#8d75bb]">
            Meet Pip for Chrome
          </p>

          <h1 className="mt-4 text-4xl font-semibold tracking-tight sm:text-5xl">
            SayLess, wherever you work.
          </h1>

          <p className="mx-auto mt-5 max-w-xl text-base leading-7 text-[#777168]">
            Your AI communication companion, right inside your browser.
            Select text, summon Pip, and turn rough thoughts into
            professional communication.
          </p>

          <a
            href="/downloads/SayLess-Chrome-Extension.zip"
            download
            className="mt-9 inline-flex items-center justify-center rounded-2xl bg-[#8d75bb] px-8 py-4 text-sm font-semibold text-white shadow-lg shadow-[#8d75bb]/20 transition hover:-translate-y-0.5 hover:bg-[#765da8]"
          >
            Download SayLess for Chrome ↓
          </a>

          <p className="mt-3 text-xs text-[#aaa49a]">
            Chrome Extension · Manifest V3 · ZIP package
          </p>
        </section>

        <section className="mt-20 grid gap-5 sm:grid-cols-3">
          {[
            {
              number: "01",
              title: "Select your text",
              description:
                "Highlight a sentence in a supported text field on a webpage.",
            },
            {
              number: "02",
              title: "Summon Pip",
              description:
                "Open the floating assistant and choose how you want to sound.",
            },
            {
              number: "03",
              title: "Rewrite and insert",
              description:
                "Review the improved message, then insert or copy it yourself.",
            },
          ].map((step) => (
            <div
              key={step.number}
              className="rounded-3xl border border-[#ebe6df] bg-white p-6"
            >
              <span className="text-xs font-semibold text-[#9b83c9]">
                {step.number}
              </span>
              <h2 className="mt-5 text-lg font-semibold">{step.title}</h2>
              <p className="mt-3 text-sm leading-6 text-[#817b72]">
                {step.description}
              </p>
            </div>
          ))}
        </section>

        <section className="mt-16 rounded-3xl border border-[#e8e0f0] bg-[#f4f0f8] p-7 sm:p-9">
          <h2 className="text-2xl font-semibold">
            How to install Pip in Chrome
          </h2>

          <ol className="mt-7 space-y-6">
            {[
              [
                "Download the ZIP",
                "Click the download button above and extract the ZIP file on your computer.",
              ],
              [
                "Open Chrome Extensions",
                "Visit chrome://extensions in your Chrome browser.",
              ],
              [
                "Enable Developer mode",
                "Turn on the Developer mode switch in the top-right corner.",
              ],
              [
                "Load SayLess",
                "Click Load unpacked and select the extracted SayLess extension folder containing manifest.json.",
              ],
              [
                "Connect Workloom",
                "Click the SayLess extension icon, enter your running Workloom server URL, and save.",
              ],
            ].map(([title, description], index) => (
              <li key={title} className="flex gap-4">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white text-sm font-semibold text-[#8d75bb]">
                  {index + 1}
                </span>
                <div>
                  <h3 className="text-sm font-semibold">{title}</h3>
                  <p className="mt-1 text-sm leading-6 text-[#777168]">
                    {description}
                  </p>
                </div>
              </li>
            ))}
          </ol>
        </section>

        <p className="mx-auto mt-10 max-w-2xl text-center text-xs leading-6 text-[#99948b]">
          Pip currently supports standard text inputs, textareas and
          contenteditable fields. Some websites use custom editors that
          may need additional integration. Rewrites are never sent
          automatically. Your Workloom server must be running and
          accessible for AI rewriting to work.
        </p>
      </div>
    </main>
  );
}
