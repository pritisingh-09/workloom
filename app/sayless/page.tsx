"use client";

import { useEffect, useRef, useState } from "react";

type Reminder = {
  id: number;
  person: string;
  task: string;
  date: string;
  completed: boolean;
};

const tones = ["Professional", "Friendly", "Assertive", "Direct", "Concise", "Warm"];
const languages = ["English", "Hindi", "Hinglish", "Marathi", "Spanish", "French", "German"];

const initialMessage =
  "Hey Alex, I wanted to check if you had a chance to review the campaign dashboard. I know you have a lot going on, but I need your feedback before I can move forward with the next steps. Let me know when you get a chance.";

export default function SayLessPage() {
  const [message, setMessage] = useState(initialMessage);
  const [selectedText, setSelectedText] = useState("");
  const [selection, setSelection] = useState({ start: 0, end: 0 });
  const [pipVisible, setPipVisible] = useState(false);
  const [pipPosition, setPipPosition] = useState({ top: 0, left: 0 });
  const [panelOpen, setPanelOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<"rewrite" | "memory">("rewrite");
  const [tone, setTone] = useState("Professional");
  const [language, setLanguage] = useState("English");
  const [rewritten, setRewritten] = useState("");
  const [rewriteReason, setRewriteReason] = useState("");
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);
  const [reminders, setReminders] = useState<Reminder[]>([]);
  const [person, setPerson] = useState("");
  const [task, setTask] = useState("");
  const [date, setDate] = useState("");
  const [showAddReminder, setShowAddReminder] = useState(false);
  const [notice, setNotice] = useState("");

  const composerRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    try {
      const saved = localStorage.getItem("sayless-memory-v1");
      if (saved) setReminders(JSON.parse(saved));
    } catch {
      // Ignore invalid local data.
    }
  }, []);

  useEffect(() => {
    localStorage.setItem("sayless-memory-v1", JSON.stringify(reminders));
  }, [reminders]);

  function handleSelection() {
    const element = composerRef.current;
    if (!element) return;

    const start = element.selectionStart;
    const end = element.selectionEnd;
    const text = element.value.slice(start, end).trim();

    if (text.length > 0) {
      setSelectedText(text);
      setSelection({ start, end });

      const rect = element.getBoundingClientRect();
      const before = element.value.slice(0, start);
      const lines = before.split("\\n");
      const lineHeight = parseFloat(window.getComputedStyle(element).lineHeight) || 28;
      const charWidth = 7;
      const availableWidth = Math.max(1, element.clientWidth - 32);
      const charsPerLine = Math.max(1, Math.floor(availableWidth / charWidth));
      const visualLine = lines.length - 1 +
        Math.floor(lines[lines.length - 1].length / charsPerLine);
      const visualColumn = lines[lines.length - 1].length % charsPerLine;

      setPipPosition({
        top: Math.min(window.innerHeight - 65, Math.max(12, rect.top + 12 + visualLine * lineHeight)),
        left: Math.min(window.innerWidth - 58, Math.max(12, rect.left + 12 + visualColumn * charWidth))
      });

      setPipVisible(true);
    } else {
      setPipVisible(false);
    }
  }

  function openPip() {
    setPanelOpen(true);
    setPipVisible(false);
    setActiveTab("rewrite");
    setRewritten("");
  }

  async function makeDemoRewrite() {
    if (!selectedText.trim()) {
      setNotice("Select some text in the message first.");
      return;
    }

    setLoading(true);
    setNotice("");

    try {
      const response = await fetch("/api/sayless/copilot", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          selectedText,
          fullMessage: message,
          beforeText: message.slice(0, selection.start),
          afterText: message.slice(selection.end),
          tone,
          targetLanguage: language,
          previousRewrite: rewritten,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Unable to generate your rewrite.");
      }

      setRewritten(data.rewritten);
      setRewriteReason(
        `${data.reasoning} Source language: ${data.detectedLanguage}. Output: ${data.targetLanguage}.`
      );
    } catch (error) {
      setNotice(
        error instanceof Error
          ? error.message
          : "Something went wrong. Please try again."
      );
    } finally {
      setLoading(false);
    }
  }

  function insertRewrite() {
    if (!rewritten || !composerRef.current) return;

    const element = composerRef.current;
    const before = message.slice(0, selection.start);
    const after = message.slice(selection.end);
    const updated = before + rewritten + after;

    setMessage(updated);
    setSelectedText("");
    setRewritten("");
    setPanelOpen(false);
    setPipVisible(false);
    setNotice("Rewrite inserted into your message. Nothing has been sent.");

    window.setTimeout(() => {
      element.focus();
      const cursor = before.length + rewritten.length;
      element.setSelectionRange(cursor, cursor);
    }, 50);
  }

  async function copyRewrite() {
    await navigator.clipboard.writeText(rewritten);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  }

  function regenerate() {
    makeDemoRewrite();
  }

  function addReminder() {
    if (!task.trim() || !date) return;

    setReminders((current) => [
      {
        id: Date.now(),
        person: person.trim() || "Not specified",
        task: task.trim(),
        date,
        completed: false,
      },
      ...current,
    ]);

    setPerson("");
    setTask("");
    setDate("");
    setShowAddReminder(false);
  }

  function toggleReminder(id: number) {
    setReminders((current) =>
      current.map((item) =>
        item.id === id ? { ...item, completed: !item.completed } : item
      )
    );
  }

  function draftFollowUp(item: Reminder) {
    const draft = `Hi ${item.person}, just following up on ${item.task}. I wanted to check if there are any updates.`;
    setMessage(draft);
    setSelectedText(draft);
    setSelection({ start: 0, end: draft.length });
    setActiveTab("rewrite");
    setPanelOpen(true);
    setRewritten("");
    setNotice("Follow-up draft added to your composer. Review it before sending.");
  }

  const pendingCount = reminders.filter((item) => !item.completed).length;

  return (
    <main className="min-h-screen bg-[#faf9f6]">
      <style jsx global>{`
        @keyframes pipPop {
          from { opacity: 0; transform: translateY(10px) scale(0.96); }
          to { opacity: 1; transform: translateY(0) scale(1); }
        }
      `}</style>
      <header className="sticky top-0 z-30 flex h-[70px] items-center justify-between border-b border-[#ebe7df] bg-[#faf9f6]/95 px-5 backdrop-blur sm:px-8">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#eee7f7] text-xl text-[#8d75bb]">✿</div>
          <div>
            <div className="text-[19px] font-semibold tracking-tight">sayless<span className="text-[#9b83c9]">.</span></div>
            <div className="text-[9px] tracking-[0.18em] text-[#aaa49a]">YOUR QUIET COMMUNICATION COMPANION</div>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <span className="hidden rounded-full border border-[#e9e2f1] bg-white px-3 py-1.5 text-[11px] text-[#8d75bb] sm:inline-flex">✧ Your personal workspace</span>
          <button onClick={() => { setPanelOpen(true); setActiveTab("memory"); }} className="relative flex h-10 w-10 items-center justify-center rounded-full border border-[#e9e5dd] bg-white text-lg hover:bg-[#f5f0fa]" aria-label="Open memory">
            ◷
            {pendingCount > 0 && <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#8d75bb] px-1 text-[9px] text-white">{pendingCount}</span>}
          </button>
          <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#e9e1f2] text-xs font-medium text-[#765da8]">P</div>
        </div>
      </header>

      <div className="mx-auto grid max-w-[1440px] grid-cols-1 gap-6 px-4 py-6 lg:grid-cols-[minmax(0,1fr)_340px] lg:px-8 lg:py-8">
        <section className="min-w-0">
          <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-[10px] font-semibold tracking-[0.2em] text-[#9b83c9]">YOUR WORKSPACE</p>
              <h1 className="mt-2 text-2xl font-medium tracking-tight sm:text-[28px]">A little help with the words.</h1>
              <p className="mt-2 text-sm text-[#89847b]">Write naturally. SayLess helps you find the right way to say it.</p>
            </div>
            <span className="rounded-full border border-[#e9e5dd] bg-white px-3 py-2 text-[10px] text-[#99948b]">Demo workspace · Message composer</span>
          </div>

          <div className="overflow-hidden rounded-[22px] border border-[#e9e5dd] bg-white shadow-[0_8px_35px_rgba(55,45,35,0.035)]">
            <div className="flex items-center justify-between border-b border-[#efede8] px-5 py-4">
              <div className="flex items-center gap-3">
                <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#f1edf6] text-sm text-[#8d75bb]">A</div>
                <div>
                  <p className="text-sm font-medium">Team conversation</p>
                  <p className="text-[11px] text-[#aaa49a]">Campaign dashboard · Direct message</p>
                </div>
              </div>
              <span className="rounded-full bg-[#f6f3f8] px-3 py-1.5 text-[10px] text-[#8d75bb]">Workspace preview</span>
            </div>

            <div className="space-y-5 bg-[#fdfcfb] px-5 py-6 sm:px-7">
              <div className="flex gap-3">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#e9e5dc] text-[11px] text-[#77736d]">A</div>
                <div className="max-w-[82%]">
                  <p className="mb-1.5 text-[11px] text-[#aaa49a]">Alex · 10:42 AM</p>
                  <div className="rounded-2xl rounded-tl-md border border-[#eeebe5] bg-white px-4 py-3 text-[13px] leading-6 text-[#666159]">Can you share the latest campaign dashboard once the numbers are updated?</div>
                </div>
              </div>
              <div className="flex justify-end gap-3">
                <div className="max-w-[88%]">
                  <p className="mb-1.5 text-right text-[11px] text-[#aaa49a]">You · 10:45 AM</p>
                  <div className="rounded-2xl rounded-tr-md bg-[#f0ebf6] px-4 py-3 text-[13px] leading-6 text-[#51466a]">Sure, I'll update it and share it with you.</div>
                </div>
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#e8e0f1] text-[11px] text-[#765da8]">P</div>
              </div>
            </div>

            <div className="border-t border-[#efede8] p-4 sm:p-6">
              <div className="mb-3 flex items-center justify-between">
                <span className="text-[11px] font-medium text-[#77736d]">Your message</span>
                <span className="text-[10px] text-[#aaa49a]">Try selecting a sentence below</span>
              </div>
              <div className="relative rounded-2xl border border-[#e8e3da] bg-[#faf9f6] p-3 transition focus-within:border-[#c9b8df] focus-within:ring-4 focus-within:ring-[#f4eff9]">
                <textarea
                  ref={composerRef}
                  value={message}
                  onChange={(event) => { setMessage(event.target.value); setPipVisible(false); }}
                  onSelect={handleSelection}
                  onMouseUp={handleSelection}
                  onKeyUp={handleSelection}
                  rows={5}
                  className="min-h-[130px] w-full resize-y bg-transparent px-2 py-2 text-[13px] leading-7 text-[#4e4a43] outline-none placeholder:text-[#b4aea4]"
                  placeholder="Type what you want to say..."
                />
                {pipVisible && (
                  <button onClick={openPip} style={{ top: pipPosition.top, left: pipPosition.left }} className="fixed z-40 flex h-11 w-11 items-center justify-center rounded-2xl border border-[#d9cbea] bg-white text-[23px] text-[#8d75bb] shadow-[0_5px_24px_rgba(110,85,159,0.24)] transition duration-200 hover:-translate-y-1 hover:scale-110" title="Ask SayLess">✿</button>
                )}
                <div className="flex items-center justify-between border-t border-[#ebe7df] px-1 pt-3">
                  <div className="flex items-center gap-2 text-[10px] text-[#aaa49a]">
                    <span>↵</span> Enter to send
                    <span className="text-[#ddd7ce]">·</span>
                    <span>⇧ Enter for new line</span>
                  </div>
                  <button onClick={() => setNotice("This is a prototype composer. Sending is intentionally disabled.")} className="rounded-xl bg-[#292720] px-4 py-2.5 text-[11px] font-medium text-white transition hover:bg-[#514b40]">Send ↗</button>
                </div>
              </div>
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                <p className="text-[10px] text-[#aaa49a]">Select any part of your draft to summon Pip ✿</p>
                <button onClick={() => { setMessage(""); setSelectedText(""); setPipVisible(false); }} className="text-[10px] text-[#99948b] hover:text-[#8d75bb]">Clear draft</button>
              </div>
              {notice && <p className="mt-3 rounded-xl bg-[#f2eef8] px-3 py-2 text-xs text-[#8068a9]">{notice}</p>}
            </div>
          </div>

        </section>

      </div>

      {panelOpen && (
        <div className="fixed inset-0 z-50 bg-transparent" onMouseDown={(event) => { if (event.target === event.currentTarget) setPanelOpen(false); }}>
          <section
            style={{
              top: Math.max(12, Math.min(pipPosition.top + 48, window.innerHeight - 600)),
              left: Math.max(12, Math.min(pipPosition.left - 360, window.innerWidth - 452)),
              animation: "pipPop 220ms cubic-bezier(0.2, 0.8, 0.2, 1)"
            }}
            className="pointer-events-auto absolute flex max-h-[min(680px,calc(100vh-24px))] w-[min(440px,calc(100vw-24px))] flex-col overflow-hidden rounded-[24px] border border-[#e9e2ef] bg-[#fffefd] shadow-[0_18px_70px_rgba(48,35,65,0.20)]"
          >
            <div className="flex items-center justify-between border-b border-[#eeeae3] px-5 py-4">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#f1ebf8] text-xl text-[#8d75bb]">✿</div>
                <div>
                  <p className="text-sm font-semibold">SayLess Pip</p>
                  <p className="text-[10px] text-[#aaa49a]">Your quiet communication companion</p>
                </div>
              </div>
              <button onClick={() => setPanelOpen(false)} className="flex h-9 w-9 items-center justify-center rounded-full text-lg text-[#99948b] hover:bg-[#f4f0f7]" aria-label="Close">×</button>
            </div>

            <div className="grid grid-cols-2 border-b border-[#eeeae3] px-5">
              <button onClick={() => setActiveTab("rewrite")} className={`relative py-4 text-xs font-medium ${activeTab === "rewrite" ? "text-[#8d75bb]" : "text-[#99948b]"}`}>✧ &nbsp; Rewrite{activeTab === "rewrite" && <span className="absolute bottom-0 left-0 right-0 h-0.5 rounded-full bg-[#9b83c9]" />}</button>
              <button onClick={() => setActiveTab("memory")} className={`relative py-4 text-xs font-medium ${activeTab === "memory" ? "text-[#8d75bb]" : "text-[#99948b]"}`}>◷ &nbsp; Memory{activeTab === "memory" && <span className="absolute bottom-0 left-0 right-0 h-0.5 rounded-full bg-[#9b83c9]" />}</button>
            </div>

            {activeTab === "rewrite" ? (
              <div className="flex-1 space-y-5 overflow-y-auto p-5">
                <div>
                  <p className="text-[10px] font-semibold tracking-[0.16em] text-[#9b83c9]">LET'S WORK ON THIS</p>
                  <h2 className="mt-2 text-lg font-medium">A better way to say it.</h2>
                  <p className="mt-1 text-xs leading-5 text-[#99948b]">Pip uses the selected text and surrounding conversation to understand what you mean.</p>
                </div>

                <div className="rounded-2xl border border-[#e9e5dd] bg-[#faf9f6] p-4">
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-[10px] font-semibold tracking-wide text-[#aaa49a]">SELECTED TEXT</span>
                    <button onClick={() => { setSelectedText(message); setSelection({ start: 0, end: message.length }); }} className="text-[10px] text-[#8d75bb]">Use full draft</button>
                  </div>
                  <p className="whitespace-pre-wrap text-xs leading-6 text-[#625d55]">{selectedText || "Select a sentence in your message composer to get started."}</p>
                </div>

                <div>
                  <label className="mb-2 block text-[11px] font-medium text-[#77736d]">How should it sound?</label>
                  <div className="flex flex-wrap gap-2">
                    {tones.map((item) => <button key={item} onClick={() => setTone(item)} className={`rounded-full border px-3 py-2 text-[10px] transition ${tone === item ? "border-[#a58dca] bg-[#f3eef9] text-[#8068a9]" : "border-[#e9e5dd] bg-white text-[#89847b] hover:border-[#c9b8df]"}`}>{item}</button>)}
                  </div>
                </div>

                <div className="rounded-2xl border border-[#e9e5dd] p-4">
                  <div className="mb-3 flex items-center justify-between">
                    <span className="text-[11px] font-medium">Language bridge</span>
                    <span className="text-[10px] text-[#8d75bb]">文 ✧</span>
                  </div>
                  <div className="grid grid-cols-[1fr_24px_1fr] items-center gap-2">
                    <div className="rounded-xl bg-[#faf9f6] p-3">
                      <p className="text-[9px] text-[#aaa49a]">MY LANGUAGE</p>
                      <p className="mt-1 text-xs font-medium">Auto-detect</p>
                    </div>
                    <span className="text-center text-sm text-[#9b83c9]">→</span>
                    <div className="rounded-xl bg-[#f5f0fa] p-2.5">
                      <p className="text-[9px] text-[#9b83c9]">THEIR LANGUAGE</p>
                      <select value={language} onChange={(event) => setLanguage(event.target.value)} className="mt-1 w-full bg-transparent text-xs font-medium text-[#6f5b91] outline-none">
                        {languages.map((item) => <option key={item}>{item}</option>)}
                      </select>
                    </div>
                  </div>
                  <p className="mt-2 text-[10px] leading-5 text-[#aaa49a]">Your meaning stays the same. The wording adapts naturally.</p>
                </div>

                <button onClick={makeDemoRewrite} disabled={loading || !selectedText.trim()} className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#8d75bb] px-4 py-3.5 text-xs font-medium text-white transition hover:bg-[#765da8] disabled:cursor-not-allowed disabled:opacity-40">{loading ? "Finding the right words..." : "✧  Rewrite with context"}</button>

                {rewritten && (
                  <div className="space-y-3">
                    <div className="rounded-2xl border border-[#d9cbea] bg-white p-4">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-semibold tracking-wide text-[#8d75bb]">YOUR REWRITE</span>
                        <span className="rounded-full bg-[#f2eef8] px-2 py-1 text-[9px] text-[#8d75bb]">Ready to review</span>
                      </div>
                      <p className="mt-3 whitespace-pre-wrap text-xs leading-6 text-[#49443e]">{rewritten}</p>
                      <p className="mt-3 border-t border-[#f0edf3] pt-3 text-[10px] leading-5 text-[#99948b]">{rewriteReason}</p>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <button onClick={insertRewrite} className="rounded-xl bg-[#292720] px-3 py-3 text-[11px] font-medium text-white hover:bg-[#514b40]">Insert rewrite ↗</button>
                      <button onClick={regenerate} disabled={loading} className="rounded-xl border border-[#d9cbea] bg-white px-3 py-3 text-[11px] font-medium text-[#8068a9] hover:bg-[#f7f3fb]">↻ Regenerate</button>
                    </div>
                    <button onClick={copyRewrite} className="w-full rounded-xl border border-[#e9e5dd] px-3 py-2.5 text-[10px] text-[#77736d] hover:bg-[#faf9f6]">{copied ? "Copied ✓" : "Copy rewrite"}</button>
                    <p className="text-center text-[9px] text-[#aaa49a]">Your original message stays untouched until you insert the rewrite.</p>
                  </div>
                )}
                <p className="text-center text-[9px] leading-5 text-[#b0aaa1]">Prototype output for now · Real contextual Gemini rewriting is our next step.</p>
              </div>
            ) : (
              <div className="flex-1 space-y-5 overflow-y-auto p-5">
                <div>
                  <p className="text-[10px] font-semibold tracking-[0.16em] text-[#9b83c9]">YOUR QUIET MEMORY</p>
                  <h2 className="mt-2 text-lg font-medium">Things worth remembering.</h2>
                  <p className="mt-1 text-xs leading-5 text-[#99948b]">Keep track of commitments and follow-ups across your conversations.</p>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-2xl bg-[#f5f0fa] p-4">
                    <p className="text-[10px] text-[#8d75bb]">PENDING</p>
                    <p className="mt-1 text-2xl font-medium text-[#6f5b91]">{pendingCount}</p>
                  </div>
                  <div className="rounded-2xl bg-[#faf9f6] p-4">
                    <p className="text-[10px] text-[#99948b]">COMPLETED</p>
                    <p className="mt-1 text-2xl font-medium text-[#625d55]">{reminders.length - pendingCount}</p>
                  </div>
                </div>

                <button onClick={() => setShowAddReminder(!showAddReminder)} className="w-full rounded-xl border border-dashed border-[#cdbde0] bg-[#faf8fc] px-4 py-3 text-xs font-medium text-[#8068a9] hover:bg-[#f5f0fa]">＋ Add a commitment</button>

                {showAddReminder && (
                  <div className="space-y-3 rounded-2xl border border-[#e9e5dd] p-4">
                    <div>
                      <label className="mb-1.5 block text-[10px] text-[#99948b]">PERSON</label>
                      <input value={person} onChange={(event) => setPerson(event.target.value)} placeholder="Who is this with?" className="w-full rounded-xl border border-[#e9e5dd] bg-[#faf9f6] px-3 py-2.5 text-xs outline-none focus:border-[#bba8d5]" />
                    </div>
                    <div>
                      <label className="mb-1.5 block text-[10px] text-[#99948b]">WHAT DID YOU COMMIT TO?</label>
                      <input value={task} onChange={(event) => setTask(event.target.value)} placeholder="e.g. Send the updated campaign report" className="w-full rounded-xl border border-[#e9e5dd] bg-[#faf9f6] px-3 py-2.5 text-xs outline-none focus:border-[#bba8d5]" />
                    </div>
                    <div>
                      <label className="mb-1.5 block text-[10px] text-[#99948b]">WHEN?</label>
                      <input type="datetime-local" value={date} onChange={(event) => setDate(event.target.value)} className="w-full rounded-xl border border-[#e9e5dd] bg-[#faf9f6] px-3 py-2.5 text-xs outline-none focus:border-[#bba8d5]" />
                    </div>
                    <div className="flex gap-2">
                      <button onClick={addReminder} disabled={!task.trim() || !date} className="flex-1 rounded-xl bg-[#8d75bb] px-3 py-2.5 text-xs font-medium text-white disabled:opacity-40">Save reminder</button>
                      <button onClick={() => setShowAddReminder(false)} className="rounded-xl border border-[#e9e5dd] px-3 py-2.5 text-xs text-[#77736d]">Cancel</button>
                    </div>
                  </div>
                )}

                <div>
                  <div className="mb-3 flex items-center justify-between">
                    <p className="text-[11px] font-medium">Your commitments</p>
                    <span className="text-[10px] text-[#aaa49a]">{reminders.length} saved</span>
                  </div>
                  {reminders.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-[#e5dfeb] px-4 py-8 text-center">
                      <div className="text-2xl text-[#b7a4d2]">◷</div>
                      <p className="mt-2 text-xs font-medium text-[#77736d]">A little space for what matters.</p>
                      <p className="mt-1 text-[10px] leading-5 text-[#aaa49a]">Your saved commitments and follow-ups will appear here.</p>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {reminders.map((item) => (
                        <div key={item.id} className={`rounded-2xl border p-4 ${item.completed ? "border-[#e9e5dd] bg-[#faf9f6] opacity-65" : "border-[#e8e0f0] bg-white"}`}>
                          <div className="flex items-start gap-3">
                            <button onClick={() => toggleReminder(item.id)} className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border text-[10px] ${item.completed ? "border-[#9b83c9] bg-[#9b83c9] text-white" : "border-[#cbbbdc] text-transparent hover:bg-[#f2eef8]"}`}>✓</button>
                            <div className="min-w-0 flex-1">
                              <p className={`text-xs font-medium leading-5 ${item.completed ? "line-through text-[#99948b]" : "text-[#4d4841]"}`}>{item.task}</p>
                              <p className="mt-1 text-[10px] text-[#99948b]">With {item.person}</p>
                              <p className="mt-2 text-[10px] text-[#8d75bb]">{new Date(item.date).toLocaleString()}</p>
                              {!item.completed && <button onClick={() => draftFollowUp(item)} className="mt-3 rounded-lg border border-[#e5dcef] px-3 py-2 text-[10px] text-[#8068a9] hover:bg-[#f7f3fb]">Draft a follow-up ↗</button>}
                            </div>
                            <button onClick={() => setReminders((current) => current.filter((reminder) => reminder.id !== item.id))} className="text-sm text-[#c0b9ae] hover:text-red-400" aria-label="Delete reminder">×</button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
                <p className="text-center text-[9px] leading-5 text-[#b0aaa1]">Prototype memory is saved in this browser. Cross-device sync and smart detection come later.</p>
              </div>
            )}
          </section>
        </div>
      )}
    </main>
  );
}
