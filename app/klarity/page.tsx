"use client";

import Link from "next/link";
import { useRef, useState } from "react";

type SelectedFile = {
  id: string;
  file: File;
};

const navigation = [
  { label: "Overview", icon: "⌂", href: "#overview" },
  { label: "Design Systems", icon: "◈", href: "#design-systems" },
  { label: "Projects", icon: "▧", href: "#projects" },
  { label: "Design Audit", icon: "◎", href: "#audit" },
];

const supportedFormats = [
  "JSON",
  "CSS",
  "PDF",
  "DOCX",
  "MD",
  "TXT",
  "PNG",
  "JPG",
  "WEBP",
  "JS",
  "JSX",
  "TSX",
  "ZIP",
];

const acceptedExtensions = new Set([
  "json", "css", "pdf", "docx", "md", "markdown", "txt",
  "png", "jpg", "jpeg", "webp", "js", "jsx", "ts", "tsx",
  "html", "svg", "scss", "sass", "zip",
]);

function getExtension(name: string) {
  return name.split(".").pop()?.toLowerCase() ?? "";
}

function formatSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function fileTypeLabel(name: string) {
  const extension = getExtension(name);
  if (extension === "jpeg") return "JPG";
  if (extension === "markdown") return "MD";
  return extension.toUpperCase();
}

