
"use client";

import { useState } from "react";

type CustomPersona = {
  name: string;
  profile: string;
};

type JourneyStep = {
  stepNumber: number;
  action: string;
  thinking: string;
  observation: string;
  status: "Smooth" | "Confusing" | "Blocked";
};

type Persona = {
  id: string;
  source: "custom" | "ai";
  name: string;
  profile: string;
  behaviour: string;
  taskOutcome: string;
  completionStatus:
    | "Completed"
    | "Partially completed"
    | "Not completed";
  journey: JourneyStep[];
};

type UsabilityIssue = {
  title: string;
  description: string;
  severity: "Critical" | "High" | "Medium" | "Low";
  affectedPersona: string;
  recommendation: string;
};

type Simulation = {
  productName: string;
  testObjective: string;
  overallSummary: string;
  personas: Persona[];
  issues: UsabilityIssue[];
  recommendations: string[];
  limitations: string;
};

type Report = {
  title: string;
  executiveSummary: string;
  keyFindings: {
    finding: string;
    severity: string;
    affectedPersonas: string[];
    recommendation: string;
  }[];
  priorityActions: string[];
  researchDisclaimer: string;
};

const inputClass =
  "w-full rounded-xl border border-[#dedbd5] bg-white px-4 py-3 text-sm text-[#24231f] outline-none transition focus:border-[#24231f]";

const labelClass =
  "mb-2 block text-sm font-semibold tracking-[-0.01em] text-[#292720]";

const buttonClass =
  "rounded-xl bg-[#24231f] px-5 py-3 text-sm font-medium text-white transition hover:bg-[#45433d] disabled:cursor-not-allowed disabled:opacity-50";

