"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";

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
  completionStatus: "Completed" | "Partially completed" | "Not completed";
  journey: JourneyStep[];
};

type UsabilityIssue = {
  title: string;
  description: string;
  severity: "Critical" | "High" | "Medium" | "Low";
  affectedPersona: string;
  recommendation: string;
};

type RequirementAnalysis = {
  summary: string;
  keyRequirements: string[];
  ambiguities: string[];
  missingRequirements: string[];
  conflicts: string[];
  edgeCases: string[];
};

type RequirementCoverage = {
  requirement: string;
  coverage: "Covered" | "Partially covered" | "Not covered" | "Needs validation";
  scenarioLink: string;
  evidenceBasis: string;
  risk: string;
};

type Simulation = {
  productName: string;
  testObjective: string;
  overallSummary: string;
  personas: Persona[];
  issues: UsabilityIssue[];
  recommendations: string[];
  limitations: string;
  requirementAnalysis?: RequirementAnalysis;
  requirementCoverage?: RequirementCoverage[];
  evidenceBasis?: "Documents only" | "Documents and website" | "Website only" | "Product description only";
};

type ScenarioResult = {
  id: number;
  title: string;
  task: string;
  simulation: Simulation;
};

type TestRun = {
  id: string;
  productName: string;
  productDescription: string;
  targetAudience: string;
  productUrl: string;
  scenarios: ScenarioResult[];
  createdAt: string;
  personaCount: number;
};

const severityStyles: Record<string, string> = {
  Critical: "bg-red-50 text-red-700 border-red-200",
  High: "bg-orange-50 text-orange-700 border-orange-200",
  Medium: "bg-amber-50 text-amber-700 border-amber-200",
  Low: "bg-stone-100 text-stone-600 border-stone-200",
};

const statusStyles: Record<string, string> = {
  Completed: "bg-emerald-50 text-emerald-700",
  "Partially completed": "bg-amber-50 text-amber-700",
  "Not completed": "bg-red-50 text-red-700",
};

const journeyStyles: Record<string, string> = {
  Smooth: "bg-emerald-500",
  Confusing: "bg-amber-500",
  Blocked: "bg-red-500",
};