export default function KlarityPage() {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [files, setFiles] = useState<SelectedFile[]>([]);
  const [figmaUrl, setFigmaUrl] = useState("");
  const [isDragging, setIsDragging] = useState(false);
  const [notice, setNotice] = useState("");

  function addFiles(incoming: FileList | File[]) {
    const selected = Array.from(incoming);
    const valid = selected.filter((file) =>
      acceptedExtensions.has(getExtension(file.name)),
    );
    const rejected = selected.length - valid.length;

    setFiles((current) => {
      const existing = new Set(
        current.map((item) => `${item.file.name}-${item.file.size}`),
      );
      const additions = valid
        .filter((file) => !existing.has(`${file.name}-${file.size}`))
        .map((file) => ({
          id: `${file.name}-${file.size}-${Date.now()}-${Math.random()}`,
          file,
        }));
      return [...current, ...additions];
    });

    if (rejected > 0) {
      setNotice(
        `${rejected} unsupported file${rejected > 1 ? "s were" : " was"} skipped.`,
      );
    } else if (valid.length > 0) {
      setNotice("");
    }
  }

  function removeFile(id: string) {
    setFiles((current) => current.filter((item) => item.id !== id));
  }

  function handleDrop(event: React.DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setIsDragging(false);
    addFiles(event.dataTransfer.files);
  }

  const totalSize = files.reduce((sum, item) => sum + item.file.size, 0);

  return (
    <main className="min-h-screen bg-[#faf9f6] text-[#292720]">
      <div className="flex min-h-screen">
        <aside className="hidden w-[250px] shrink-0 flex-col border-r border-[#eae6df] bg-white px-5 py-7 lg:flex">
          <Link href="/" className="mb-12 flex items-center gap-2 px-2">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#8d75bb] text-lg text-white">
              ◈
            </span>
            <span className="text-xl font-semibold tracking-tight">
              klarity<span className="text-[#9b83c9]">.</span>
            </span>
          </Link>

          <div className="mb-3 px-3 text-[10px] font-semibold tracking-[0.18em] text-[#aaa49a]">
            WORKSPACE
          </div>

          <nav className="space-y-1">
            {navigation.map((item, index) => (
              <a
                key={item.label}
                href={item.href}
                className={`flex items-center gap-3 rounded-xl px-3 py-3 text-sm transition ${
                  index === 0
                    ? "bg-[#f2eff7] font-medium text-[#765e9f]"
                    : "text-[#77736d] hover:bg-[#f8f6f2] hover:text-[#292720]"
                }`}
              >
                <span className="w-5 text-center text-lg">{item.icon}</span>
                {item.label}
              </a>
            ))}
          </nav>

          <div className="mb-3 mt-10 px-3 text-[10px] font-semibold tracking-[0.18em] text-[#aaa49a]">
            PREFERENCES
          </div>
          <a
            href="#settings"
            className="flex items-center gap-3 rounded-xl px-3 py-3 text-sm text-[#77736d] transition hover:bg-[#f8f6f2]"
          >
            <span className="w-5 text-center text-lg">⚙</span>
            Settings
          </a>

          <div className="mt-auto rounded-2xl bg-[#f8f6f2] p-4">
            <p className="text-xs font-medium text-[#51466b]">
              Part of Workloom
            </p>
            <p className="mt-1 text-xs leading-5 text-[#99948b]">
              Thoughtful tools for better work.
            </p>
            <Link
              href="/"
              className="mt-3 inline-flex text-xs font-medium text-[#8069a9] hover:text-[#5f497f]"
            >
              ← Back to Workloom
            </Link>
          </div>
        </aside>

        <section className="min-w-0 flex-1">
          <header className="flex h-[76px] items-center justify-between border-b border-[#eae6df] bg-white px-6 md:px-10">
            <div className="flex items-center gap-3">
              <Link
                href="/"
                className="text-lg font-semibold tracking-tight lg:hidden"
              >
                workloom<span className="text-[#9b83c9]">.</span>
              </Link>
              <span className="hidden text-sm text-[#aaa49a] lg:inline">
                Workspace
              </span>
              <span className="hidden text-[#d4cfc6] lg:inline">/</span>
              <span className="text-sm font-medium">Klarity AI</span>
            </div>
            <div className="flex items-center gap-3">
              <span className="hidden rounded-full border border-[#eae6df] px-3 py-1.5 text-[11px] text-[#888278] sm:inline-flex">
                MVP workspace
              </span>
              <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#eee8f6] text-sm font-semibold text-[#8069a9]">
                P
              </div>
            </div>
          </header>

          <div className="mx-auto max-w-[1120px] px-6 py-9 md:px-10 md:py-12">
            <section id="overview" className="mb-10">
              <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
                <div>
                  <p className="mb-3 text-[10px] font-semibold tracking-[0.2em] text-[#9279bd]">
                    DESIGN SYSTEM INTELLIGENCE
                  </p>
                  <h1 className="text-3xl font-medium tracking-tight md:text-[38px]">
                    Build with consistency.
                  </h1>
                  <p className="mt-3 max-w-xl text-sm leading-7 text-[#888278]">
                    Bring your design system into Klarity. Turn product ideas
                    into consistent, interactive prototypes.
                  </p>
                </div>
                <div className="flex items-center gap-2 text-xs text-[#99948b]">
                  <span className="h-2 w-2 rounded-full bg-[#c7b6e3]" />
                  Your design workspace
                </div>
              </div>
            </section>

            <section className="mb-8 grid gap-4 sm:grid-cols-3">
              {[
                {
                  label: "Design systems",
                  value: "0",
                  note: "No systems added yet",
                  icon: "◈",
                },
                {
                  label: "Projects",
                  value: "0",
                  note: "Your prototypes will appear here",
                  icon: "▧",
                },
                {
                  label: "Design issues",
                  value: "—",
                  note: "Run your first design audit",
                  icon: "◎",
                },
              ].map((stat) => (
                <div
                  key={stat.label}
                  className="rounded-2xl border border-[#eae6df] bg-white p-5"
                >
                  <div className="flex items-center justify-between">
                    <p className="text-xs text-[#888278]">{stat.label}</p>
                    <span className="text-lg text-[#9b83c9]">{stat.icon}</span>
                  </div>
                  <p className="mt-4 text-3xl font-medium tracking-tight">
                    {stat.value}
                  </p>
                  <p className="mt-1 text-[11px] text-[#aaa49a]">
                    {stat.note}
                  </p>
                </div>
              ))}
            </section>

            <section
              id="design-systems"
              className="overflow-hidden rounded-2xl border border-[#e7e1d8] bg-white"
            >
              <div className="border-b border-[#eeeae4] px-6 py-6 md:px-8">
                <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                  <div>
                    <p className="text-[10px] font-semibold tracking-[0.18em] text-[#9279bd]">
                      GET STARTED
                    </p>
                    <h2 className="mt-2 text-xl font-medium tracking-tight">
                      Add your design system
                    </h2>
                    <p className="mt-2 text-sm leading-6 text-[#888278]">
                      Upload your existing design files and documentation.
                      Klarity will bring them together into one design system.
                    </p>
                  </div>
                  <span className="w-fit rounded-full bg-[#f2eff7] px-3 py-1.5 text-[10px] font-medium text-[#8069a9]">
                    STEP 01 · INPUT
                  </span>
                </div>
              </div>

              <div className="p-6 md:p-8">
                <div
                  onDragOver={(event) => {
                    event.preventDefault();
                    setIsDragging(true);
                  }}
                  onDragLeave={() => setIsDragging(false)}
                  onDrop={handleDrop}
                  onClick={() => fileInputRef.current?.click()}
                  className={`cursor-pointer rounded-2xl border border-dashed px-5 py-12 text-center transition md:px-10 ${
                    isDragging
                      ? "border-[#8d75bb] bg-[#f4f0fa]"
                      : "border-[#dcd5e5] bg-[#fbfaff] hover:border-[#a994cb] hover:bg-[#f8f5fc]"
                  }`}
                >
                  <input
                    ref={fileInputRef}
                    type="file"
                    multiple
                    className="hidden"
                    accept=".json,.css,.pdf,.docx,.md,.markdown,.txt,.png,.jpg,.jpeg,.webp,.js,.jsx,.ts,.tsx,.html,.svg,.scss,.sass,.zip"
                    onChange={(event) => {
                      if (event.target.files) addFiles(event.target.files);
                      event.target.value = "";
                    }}
                  />
                  <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#eee8f6] text-2xl text-[#8069a9]">
                    ↑
                  </div>
                  <h3 className="mt-5 text-base font-medium">
                    Drop your files here
                  </h3>
                  <p className="mt-2 text-sm text-[#888278]">
                    or{" "}
                    <span className="font-medium text-[#8069a9] underline underline-offset-4">
                      browse files
                    </span>{" "}
                    from your computer
                  </p>
                  <p className="mt-4 text-[11px] text-[#aaa49a]">
                    Upload multiple files together, including ZIP packages.
                  </p>
                </div>

                <div className="mt-5">
                  <p className="mb-3 text-[10px] font-semibold tracking-[0.15em] text-[#99948b]">
                    SUPPORTED INPUT FORMATS
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {supportedFormats.map((format) => (
                      <span
                        key={format}
                        className={`rounded-lg border px-2.5 py-1.5 text-[10px] font-medium ${
                          format === "ZIP"
                            ? "border-[#d8cbea] bg-[#f3eff8] text-[#8069a9]"
                            : "border-[#ece8e1] bg-[#faf9f6] text-[#888278]"
                        }`}
                      >
                        {format}
                      </span>
                    ))}
                  </div>
                  <p className="mt-3 text-[11px] leading-5 text-[#aaa49a]">
                    You can combine design tokens, documentation, screenshots,
                    source code and ZIP archives in the same upload session.
                  </p>
                </div>

                {notice && (
                  <p className="mt-4 rounded-xl bg-[#fff7ed] px-4 py-3 text-xs text-[#9a5b25]">
                    {notice}
                  </p>
                )}

                {files.length > 0 && (
                  <div className="mt-7 rounded-2xl border border-[#ece8e1]">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#eeeae4] px-4 py-4">
                      <div>
                        <p className="text-sm font-medium">
                          Selected files ({files.length})
                        </p>
                        <p className="mt-1 text-[11px] text-[#99948b]">
                          {formatSize(totalSize)} selected
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setFiles([])}
                        className="text-xs text-[#9279bd] hover:text-[#6e568f]"
                      >
                        Clear all
                      </button>
                    </div>
                    <div className="divide-y divide-[#f0ede7]">
                      {files.map(({ id, file }) => (
                        <div
                          key={id}
                          className="flex items-center gap-3 px-4 py-3"
                        >
                          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#f2eff7] text-[9px] font-semibold text-[#8069a9]">
                            {fileTypeLabel(file.name)}
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-xs font-medium">
                              {file.name}
                            </p>
                            <p className="mt-1 text-[10px] text-[#aaa49a]">
                              {formatSize(file.size)}
                            </p>
                          </div>
                          <button
                            type="button"
                            aria-label={`Remove ${file.name}`}
                            onClick={() => removeFile(id)}
                            className="rounded-lg px-2 py-1 text-lg text-[#aaa49a] hover:bg-[#f7f4f0] hover:text-[#51466b]"
                          >
                            ×
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="my-7 flex items-center gap-4">
                  <div className="h-px flex-1 bg-[#eeeae4]" />
                  <span className="text-[10px] font-medium tracking-[0.12em] text-[#aaa49a]">
                    OR CONNECT A SOURCE
                  </span>
                  <div className="h-px flex-1 bg-[#eeeae4]" />
                </div>

                <div className="rounded-2xl border border-[#ece8e1] p-4 md:p-5">
                  <div className="flex items-start gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#f3eff8] text-lg text-[#8069a9]">
                      F
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium">Connect Figma</p>
                      <p className="mt-1 text-xs leading-5 text-[#99948b]">
                        Add a Figma file or design link. Direct Figma
                        integration will be connected in a later milestone.
                      </p>
                      <input
                        type="url"
                        value={figmaUrl}
                        onChange={(event) => setFigmaUrl(event.target.value)}
                        placeholder="https://www.figma.com/design/..."
                        className="mt-4 w-full rounded-xl border border-[#eae6df] bg-[#faf9f6] px-4 py-3 text-xs outline-none transition placeholder:text-[#b6b0a6] focus:border-[#a994cb] focus:ring-2 focus:ring-[#eee8f6]"
                      />
                    </div>
                  </div>
                </div>

                <div className="mt-7 flex flex-col-reverse items-start justify-between gap-4 border-t border-[#eeeae4] pt-6 sm:flex-row sm:items-center">
                  <p className="max-w-md text-[11px] leading-5 text-[#aaa49a]">
                    Your files will be analysed and consolidated into a
                    reusable design system. You will review the extracted
                    information before approving it.
                  </p>
                  <button
                    type="button"
                    disabled={files.length === 0 && !figmaUrl.trim()}
                    onClick={() =>
                      setNotice(
                        "Your selections are ready. Upload processing will be enabled in the next build step.",
                      )
                    }
                    className="w-full rounded-xl bg-[#292720] px-6 py-3 text-xs font-medium text-white transition hover:bg-[#514b40] disabled:cursor-not-allowed disabled:opacity-40 sm:w-auto"
                  >
                    Continue to analysis →
                  </button>
                </div>
              </div>
            </section>

            <section id="projects" className="mt-10">
              <div className="mb-4 flex items-center justify-between">
                <div>
                  <p className="text-[10px] font-semibold tracking-[0.18em] text-[#9279bd]">
                    YOUR WORK
                  </p>
                  <h2 className="mt-2 text-xl font-medium tracking-tight">
                    Recent projects
                  </h2>
                </div>
                <span className="text-xs text-[#aaa49a]">No projects yet</span>
              </div>
              <div className="rounded-2xl border border-dashed border-[#e4ded5] bg-white/70 px-5 py-10 text-center">
                <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-[#f2eff7] text-xl text-[#9279bd]">
                  ▧
                </div>
                <p className="mt-4 text-sm font-medium">
                  Your prototypes will live here
                </p>
                <p className="mt-2 text-xs text-[#99948b]">
                  Add a design system to start creating your first project.
                </p>
              </div>
            </section>

            <section id="audit" className="mt-10 rounded-2xl bg-[#292720] p-6 text-white md:p-8">
              <p className="text-[10px] font-semibold tracking-[0.18em] text-[#c4b2e1]">
                COMING UP
              </p>
              <h2 className="mt-3 text-xl font-medium">
                Keep your product&apos;s design language consistent.
              </h2>
              <p className="mt-2 max-w-xl text-sm leading-6 text-[#c1bdb5]">
                Klarity will help you generate interfaces from your design
                system and catch inconsistencies before they become design
                debt.
              </p>
            </section>

            <footer className="mt-10 flex flex-wrap items-center justify-between gap-3 border-t border-[#eae6df] pt-6 text-[11px] text-[#aaa49a]">
              <span>Klarity AI · A Workloom product</span>
              <Link href="/" className="hover:text-[#8069a9]">
                Back to Workloom ↗
              </Link>
            </footer>
          </div>
        </section>
      </div>
    </main>
  );
}