export default function SimUserPage() {
  const [productName, setProductName] = useState("");
  const [productUrl, setProductUrl] = useState("");
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [productDescription, setProductDescription] = useState("");
  const [targetAudience, setTargetAudience] = useState("");
  const [task, setTask] = useState("");

  const [personaMode, setPersonaMode] = useState("3");
  const [customCount, setCustomCount] = useState("3");
  const [customPersonas, setCustomPersonas] = useState<CustomPersona[]>([]);

  const [simulation, setSimulation] = useState<Simulation | null>(null);
  const [report, setReport] = useState<Report | null>(null);

  const [activePersona, setActivePersona] = useState(0);
  const [activeTab, setActiveTab] = useState("overview");

  const [loading, setLoading] = useState(false);
  const [reportLoading, setReportLoading] = useState(false);
  const [error, setError] = useState("");

  const personaCount =
    personaMode === "custom" ? Number(customCount) : Number(personaMode);

  const validPersonaCount =
    Number.isInteger(personaCount) &&
    personaCount >= 1 &&
    personaCount <= 10;

  const remainingPersonas = personaCount - customPersonas.length;

  function addCustomPersona() {
    if (customPersonas.length >= personaCount || customPersonas.length >= 10) {
      return;
    }

    setCustomPersonas((previous) => [
      ...previous,
      { name: "", profile: "" },
    ]);
  }

  function updateCustomPersona(
    index: number,
    field: keyof CustomPersona,
    value: string
  ) {
    setCustomPersonas((previous) =>
      previous.map((persona, i) =>
        i === index ? { ...persona, [field]: value } : persona
      )
    );
  }

  function removeCustomPersona(index: number) {
    setCustomPersonas((previous) =>
      previous.filter((_, i) => i !== index)
    );
  }

  // GENERATE SIMULATION WITH OPTIONAL PLAYWRIGHT WEBSITE INSPECTION
  
  async function runSimulation() {
    setError("");
    setReport(null);

    if (
      !productName.trim() ||
      !productDescription.trim() ||
      !targetAudience.trim() ||
      !task.trim()
    ) {
      setError("Please complete all product and test details.");
      return;
    }

    if (!validPersonaCount) {
      setError("Choose a persona count between 1 and 10.");
      return;
    }

    if (customPersonas.length > personaCount) {
      setError(
        "Your custom persona count cannot exceed the total persona count."
      );
      return;
    }

    if (
      customPersonas.some(
        (persona) => !persona.name.trim() || !persona.profile.trim()
      )
    ) {
      setError(
        "Please complete the name and profile of every custom persona."
      );
      return;
    }

    setLoading(true);

    try {
      // STEP 1: Upload and extract selected files.
      let uploadedContent = "";

      if (selectedFiles.length > 0) {
        const formData = new FormData();

        selectedFiles.forEach((file) => {
          formData.append("files", file);
        });

        const uploadResponse = await fetch(
          "/api/simuser/upload",
          {
            method: "POST",
            body: formData,
          }
        );

        const uploadData = await uploadResponse.json();

        if (!uploadResponse.ok) {
          throw new Error(
            uploadData.error || "Unable to process uploaded files."
          );
        }

        uploadedContent = uploadData.extractedText || "";

      }

      // STEP 2: Inspect the website using Playwright.
      let websiteEvidence = null;

      if (productUrl.trim()) {
        const browseResponse = await fetch(
          "/api/simuser/browse",
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              url: productUrl.trim(),
            }),
          }
        );

        const browseData = await browseResponse.json();

        if (!browseResponse.ok) {
          throw new Error(
            browseData.error || "Unable to inspect the website."
          );
        }

        websiteEvidence = browseData;
      }

      // STEP 3: Generate simulation using all available evidence.
      const response = await fetch("/api/simuser", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          action: "generate",
          productName,
          productDescription,
          targetAudience,
          task,
          personaCount,
          customPersonas,
          websiteEvidence,
          uploadedContent,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.error || "Unable to generate simulation."
        );
      }

      // STEP 4: Display simulation results.
      setSimulation(data.simulation);
      setActivePersona(0);
      setActiveTab("overview");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong."
      );
    } finally {
      setLoading(false);
    }
  }


  // GENERATE SHAREABLE REPORT
  async function generateReport() {
    if (!simulation) return;

    setError("");
    setReportLoading(true);

    try {
      const response = await fetch("/api/simuser", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "report",
          simulation,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Unable to generate report.");
      }

      setReport(data.report);
      setActiveTab("report");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Something went wrong."
      );
    } finally {
      setReportLoading(false);
    }
  }

  function resetSimulation() {
    // Clear simulation results.
    setSimulation(null);
    setReport(null);

    // Clear all product inputs.
    setProductName("");
    setProductUrl("");
    setSelectedFiles([]);
    setProductDescription("");
    setTargetAudience("");
    setTask("");

    // Reset persona configuration.
    setPersonaMode("3");
    setCustomCount("3");
    setCustomPersonas([]);

    // Reset UI state.
    setError("");
    setActiveTab("overview");
    setActivePersona(0);
    setLoading(false);
    setReportLoading(false);

    // Clear the native file input.
    const fileInput = document.querySelector('input[type="file"]');
    if (fileInput instanceof HTMLInputElement) {
      fileInput.value = "";
    }
  }

  function downloadReport() {
    if (!report || !simulation) return;

    const content = [
      report.title,
      "",
      "EXECUTIVE SUMMARY",
      report.executiveSummary,
      "",
      "KEY FINDINGS",
      ...report.keyFindings.flatMap((finding, index) => [
        `${index + 1}. ${finding.finding}`,
        `Severity: ${finding.severity}`,
        `Affected personas: ${finding.affectedPersonas.join(", ")}`,
        `Recommendation: ${finding.recommendation}`,
        "",
      ]),
      "PRIORITY ACTIONS",
      ...report.priorityActions.map(
        (action, index) => `${index + 1}. ${action}`
      ),
      "",
      "RESEARCH DISCLAIMER",
      report.researchDisclaimer,
      "",
      "SIMULATION LIMITATIONS",
      simulation.limitations,
    ].join("\n");

    const blob = new Blob([content], {
      type: "text/plain;charset=utf-8",
    });

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;
    link.download = "simuser-usability-report.txt";
    link.click();

    URL.revokeObjectURL(url);
  }

  const selectedPersona = simulation?.personas[activePersona];

  const severityStyle: Record<string, string> = {
    Critical: "bg-red-100 text-red-700",
    High: "bg-orange-100 text-orange-700",
    Medium: "bg-amber-100 text-amber-700",
    Low: "bg-emerald-100 text-emerald-700",
  };

  const statusStyle: Record<string, string> = {
    Smooth: "bg-emerald-100 text-emerald-700",
    Confusing: "bg-amber-100 text-amber-700",
    Blocked: "bg-red-100 text-red-700",
  };

  return (
    <main className="min-h-screen bg-[#f7f6f3] font-sans text-[#24231f] antialiased">
      <header className="border-b border-[#e6e3dc] bg-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-5">
          <a href="/" className="text-lg font-semibold tracking-tight">
            workloom<span className="text-[#8b8982]">.</span>
          </a>

          <span className="rounded-full border border-[#e6e3dc] px-3 py-1 text-xs text-[#77736d]">
            SimUser · MVP
          </span>
        </div>
      </header>

      <div className="mx-auto max-w-7xl px-6 py-12">
        <div className="mb-10 max-w-3xl">
          <p className="mb-3 text-xs font-semibold uppercase tracking-[0.18em] text-[#77736d]">
            AI-powered usability simulation
          </p>

          <h1 className="text-4xl font-semibold tracking-tight sm:text-5xl">
            Test Your Product With AI Users
          </h1>

          <p className="mt-4 text-base leading-7 text-[#77736d]">
            Discover potential usability friction before launch. Simulate
            different user journeys, understand their decisions, and identify
            opportunities to improve your product.
          </p>
        </div>

        {error && (
          <div
            role="alert"
            className="mb-6 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
          >
            {error}
          </div>
        )}

        {!simulation ? (
          <div className="space-y-7">
            <section className="rounded-2xl border border-[#e6e3dc] bg-white p-7 shadow-sm">
              <div className="mb-7">
                <h2 className="text-xl font-semibold">
                  Configure your usability test
                </h2>
                <p className="mt-1 text-sm text-[#77736d]">
                  Tell us about your product and what you want to test.
                </p>
              </div>

              <div className="space-y-7">
                <div className="rounded-2xl border border-[#e6e3dc] bg-[#f8f7f4] p-5 sm:p-6">
                  <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#77736d]">
                        Product source
                      </p>
                      <p className="mt-1 text-sm text-[#77736d]">
                        Start with a link, supporting files, or the product details below.
                      </p>
                    </div>
                    <span className="rounded-full border border-[#dedbd5] bg-white px-3 py-1 text-xs text-[#77736d]">
                      Multiple inputs supported
                    </span>
                  </div>

                  <div>
                    <label className={labelClass}>Website / prototype URL</label>
                    <input
                      type="url"
                      className={inputClass}
                      placeholder="https://your-product.com"
                      value={productUrl}
                      onChange={(e) => setProductUrl(e.target.value)}
                    />
                    <p className="mt-2 text-xs leading-5 text-[#8a867e]">
                      Add a public website or prototype link as context for your test.
                    </p>
                  </div>

                  <div className="mt-5">
                    <label className={labelClass}>Upload product files</label>
                    <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-[#cfcac1] bg-white px-5 py-7 text-center transition hover:border-[#8b8982] hover:bg-[#fcfbf9]">
                      <span className="mb-2 flex h-10 w-10 items-center justify-center rounded-full bg-[#f1efeb] text-lg">
                        ↑
                      </span>
                      <span className="text-sm font-medium text-[#292720]">
                        Choose files to attach
                      </span>
                      <span className="mt-1 text-xs text-[#8a867e]">
                        PDF, DOCX, TXT, MD, CSV, JSON, XLSX, PPTX, ZIP, PNG, JPG and WEBP
                      </span>
                      <input
                        type="file"
                        multiple
                        accept=".pdf,.docx,.txt,.md,.csv,.json,.xlsx,.pptx,.zip,.png,.jpg,.jpeg,.webp"
                        className="sr-only"
                        onChange={(e) => {
                          const incoming = Array.from(e.target.files || []);
                          setSelectedFiles((previous) => {
                            const combined = [...previous, ...incoming];
                            return combined.filter(
                              (file, index) =>
                                combined.findIndex(
                                  (item) =>
                                    item.name === file.name &&
                                    item.size === file.size
                                ) === index
                            );
                          });
                          e.currentTarget.value = "";
                        }}
                      />
                    </label>

                    {selectedFiles.length > 0 && (
                      <div className="mt-3 space-y-2">
                        {selectedFiles.map((file, index) => (
                          <div
                            key={`${file.name}-${file.size}-${index}`}
                            className="flex items-center justify-between gap-3 rounded-lg border border-[#e6e3dc] bg-white px-3 py-2"
                          >
                            <div className="min-w-0">
                              <p className="truncate text-sm font-medium">
                                {file.name}
                              </p>
                              <p className="text-xs text-[#8a867e]">
                                {(file.size / 1024 / 1024).toFixed(2)} MB
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                setSelectedFiles((previous) =>
                                  previous.filter((_, i) => i !== index)
                                )
                              }
                              className="shrink-0 text-xs text-[#77736d] hover:text-red-600"
                            >
                              Remove
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                <div className="grid gap-5">
                  <div>
                    <label className={labelClass}>Product name</label>
                    <input
                      className={inputClass}
                      placeholder="e.g. Workloom"
                      value={productName}
                      onChange={(e) => setProductName(e.target.value)}
                    />
                  </div>

                  <div>
                    <label className="mb-2 block text-sm font-medium text-[#5f5b54]">
                      Product description
                    </label>
                    <textarea
                      className={`${inputClass} min-h-20 resize-y`}
                      placeholder="Describe your product, its key features, navigation, and what users can do."
                      value={productDescription}
                      onChange={(e) =>
                        setProductDescription(e.target.value)
                      }
                    />
                  </div>

                  <div>
                    <label className={labelClass}>Target audience</label>
                    <textarea
                      className={`${inputClass} min-h-24 resize-y`}
                      placeholder="e.g. Early-career professionals aged 22–30 who are new to project management tools."
                      value={targetAudience}
                      onChange={(e) => setTargetAudience(e.target.value)}
                    />
                  </div>

                  <div>
                    <label className={labelClass}>Task to test</label>
                    <textarea
                      className={`${inputClass} min-h-24 resize-y`}
                      placeholder="e.g. Sign up, create a project, invite a teammate, and complete your first task."
                      value={task}
                      onChange={(e) => setTask(e.target.value)}
                    />
                  </div>
                </div>

                <div className="border-t border-[#ece9e3] pt-6">
                  <h3 className="text-base font-semibold">
                    Configure AI users
                  </h3>

                  <p className="mt-1 text-sm text-[#77736d]">
                    Choose how many personas should participate in your
                    simulation.
                  </p>

                  <div className="mt-4">
                    <label className={labelClass}>Total personas</label>
                    <select
                      className={inputClass}
                      value={personaMode}
                      onChange={(e) => {
                        setPersonaMode(e.target.value);
                        setError("");
                      }}
                    >
                      <option value="3">3 personas</option>
                      <option value="5">5 personas</option>
                      <option value="8">8 personas</option>
                      <option value="10">10 personas</option>
                      <option value="custom">Custom count</option>
                    </select>
                  </div>

                  {personaMode === "custom" && (
                    <div className="mt-4">
                      <label className={labelClass}>
                        Enter total persona count
                      </label>
                      <input
                        type="number"
                        min="1"
                        max="10"
                        className={inputClass}
                        value={customCount}
                        onChange={(e) => {
                          setCustomCount(e.target.value);
                          setError("");
                        }}
                      />
                      <p className="mt-1 text-xs text-[#77736d]">
                        Choose between 1 and 10 personas.
                      </p>
                    </div>
                  )}

                  <div className="mt-5 rounded-xl bg-[#f7f6f3] p-4">
                    <div className="flex items-center justify-between text-sm">
                      <span className="text-[#77736d]">Total personas</span>
                      <strong>
                        {validPersonaCount ? personaCount : "—"}
                      </strong>
                    </div>
                    <div className="mt-2 flex items-center justify-between text-sm">
                      <span className="text-[#77736d]">Custom personas</span>
                      <strong>{customPersonas.length}</strong>
                    </div>
                    <div className="mt-2 flex items-center justify-between text-sm">
                      <span className="text-[#77736d]">
                        AI-generated personas
                      </span>
                      <strong>
                        {validPersonaCount
                          ? Math.max(0, remainingPersonas)
                          : "—"}
                      </strong>
                    </div>
                  </div>

                  <div className="mt-5 rounded-2xl border border-[#e6e3dc] bg-white p-5">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <h4 className="font-semibold">
                          Your simulation panel
                        </h4>
                        <p className="mt-1 text-xs leading-5 text-[#77736d]">
                          Every selected slot will appear in the results, with
                          AI-generated and custom users clearly labelled.
                        </p>
                      </div>
                      <span className="rounded-full bg-[#f1efeb] px-3 py-1 text-xs font-medium text-[#5f5b54]">
                        {validPersonaCount ? personaCount : 0} total users
                      </span>
                    </div>

                    <div className="mt-4 grid gap-2 sm:grid-cols-2">
                      {customPersonas.map((persona, index) => (
                        <div
                          key={`custom-preview-${index}`}
                          className="flex items-center gap-3 rounded-xl bg-[#f8f7f4] px-3 py-3"
                        >
                          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#e8e3ef] text-xs font-semibold text-[#665783]">
                            C{index + 1}
                          </span>
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium">
                              {persona.name || `Custom user ${index + 1}`}
                            </p>
                            <p className="text-xs text-[#8a867e]">
                              Custom persona
                            </p>
                          </div>
                        </div>
                      ))}

                      {Array.from({
                        length: validPersonaCount
                          ? Math.max(0, remainingPersonas)
                          : 0,
                      }).map((_, index) => (
                        <div
                          key={`ai-preview-${index}`}
                          className="flex items-center gap-3 rounded-xl bg-[#f8f7f4] px-3 py-3"
                        >
                          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#24231f] text-xs font-semibold text-white">
                            AI
                          </span>
                          <div className="min-w-0">
                            <p className="text-sm font-medium">
                              AI user {index + 1}
                            </p>
                            <p className="text-xs text-[#8a867e]">
                              Profile generated for your audience
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="mt-7">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <h4 className="font-semibold">Custom personas</h4>
                        <p className="mt-1 text-xs text-[#77736d]">
                          Add your own user profiles to the simulation.
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={addCustomPersona}
                        disabled={
                          !validPersonaCount ||
                          customPersonas.length >= personaCount ||
                          customPersonas.length >= 10
                        }
                        className="rounded-xl border border-[#dedbd5] px-4 py-2 text-sm font-medium transition hover:bg-[#f7f6f3] disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        + Add custom persona
                      </button>
                    </div>

                    {customPersonas.length === 0 && (
                      <div className="mt-4 rounded-xl border border-dashed border-[#dedbd5] p-5 text-center text-sm text-[#77736d]">
                        No custom personas added. SimUser will generate all
                        personas using your target audience.
                      </div>
                    )}

                    <div className="mt-4 space-y-4">
                      {customPersonas.map((persona, index) => (
                        <div
                          key={index}
                          className="rounded-xl border border-[#e6e3dc] p-5"
                        >
                          <div className="mb-4 flex items-center justify-between">
                            <span className="text-sm font-semibold">
                              Custom persona {index + 1}
                            </span>
                            <button
                              type="button"
                              onClick={() => removeCustomPersona(index)}
                              className="text-xs text-red-600 hover:underline"
                            >
                              Remove
                            </button>
                          </div>

                          <div>
                            <label className={labelClass}>
                              Persona name
                            </label>
                            <input
                              className={inputClass}
                              placeholder="e.g. First-time founder"
                              value={persona.name}
                              onChange={(e) =>
                                updateCustomPersona(
                                  index,
                                  "name",
                                  e.target.value
                                )
                              }
                            />
                          </div>

                          <div className="mt-4">
                            <label className={labelClass}>
                              User profile
                            </label>
                            <textarea
                              className={`${inputClass} min-h-24 resize-y`}
                              placeholder="Describe their experience level, goals, needs, behaviour, and expectations."
                              value={persona.profile}
                              onChange={(e) =>
                                updateCustomPersona(
                                  index,
                                  "profile",
                                  e.target.value
                                )
                              }
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={runSimulation}
                  disabled={loading || !validPersonaCount}
                  className={`${buttonClass} w-full`}
                >
                  {loading
                    ? productUrl.trim()
                      ? "Inspecting website & simulating users..."
                      : "Simulating user journeys..."
                    : "Run usability simulation →"}
                </button>

                <div className="rounded-2xl border border-[#e6e3dc] bg-[#eeece7] px-5 py-4">
                  <div className="flex items-start gap-3">
                    <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white text-sm text-[#77736d]">
                      i
                    </span>
                    <div>
                      <p className="text-sm font-semibold text-[#514d46]">
                        A note on simulated research
                      </p>
                      <p className="mt-1 text-sm leading-6 text-[#77736d]">
                        AI-generated journeys are informed hypotheses, not
                        observations from real participants. Validate important
                        findings with actual users before making product
                        decisions.
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </section>

            <section className="grid gap-4 rounded-2xl border border-[#e6e3dc] bg-white p-6 sm:grid-cols-2 lg:grid-cols-4">
              {[
                ["01", "User perspectives", "Explore how different user types might approach your product."],
                ["02", "Journey Replay", "Follow each simulated action, thought, and decision."],
                ["03", "Usability friction", "Identify potential confusion, blockers, and drop-off points."],
                ["04", "Actionable insights", "Get recommendations to improve the experience."],
              ].map(([number, title, description]) => (
                <div key={number} className="min-w-0">
                  <span className="text-xs font-semibold tracking-wider text-[#99958c]">
                    {number}
                  </span>
                  <h4 className="mt-2 text-sm font-semibold">{title}</h4>
                  <p className="mt-1 text-sm leading-6 text-[#77736d]">
                    {description}
                  </p>
                </div>
              ))}
            </section>
          </div>
        ) : (
          <div>
            <div className="mb-7 flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="text-xs uppercase tracking-wider text-[#77736d]">
                  Simulation results
                </p>
                <h2 className="mt-1 text-2xl font-semibold">
                  {simulation.productName}
                </h2>
                <p className="mt-1 text-sm text-[#77736d]">
                  {simulation.personas.length} simulated personas
                </p>
              </div>

              <button
                onClick={resetSimulation}
                className="rounded-xl border border-[#dedbd5] px-4 py-2 text-sm hover:bg-white"
              >
                ← New simulation
              </button>
            </div>

            <div className="mb-7 flex flex-wrap gap-2 border-b border-[#e6e3dc] pb-4">
              {[
                ["overview", "Overview"],
                ["journey", "Journey Replay"],
                ["issues", "Usability findings"],
                ["report", "Report"],
              ].map(([value, label]) => (
                <button
                  key={value}
                  onClick={() => setActiveTab(value)}
                  className={`rounded-xl px-4 py-2 text-sm font-medium transition ${
                    activeTab === value
                      ? "bg-[#24231f] text-white"
                      : "bg-white text-[#77736d] hover:bg-[#eeece7]"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {activeTab === "overview" && (
              <div className="space-y-6">
                <section className="rounded-2xl border border-[#e6e3dc] bg-white p-6">
                  <h3 className="font-semibold">Simulation summary</h3>
                  <p className="mt-3 text-sm leading-7 text-[#66635d]">
                    {simulation.overallSummary}
                  </p>
                  <p className="mt-4 text-xs text-[#8a867e]">
                    Test objective: {simulation.testObjective}
                  </p>
                </section>

                <section>
                  <div className="mb-4 flex items-center justify-between">
                    <h3 className="text-lg font-semibold">Simulated users</h3>
                    <span className="text-xs text-[#77736d]">
                      {simulation.personas.length} personas
                    </span>
                  </div>

                  <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                    {simulation.personas.map((persona, index) => (
                      <button
                        key={persona.id}
                        onClick={() => {
                          setActivePersona(index);
                          setActiveTab("journey");
                        }}
                        className="rounded-2xl border border-[#e6e3dc] bg-white p-5 text-left transition hover:border-[#24231f]"
                      >
                        <div className="mb-3 flex items-center justify-between">
                          <span className="text-xs text-[#8a867e]">
                            Persona {index + 1}
                          </span>
                          <span className="rounded-full bg-[#eeece7] px-2 py-1 text-xs">
                            {persona.source === "custom" ? "Custom" : "AI"}
                          </span>
                        </div>

                        <h4 className="font-semibold">{persona.name}</h4>
                        <p className="mt-2 line-clamp-3 text-sm leading-6 text-[#77736d]">
                          {persona.profile}
                        </p>

                        <div className="mt-4 border-t border-[#eeeae4] pt-3">
                          <p className="text-xs text-[#77736d]">
                            Task outcome
                          </p>
                          <p className="mt-1 text-sm font-medium">
                            {persona.completionStatus}
                          </p>
                        </div>

                        <p className="mt-4 text-xs font-semibold">
                          View Journey Replay →
                        </p>
                      </button>
                    ))}
                  </div>
                </section>

                <section className="rounded-2xl border border-[#e6e3dc] bg-white p-6">
                  <h3 className="font-semibold">Top recommendations</h3>
                  <div className="mt-4 space-y-3">
                    {simulation.recommendations.map((item, index) => (
                      <div key={index} className="flex gap-3 text-sm">
                        <span className="text-[#99958c]">
                          {String(index + 1).padStart(2, "0")}
                        </span>
                        <p className="leading-6">{item}</p>
                      </div>
                    ))}
                  </div>
                </section>
              </div>
            )}

            {activeTab === "journey" && (
              <div className="grid gap-6 lg:grid-cols-[280px_1fr]">
                <section className="rounded-2xl border border-[#e6e3dc] bg-white p-4">
                  <h3 className="mb-4 px-2 font-semibold">
                    Choose a persona
                  </h3>

                  <div className="space-y-2">
                    {simulation.personas.map((persona, index) => (
                      <button
                        key={persona.id}
                        onClick={() => setActivePersona(index)}
                        className={`w-full rounded-xl p-3 text-left transition ${
                          activePersona === index
                            ? "bg-[#24231f] text-white"
                            : "hover:bg-[#f7f6f3]"
                        }`}
                      >
                        <p className="text-sm font-medium">{persona.name}</p>
                        <p
                          className={`mt-1 text-xs ${
                            activePersona === index
                              ? "text-[#d0cdc5]"
                              : "text-[#8a867e]"
                          }`}
                        >
                          {persona.source === "custom"
                            ? "Custom persona"
                            : "AI-generated persona"}
                        </p>
                      </button>
                    ))}
                  </div>
                </section>

                {selectedPersona && (
                  <section className="rounded-2xl border border-[#e6e3dc] bg-white p-6">
                    <div className="mb-6 border-b border-[#eeeae4] pb-5">
                      <h3 className="text-xl font-semibold">
                        {selectedPersona.name}
                      </h3>
                      <p className="mt-2 text-sm leading-6 text-[#77736d]">
                        {selectedPersona.behaviour}
                      </p>
                      <div className="mt-3 flex flex-wrap gap-2">
                        <span className="rounded-full bg-[#eeece7] px-3 py-1 text-xs">
                          {selectedPersona.completionStatus}
                        </span>
                        <span className="rounded-full bg-[#eeece7] px-3 py-1 text-xs">
                          {selectedPersona.journey.length} steps
                        </span>
                      </div>
                    </div>

                    <h4 className="mb-5 font-semibold">Journey Replay</h4>

                    <div className="space-y-5">
                      {selectedPersona.journey.map((step) => (
                        <div
                          key={step.stepNumber}
                          className="relative border-l-2 border-[#e6e3dc] pb-2 pl-6 last:border-transparent"
                        >
                          <div className="absolute -left-[9px] top-0 h-4 w-4 rounded-full border-2 border-white bg-[#24231f]" />

                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <p className="text-sm font-semibold">
                              Step {step.stepNumber}
                            </p>
                            <span
                              className={`rounded-full px-2 py-1 text-xs ${statusStyle[step.status]}`}
                            >
                              {step.status}
                            </span>
                          </div>

                          <p className="mt-3 text-sm font-medium">
                            {step.action}
                          </p>

                          <div className="mt-3 rounded-xl bg-[#f7f6f3] p-4">
                            <p className="text-xs font-semibold uppercase tracking-wider text-[#8a867e]">
                              What the user might be thinking
                            </p>
                            <p className="mt-2 text-sm italic leading-6 text-[#55524c]">
                              "{step.thinking}"
                            </p>
                          </div>

                          <div className="mt-3">
                            <p className="text-xs font-semibold uppercase tracking-wider text-[#8a867e]">
                              Observation
                            </p>
                            <p className="mt-2 text-sm leading-6 text-[#66635d]">
                              {step.observation}
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>

                    <div className="mt-6 rounded-xl border border-[#e6e3dc] p-4">
                      <p className="text-xs font-semibold uppercase tracking-wider text-[#8a867e]">
                        Task outcome
                      </p>
                      <p className="mt-2 text-sm leading-6">
                        {selectedPersona.taskOutcome}
                      </p>
                    </div>
                  </section>
                )}
              </div>
            )}

            {activeTab === "issues" && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-lg font-semibold">
                      Potential usability issues
                    </h3>
                    <p className="mt-1 text-sm text-[#77736d]">
                      Issues identified across the simulated journeys.
                    </p>
                  </div>
                  <span className="rounded-full bg-white px-3 py-2 text-xs">
                    {simulation.issues.length} findings
                  </span>
                </div>

                {simulation.issues.length === 0 && (
                  <div className="rounded-2xl border border-[#e6e3dc] bg-white p-6 text-sm text-[#77736d]">
                    No potential usability issues were returned in this
                    simulation.
                  </div>
                )}

                {simulation.issues.map((issue, index) => (
                  <article
                    key={index}
                    className="rounded-2xl border border-[#e6e3dc] bg-white p-6"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <h4 className="font-semibold">{issue.title}</h4>
                      <span
                        className={`rounded-full px-3 py-1 text-xs font-medium ${severityStyle[issue.severity]}`}
                      >
                        {issue.severity}
                      </span>
                    </div>

                    <p className="mt-3 text-sm leading-6 text-[#66635d]">
                      {issue.description}
                    </p>

                    <div className="mt-4">
                      <p className="text-xs font-semibold uppercase tracking-wider text-[#8a867e]">
                        Affected persona
                      </p>
                      <p className="mt-1 text-sm">
                        {issue.affectedPersona}
                      </p>
                    </div>

                    <div className="mt-4 rounded-xl bg-[#f7f6f3] p-4">
                      <p className="text-xs font-semibold uppercase tracking-wider text-[#8a867e]">
                        Recommendation
                      </p>
                      <p className="mt-2 text-sm leading-6">
                        {issue.recommendation}
                      </p>
                    </div>
                  </article>
                ))}
              </div>
            )}

            {activeTab === "report" && (
              <section className="rounded-2xl border border-[#e6e3dc] bg-white p-7">
                {!report ? (
                  <div className="py-10 text-center">
                    <h3 className="text-xl font-semibold">
                      Generate your usability report
                    </h3>
                    <p className="mx-auto mt-3 max-w-md text-sm leading-6 text-[#77736d]">
                      Turn the simulation into a structured report with an
                      executive summary, key findings, and priority actions.
                    </p>

                    <button
                      onClick={generateReport}
                      disabled={reportLoading}
                      className={`${buttonClass} mt-6`}
                    >
                      {reportLoading
                        ? "Preparing report..."
                        : "Generate report →"}
                    </button>
                  </div>
                ) : (
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-4">
                      <h3 className="text-2xl font-semibold">
                        {report.title}
                      </h3>

                      <button
                        onClick={downloadReport}
                        className={buttonClass}
                      >
                        Download report ↓
                      </button>
                    </div>

                    <div className="mt-7">
                      <h4 className="font-semibold">Executive summary</h4>
                      <p className="mt-3 text-sm leading-7 text-[#66635d]">
                        {report.executiveSummary}
                      </p>
                    </div>

                    <div className="mt-8">
                      <h4 className="font-semibold">Key findings</h4>
                      <div className="mt-4 space-y-4">
                        {report.keyFindings.map((finding, index) => (
                          <div
                            key={index}
                            className="rounded-xl bg-[#f7f6f3] p-5"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <p className="text-sm font-semibold">
                                {finding.finding}
                              </p>
                              <span
                                className={`rounded-full px-2 py-1 text-xs ${
                                  severityStyle[finding.severity] ||
                                  "bg-[#eeece7]"
                                }`}
                              >
                                {finding.severity}
                              </span>
                            </div>

                            <p className="mt-2 text-xs text-[#77736d]">
                              Affected: {finding.affectedPersonas.join(", ")}
                            </p>

                            <p className="mt-3 text-sm leading-6">
                              {finding.recommendation}
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="mt-8">
                      <h4 className="font-semibold">Priority actions</h4>
                      <ol className="mt-4 space-y-3">
                        {report.priorityActions.map((action, index) => (
                          <li
                            key={index}
                            className="flex gap-3 text-sm leading-6"
                          >
                            <span className="text-[#8a867e]">
                              {index + 1}.
                            </span>
                            {action}
                          </li>
                        ))}
                      </ol>
                    </div>

                    <div className="mt-8 rounded-xl border border-[#e6e3dc] p-5">
                      <h4 className="text-sm font-semibold">
                        Research disclaimer
                      </h4>
                      <p className="mt-2 text-sm leading-6 text-[#77736d]">
                        {report.researchDisclaimer}
                      </p>
                    </div>
                  </div>
                )}
              </section>
            )}

            <div className="mt-8 rounded-2xl border border-[#e1ddd4] bg-[#eeece7] p-6">
              <p className="text-sm font-semibold tracking-[-0.01em]">
                A note on simulated research
              </p>
              <p className="mt-2 text-sm leading-6 text-[#77736d]">
                {simulation.limitations}
              </p>
              <p className="mt-2 text-xs text-[#77736d]">
                SimUser generates hypothetical AI-simulated journeys. Validate
                important findings with real users before making product
                decisions.
              </p>
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
