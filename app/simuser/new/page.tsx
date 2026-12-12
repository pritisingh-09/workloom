"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

type CustomPersona = {
  name: string;
  profile: string;
};

type Scenario = {
  id: number;
  title: string;
  task: string;
};

const inputClass =
  "w-full rounded-lg border border-[#dedbd5] bg-white px-4 py-3 text-sm text-[#292720] outline-none transition focus:border-[#927bb9] focus:ring-2 focus:ring-[#927bb9]/10";

const labelClass =
  "mb-2 block text-sm font-medium text-[#514d46]";

const steps = [
  { number: 1, title: "Product details", description: "Define what you're testing" },
  { number: 2, title: "Test materials", description: "Add product context" },
  { number: 3, title: "Scenarios", description: "Choose user tasks" },
  { number: 4, title: "Personas & launch", description: "Configure your testers" },
];

const acceptedFiles =
  ".pdf,.docx,.txt,.md,.csv,.json,.xlsx,.pptx,.zip,.png,.jpg,.jpeg,.webp";

export default function NewUATPage() {
  const router = useRouter();

  const [step, setStep] = useState(1);
  const [productName, setProductName] = useState("");
  const [productDescription, setProductDescription] = useState("");
  const [targetAudience, setTargetAudience] = useState("");
  const [productUrl, setProductUrl] = useState("");

  const [prdFile, setPrdFile] = useState<File | null>(null);
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [scenarios, setScenarios] = useState<Scenario[]>([
    { id: 1, title: "First-time user experience", task: "" },
  ]);
  const [nextScenarioId, setNextScenarioId] = useState(2);

  const [personaMode, setPersonaMode] = useState("3");
  const [customCount, setCustomCount] = useState("3");
  const [customPersonas, setCustomPersonas] = useState<CustomPersona[]>([]);

  const [loading, setLoading] = useState(false);
  const [progress, setProgress] = useState("");
  const [error, setError] = useState("");

  const personaCount =
    personaMode === "custom" ? Number(customCount) : Number(personaMode);

  const validPersonaCount =
    Number.isInteger(personaCount) && personaCount >= 1 && personaCount <= 10;

  const aiPersonaCount = Math.max(0, personaCount - customPersonas.length);

  function updateScenario(
    id: number,
    field: keyof Scenario,
    value: string
  ) {
    setScenarios((previous) =>
      previous.map((scenario) =>
        scenario.id === id ? { ...scenario, [field]: value } : scenario
      )
    );
  }

  function addScenario() {
    if (scenarios.length >= 10) return;

    setScenarios((previous) => [
      ...previous,
      {
        id: nextScenarioId,
        title: `Scenario ${previous.length + 1}`,
        task: "",
      },
    ]);

    setNextScenarioId((previous) => previous + 1);
  }

  function removeScenario(id: number) {
    setScenarios((previous) =>
      previous.filter((scenario) => scenario.id !== id)
    );
  }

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

  function suggestScenarios() {
    const name = productName.trim() || "the product";

    const suggestions: Scenario[] = [
      {
        id: nextScenarioId,
        title: "First-time discovery",
        task: `Imagine you are using ${name} for the first time. Explore the product, understand what it offers, and find where you would begin.`,
      },
      {
        id: nextScenarioId + 1,
        title: "Complete a core task",
        task: `Find the main feature of ${name} and complete the most important task a new user would come here to perform.`,
      },
      {
        id: nextScenarioId + 2,
        title: "Find information and support",
        task: `You are unsure how a feature in ${name} works. Find the relevant information or help and work out what to do next.`,
      },
    ];

    setScenarios((previous) => {
      const existing = previous.filter((scenario) => scenario.task.trim());
      return [...existing, ...suggestions].slice(0, 10);
    });

    setNextScenarioId((previous) => previous + suggestions.length);
    setError("");
  }

  function validateStep(currentStep: number) {
    if (currentStep === 1) {
      if (!productName.trim() || !targetAudience.trim() || (!productDescription.trim() && !prdFile)) {
        setError("Add a product name, target audience, and either a product description or a PRD document.");
        return false;
      }

      if (productName.length > 200 || productDescription.length > 5000 || targetAudience.length > 2000) {
        setError("Some product details exceed the supported character limits.");
        return false;
      }

      if (productUrl.trim()) {
        try {
          const parsed = new URL(productUrl.trim());
          if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
            throw new Error("Invalid protocol");
          }
        } catch {
          setError("Enter a valid website URL beginning with https:// or http://.");
          return false;
        }
      }
    }

    if (currentStep === 2) {
      const allFiles = [...(prdFile ? [prdFile] : []), ...selectedFiles];

      if (allFiles.length > 10) {
        setError("You can upload a maximum of 10 files, including the PRD.");
        return false;
      }

      if (allFiles.some((file) => file.size > 10 * 1024 * 1024)) {
        setError("Each file must be 10 MB or smaller.");
        return false;
      }

      const totalSize = allFiles.reduce((sum, file) => sum + file.size, 0);
      if (totalSize > 30 * 1024 * 1024) {
        setError("Your combined file size must be 30 MB or smaller.");
        return false;
      }
    }

    if (currentStep === 3) {
      if (scenarios.length === 0 || scenarios.some((scenario) => !scenario.title.trim() || !scenario.task.trim())) {
        setError("Give every scenario a title and a task to test.");
        return false;
      }

      if (scenarios.some((scenario) => scenario.title.length > 150 || scenario.task.length > 2000)) {
        setError("Scenario titles must be under 150 characters and tasks under 2,000 characters.");
        return false;
      }
    }

    if (currentStep === 4) {
      if (!validPersonaCount) {
        setError("Choose between 1 and 10 personas.");
        return false;
      }

      if (customPersonas.length > personaCount) {
        setError("Custom personas cannot exceed the total persona count.");
        return false;
      }

      if (customPersonas.some((persona) => !persona.name.trim() || !persona.profile.trim())) {
        setError("Complete the name and profile for every custom persona.");
        return false;
      }

      if (customPersonas.some((persona) => persona.name.length > 100 || persona.profile.length > 1000)) {
        setError("Persona names must be under 100 characters and profiles under 1,000 characters.");
        return false;
      }
    }

    setError("");
    return true;
  }

  function goNext() {
    if (!validateStep(step)) return;
    setStep((previous) => Math.min(4, previous + 1));
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function goBack() {
    setError("");
    setStep((previous) => Math.max(1, previous - 1));
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function launchTest() {
    if (!validateStep(4)) return;

    setLoading(true);
    setError("");

    try {
      let uploadedContent = "";
      let websiteEvidence: unknown = null;

      const allFiles = [...(prdFile ? [prdFile] : []), ...selectedFiles];

      if (allFiles.length > 0) {
        setProgress("Processing your PRD and supporting materials…");

        const formData = new FormData();
        allFiles.forEach((file) => formData.append("files", file));

        const uploadResponse = await fetch("/api/simuser/upload", {
          method: "POST",
          body: formData,
        });

        const uploadData = await uploadResponse.json();

        if (!uploadResponse.ok) {
          throw new Error(uploadData.error || "Unable to process your files.");
        }

        uploadedContent = uploadData.extractedText || "";
      }

      if (productUrl.trim()) {
        setProgress("Inspecting your product website…");

        const browseResponse = await fetch("/api/simuser/browse", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ url: productUrl.trim() }),
        });

        const browseData = await browseResponse.json();

        if (!browseResponse.ok) {
          throw new Error(browseData.error || "Unable to inspect the website.");
        }

        websiteEvidence = browseData;
      }

      const results = [];

      for (let index = 0; index < scenarios.length; index++) {
        const scenario = scenarios[index];

        setProgress(
          `Running scenario ${index + 1} of ${scenarios.length}: ${scenario.title}`
        );

        const response = await fetch("/api/simuser", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "generate",
            productName,
            productDescription,
            targetAudience,
            task: scenario.task,
            personaCount,
            customPersonas,
            websiteEvidence,
            uploadedContent,
          }),
        });

        const data = await response.json();

        if (!response.ok) {
          throw new Error(
            `Scenario "${scenario.title}" failed: ${data.error || "Unable to generate simulation."}`
          );
        }

        results.push({
          id: scenario.id,
          title: scenario.title,
          task: scenario.task,
          simulation: data.simulation,
        });
      }

      const testRun = {
        id: `simuser-${Date.now()}`,
        productName,
        productDescription,
        targetAudience,
        productUrl,
        hasPrd: Boolean(prdFile),
        prdFileName: prdFile?.name ?? null,
        supportingFileNames: selectedFiles.map((file) => file.name),
        scenarios: results,
        createdAt: new Date().toISOString(),
        personaCount,
      };

      sessionStorage.setItem("simuser-active-run", JSON.stringify(testRun));
      router.push("/simuser/lab");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setLoading(false);
      setProgress("");
    }
  }

  return (
    <main className="min-h-screen bg-[#faf9f6] text-[#292720]">
      <header className="border-b border-[#e8e4dc] bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-5">
          <Link href="/simuser" className="text-lg font-semibold tracking-tight">
            workloom<span className="text-[#927bb9]">.</span>
            <span className="ml-3 text-sm font-normal text-[#918b80]">SimUser</span>
          </Link>
          <Link href="/simuser" className="text-sm text-[#77736d] transition hover:text-[#8069a9]">
            Save and exit
          </Link>
        </div>
      </header>

      <div className="mx-auto max-w-5xl px-5 py-10 sm:px-8 sm:py-14">
        <div className="mb-10">
          <p className="text-[10px] font-semibold tracking-[0.2em] text-[#927bb9]">
            NEW USER ACCEPTANCE TEST
          </p>
          <h1 className="mt-3 text-3xl font-medium tracking-tight sm:text-4xl">
            Set up your test.
          </h1>
          <p className="mt-3 max-w-2xl text-sm leading-6 text-[#77736d]">
            Bring your product context, define the journeys you want to explore,
            and configure the simulated users who will take part.
          </p>
        </div>

        <div className="mb-10 border-y border-[#e8e4dc] py-5">
          <div className="grid grid-cols-4 gap-2">
            {steps.map((item) => (
              <button
                key={item.number}
                type="button"
                disabled={item.number > step}
                onClick={() => {
                  if (item.number < step) {
                    setError("");
                    setStep(item.number);
                  }
                }}
                className="text-left disabled:cursor-default"
              >
                <div className={`mb-3 h-1 rounded-full ${step >= item.number ? "bg-[#927bb9]" : "bg-[#e8e4dc]"}`} />
                <span className={`text-xs font-semibold ${step === item.number ? "text-[#8069a9]" : "text-[#77736d]"}`}>
                  0{item.number}
                </span>
                <p className={`mt-1 hidden text-sm font-medium sm:block ${step === item.number ? "text-[#292720]" : "text-[#918b80]"}`}>
                  {item.title}
                </p>
              </button>
            ))}
          </div>
          <p className="mt-4 text-xs text-[#918b80] sm:hidden">
            Step {step} of 4 · {steps[step - 1].title}
          </p>
        </div>

        {error && (
          <div role="alert" className="mb-6 border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </div>
        )}

        <section className="min-h-[440px]">
          {step === 1 && (
            <div>
              <p className="text-xs font-semibold tracking-[0.16em] text-[#927bb9]">01 / PRODUCT DETAILS</p>
              <h2 className="mt-3 text-2xl font-medium">What are we testing?</h2>
              <p className="mt-2 text-sm text-[#77736d]">Start with the product and the people it is designed for.</p>

              <div className="mt-8 grid gap-6">
                <div>
                  <label className={labelClass}>Product name *</label>
                  <input className={inputClass} value={productName} onChange={(e) => setProductName(e.target.value)} placeholder="e.g. Workloom" maxLength={200} />
                </div>

                <div>
                  <label className={labelClass}>Product description <span className="font-normal text-[#aaa49a]">(optional if you upload a PRD)</span></label>
                  <textarea className={`${inputClass} min-h-32 resize-y`} value={productDescription} onChange={(e) => setProductDescription(e.target.value)} placeholder="Describe what your product does, its key features, navigation and what users can accomplish." maxLength={5000} />
                  <p className="mt-1 text-right text-xs text-[#aaa49a]">{productDescription.length}/5000</p>
                </div>

                <div className="border border-[#e8e4dc] bg-white p-5">
                  <label className={labelClass}>Product requirements document (PRD) <span className="font-normal text-[#aaa49a]">(optional)</span></label>
                  <p className="mb-4 text-xs leading-5 text-[#918b80]">
                    Upload a PRD instead of typing a description, or add one alongside it.
                    SimUser will use the document to analyse requirements, gaps, ambiguities and scenario coverage.
                  </p>
                  {prdFile ? (
                    <div className="flex items-center justify-between gap-4 border border-[#e8e4dc] bg-[#fcfbf9] px-4 py-3">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium">{prdFile.name}</p>
                        <p className="mt-1 text-xs text-[#918b80]">{(prdFile.size / 1024 / 1024).toFixed(2)} MB · PRD attached</p>
                      </div>
                      <button type="button" onClick={() => setPrdFile(null)} className="shrink-0 text-xs text-[#918b80] hover:text-red-600">
                        Remove
                      </button>
                    </div>
                  ) : (
                    <label className="flex cursor-pointer items-center justify-center gap-3 border border-dashed border-[#cfcac1] px-4 py-5 text-sm text-[#8069a9] transition hover:border-[#927bb9] hover:bg-[#fcfbf9]">
                      <span className="text-lg">↑</span>
                      <span>Upload PRD · PDF, DOCX, TXT or MD</span>
                      <input
                        type="file"
                        accept=".pdf,.docx,.txt,.md"
                        className="sr-only"
                        onChange={(e) => {
                          const file = e.currentTarget.files?.[0] ?? null;
                          if (file) {
                            setPrdFile(file);
                            setSelectedFiles((previous) =>
                              previous.filter((item) => !(item.name === file.name && item.size === file.size))
                            );
                          }
                          e.currentTarget.value = "";
                        }}
                      />
                    </label>
                  )}
                  <p className="mt-3 text-xs text-[#aaa49a]">Maximum 10 MB. Counts toward the total upload limit.</p>
                </div>

                <div>
                  <label className={labelClass}>Target audience *</label>
                  <textarea className={`${inputClass} min-h-28 resize-y`} value={targetAudience} onChange={(e) => setTargetAudience(e.target.value)} placeholder="Who is this product designed for? Include experience level, needs, goals or relevant characteristics." maxLength={2000} />
                </div>

                <div>
                  <label className={labelClass}>Website or prototype URL <span className="font-normal text-[#aaa49a]">(optional)</span></label>
                  <input type="url" className={inputClass} value={productUrl} onChange={(e) => setProductUrl(e.target.value)} placeholder="https://your-product.com" />
                  <p className="mt-2 text-xs leading-5 text-[#918b80]">
                    SimUser can inspect publicly accessible pages. Login-protected
                    areas and untested interactions will be identified as limitations.
                  </p>
                </div>
              </div>
            </div>
          )}

          {step === 2 && (
            <div>
              <p className="text-xs font-semibold tracking-[0.16em] text-[#927bb9]">02 / TEST MATERIALS</p>
              <h2 className="mt-3 text-2xl font-medium">Give your test more context.</h2>
              <p className="mt-2 text-sm text-[#77736d]">Attach documents and reference material that help explain your product.</p>

              <div className="mt-8">
                <label className="flex cursor-pointer flex-col items-center justify-center border border-dashed border-[#cfcac1] bg-white px-6 py-12 text-center transition hover:border-[#927bb9] hover:bg-[#fcfbf9]">
                  <span className="flex h-12 w-12 items-center justify-center rounded-full bg-[#f1eef6] text-xl text-[#8069a9]">↑</span>
                  <span className="mt-4 text-sm font-medium">Choose files to attach</span>
                  <span className="mt-2 text-xs leading-5 text-[#918b80]">
                    PDF, DOCX, TXT, MD, CSV, JSON, XLSX, PPTX, ZIP, PNG, JPG and WEBP
                  </span>
                  <span className="mt-1 text-xs text-[#aaa49a]">Maximum 10 files · 10 MB each · 30 MB total</span>
                  <input
                    type="file"
                    multiple
                    accept={acceptedFiles}
                    className="sr-only"
                    onChange={(e) => {
                      const incoming = Array.from(e.target.files || []);
                      setSelectedFiles((previous) => {
                        const combined = [...previous, ...incoming].filter(
                          (file) => !(prdFile && file.name === prdFile.name && file.size === prdFile.size)
                        );
                        return combined.filter((file, index) =>
                          combined.findIndex((item) => item.name === file.name && item.size === file.size) === index
                        );
                      });
                      e.currentTarget.value = "";
                    }}
                  />
                </label>

                {selectedFiles.length > 0 && (
                  <div className="mt-5">
                    <div className="mb-3 flex items-center justify-between">
                      <p className="text-sm font-medium">Attached files</p>
                      <span className="text-xs text-[#918b80]">{selectedFiles.length} of 10 files</span>
                    </div>
                    <div className="divide-y divide-[#e8e4dc] border-y border-[#e8e4dc]">
                      {selectedFiles.map((file, index) => (
                        <div key={`${file.name}-${file.size}`} className="flex items-center justify-between gap-4 py-3">
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium">{file.name}</p>
                            <p className="mt-1 text-xs text-[#918b80]">{(file.size / 1024 / 1024).toFixed(2)} MB</p>
                          </div>
                          <button type="button" onClick={() => setSelectedFiles((previous) => previous.filter((_, i) => i !== index))} className="text-xs text-[#918b80] hover:text-red-600">
                            Remove
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <div className="mt-8 border-l-2 border-[#c9b9df] bg-[#f3f0f7] px-5 py-4">
                <p className="text-sm font-medium text-[#514568]">What can you attach?</p>
                <p className="mt-1 text-sm leading-6 text-[#71687e]">
                  Product requirements, feature specifications, user flows,
                  onboarding guides, design references, screenshots and other
                  supporting documents.
                </p>
              </div>
              <p className="mt-5 text-xs text-[#918b80]">Files are selected locally and processed when you launch the test.</p>
            </div>
          )}

          {step === 3 && (
            <div>
              <p className="text-xs font-semibold tracking-[0.16em] text-[#927bb9]">03 / SCENARIO BUILDER</p>
              <h2 className="mt-3 text-2xl font-medium">What should users try?</h2>
              <p className="mt-2 text-sm text-[#77736d]">Each scenario represents a task that will be simulated independently.</p>

              <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-y border-[#e8e4dc] py-4">
                <div>
                  <p className="text-sm font-medium">Build your test scenarios</p>
                  <p className="mt-1 text-xs text-[#918b80]">Add your own tasks or start with suggestions.</p>
                </div>
                <button type="button" onClick={suggestScenarios} disabled={scenarios.length >= 10} className="text-sm font-medium text-[#8069a9] hover:text-[#927bb9] disabled:opacity-40">
                  Add starter scenarios ↗
                </button>
              </div>

              <div className="mt-5 space-y-5">
                {scenarios.map((scenario, index) => (
                  <div key={scenario.id} className="border border-[#e8e4dc] bg-white p-5 sm:p-6">
                    <div className="mb-5 flex items-center justify-between gap-3">
                      <span className="text-xs font-semibold tracking-[0.12em] text-[#927bb9]">SCENARIO 0{index + 1}</span>
                      {scenarios.length > 1 && (
                        <button type="button" onClick={() => removeScenario(scenario.id)} className="text-xs text-[#918b80] hover:text-red-600">Remove</button>
                      )}
                    </div>
                    <div>
                      <label className={labelClass}>Scenario title</label>
                      <input className={inputClass} value={scenario.title} onChange={(e) => updateScenario(scenario.id, "title", e.target.value)} placeholder="e.g. Complete onboarding" maxLength={150} />
                    </div>
                    <div className="mt-4">
                      <label className={labelClass}>User task</label>
                      <textarea className={`${inputClass} min-h-28 resize-y`} value={scenario.task} onChange={(e) => updateScenario(scenario.id, "task", e.target.value)} placeholder="Describe what the user is trying to accomplish, as if you were giving them an instruction." maxLength={2000} />
                    </div>
                  </div>
                ))}
              </div>

              <button type="button" onClick={addScenario} disabled={scenarios.length >= 10} className="mt-5 w-full border border-dashed border-[#cfcac1] px-4 py-4 text-sm font-medium text-[#8069a9] transition hover:border-[#927bb9] hover:bg-white disabled:opacity-40">
                + Add another scenario
              </button>
              <p className="mt-3 text-xs text-[#918b80]">{scenarios.length} of 10 scenarios added.</p>
            </div>
          )}

          {step === 4 && (
            <div>
              <p className="text-xs font-semibold tracking-[0.16em] text-[#927bb9]">04 / PERSONAS & LAUNCH</p>
              <h2 className="mt-3 text-2xl font-medium">Who will take part?</h2>
              <p className="mt-2 text-sm text-[#77736d]">Choose how many user perspectives to simulate for each scenario.</p>

              <div className="mt-8">
                <label className={labelClass}>Total personas</label>
                <select className={inputClass} value={personaMode} onChange={(e) => setPersonaMode(e.target.value)}>
                  <option value="3">3 personas</option>
                  <option value="5">5 personas</option>
                  <option value="8">8 personas</option>
                  <option value="10">10 personas</option>
                  <option value="custom">Custom count</option>
                </select>
              </div>

              {personaMode === "custom" && (
                <div className="mt-4">
                  <label className={labelClass}>Enter total persona count</label>
                  <input type="number" min="1" max="10" className={inputClass} value={customCount} onChange={(e) => setCustomCount(e.target.value)} />
                  <p className="mt-1 text-xs text-[#918b80]">Choose between 1 and 10.</p>
                </div>
              )}

              <div className="mt-6 grid grid-cols-3 divide-x divide-[#e8e4dc] border-y border-[#e8e4dc] py-5">
                <div>
                  <p className="text-2xl font-medium tabular-nums">{validPersonaCount ? personaCount : "—"}</p>
                  <p className="mt-1 text-xs text-[#918b80]">Total users</p>
                </div>
                <div className="pl-4">
                  <p className="text-2xl font-medium tabular-nums">{customPersonas.length}</p>
                  <p className="mt-1 text-xs text-[#918b80]">Custom</p>
                </div>
                <div className="pl-4">
                  <p className="text-2xl font-medium tabular-nums">{validPersonaCount ? aiPersonaCount : "—"}</p>
                  <p className="mt-1 text-xs text-[#918b80]">AI-generated</p>
                </div>
              </div>

              <div className="mt-8">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <h3 className="text-base font-medium">Custom personas</h3>
                    <p className="mt-1 text-xs text-[#918b80]">Add specific user profiles you want included.</p>
                  </div>
                  <button type="button" onClick={addCustomPersona} disabled={!validPersonaCount || customPersonas.length >= personaCount || customPersonas.length >= 10} className="text-sm font-medium text-[#8069a9] disabled:opacity-40">
                    + Add persona
                  </button>
                </div>

                {customPersonas.length === 0 && (
                  <div className="mt-4 border border-dashed border-[#dedbd5] px-5 py-6 text-center text-sm text-[#918b80]">
                    No custom personas yet. SimUser will generate all user profiles from your target audience.
                  </div>
                )}

                <div className="mt-4 space-y-4">
                  {customPersonas.map((persona, index) => (
                    <div key={index} className="border border-[#e8e4dc] bg-white p-5">
                      <div className="mb-4 flex items-center justify-between">
                        <span className="text-sm font-medium">Custom persona {index + 1}</span>
                        <button type="button" onClick={() => setCustomPersonas((previous) => previous.filter((_, i) => i !== index))} className="text-xs text-[#918b80] hover:text-red-600">Remove</button>
                      </div>
                      <label className={labelClass}>Persona name</label>
                      <input className={inputClass} value={persona.name} onChange={(e) => updateCustomPersona(index, "name", e.target.value)} placeholder="e.g. First-time founder" maxLength={100} />
                      <label className={`${labelClass} mt-4`}>User profile</label>
                      <textarea className={`${inputClass} min-h-24 resize-y`} value={persona.profile} onChange={(e) => updateCustomPersona(index, "profile", e.target.value)} placeholder="Describe their experience, goals, needs and behaviour." maxLength={1000} />
                    </div>
                  ))}
                </div>
              </div>

              <div className="mt-10 border border-[#e8e4dc] bg-white p-5 sm:p-6">
                <p className="text-xs font-semibold tracking-[0.16em] text-[#927bb9]">TEST SUMMARY</p>
                <h3 className="mt-3 text-lg font-medium">{productName || "Your product"}</h3>
                <p className="mt-1 text-sm text-[#77736d]">{scenarios.length} scenarios · {validPersonaCount ? personaCount : "—"} personas per scenario</p>
                <div className="mt-5 space-y-2 border-t border-[#eeeae3] pt-4 text-sm">
                  <div className="flex justify-between gap-4"><span className="text-[#918b80]">Product description</span><span>{productDescription.trim() ? "Provided" : "Not provided"}</span></div>
                  <div className="flex justify-between gap-4"><span className="text-[#918b80]">PRD document</span><span>{prdFile ? "Attached" : "Not attached"}</span></div>
                  <div className="flex justify-between gap-4"><span className="text-[#918b80]">Supporting materials</span><span>{selectedFiles.length} files</span></div>
                  <div className="flex justify-between gap-4"><span className="text-[#918b80]">Website inspection</span><span>{productUrl.trim() ? "Requested" : "Not included"}</span></div>
                  <div className="flex justify-between gap-4"><span className="text-[#918b80]">Custom personas</span><span>{customPersonas.length}</span></div>
                </div>
                <p className="mt-5 text-xs leading-5 text-[#918b80]">
                  AI-generated personas and journeys are simulated research hypotheses,
                  not feedback from real participants. Website inspection is limited
                  to publicly accessible pages and supported interactions.
                </p>
              </div>
            </div>
          )}
        </section>

        <div className="mt-12 flex flex-col-reverse justify-between gap-3 border-t border-[#e8e4dc] pt-6 sm:flex-row">
          <button type="button" onClick={goBack} disabled={step === 1 || loading} className="px-4 py-3 text-sm font-medium text-[#77736d] transition hover:text-[#292720] disabled:invisible">
            ← Back
          </button>

          {step < 4 ? (
            <button type="button" onClick={goNext} className="rounded-lg bg-[#292720] px-7 py-3 text-sm font-medium text-white transition hover:bg-[#45433d]">
              Continue to {steps[step].title} →
            </button>
          ) : (
            <button type="button" onClick={launchTest} disabled={loading || !validPersonaCount} className="rounded-lg bg-[#292720] px-7 py-3 text-sm font-medium text-white transition hover:bg-[#45433d] disabled:cursor-not-allowed disabled:opacity-50">
              {loading ? "Preparing your test…" : "Launch test →"}
            </button>
          )}
        </div>

        {loading && (
          <div className="mt-5 border border-[#e8e4dc] bg-white px-5 py-4">
            <div className="flex items-center gap-3">
              <span className="h-2 w-2 animate-pulse rounded-full bg-[#927bb9]" />
              <p className="text-sm font-medium">{progress || "Preparing your test…"}</p>
            </div>
            <p className="mt-2 text-xs text-[#918b80]">
              Keep this page open while your test is running.
            </p>
          </div>
        )}
      </div>
    </main>
  );
}
