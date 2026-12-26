"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import type {
  DesignEvidence,
  NormalizationResult,
} from "@/lib/klarity/normalize";

type SelectedFile = {
  id: string;
  file: File;
};

type ProcessedFile = {
  fileName: string;
  fileType: string;
  status: "processed" | "needs_ai" | "failed";
  extractedText: string;
  evidence: DesignEvidence[];
  message?: string;
};

type IngestionResult = {
  success: boolean;
  files: ProcessedFile[];
  extractedText: string;
  evidence: DesignEvidence[];
  normalized: NormalizationResult;
  figma: {
    url: string;
    status: string;
  } | null;
  summary: {
    filesReceived: number;
    filesProcessed: number;
    imagesPending: number;
    failedFiles: number;
    extractedCharacters: number;
    evidenceCount: number;
    normalization: NormalizationResult["summary"];
    figmaLinksReceived: number;
  };
  error?: string;
};

type GenerationResult = {
  success: boolean;
  html: string;
  mode: "initial" | "iteration";
  error?: string;
};

const ACCEPTED_FILES =
  ".json,.css,.pdf,.docx,.md,.markdown,.txt,.png,.jpg,.jpeg,.webp,.js,.jsx,.ts,.tsx,.html,.svg,.scss,.sass,.zip";

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function getFileExtension(name: string) {
  return name.split(".").pop()?.toUpperCase() || "FILE";
}