export default function SimUserLabPage() {
  const [testRun, setTestRun] = useState<TestRun | null>(null);
  const [activeScenario, setActiveScenario] = useState(0);
  const [activePersona, setActivePersona] = useState(0);
  const [activeView, setActiveView] = useState<
    "overview" | "requirements" | "journey" | "findings" | "recommendations"
  >("overview");
  const [ready, setReady] = useState(false);

  useEffect(() => {
    try {
      const stored = sessionStorage.getItem("simuser-active-run");

      if (stored) {
        const parsed = JSON.parse(stored) as TestRun;

        if (
          parsed &&
          typeof parsed.productName === "string" &&
          Array.isArray(parsed.scenarios) &&
          parsed.scenarios.length > 0
        ) {
          setTestRun(parsed);
        }
      }
    } catch {
      setTestRun(null);
    } finally {
      setReady(true);
    }
  }, []);

  const scenario = testRun?.scenarios[activeScenario] ?? null;
  const simulation = scenario?.simulation ?? null;

  const personas = simulation?.personas ?? [];
  const persona = personas[activePersona] ?? null;
  const issues = simulation?.issues ?? [];
  const recommendations = simulation?.recommendations ?? [];

  const allIssues = useMemo(
    () =>
      testRun?.scenarios.flatMap((item) =>
        (item.simulation?.issues ?? []).map((issue) => ({
          ...issue,
          scenarioTitle: item.title,
        }))
      ) ?? [],
    [testRun]
  );

  const totalPersonas =
    testRun?.scenarios.reduce(
      (total, item) => total + (item.simulation?.personas?.length ?? 0),
      0
    ) ?? 0;

  const completedPersonas =
    testRun?.scenarios.reduce(
      (total, item) =>
        total +
        (item.simulation?.personas ?? []).filter(
          (itemPersona) => itemPersona.completionStatus === "Completed"
        ).length,
      0
    ) ?? 0;

  const changeScenario = (index: number) => {
    setActiveScenario(index);
    setActivePersona(0);
    setActiveView("overview");
  };

  if (!ready) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#faf9f6]">
        <p className="text-sm text-[#77736d]">Opening your Test Lab…</p>
      </main>
    );
  }

  if (!testRun || !scenario || !simulation) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#faf9f6] px-6 text-[#292720]">
        <div className="max-w-md text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#f1eef6] text-2xl text-[#8069a9]">
            ◇
          </div>
          <h1 className="mt-6 text-2xl font-medium">Your Test Lab is empty.</h1>
          <p className="mt-3 text-sm leading-6 text-[#77736d]">
            Launch a new UAT to generate simulated user journeys, observations
            and usability findings.
          </p>
          <Link
            href="/simuser/new"
            className="mt-7 inline-flex rounded-lg bg-[#292720] px-6 py-3 text-sm font-medium text-white transition hover:bg-[#45433d]"
          >
            Create a new test →
          </Link>
          <div>
            <Link
              href="/simuser"
              className="mt-5 inline-block text-sm text-[#918b80] hover:text-[#8069a9]"
            >
              Back to SimUser
            </Link>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#faf9f6] text-[#292720]">
      <header className="sticky top-0 z-30 border-b border-[#e8e4dc] bg-white">
        <div className="flex h-[66px] items-center justify-between gap-4 px-5 sm:px-8">
          <div className="flex min-w-0 items-center gap-5">
            <Link
              href="/simuser"
              className="shrink-0 text-lg font-semibold tracking-tight"
            >
              workloom<span className="text-[#927bb9]">.</span>
            </Link>
            <span className="hidden h-6 w-px bg-[#e8e4dc] sm:block" />
            <div className="min-w-0">
              <p className="text-[10px] font-semibold tracking-[0.16em] text-[#927bb9]">
                SIMUSER / TEST LAB
              </p>
              <p className="truncate text-sm font-medium">{testRun.productName}</p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-3">
            <span className="hidden items-center gap-2 text-xs text-[#77736d] sm:flex">
              <span className="h-2 w-2 rounded-full bg-emerald-500" />
              Results ready
            </span>
            <Link
              href="/simuser/new"
              className="rounded-lg border border-[#e8e4dc] px-3 py-2 text-xs font-medium transition hover:border-[#927bb9] sm:px-4 sm:text-sm"
            >
              New test
            </Link>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-[1600px] px-4 py-6 sm:px-7 lg:px-9">
        <section className="mb-7 flex flex-col justify-between gap-5 border-b border-[#e8e4dc] pb-6 lg:flex-row lg:items-end">
          <div>
            <p className="text-[10px] font-semibold tracking-[0.2em] text-[#927bb9]">
              USER ACCEPTANCE TEST
            </p>
            <h1 className="mt-2 text-2xl font-medium tracking-tight sm:text-3xl">
              {testRun.productName}
            </h1>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-[#77736d]">
              {simulation.testObjective || scenario.task}
            </p>
          </div>

          <div className="grid grid-cols-3 gap-5 border-t border-[#e8e4dc] pt-4 sm:flex sm:gap-8 sm:border-0 sm:pt-0">
            <div>
              <p className="text-2xl font-medium tabular-nums">
                {testRun.scenarios.length}
              </p>
              <p className="mt-1 text-[11px] text-[#918b80]">Scenarios</p>
            </div>
            <div>
              <p className="text-2xl font-medium tabular-nums">
                {totalPersonas}
              </p>
              <p className="mt-1 text-[11px] text-[#918b80]">Simulated users</p>
            </div>
            <div>
              <p className="text-2xl font-medium tabular-nums">
                {allIssues.length}
              </p>
              <p className="mt-1 text-[11px] text-[#918b80]">Findings</p>
            </div>
          </div>
        </section>

        <div className="mb-6 flex flex-col justify-between gap-4 border-b border-[#e8e4dc] pb-4 sm:flex-row sm:items-center">
          <div className="flex min-w-0 items-center gap-3">
            <span className="text-xs font-medium text-[#918b80]">SCENARIO</span>
            <select
              value={activeScenario}
              onChange={(event) => changeScenario(Number(event.target.value))}
              className="max-w-[280px] border-0 bg-transparent py-1 text-sm font-semibold outline-none focus:ring-0"
            >
              {testRun.scenarios.map((item, index) => (
                <option key={item.id} value={index}>
                  {String(index + 1).padStart(2, "0")} · {item.title}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap gap-1">
            {(
              [
                ["overview", "Overview"],
                ["requirements", "Requirements"],
                ["journey", "User journey"],
                ["findings", "Findings"],
                ["recommendations", "Actions"],
              ] as const
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                onClick={() => setActiveView(value)}
                className={`rounded-md px-3 py-2 text-xs font-medium transition ${
                  activeView === value
                    ? "bg-[#292720] text-white"
                    : "text-[#77736d] hover:bg-white hover:text-[#292720]"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid min-w-0 gap-5 xl:grid-cols-[245px_minmax(0,1fr)_310px]">
          <aside className="min-w-0 border border-[#e8e4dc] bg-white">
            <div className="border-b border-[#eeeae3] px-5 py-4">
              <p className="text-[10px] font-semibold tracking-[0.16em] text-[#918b80]">
                TEST PARTICIPANTS
              </p>
              <p className="mt-1 text-sm font-medium">
                {personas.length} simulated users
              </p>
            </div>

            <div className="max-h-[650px] overflow-y-auto p-2">
              {personas.map((item, index) => (
                <button
                  key={item.id || index}
                  type="button"
                  onClick={() => {
                    setActivePersona(index);
                    setActiveView("journey");
                  }}
                  className={`w-full rounded-lg px-3 py-3 text-left transition ${
                    activePersona === index
                      ? "bg-[#f3f0f7]"
                      : "hover:bg-[#faf9f6]"
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <span
                      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${
                        activePersona === index
                          ? "bg-[#927bb9] text-white"
                          : "bg-[#f0eee9] text-[#77736d]"
                      }`}
                    >
                      {item.name?.charAt(0)?.toUpperCase() || "U"}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">
                        {item.name || `User ${index + 1}`}
                      </span>
                      <span className="mt-1 block text-[11px] text-[#918b80]">
                        {item.source === "custom" ? "Custom persona" : "AI persona"}
                      </span>
                      <span
                        className={`mt-2 inline-block rounded-full px-2 py-1 text-[10px] font-medium ${
                          statusStyles[item.completionStatus] ||
                          "bg-stone-100 text-stone-600"
                        }`}
                      >
                        {item.completionStatus}
                      </span>
                    </span>
                  </div>
                </button>
              ))}
            </div>

            <div className="border-t border-[#eeeae3] px-4 py-4">
              <p className="text-[11px] leading-5 text-[#918b80]">
                {completedPersonas} of {totalPersonas} simulated journeys
                marked completed across this test.
              </p>
            </div>
          </aside>

          <section className="min-w-0">
            {activeView === "overview" && (
              <div className="space-y-5">
                <section className="border border-[#e8e4dc] bg-white p-5 sm:p-7">
                  <p className="text-[10px] font-semibold tracking-[0.16em] text-[#927bb9]">
                    SCENARIO OVERVIEW
                  </p>
                  <h2 className="mt-3 text-xl font-medium">{scenario.title}</h2>
                  <p className="mt-3 text-sm leading-7 text-[#77736d]">
                    {scenario.task}
                  </p>
                  <div className="mt-6 border-t border-[#eeeae3] pt-5">
                    <p className="text-xs font-semibold text-[#77736d]">
                      SIMULATION SUMMARY
                    </p>
                    <p className="mt-2 text-sm leading-7 text-[#514e48]">
                      {simulation.overallSummary ||
                        "No overall summary was returned for this scenario."}
                    </p>
                  </div>
                </section>

                <section>
                  <div className="mb-3 flex items-center justify-between">
                    <h2 className="text-base font-medium">Participant outcomes</h2>
                    <button
                      type="button"
                      onClick={() => setActiveView("journey")}
                      className="text-xs font-medium text-[#8069a9] hover:text-[#927bb9]"
                    >
                      Explore journeys →
                    </button>
                  </div>
                  <div className="divide-y divide-[#e8e4dc] border-y border-[#e8e4dc] bg-white">
                    {personas.map((item, index) => (
                      <button
                        type="button"
                        key={item.id || index}
                        onClick={() => {
                          setActivePersona(index);
                          setActiveView("journey");
                        }}
                        className="flex w-full items-center justify-between gap-4 px-4 py-4 text-left transition hover:bg-[#fcfbf9] sm:px-5"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium">{item.name}</p>
                          <p className="mt-1 line-clamp-1 text-xs text-[#918b80]">
                            {item.taskOutcome}
                          </p>
                        </div>
                        <span
                          className={`shrink-0 rounded-full px-2.5 py-1 text-[10px] font-medium ${
                            statusStyles[item.completionStatus] ||
                            "bg-stone-100 text-stone-600"
                          }`}
                        >
                          {item.completionStatus}
                        </span>
                      </button>
                    ))}
                  </div>
                </section>
              </div>
            )}

            {activeView === "journey" && (
              <div className="border border-[#e8e4dc] bg-white">
                {persona ? (
                  <>
                    <div className="border-b border-[#eeeae3] p-5 sm:p-6">
                      <p className="text-[10px] font-semibold tracking-[0.16em] text-[#927bb9]">
                        SIMULATED USER JOURNEY
                      </p>
                      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <h2 className="text-xl font-medium">{persona.name}</h2>
                          <p className="mt-1 text-xs text-[#918b80]">
                            {persona.source === "custom"
                              ? "Custom persona"
                              : "AI-generated persona"}
                          </p>
                        </div>
                        <span
                          className={`rounded-full px-3 py-1.5 text-xs font-medium ${
                            statusStyles[persona.completionStatus] ||
                            "bg-stone-100 text-stone-600"
                          }`}
                        >
                          {persona.completionStatus}
                        </span>
                      </div>
                      <p className="mt-4 text-sm leading-6 text-[#77736d]">
                        {persona.profile}
                      </p>
                      {persona.behaviour && (
                        <p className="mt-3 text-sm leading-6 text-[#77736d]">
                          <span className="font-medium text-[#514e48]">
                            Behaviour:{" "}
                          </span>
                          {persona.behaviour}
                        </p>
                      )}
                    </div>

                    <div className="p-5 sm:p-6">
                      <h3 className="text-sm font-semibold">Journey steps</h3>
                      <div className="mt-5 space-y-0">
                        {persona.journey?.map((item, index) => (
                          <div key={index} className="relative flex gap-4 pb-7 last:pb-0">
                            {index !== (persona.journey?.length ?? 0) - 1 && (
                              <span className="absolute bottom-0 left-[13px] top-7 w-px bg-[#e8e4dc]" />
                            )}
                            <span className="relative z-10 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#f1eef6] text-[11px] font-semibold text-[#8069a9]">
                              {item.stepNumber || index + 1}
                            </span>
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <p className="text-sm font-medium">{item.action}</p>
                                <span className="flex items-center gap-1.5 text-[10px] font-medium text-[#77736d]">
                                  <span
                                    className={`h-2 w-2 rounded-full ${
                                      journeyStyles[item.status] || "bg-stone-400"
                                    }`}
                                  />
                                  {item.status}
                                </span>
                              </div>
                              {item.thinking && (
                                <p className="mt-2 text-sm leading-6 text-[#77736d]">
                                  <span className="font-medium text-[#514e48]">
                                    Thinking:{" "}
                                  </span>
                                  {item.thinking}
                                </p>
                              )}
                              {item.observation && (
                                <p className="mt-2 text-sm leading-6 text-[#77736d]">
                                  <span className="font-medium text-[#514e48]">
                                    Observation:{" "}
                                  </span>
                                  {item.observation}
                                </p>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>

                    {persona.taskOutcome && (
                      <div className="border-t border-[#eeeae3] bg-[#fcfbf9] p-5 sm:p-6">
                        <p className="text-xs font-semibold">TASK OUTCOME</p>
                        <p className="mt-2 text-sm leading-6 text-[#77736d]">
                          {persona.taskOutcome}
                        </p>
                      </div>
                    )}
                  </>
                ) : (
                  <p className="p-6 text-sm text-[#918b80]">
                    No persona journey is available.
                  </p>
                )}
              </div>
            )}

            {activeView === "findings" && (
              <div>
                <div className="mb-5">
                  <p className="text-[10px] font-semibold tracking-[0.16em] text-[#927bb9]">
                    USABILITY ANALYSIS
                  </p>
                  <h2 className="mt-2 text-xl font-medium">Findings & friction points</h2>
                  <p className="mt-2 text-sm text-[#77736d]">
                    Potential usability issues identified by the simulation.
                  </p>
                </div>

                {issues.length === 0 ? (
                  <div className="border border-dashed border-[#d9d4ca] bg-white px-6 py-12 text-center">
                    <p className="text-sm font-medium">No findings returned</p>
                    <p className="mt-2 text-xs text-[#918b80]">
                      This scenario did not produce any specific usability findings.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {issues.map((issue, index) => (
                      <article
                        key={index}
                        className="border border-[#e8e4dc] bg-white p-5 sm:p-6"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <span className="text-[10px] font-semibold tracking-[0.12em] text-[#918b80]">
                            FINDING {String(index + 1).padStart(2, "0")}
                          </span>
                          <span
                            className={`rounded-full border px-2.5 py-1 text-[10px] font-semibold ${
                              severityStyles[issue.severity] || severityStyles.Low
                            }`}
                          >
                            {issue.severity}
                          </span>
                        </div>
                        <h3 className="mt-3 text-base font-medium">{issue.title}</h3>
                        <p className="mt-2 text-sm leading-6 text-[#77736d]">
                          {issue.description}
                        </p>
                        {issue.affectedPersona && (
                          <p className="mt-3 text-xs text-[#918b80]">
                            Affected persona: {issue.affectedPersona}
                          </p>
                        )}
                        {issue.recommendation && (
                          <div className="mt-4 border-l-2 border-[#c9b9df] bg-[#f8f6fa] px-4 py-3">
                            <p className="text-[10px] font-semibold tracking-[0.1em] text-[#8069a9]">
                              SUGGESTED IMPROVEMENT
                            </p>
                            <p className="mt-1 text-sm leading-6 text-[#514e48]">
                              {issue.recommendation}
                            </p>
                          </div>
                        )}
                      </article>
                    ))}
                  </div>
                )}
              </div>
            )}

            {activeView === "requirements" && (
              <div className="space-y-6">
                <div>
                  <p className="text-[10px] font-semibold tracking-[0.16em] text-[#927bb9]">
                    PRODUCT REQUIREMENTS
                  </p>
                  <h2 className="mt-2 text-xl font-medium">
                    Requirements & coverage
                  </h2>
                  <p className="mt-2 text-sm leading-6 text-[#77736d]">
                    Understand what the product specifies, what remains unclear
                    and how well this scenario addresses each requirement.
                  </p>
                </div>

                <section className="border border-[#e8e4dc] bg-white p-5 sm:p-6">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <p className="text-xs font-semibold tracking-[0.12em] text-[#918b80]">
                      EVIDENCE BASIS
                    </p>
                    <span className="rounded-full bg-[#f1eef6] px-3 py-1.5 text-[11px] font-medium text-[#8069a9]">
                      {simulation.evidenceBasis || "Legacy simulation"}
                    </span>
                  </div>
                  <p className="mt-4 text-sm leading-6 text-[#514e48]">
                    {simulation.requirementAnalysis?.summary ||
                      "No structured requirement analysis is available for this saved simulation. Generate a new simulation to see requirement extraction and coverage."}
                  </p>
                  <p className="mt-3 text-xs leading-5 text-[#918b80]">
                    {simulation.evidenceBasis === "Documents only"
                      ? "Based on uploaded documents. The live product interface was not inspected."
                      : simulation.evidenceBasis === "Documents and website"
                        ? "Combines documented requirements with inspected website evidence. Inspected pages do not prove that untested interactions work."
                        : simulation.evidenceBasis === "Website only"
                          ? "Based on inspected website content. Requirements not visible in the inspected pages may be missing."
                          : simulation.evidenceBasis === "Product description only"
                            ? "Based on the supplied product description. Requirement observations are assumptions, not extracted PRD facts."
                            : "This simulation predates structured requirement analysis."}
                  </p>
                </section>

                {([
                  ["keyRequirements", "Key requirements", "Explicitly documented product behaviour and expectations."],
                  ["ambiguities", "Ambiguities", "Requirements that need clearer definitions or acceptance criteria."],
                  ["missingRequirements", "Missing requirements", "Important details that are not specified and may need product decisions."],
                  ["conflicts", "Conflicts to investigate", "Contradictions between supplied documents or inspected evidence."],
                  ["edgeCases", "Edge cases", "Boundary, failure and alternative scenarios worth defining."],
                ] as const).map(([key, heading, description]) => {
                  const items = simulation.requirementAnalysis?.[key] ?? [];

                  return (
                    <section
                      key={key}
                      className="border border-[#e8e4dc] bg-white p-5 sm:p-6"
                    >
                      <h3 className="text-sm font-semibold">{heading}</h3>
                      <p className="mt-1 text-xs leading-5 text-[#918b80]">
                        {description}
                      </p>

                      {items.length === 0 ? (
                        <p className="mt-4 text-sm text-[#aaa49a]">
                          No items identified.
                        </p>
                      ) : (
                        <ul className="mt-4 space-y-3">
                          {items.map((item, index) => (
                            <li key={index} className="flex gap-3 text-sm leading-6 text-[#514e48]">
                              <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#927bb9]" />
                              <span>{item}</span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </section>
                  );
                })}

                <section>
                  <div className="mb-4">
                    <p className="text-[10px] font-semibold tracking-[0.16em] text-[#927bb9]">
                      SCENARIO MAPPING
                    </p>
                    <h3 className="mt-2 text-lg font-medium">
                      Requirement coverage
                    </h3>
                    <p className="mt-1 text-xs leading-5 text-[#918b80]">
                      Coverage applies to this scenario only. It does not certify
                      that an untested product interaction works.
                    </p>
                  </div>

                  {(simulation.requirementCoverage ?? []).length === 0 ? (
                    <div className="border border-dashed border-[#d9d4ca] bg-white px-6 py-10 text-center">
                      <p className="text-sm font-medium">
                        No requirement coverage entries
                      </p>
                      <p className="mt-2 text-xs leading-5 text-[#918b80]">
                        No task-relevant requirements were mapped for this scenario.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {(simulation.requirementCoverage ?? []).map((item, index) => (
                        <article
                          key={index}
                          className="border border-[#e8e4dc] bg-white p-5"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-3">
                            <h4 className="min-w-0 flex-1 text-sm font-medium leading-6">
                              {item.requirement}
                            </h4>
                            <span className={`rounded-full px-2.5 py-1 text-[10px] font-semibold ${
                              item.coverage === "Covered"
                                ? "bg-emerald-50 text-emerald-700"
                                : item.coverage === "Partially covered"
                                  ? "bg-amber-50 text-amber-700"
                                  : item.coverage === "Not covered"
                                    ? "bg-red-50 text-red-700"
                                    : "bg-stone-100 text-stone-600"
                            }`}>
                              {item.coverage}
                            </span>
                          </div>

                          <div className="mt-4 space-y-3 border-t border-[#eeeae3] pt-4">
                            <div>
                              <p className="text-[10px] font-semibold tracking-[0.1em] text-[#918b80]">
                                SCENARIO CONNECTION
                              </p>
                              <p className="mt-1 text-sm leading-5 text-[#514e48]">
                                {item.scenarioLink}
                              </p>
                            </div>
                            <div>
                              <p className="text-[10px] font-semibold tracking-[0.1em] text-[#918b80]">
                                EVIDENCE
                              </p>
                              <p className="mt-1 text-sm leading-5 text-[#77736d]">
                                {item.evidenceBasis}
                              </p>
                            </div>
                            <div>
                              <p className="text-[10px] font-semibold tracking-[0.1em] text-[#918b80]">
                                RISK
                              </p>
                              <p className="mt-1 text-sm leading-5 text-[#77736d]">
                                {item.risk}
                              </p>
                            </div>
                          </div>
                        </article>
                      ))}
                    </div>
                  )}
                </section>
              </div>
            )}

            {activeView === "recommendations" && (
              <div>
                <p className="text-[10px] font-semibold tracking-[0.16em] text-[#927bb9]">
                  NEXT STEPS
                </p>
                <h2 className="mt-2 text-xl font-medium">Recommended actions</h2>
                <p className="mt-2 text-sm text-[#77736d]">
                  Suggested improvements based on this scenario's simulated results.
                </p>

                {recommendations.length === 0 ? (
                  <div className="mt-5 border border-dashed border-[#d9d4ca] bg-white px-6 py-12 text-center">
                    <p className="text-sm font-medium">No recommendations returned</p>
                    <p className="mt-2 text-xs text-[#918b80]">
                      No action items were generated for this scenario.
                    </p>
                  </div>
                ) : (
                  <div className="mt-5 divide-y divide-[#e8e4dc] border-y border-[#e8e4dc] bg-white">
                    {recommendations.map((item, index) => (
                      <div key={index} className="flex gap-4 px-5 py-5">
                        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#f1eef6] text-xs font-semibold text-[#8069a9]">
                          {index + 1}
                        </span>
                        <p className="pt-1 text-sm leading-6 text-[#514e48]">
                          {item}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div className="mt-5 flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => changeScenario(Math.max(0, activeScenario - 1))}
                disabled={activeScenario === 0}
                className="px-3 py-2 text-xs font-medium text-[#77736d] hover:text-[#292720] disabled:opacity-30"
              >
                ← Previous scenario
              </button>
              <button
                type="button"
                onClick={() =>
                  changeScenario(
                    Math.min(testRun.scenarios.length - 1, activeScenario + 1)
                  )
                }
                disabled={activeScenario === testRun.scenarios.length - 1}
                className="px-3 py-2 text-xs font-medium text-[#8069a9] hover:text-[#927bb9] disabled:opacity-30"
              >
                Next scenario →
              </button>
            </div>
          </section>

          <aside className="min-w-0 space-y-5">
            <section className="border border-[#e8e4dc] bg-white p-5">
              <p className="text-[10px] font-semibold tracking-[0.16em] text-[#927bb9]">
                SCENARIO INSIGHT
              </p>
              <h2 className="mt-3 text-sm font-semibold">Overall summary</h2>
              <p className="mt-2 text-sm leading-6 text-[#77736d]">
                {simulation.overallSummary ||
                  "No summary is available for this scenario."}
              </p>
            </section>

            <section className="border border-[#e8e4dc] bg-white p-5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold">Finding breakdown</h2>
                <span className="text-xs text-[#918b80]">{issues.length} total</span>
              </div>
              <div className="mt-4 space-y-3">
                {(["Critical", "High", "Medium", "Low"] as const).map((level) => {
                  const count = issues.filter(
                    (issue) => issue.severity === level
                  ).length;

                  return (
                    <div key={level} className="flex items-center justify-between">
                      <span className="flex items-center gap-2 text-xs text-[#77736d]">
                        <span
                          className={`h-2 w-2 rounded-full ${
                            level === "Critical"
                              ? "bg-red-500"
                              : level === "High"
                                ? "bg-orange-500"
                                : level === "Medium"
                                  ? "bg-amber-500"
                                  : "bg-stone-400"
                          }`}
                        />
                        {level}
                      </span>
                      <span className="text-xs font-semibold tabular-nums">
                        {count}
                      </span>
                    </div>
                  );
                })}
              </div>
            </section>

            <section className="border border-[#e8e4dc] bg-white p-5">
              <p className="text-[10px] font-semibold tracking-[0.16em] text-[#927bb9]">
                TEST CONTEXT
              </p>
              <div className="mt-4 space-y-4">
                <div>
                  <p className="text-[11px] text-[#918b80]">Target audience</p>
                  <p className="mt-1 text-sm leading-6 text-[#514e48]">
                    {testRun.targetAudience}
                  </p>
                </div>
                {testRun.productUrl && (
                  <div>
                    <p className="text-[11px] text-[#918b80]">Website provided</p>
                    <p className="mt-1 break-all text-xs text-[#8069a9]">
                      {testRun.productUrl}
                    </p>
                  </div>
                )}
                <div>
                  <p className="text-[11px] text-[#918b80]">Test created</p>
                  <p className="mt-1 text-sm text-[#514e48]">
                    {new Date(testRun.createdAt).toLocaleString()}
                  </p>
                </div>
              </div>
            </section>

            <section className="border border-[#e8e4dc] bg-[#f3f0f7] p-5">
              <p className="text-xs font-semibold text-[#514568]">
                A note on simulated research
              </p>
              <p className="mt-2 text-xs leading-5 text-[#71687e]">
                These journeys represent AI-generated user hypotheses, not
                observations from real participants. Findings should be
                validated through real usability testing.
              </p>
            </section>
          </aside>
        </div>

        <footer className="mt-10 flex flex-col justify-between gap-3 border-t border-[#e8e4dc] pt-5 text-xs text-[#918b80] sm:flex-row">
          <Link href="/simuser" className="hover:text-[#8069a9]">
            ← Back to SimUser dashboard
          </Link>
          <span>Less friction. Better work.</span>
        </footer>
      </div>
    </main>
  );
}
