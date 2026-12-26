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

const ACCEPTED_FILES =
  ".json,.css,.pdf,.docx,.md,.markdown,.txt,.png,.jpg,.jpeg,.webp,.js,.jsx,.ts,.tsx,.html,.svg,.scss,.sass,.zip";

const CATEGORY_LABELS: Record<string, string> = {
  color: "Colors",
  typography: "Typography",
  spacing: "Spacing",
  radius: "Border radius",
  shadow: "Shadows",
  token: "Other tokens",
  component: "Components",
  guideline: "Guidelines",
  source: "Source references",
};

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function getFileExtension(name: string) {
  return name.split(".").pop()?.toUpperCase() || "FILE";
}

function StatusPill({ status }: { status: string }) {
  const styles: Record<string, string> = {
    processed: "bg-green-50 text-green-700 border-green-200",
    needs_ai: "bg-amber-50 text-amber-700 border-amber-200",
    failed: "bg-red-50 text-red-700 border-red-200",
    pending: "bg-amber-50 text-amber-700 border-amber-200",
    conflict: "bg-red-50 text-red-700 border-red-200",
    approved: "bg-green-50 text-green-700 border-green-200",
    rejected: "bg-gray-100 text-gray-600 border-gray-200",
    resolved: "bg-green-50 text-green-700 border-green-200",
  };

  const labels: Record<string, string> = {
    processed: "Processed",
    needs_ai: "Needs review",
    failed: "Failed",
    pending: "Pending review",
    conflict: "Conflict",
    approved: "Approved",
    rejected: "Rejected",
    resolved: "Resolved",
  };

  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-1 text-xs font-medium ${
        styles[status] || "border-gray-200 bg-gray-50 text-gray-600"
      }`}
    >
      {labels[status] || status}
    </span>
  );
}

function SummaryCard({
  label,
  value,
  description,
}: {
  label: string;
  value: number;
  description: string;
}) {
  return (
    <div className="rounded-2xl border border-[#eee9e2] bg-white p-5">
      <p className="text-sm text-[#77736c]">{label}</p>
      <p className="mt-2 text-3xl font-semibold tracking-tight text-[#292720]">
        {value}
      </p>
      <p className="mt-1 text-xs text-[#99938a]">{description}</p>
    </div>
  );
}

export default function KlarityPage() {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [files, setFiles] = useState<SelectedFile[]>([]);
  const [figmaUrl, setFigmaUrl] = useState("");
  const [isDragging, setIsDragging] = useState(false);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [notice, setNotice] = useState("");
  const [analysisResult, setAnalysisResult] =
    useState<IngestionResult | null>(null);
  const [tokenEdits, setTokenEdits] = useState<Record<string, string>>({});
  const [tokenDecisions, setTokenDecisions] = useState<
    Record<string, "approved" | "rejected">
  >({});
  const [conflictSelections, setConflictSelections] = useState<
    Record<string, string>
  >({});
  const [showPendingOnly, setShowPendingOnly] = useState(false);
  const [reviewComplete, setReviewComplete] = useState(false);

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
  }

  function removeFile(id: string) {
    setFiles((current) => current.filter((item) => item.id !== id));
    setAnalysisResult(null);
    setTokenEdits({});
    setTokenDecisions({});
    setConflictSelections({});
    setReviewComplete(false);
  }

  async function handleAnalyze() {
    if (files.length === 0) {
      setNotice(
        "Please upload at least one file. Figma import is not available yet.",
      );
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
    setTokenEdits({});
    setTokenDecisions({});
    setConflictSelections({});
    setReviewComplete(false);

    try {
      const formData = new FormData();

      files.forEach(({ file }) => {
        formData.append("files", file);
      });

      if (figmaUrl.trim()) {
        formData.append("figmaUrl", figmaUrl.trim());
      }

      const response = await fetch("/api/klarity/ingest", {
        method: "POST",
        body: formData,
      });

      const result = (await response.json()) as IngestionResult;

      if (!response.ok || !result.success) {
        throw new Error(
          result.error || "Unable to analyse the uploaded files.",
        );
      }

      setAnalysisResult(result);
      setNotice(
        "Analysis completed. Review the extracted design system below.",
      );
    } catch (error) {
      setNotice(
        error instanceof Error
          ? error.message
          : "Something went wrong while analysing your files.",
      );
    } finally {
      setIsAnalyzing(false);
    }
  }

  function updateTokenValue(tokenId: string, value: string) {
    setTokenEdits((current) => ({ ...current, [tokenId]: value }));
    setTokenDecisions((current) => {
      const next = { ...current };
      delete next[tokenId];
      return next;
    });
    setReviewComplete(false);
  }

  function setTokenDecision(
    tokenId: string,
    decision: "approved" | "rejected",
  ) {
    setTokenDecisions((current) => ({ ...current, [tokenId]: decision }));
    setReviewComplete(false);
  }

  function approveAllPending() {
    if (!normalized) return;
    setTokenDecisions((current) => {
      const next = { ...current };
      normalized.tokens.forEach((token) => {
        if (!next[token.id]) next[token.id] = "approved";
      });
      return next;
    });
    setReviewComplete(false);
  }

  function chooseConflictValue(
    conflictId: string,
    tokenName: string,
    value: string,
  ) {
    setConflictSelections((current) => ({
      ...current,
      [conflictId]: value,
    }));

    const matchingToken = normalized?.tokens.find(
      (token) => token.name === tokenName,
    );

    if (matchingToken) {
      setTokenEdits((current) => ({
        ...current,
        [matchingToken.id]: value,
      }));
      setTokenDecisions((current) => {
        const next = { ...current };
        delete next[matchingToken.id];
        return next;
      });
    }

    setReviewComplete(false);
  }

  const normalized = analysisResult?.normalized;

  const groupedTokens = normalized?.tokens.reduce<
    Record<string, typeof normalized.tokens>
  >((groups, token) => {
    const category = token.category;
    groups[category] = [...(groups[category] || []), token];
    return groups;
  }, {});

  const approvedCount =
    normalized?.tokens.filter(
      (token) => tokenDecisions[token.id] === "approved",
    ).length || 0;
  const rejectedCount =
    normalized?.tokens.filter(
      (token) => tokenDecisions[token.id] === "rejected",
    ).length || 0;
  const pendingCount = Math.max(
    0,
    (normalized?.tokens.length || 0) - approvedCount - rejectedCount,
  );
  const unresolvedConflictCount =
    normalized?.conflicts.filter(
      (conflict) => !conflictSelections[conflict.id],
    ).length || 0;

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
              Design Systems
            </a>
            <a
              href="#projects"
              className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-[#716d65] transition hover:bg-[#f8f6f2]"
            >
              <span>▤</span>
              Projects
            </a>
            <a
              href="#analysis"
              className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-[#716d65] transition hover:bg-[#f8f6f2]"
            >
              <span>⌕</span>
              Design Audit
            </a>
          </nav>

          <div className="mt-auto border-t border-[#eeeae4] pt-5">
            <a
              href="#settings"
              className="block rounded-xl px-3 py-2.5 text-sm text-[#716d65] hover:bg-[#f8f6f2]"
            >
              Settings
            </a>
            <Link
              href="/"
              className="mt-1 block rounded-xl px-3 py-2.5 text-sm text-[#716d65] hover:bg-[#f8f6f2]"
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
                Design intelligence
              </h1>
            </div>

            <span className="rounded-full border border-[#e9e2f1] bg-[#f7f3fb] px-3 py-1.5 text-xs font-medium text-[#8069a9]">
              AI workspace
            </span>
          </header>

          <div className="mx-auto max-w-[1250px] space-y-9 px-5 py-9 md:px-10">
            <section id="overview">
              <div className="max-w-3xl">
                <p className="text-xs font-semibold uppercase tracking-[0.17em] text-[#947db9]">
                  DESIGN SYSTEM INTELLIGENCE
                </p>
                <h2 className="mt-3 text-3xl font-semibold tracking-tight text-[#292720] md:text-[38px]">
                  Build products that feel{" "}
                  <span className="text-[#947db9]">consistent.</span>
                </h2>
                <p className="mt-3 max-w-2xl text-sm leading-7 text-[#77736c] md:text-base">
                  Upload your design system, describe what you want to build,
                  and turn your design language into functional product
                  prototypes. Identify inconsistencies and understand where
                  design debt is building up.
                </p>
              </div>

              <div className="mt-8 grid gap-4 sm:grid-cols-3">
                <div className="rounded-2xl border border-[#eee9e2] bg-white p-5">
                  <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-xl bg-[#f2edf8] text-lg text-[#8069a9]">
                    ◈
                  </div>
                  <h3 className="font-semibold">Design systems</h3>
                  <p className="mt-1 text-sm leading-6 text-[#858077]">
                    Extract tokens, components and guidelines from your
                    existing design sources.
                  </p>
                </div>

                <div className="rounded-2xl border border-[#eee9e2] bg-white p-5">
                  <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-xl bg-[#f2edf8] text-lg text-[#8069a9]">
                    ✳
                  </div>
                  <h3 className="font-semibold">AI prototyping</h3>
                  <p className="mt-1 text-sm leading-6 text-[#858077]">
                    Generate product experiences that follow your approved
                    design language.
                  </p>
                </div>

                <div className="rounded-2xl border border-[#eee9e2] bg-white p-5">
                  <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-xl bg-[#f2edf8] text-lg text-[#8069a9]">
                    ⌕
                  </div>
                  <h3 className="font-semibold">Design audit</h3>
                  <p className="mt-1 text-sm leading-6 text-[#858077]">
                    Find inconsistencies, review potential issues and
                    prioritise design debt.
                  </p>
                </div>
              </div>
            </section>

            <section id="design-system" className="scroll-mt-8">
              <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.15em] text-[#947db9]">
                    STEP 01
                  </p>
                  <h2 className="mt-2 text-xl font-semibold tracking-tight">
                    Add your design system
                  </h2>
                  <p className="mt-1 text-sm text-[#858077]">
                    Bring together your existing design documentation, assets
                    and source files.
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
                    Drop your files here
                  </h3>
                  <p className="mt-1 text-sm text-[#858077]">
                    or click to browse your files
                  </p>
                  <p className="mx-auto mt-4 max-w-2xl text-xs leading-6 text-[#aaa49b]">
                    JSON, CSS, SCSS, PDF, DOCX, Markdown, TXT, images, JS,
                    JSX, TSX, HTML, SVG and ZIP archives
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
                        onClick={() => {
                          setFiles([]);
                          setAnalysisResult(null);
                          setNotice("");
                        }}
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

                <div className="my-6 flex items-center gap-4">
                  <div className="h-px flex-1 bg-[#eee9e2]" />
                  <span className="text-xs text-[#aaa49b]">OPTIONAL</span>
                  <div className="h-px flex-1 bg-[#eee9e2]" />
                </div>

                <label
                  htmlFor="figma-url"
                  className="mb-2 block text-sm font-medium"
                >
                  Figma file URL
                </label>
                <input
                  id="figma-url"
                  type="url"
                  value={figmaUrl}
                  onChange={(event) => {
                    setFigmaUrl(event.target.value);
                    setAnalysisResult(null);
                  }}
                  placeholder="https://www.figma.com/design/..."
                  className="w-full rounded-xl border border-[#e7e1d8] bg-[#fcfbf9] px-4 py-3 text-sm outline-none transition placeholder:text-[#b0aaa1] focus:border-[#a58ac8] focus:ring-2 focus:ring-[#a58ac8]/10"
                />
                <p className="mt-2 text-xs text-[#aaa49b]">
                  Figma import is not connected yet. You can include the URL
                  for reference, but its contents will not be extracted.
                </p>

                {notice && (
                  <div className="mt-5 rounded-xl border border-[#e8e0f0] bg-[#f8f4fb] px-4 py-3 text-sm text-[#705b91]">
                    {notice}
                  </div>
                )}

                <div className="mt-6 flex flex-wrap items-center justify-between gap-4">
                  <p className="text-xs text-[#aaa49b]">
                    Your uploaded files are analysed by Klarity.
                  </p>
                  <button
                    type="button"
                    onClick={handleAnalyze}
                    disabled={files.length === 0 || isAnalyzing}
                    className="inline-flex items-center justify-center rounded-full bg-[#292720] px-6 py-3 text-sm font-medium text-white transition hover:bg-[#514b40] disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    {isAnalyzing
                      ? "Analysing files..."
                      : "Analyse files →"}
                  </button>
                </div>
              </div>
            </section>

            {analysisResult && (
              <section id="analysis" className="scroll-mt-8 space-y-6">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.15em] text-[#947db9]">
                    ANALYSIS RESULTS
                  </p>
                  <h2 className="mt-2 text-xl font-semibold tracking-tight">
                    Your extracted design system
                  </h2>
                  <p className="mt-1 text-sm text-[#858077]">
                    Review the extracted information and resolve any conflicts
                    before approving this design system.
                  </p>
                </div>

                <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                  <SummaryCard
                    label="Files processed"
                    value={analysisResult.summary.filesProcessed}
                    description={`${analysisResult.summary.failedFiles} failed`}
                  />
                  <SummaryCard
                    label="Evidence extracted"
                    value={analysisResult.summary.evidenceCount}
                    description={`${analysisResult.summary.extractedCharacters.toLocaleString()} characters extracted`}
                  />
                  <SummaryCard
                    label="Unique tokens"
                    value={analysisResult.summary.normalization.uniqueTokens}
                    description={`${analysisResult.summary.normalization.pendingReview} pending review`}
                  />
                  <SummaryCard
                    label="Conflicts found"
                    value={analysisResult.summary.normalization.conflicts}
                    description="Different values for matching tokens"
                  />
                </div>

                <div className="rounded-2xl border border-[#eae5dd] bg-white p-5 md:p-6">
                  <h3 className="font-semibold">Source file results</h3>
                  <p className="mt-1 text-sm text-[#858077]">
                    Each uploaded file is processed independently.
                  </p>

                  <div className="mt-5 space-y-3">
                    {analysisResult.files.map((file, index) => (
                      <div
                        key={`${file.fileName}-${index}`}
                        className="flex flex-wrap items-center gap-3 rounded-xl border border-[#eee9e2] px-4 py-3"
                      >
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#f3eff8] text-xs font-semibold text-[#8069a9]">
                          {file.fileType.slice(0, 4).toUpperCase()}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium">
                            {file.fileName}
                          </p>
                          {file.message && (
                            <p className="mt-1 text-xs text-[#99938a]">
                              {file.message}
                            </p>
                          )}
                          <p className="mt-1 text-xs text-[#99938a]">
                            {file.evidence.length} evidence items extracted
                          </p>
                        </div>
                        <StatusPill status={file.status} />
                      </div>
                    ))}
                  </div>
                </div>

                {analysisResult.figma && (
                  <div className="rounded-2xl border border-[#e8e0f0] bg-[#f8f4fb] p-5">
                    <h3 className="font-semibold">Figma source</h3>
                    <p className="mt-1 break-all text-sm text-[#705b91]">
                      {analysisResult.figma.url}
                    </p>
                    <p className="mt-2 text-xs text-[#8a78a1]">
                      Status: {analysisResult.figma.status}. Figma content
                      extraction is not yet available.
                    </p>
                  </div>
                )}

                {normalized && normalized.conflicts.length > 0 && (
                  <div className="rounded-2xl border border-red-200 bg-white p-5 md:p-6">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="font-semibold text-[#292720]">
                          Conflicts to resolve
                        </h3>
                        <p className="mt-1 text-sm text-[#858077]">
                          These tokens have different values across your
                          uploaded sources.
                        </p>
                      </div>
                      <StatusPill status="conflict" />
                    </div>

                    <div className="mt-5 space-y-4">
                      {normalized.conflicts.map((conflict) => (
                        <div
                          key={conflict.id}
                          className="rounded-xl border border-red-100 bg-red-50/40 p-4"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div>
                              <p className="font-medium">
                                {conflict.tokenName}
                              </p>
                              <p className="mt-1 text-xs text-[#858077]">
                                {CATEGORY_LABELS[conflict.category] ||
                                  conflict.category}
                              </p>
                            </div>
                            <span className="text-xs font-medium text-red-600">
                              Conflict
                            </span>
                          </div>

                          <div className="mt-4 grid gap-3 sm:grid-cols-2">
                            {conflict.values.map((item, index) => (
                              <div
                                key={`${item.value}-${index}`}
                                className="rounded-lg border border-[#eee9e2] bg-white p-3"
                              >
                                <div className="flex items-center gap-2">
                                  {conflict.category === "color" && (
                                    <span
                                      className="h-5 w-5 rounded-md border border-black/10"
                                      style={{ backgroundColor: item.value }}
                                    />
                                  )}
                                  <span className="break-all text-sm font-semibold">
                                    {item.value}
                                  </span>
                                </div>
                                <div className="mt-2 space-y-1">
                                  {item.sources.map((source) => (
                                    <p
                                      key={source}
                                      className="break-all text-xs text-[#99938a]"
                                    >
                                      {source}
                                    </p>
                                  ))}
                                </div>
                                <button
                                  type="button"
                                  onClick={() =>
                                    chooseConflictValue(conflict.id, conflict.tokenName, item.value)
                                  }
                                  className={`mt-3 rounded-full px-3 py-2 text-xs font-medium transition ${
                                    conflictSelections[conflict.id] === item.value
                                      ? "bg-green-100 text-green-800"
                                      : "border border-[#e7e1d8] text-[#716d65] hover:bg-[#f7f5f1]"
                                  }`}
                                >
                                  {conflictSelections[conflict.id] === item.value
                                    ? "Selected value"
                                    : "Use this value"}
                                </button>
                              </div>
                            ))}
                          </div>

                          <p className="mt-3 text-xs leading-5 text-[#858077]">
                            {conflict.reason}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {normalized && normalized.tokens.length > 0 && (
                  <div className="rounded-2xl border border-[#eae5dd] bg-white p-5 md:p-6">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#947db9]">
                          STEP 02
                        </p>
                        <h3 className="mt-2 font-semibold">Review your design tokens</h3>
                        <p className="mt-1 max-w-2xl text-sm leading-6 text-[#858077]">
                          Check extracted values, make corrections, and approve or reject
                          each token before treating it as part of your design system.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={approveAllPending}
                        disabled={pendingCount === 0}
                        className="rounded-full bg-[#292720] px-4 py-2.5 text-xs font-medium text-white transition hover:bg-[#514b40] disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        Approve all pending
                      </button>
                    </div>

                    <div className="mt-5 grid gap-3 sm:grid-cols-3">
                      <div className="rounded-xl bg-[#f7f5f1] p-4">
                        <p className="text-xs text-[#858077]">Pending</p>
                        <p className="mt-1 text-2xl font-semibold">{pendingCount}</p>
                      </div>
                      <div className="rounded-xl bg-green-50 p-4">
                        <p className="text-xs text-green-700">Approved</p>
                        <p className="mt-1 text-2xl font-semibold text-green-800">{approvedCount}</p>
                      </div>
                      <div className="rounded-xl bg-gray-50 p-4">
                        <p className="text-xs text-gray-600">Rejected</p>
                        <p className="mt-1 text-2xl font-semibold text-gray-700">{rejectedCount}</p>
                      </div>
                    </div>

                    <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
                      <p className="text-xs text-[#99938a]">
                        {normalized.tokens.length} unique tokens · grouped by category
                      </p>
                      <button
                        type="button"
                        onClick={() => setShowPendingOnly((current) => !current)}
                        className="rounded-full border border-[#e7e1d8] px-3 py-2 text-xs font-medium text-[#716d65] transition hover:bg-[#faf9f6]"
                      >
                        {showPendingOnly ? "Show all tokens" : "Show pending only"}
                      </button>
                    </div>

                    <div className="mt-5 space-y-7">
                      {Object.entries(groupedTokens || {}).map(([category, tokens]) => {
                        const visibleTokens = tokens.filter((token) => {
                          if (!showPendingOnly) return true;
                          return !tokenDecisions[token.id];
                        });

                        if (visibleTokens.length === 0) return null;

                        return (
                          <div key={category}>
                            <h4 className="mb-3 text-xs font-semibold uppercase tracking-[0.12em] text-[#947db9]">
                              {CATEGORY_LABELS[category] || category}
                            </h4>

                            <div className="space-y-3">
                              {visibleTokens.map((token) => {
                                const currentValue = tokenEdits[token.id] ?? token.value;
                                const decision = tokenDecisions[token.id] || "pending";

                                return (
                                  <div
                                    key={token.id}
                                    className="rounded-xl border border-[#eee9e2] p-4"
                                  >
                                    <div className="flex flex-wrap items-start justify-between gap-3">
                                      <div className="flex min-w-0 flex-1 items-start gap-3">
                                        {token.category === "color" && (
                                          <span
                                            className="mt-1 h-8 w-8 shrink-0 rounded-lg border border-black/10"
                                            style={{ backgroundColor: currentValue }}
                                          />
                                        )}
                                        <div className="min-w-0 flex-1">
                                          <p className="break-all text-sm font-semibold">
                                            {token.name}
                                          </p>
                                          <p className="mt-1 break-all text-xs leading-5 text-[#99938a]">
                                            Source: {token.sources.join(" · ")}
                                          </p>
                                        </div>
                                      </div>
                                      <StatusPill status={decision} />
                                    </div>

                                    <label className="mt-4 block text-xs font-medium text-[#716d65]">
                                      Token value
                                    </label>
                                    <input
                                      value={currentValue}
                                      onChange={(event) =>
                                        updateTokenValue(token.id, event.target.value)
                                      }
                                      className="mt-1 w-full rounded-lg border border-[#e7e1d8] bg-[#fcfbf9] px-3 py-2.5 font-mono text-sm outline-none transition focus:border-[#a58ac8] focus:ring-2 focus:ring-[#a58ac8]/10"
                                    />

                                    <div className="mt-3 flex flex-wrap items-center justify-end gap-2">
                                      <button
                                        type="button"
                                        onClick={() => setTokenDecision(token.id, "rejected")}
                                        className={`rounded-full border px-3 py-2 text-xs font-medium transition ${
                                          decision === "rejected"
                                            ? "border-gray-300 bg-gray-100 text-gray-700"
                                            : "border-[#e7e1d8] text-[#716d65] hover:bg-[#f7f5f1]"
                                        }`}
                                      >
                                        Reject
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setTokenDecision(token.id, "approved")}
                                        className="rounded-full bg-[#292720] px-4 py-2 text-xs font-medium text-white transition hover:bg-[#514b40]"
                                      >
                                        Approve token
                                      </button>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {showPendingOnly && pendingCount === 0 && (
                      <p className="mt-5 rounded-xl bg-green-50 px-4 py-3 text-sm text-green-800">
                        There are no pending tokens. All extracted tokens have been reviewed.
                      </p>
                    )}
                  </div>
                )}

                {normalized && normalized.observations.length > 0 && (
                  <div className="rounded-2xl border border-[#eae5dd] bg-white p-5 md:p-6">
                    <h3 className="font-semibold">Additional design evidence</h3>
                    <p className="mt-1 text-sm text-[#858077]">
                      Components, guidelines and other extracted observations
                      that are retained separately from normalized tokens.
                    </p>

                    <div className="mt-4 space-y-2">
                      {normalized.observations.map((item) => (
                        <div
                          key={item.id}
                          className="rounded-xl border border-[#eee9e2] px-4 py-3"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <p className="text-sm font-medium">
                              {item.name}
                            </p>
                            <span className="rounded-full bg-[#f4f0f8] px-2.5 py-1 text-[11px] text-[#8069a9]">
                              {CATEGORY_LABELS[item.category] ||
                                item.category}
                            </span>
                          </div>
                          <p className="mt-2 break-words text-sm leading-6 text-[#716d65]">
                            {item.value}
                          </p>
                          <p className="mt-2 text-xs text-[#aaa49b]">
                            {item.sourceFile} · {item.confidence} confidence
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="rounded-2xl border border-[#e8e0f0] bg-[#f8f4fb] p-5 md:p-6">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h3 className="font-semibold">Design system review</h3>
                      <p className="mt-2 max-w-2xl text-sm leading-6 text-[#796b89]">
                        {reviewComplete
                          ? "Your review is complete in this session. Workspace saving and project creation will be connected in the next milestone."
                          : "Review each token and resolve source conflicts. These decisions currently remain in this page session and are not yet saved to a workspace."}
                      </p>
                      <p className="mt-2 text-xs text-[#8a78a1]">
                        {pendingCount} pending · {unresolvedConflictCount} unresolved conflicts
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setReviewComplete(true)}
                      disabled={pendingCount > 0 || unresolvedConflictCount > 0}
                      className="rounded-full bg-[#292720] px-5 py-3 text-xs font-medium text-white transition hover:bg-[#514b40] disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      {reviewComplete ? "Review completed" : "Finish review"}
                    </button>
                  </div>
                </div>
              </section>
            )}

            <section id="projects" className="scroll-mt-8">
              <div className="mb-4">
                <p className="text-xs font-semibold uppercase tracking-[0.15em] text-[#947db9]">
                  YOUR WORKSPACE
                </p>
                <h2 className="mt-2 text-xl font-semibold tracking-tight">
                  Projects
                </h2>
              </div>

              <div className="rounded-2xl border border-dashed border-[#ded8ce] bg-white px-6 py-10 text-center">
                <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-[#f2edf8] text-xl text-[#8069a9]">
                  +
                </div>
                <h3 className="mt-4 font-semibold">Your projects will appear here</h3>
                <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-[#858077]">
                  Once your design system is reviewed and approved, you can
                  create a product brief and generate your first prototype.
                </p>
              </div>
            </section>

            <footer className="border-t border-[#eae6df] pt-6 text-center text-xs text-[#aaa49b]">
              Klarity · Design intelligence by Workloom
            </footer>
          </div>
        </section>
      </div>
    </main>
  );
}