export default function KlarityPage() {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [files, setFiles] = useState<SelectedFile[]>([]);
  const [isDragging, setIsDragging] = useState(false);

  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysisResult, setAnalysisResult] =
    useState<IngestionResult | null>(null);

  const [isGenerating, setIsGenerating] = useState(false);
  const [prototypeHtml, setPrototypeHtml] = useState("");
  const [productPrompt, setProductPrompt] = useState("");
  const [iterationPrompt, setIterationPrompt] = useState("");

  const [notice, setNotice] = useState("");
  const [generationError, setGenerationError] = useState("");

  function resetPrototype() {
    setPrototypeHtml("");
    setProductPrompt("");
    setIterationPrompt("");
    setGenerationError("");
  }

  function addFiles(incoming: FileList | File[]) {
    const selected = Array.from(incoming);
    let rejected = 0;

    const valid = selected.filter((file) => {
      const extension = `.${file.name.split(".").pop()?.toLowerCase()}`;
      const accepted = ACCEPTED_FILES.split(",").includes(extension);
      const withinLimit = file.size <= 10 * 1024 * 1024;

      if (!accepted || !withinLimit) {
        rejected += 1;
        return false;
      }

      return true;
    });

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
        `${rejected} file(s) were skipped. Supported formats must be under 10 MB each.`,
      );
    } else {
      setNotice("");
    }

    setAnalysisResult(null);
    resetPrototype();
  }

  function removeFile(id: string) {
    setFiles((current) => current.filter((item) => item.id !== id));
    setAnalysisResult(null);
    setNotice("");
    resetPrototype();
  }

  function removeAllFiles() {
    setFiles([]);
    setAnalysisResult(null);
    setNotice("");
    resetPrototype();

    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  }

  async function handleAnalyze() {
    if (files.length === 0) {
      setNotice("Please upload at least one design system file.");
      return;
    }

    const totalSize = files.reduce(
      (total, item) => total + item.file.size,
      0,
    );

    if (totalSize > 30 * 1024 * 1024) {
      setNotice("Your total upload size exceeds the 30 MB limit.");
      return;
    }

    setIsAnalyzing(true);
    setNotice("");
    setAnalysisResult(null);
    resetPrototype();

    try {
      const formData = new FormData();

      files.forEach(({ file }) => {
        formData.append("files", file);
      });

      const response = await fetch("/api/klarity/ingest", {
        method: "POST",
        body: formData,
      });

      const result = (await response.json()) as IngestionResult;

      if (!response.ok || !result.success) {
        throw new Error(
          result.error || "Unable to understand the uploaded design system.",
        );
      }

      setAnalysisResult(result);
      setNotice("");
    } catch (error) {
      setNotice(
        error instanceof Error
          ? error.message
          : "Something went wrong while processing your files.",
      );
    } finally {
      setIsAnalyzing(false);
    }
  }

  async function generatePrototype(
    prompt: string,
    isIteration: boolean,
  ) {
    if (!analysisResult) {
      setGenerationError("Please upload your design system first.");
      return;
    }

    if (!prompt.trim()) {
      setGenerationError("Describe what you want Klarity to build.");
      return;
    }

    setIsGenerating(true);
    setGenerationError("");

    try {
      const response = await fetch("/api/klarity/generate", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          prompt: prompt.trim(),
          designSystem: {
            extractedText: analysisResult.extractedText,
            evidence: analysisResult.evidence,
            normalized: analysisResult.normalized,
            files: analysisResult.files,
            summary: analysisResult.summary,
          },
          ...(isIteration && prototypeHtml
            ? { previousHtml: prototypeHtml }
            : {}),
        }),
      });

      const result = (await response.json()) as GenerationResult;

      if (!response.ok || !result.success || !result.html) {
        throw new Error(
          result.error || "Klarity could not generate the prototype.",
        );
      }

      setPrototypeHtml(result.html);

      if (isIteration) {
        setIterationPrompt("");
      } else {
        setProductPrompt("");
      }

      setGenerationError("");

      setTimeout(() => {
        document
          .getElementById("prototype-preview")
          ?.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 100);
    } catch (error) {
      setGenerationError(
        error instanceof Error
          ? error.message
          : "Something went wrong while generating your prototype.",
      );
    } finally {
      setIsGenerating(false);
    }
  }

  const successfulFiles =
    analysisResult?.files.filter((file) => file.status !== "failed").length ||
    0;

  return (
    <main className="min-h-screen bg-[#faf9f6] text-[#292720]">
      <div className="flex min-h-screen">
        <aside className="hidden w-[245px] shrink-0 flex-col border-r border-[#eae6df] bg-white px-5 py-7 md:flex">
          <Link href="/" className="mb-10 flex items-center gap-2">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#292720] text-sm font-semibold text-white">
              W
            </span>
            <span className="text-lg font-semibold tracking-tight">
              Workloom
            </span>
          </Link>

          <div className="mb-3 px-3 text-[10px] font-semibold uppercase tracking-[0.16em] text-[#aaa49b]">
            Klarity workspace
          </div>

          <nav className="space-y-1">
            <a
              href="#overview"
              className="flex items-center gap-3 rounded-xl bg-[#f3eff9] px-3 py-2.5 text-sm font-medium text-[#8069a9]"
            >
              <span>⌂</span>
              Overview
            </a>
            <a
              href="#design-system"
              className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-[#716d65] transition hover:bg-[#f8f6f2]"
            >
              <span>◈</span>
              Design system
            </a>
            <a
              href="#create"
              className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-[#716d65] transition hover:bg-[#f8f6f2]"
            >
              <span>✳</span>
              Create prototype
            </a>
            <a
              href="#prototype-preview"
              className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-[#716d65] transition hover:bg-[#f8f6f2]"
            >
              <span>▣</span>
              Preview
            </a>
          </nav>

          <div className="mt-auto border-t border-[#eeeae4] pt-5">
            <Link
              href="/"
              className="block rounded-xl px-3 py-2.5 text-sm text-[#716d65] hover:bg-[#f8f6f2]"
            >
              ← Back to Workloom
            </Link>
          </div>
        </aside>

        <section className="min-w-0 flex-1">
          <header className="flex h-[76px] items-center justify-between border-b border-[#eae6df] bg-white px-5 md:px-10">
            <div>
              <p className="text-xs text-[#99938a]">Workloom / Klarity</p>
              <h1 className="mt-1 text-lg font-semibold tracking-tight">
                AI product prototyping
              </h1>
            </div>

            <span className="rounded-full border border-[#e9e2f1] bg-[#f7f3fb] px-3 py-1.5 text-xs font-medium text-[#8069a9]">
              AI workspace
            </span>
          </header>

          <div className="mx-auto max-w-[1250px] space-y-10 px-5 py-9 md:px-10">
            <section id="overview">
              <div className="max-w-3xl">
                <p className="text-xs font-semibold uppercase tracking-[0.17em] text-[#947db9]">
                  DESIGN SYSTEM TO PRODUCT
                </p>

                <h2 className="mt-3 text-3xl font-semibold tracking-tight text-[#292720] md:text-[42px] md:leading-[1.15]">
                  Your design system.
                  <br />
                  Your next product.
                  <br />
                  <span className="text-[#947db9]">Built with AI.</span>
                </h2>

                <p className="mt-4 max-w-2xl text-sm leading-7 text-[#77736c] md:text-base">
                  Give Klarity your existing design system and describe what
                  you want to build. It understands your visual language and
                  turns your idea into a functional prototype you can refine
                  through conversation.
                </p>
              </div>

              <div className="mt-8 grid gap-3 sm:grid-cols-3">
                {[
                  {
                    number: "01",
                    title: "Upload",
                    description: "Share your design system and assets.",
                  },
                  {
                    number: "02",
                    title: "Generate",
                    description: "Turn your idea into a working prototype.",
                  },
                  {
                    number: "03",
                    title: "Iterate",
                    description: "Refine the result with simple prompts.",
                  },
                ].map((step) => (
                  <div
                    key={step.number}
                    className="rounded-2xl border border-[#eee9e2] bg-white p-5"
                  >
                    <p className="text-xs font-semibold tracking-wider text-[#947db9]">
                      {step.number}
                    </p>
                    <h3 className="mt-3 font-semibold">{step.title}</h3>
                    <p className="mt-1 text-sm leading-6 text-[#858077]">
                      {step.description}
                    </p>
                  </div>
                ))}
              </div>
            </section>

            <section id="design-system" className="scroll-mt-8">
              <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.15em] text-[#947db9]">
                    STEP 01
                  </p>
                  <h2 className="mt-2 text-xl font-semibold tracking-tight">
                    Upload your design system
                  </h2>
                  <p className="mt-1 text-sm text-[#858077]">
                    Upload documentation, design tokens, components, code,
                    screenshots or an entire design system ZIP.
                  </p>
                </div>

                <span className="text-xs text-[#99938a]">
                  10 MB per file · 30 MB total
                </span>
              </div>

              <div className="rounded-2xl border border-[#eae5dd] bg-white p-5 md:p-7">
                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  accept={ACCEPTED_FILES}
                  className="hidden"
                  onChange={(event) => {
                    if (event.target.files) {
                      addFiles(event.target.files);
                      event.target.value = "";
                    }
                  }}
                />

                <div
                  onDragOver={(event) => {
                    event.preventDefault();
                    setIsDragging(true);
                  }}
                  onDragLeave={(event) => {
                    event.preventDefault();
                    setIsDragging(false);
                  }}
                  onDrop={(event) => {
                    event.preventDefault();
                    setIsDragging(false);
                    addFiles(event.dataTransfer.files);
                  }}
                  onClick={() => fileInputRef.current?.click()}
                  className={`cursor-pointer rounded-2xl border-2 border-dashed px-5 py-10 text-center transition ${
                    isDragging
                      ? "border-[#947db9] bg-[#f5f0fa]"
                      : "border-[#ded8ce] bg-[#fcfbf9] hover:border-[#b8a6d0] hover:bg-[#faf8fc]"
                  }`}
                >
                  <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#f0ebf6] text-2xl text-[#8069a9]">
                    ↑
                  </div>

                  <h3 className="mt-4 font-semibold">
                    Drop your design system files here
                  </h3>

                  <p className="mt-1 text-sm text-[#858077]">
                    or click to browse your files
                  </p>

                  <p className="mx-auto mt-4 max-w-2xl text-xs leading-6 text-[#aaa49b]">
                    JSON, CSS, SCSS, PDF, DOCX, Markdown, TXT, PNG, JPG,
                    WebP, JS, JSX, TS, TSX, HTML, SVG and ZIP archives
                  </p>
                </div>

                {files.length > 0 && (
                  <div className="mt-6">
                    <div className="mb-3 flex items-center justify-between">
                      <h3 className="text-sm font-semibold">
                        Selected files ({files.length})
                      </h3>

                      <button
                        type="button"
                        onClick={removeAllFiles}
                        className="text-xs text-[#8a6fae] hover:underline"
                      >
                        Remove all
                      </button>
                    </div>

                    <div className="space-y-2">
                      {files.map((item) => (
                        <div
                          key={item.id}
                          className="flex items-center gap-3 rounded-xl border border-[#eee9e2] bg-[#fcfbf9] px-3 py-3"
                        >
                          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#f0ebf6] text-[10px] font-semibold text-[#8069a9]">
                            {getFileExtension(item.file.name).slice(0, 4)}
                          </div>

                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-medium">
                              {item.file.name}
                            </p>
                            <p className="mt-0.5 text-xs text-[#99938a]">
                              {formatBytes(item.file.size)}
                            </p>
                          </div>

                          <button
                            type="button"
                            aria-label={`Remove ${item.file.name}`}
                            onClick={() => removeFile(item.id)}
                            className="rounded-lg px-3 py-2 text-sm text-[#99938a] hover:bg-[#f1ece7] hover:text-[#292720]"
                          >
                            ✕
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {notice && (
                  <div className="mt-5 rounded-xl border border-[#ead8d4] bg-[#fff8f6] px-4 py-3 text-sm text-[#a15f52]">
                    {notice}
                  </div>
                )}

                <div className="mt-6 flex flex-wrap items-center justify-between gap-4">
                  <p className="text-xs text-[#aaa49b]">
                    Klarity automatically understands your uploaded files.
                  </p>

                  <button
                    type="button"
                    onClick={handleAnalyze}
                    disabled={files.length === 0 || isAnalyzing}
                    className="inline-flex items-center justify-center rounded-full bg-[#292720] px-6 py-3 text-sm font-medium text-white transition hover:bg-[#514b40] disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    {isAnalyzing
                      ? "Understanding your design system..."
                      : analysisResult
                        ? "Re-analyse design system →"
                        : "Understand design system →"}
                  </button>
                </div>
              </div>

              {analysisResult && (
                <div className="mt-5 rounded-2xl border border-[#dce9dc] bg-[#f6faf5] p-5 md:p-6">
                  <div className="flex flex-wrap items-start gap-4">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#e5f1e3] text-lg text-[#47784a]">
                      ✓
                    </div>

                    <div className="min-w-0 flex-1">
                      <h3 className="font-semibold text-[#355c39]">
                        Your design system is ready
                      </h3>

                      <p className="mt-1 text-sm leading-6 text-[#648067]">
                        Klarity has processed your files and extracted design
                        context. You can now describe your product idea.
                      </p>

                      <div className="mt-4 flex flex-wrap gap-2">
                        <span className="rounded-full bg-white px-3 py-1.5 text-xs text-[#527555]">
                          {successfulFiles} files understood
                        </span>
                        <span className="rounded-full bg-white px-3 py-1.5 text-xs text-[#527555]">
                          {analysisResult.summary.evidenceCount} design
                          observations
                        </span>
                        <span className="rounded-full bg-white px-3 py-1.5 text-xs text-[#527555]">
                          {analysisResult.summary.extractedCharacters.toLocaleString()}{" "}
                          characters extracted
                        </span>
                      </div>

                      <div className="mt-4 space-y-2">
                        {analysisResult.files.map((file, index) => (
                          <div
                            key={`${file.fileName}-${index}`}
                            className="flex flex-wrap items-center justify-between gap-2 text-xs"
                          >
                            <span className="min-w-0 break-all text-[#648067]">
                              {file.fileName}
                            </span>
                            <span
                              className={
                                file.status === "failed"
                                  ? "text-red-600"
                                  : "text-[#527555]"
                              }
                            >
                              {file.status === "failed"
                                ? "Could not process"
                                : file.status === "needs_ai"
                                  ? "Additional processing needed"
                                  : "Processed"}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </section>

            <section id="create" className="scroll-mt-8">
              <div className="mb-5">
                <p className="text-xs font-semibold uppercase tracking-[0.15em] text-[#947db9]">
                  STEP 02
                </p>
                <h2 className="mt-2 text-xl font-semibold tracking-tight">
                  What do you want to build?
                </h2>
                <p className="mt-1 text-sm text-[#858077]">
                  Describe your product, its users and what it should do.
                  Klarity will use your uploaded design system to create it.
                </p>
              </div>

              <div className="rounded-2xl border border-[#eae5dd] bg-white p-5 md:p-7">
                <div className="mb-4 flex items-center justify-between gap-3">
                  <label
                    htmlFor="product-prompt"
                    className="text-sm font-semibold"
                  >
                    Product idea
                  </label>

                  <span className="text-xs text-[#aaa49b]">
                    {productPrompt.length.toLocaleString()} / 10,000
                  </span>
                </div>

                <textarea
                  id="product-prompt"
                  value={productPrompt}
                  onChange={(event) =>
                    setProductPrompt(event.target.value.slice(0, 10000))
                  }
                  disabled={!analysisResult || isGenerating}
                  rows={7}
                  placeholder="Example: Build a modern finance dashboard for business users. It should show an overview of monthly spending, budget utilisation, recent transactions, department-wise expenses and pending approvals. Include navigation, filters, interactive charts and a transaction table. Make the experience intuitive for first-time users."
                  className="w-full resize-y rounded-xl border border-[#e7e1d8] bg-[#fcfbf9] px-4 py-4 text-sm leading-7 outline-none transition placeholder:text-[#aaa49b] focus:border-[#a58ac8] focus:ring-2 focus:ring-[#a58ac8]/10 disabled:cursor-not-allowed disabled:opacity-50"
                />

                {!analysisResult && (
                  <p className="mt-3 text-xs text-[#a18e79]">
                    Upload and understand your design system to unlock
                    prototype generation.
                  </p>
                )}

                {generationError && !prototypeHtml && (
                  <div className="mt-4 rounded-xl border border-[#ead8d4] bg-[#fff8f6] px-4 py-3 text-sm text-[#a15f52]">
                    {generationError}
                  </div>
                )}

                <div className="mt-5 flex flex-wrap items-center justify-between gap-4">
                  <p className="max-w-md text-xs leading-5 text-[#aaa49b]">
                    Your prototype will be generated using the design
                    information extracted from your uploaded files.
                  </p>

                  <button
                    type="button"
                    onClick={() =>
                      generatePrototype(productPrompt, false)
                    }
                    disabled={
                      !analysisResult ||
                      !productPrompt.trim() ||
                      isGenerating
                    }
                    className="inline-flex items-center justify-center gap-2 rounded-full bg-[#292720] px-6 py-3 text-sm font-medium text-white transition hover:bg-[#514b40] disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    {isGenerating ? (
                      <>
                        <span className="animate-spin">◌</span>
                        Building your prototype...
                      </>
                    ) : (
                      <>✳ Generate prototype</>
                    )}
                  </button>
                </div>
              </div>
            </section>

            {prototypeHtml && (
              <section
                id="prototype-preview"
                className="scroll-mt-8 space-y-5"
              >
                <div className="flex flex-wrap items-end justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.15em] text-[#947db9]">
                      STEP 03
                    </p>
                    <h2 className="mt-2 text-xl font-semibold tracking-tight">
                      Your prototype
                    </h2>
                    <p className="mt-1 text-sm text-[#858077]">
                      Generated using your uploaded design system.
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      const blob = new Blob([prototypeHtml], {
                        type: "text/html",
                      });
                      const url = URL.createObjectURL(blob);
                      const anchor = document.createElement("a");
                      anchor.href = url;
                      anchor.download = "klarity-prototype.html";
                      anchor.click();
                      URL.revokeObjectURL(url);
                    }}
                    className="rounded-full border border-[#e7e1d8] bg-white px-4 py-2.5 text-xs font-medium text-[#716d65] transition hover:bg-[#f7f5f1]"
                  >
                    ↓ Export HTML
                  </button>
                </div>

                <div className="overflow-hidden rounded-2xl border border-[#e4dfd7] bg-white shadow-sm">
                  <div className="flex h-12 items-center justify-between border-b border-[#eee9e2] bg-[#fcfbf9] px-4">
                    <div className="flex items-center gap-2">
                      <span className="h-2.5 w-2.5 rounded-full bg-[#e7a49b]" />
                      <span className="h-2.5 w-2.5 rounded-full bg-[#e6ca85]" />
                      <span className="h-2.5 w-2.5 rounded-full bg-[#9cc59d]" />
                    </div>

                    <span className="text-xs text-[#99938a]">
                      Klarity preview
                    </span>

                    <span className="text-xs text-[#947db9]">
                      Live prototype
                    </span>
                  </div>

                  <iframe
                    title="Generated product prototype"
                    srcDoc={prototypeHtml}
                    sandbox="allow-scripts"
                    className="h-[720px] w-full bg-white"
                  />
                </div>

                <div className="rounded-2xl border border-[#eae5dd] bg-white p-5 md:p-7">
                  <div className="mb-4">
                    <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#947db9]">
                      CONTINUE BUILDING
                    </p>
                    <h3 className="mt-2 font-semibold">
                      What would you like to change?
                    </h3>
                    <p className="mt-1 text-sm leading-6 text-[#858077]">
                      Tell Klarity what to add, remove or improve. Your
                      existing prototype and design system will be included
                      in the next generation.
                    </p>
                  </div>

                  <label
                    htmlFor="iteration-prompt"
                    className="mb-2 block text-sm font-medium"
                  >
                    Refine your prototype
                  </label>

                  <textarea
                    id="iteration-prompt"
                    value={iterationPrompt}
                    onChange={(event) =>
                      setIterationPrompt(event.target.value.slice(0, 10000))
                    }
                    disabled={isGenerating}
                    rows={3}
                    placeholder="Example: Add a notification panel, make the transaction filters interactive, and add a monthly spending chart. Keep the existing layout and design system."
                    className="w-full resize-y rounded-xl border border-[#e7e1d8] bg-[#fcfbf9] px-4 py-3 text-sm leading-6 outline-none transition placeholder:text-[#aaa49b] focus:border-[#a58ac8] focus:ring-2 focus:ring-[#a58ac8]/10 disabled:opacity-50"
                  />

                  {generationError && (
                    <div className="mt-4 rounded-xl border border-[#ead8d4] bg-[#fff8f6] px-4 py-3 text-sm text-[#a15f52]">
                      {generationError}
                    </div>
                  )}

                  <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                    <p className="text-xs text-[#aaa49b]">
                      Iterations preserve the existing prototype.
                    </p>

                    <button
                      type="button"
                      onClick={() =>
                        generatePrototype(iterationPrompt, true)
                      }
                      disabled={
                        !iterationPrompt.trim() || isGenerating
                      }
                      className="inline-flex items-center justify-center gap-2 rounded-full bg-[#292720] px-6 py-3 text-sm font-medium text-white transition hover:bg-[#514b40] disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      {isGenerating
                        ? "Updating prototype..."
                        : "Refine prototype →"}
                    </button>
                  </div>
                </div>
              </section>
            )}

            <footer className="border-t border-[#eae6df] pt-6 text-center text-xs text-[#aaa49b]">
              Klarity · AI product prototyping by Workloom
            </footer>
          </div>
        </section>
      </div>
    </main>
  );
}
