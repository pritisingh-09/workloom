(() => {
  if (window.__sayLessLoaded) return;
  window.__sayLessLoaded = true;

  let activeElement = null;
  let savedRange = null;
  let selectedText = "";
  let fullMessage = "";
  let beforeText = "";
  let afterText = "";
  let previousRewrite = "";

  const tones = [
    "Casual",
    "Professional",
    "Social",
    "Assertive",
    "Polite",
    "Direct",
    "Emojify",
    "Concise",
    "Warm"
  ];

  const languages = [
    "English",
    "Hinglish",

    // Indian languages
    "Hindi",
    "Marathi",
    "Bengali",
    "Tamil",
    "Telugu",
    "Kannada",
    "Malayalam",
    "Gujarati",
    "Punjabi",
    "Odia",
    "Urdu",
    "Assamese",

    // International languages
    "Spanish",
    "French",
    "German",
    "Portuguese",
    "Italian",
    "Dutch",
    "Japanese",
    "Korean",
    "Chinese",
    "Arabic",
    "Russian"
  ];

  const host = document.createElement("div");
  host.id = "sayless-pip-host";
  document.documentElement.appendChild(host);

  const shadow = host.attachShadow({ mode: "open" });

  shadow.innerHTML = `
    <style>
      * { box-sizing: border-box; }
      #pip {
        position: fixed;
        z-index: 2147483647;
        width: 43px;
        height: 43px;
        border-radius: 15px;
        border: 1px solid #d9cbea;
        background: #fff;
        color: #8d75bb;
        font-size: 23px;
        cursor: pointer;
        box-shadow: 0 5px 24px #6e559f40;
        display: none;
      }
      #panel {
        position: fixed;
        z-index: 2147483647;
        right: 24px;
        bottom: 24px;
        width: 350px;
        max-height: 80vh;
        overflow-y: auto;
        padding: 20px;
        border: 1px solid #e8e0ef;
        border-radius: 20px;
        background: #faf9f6;
        color: #292720;
        box-shadow: 0 15px 55px #29272030;
        font: 13px Arial, sans-serif;
        display: none;
      }
      .header { display:flex; justify-content:space-between; align-items:center; }
      .brand { font-size:16px; font-weight:700; }
      .muted { color:#898278; font-size:12px; line-height:1.6; }
      .close { border:0; background:transparent; font-size:20px; cursor:pointer; }
      label { display:block; margin:14px 0 6px; font-weight:600; }
      select, textarea {
        width:100%; padding:10px; border:1px solid #e4dbea;
        border-radius:10px; background:white; color:#292720;
        font:13px Arial,sans-serif;
      }
      textarea { resize:vertical; min-height:75px; line-height:1.5; }
      button.action {
        border:0; border-radius:10px; padding:12px;
        cursor:pointer; font-weight:600; font-size:12px;
      }
      .primary { width:100%; margin-top:14px; background:#8d75bb; color:white; }
      .secondary { background:white; color:#8068a9; border:1px solid #d9cbea !important; }
      .dark { background:#292720; color:white; }
      #result { display:none; margin-top:15px; }
      #reason { margin:8px 0 12px; color:#898278; line-height:1.5; }
      .buttons { display:flex; gap:8px; margin-top:10px; }
      .buttons button { flex:1; }
      #status { margin-top:10px; color:#8d75bb; font-size:12px; line-height:1.5; }
    </style>

    <button id="pip" title="Ask SayLess">✿</button>

    <section id="panel">
      <div class="header">
        <div class="brand">✿ SayLess Pip</div>
        <button class="close" id="close">×</button>
      </div>
      <p class="muted">A little help finding the right words.</p>

      <label>Selected text</label>
      <textarea id="selected" readonly></textarea>

      <label>Tone</label>
      <select id="tone">
        ${tones.map(t => `<option>${t}</option>`).join("")}
      </select>

      <label>Output language</label>
      <select id="language">
        ${languages.map(l => `<option>${l}</option>`).join("")}
      </select>

      <button class="action primary" id="rewrite">✧ Rewrite with context</button>
      <button class="action secondary" id="grammar" style="width:100%;margin-top:8px">✓ Fix grammar</button>
      <button class="action secondary" id="summarize" style="width:100%;margin-top:8px">✧ Summarize</button>
      <button class="action secondary" id="bullets" style="width:100%;margin-top:8px">• Convert to bullets</button>
      <button class="action secondary" id="table" style="width:100%;margin-top:8px">▦ Convert to table</button>

      <div id="result">
        <label>Your rewrite</label>
        <textarea id="rewritten"></textarea>
        <p id="reason"></p>
        <div class="buttons">
          <button class="action dark" id="insert">Insert rewrite</button>
          <button class="action secondary" id="regenerate">↻ Regenerate</button>
        </div>
        <button class="action secondary" id="copy" style="width:100%;margin-top:8px">Copy rewrite</button>
      </div>

      <p id="status"></p>
    </section>
  `;

  const $ = (id) => shadow.getElementById(id);

  function hidePip() {
    $("pip").style.display = "none";
  }

  function showPip(x, y) {
    $("pip").style.left = `${Math.min(x, window.innerWidth - 55)}px`;
    $("pip").style.top = `${Math.min(y, window.innerHeight - 55)}px`;
    $("pip").style.display = "block";
  }

  function getSelectionDetails() {
    const element = document.activeElement;

    if (
      element instanceof HTMLTextAreaElement ||
      (element instanceof HTMLInputElement &&
       ["text", "search", "url", "email", "tel"].includes(element.type))
    ) {
      const start = element.selectionStart;
      const end = element.selectionEnd;
      const text = element.value.slice(start, end).trim();

      if (!text) return null;

      activeElement = element;
      savedRange = { start, end };
      fullMessage = element.value;
      beforeText = element.value.slice(0, start);
      afterText = element.value.slice(end);

      const rect = element.getBoundingClientRect();
      return { text, x: rect.left + 15, y: rect.top + 15 };
    }

    const selection = window.getSelection();
    if (!selection || selection.isCollapsed || !selection.toString().trim()) {
      return null;
    }

    const range = selection.getRangeAt(0);
    const parent = range.commonAncestorContainer;
    const editable = parent.nodeType === 1
      ? parent.closest?.('[contenteditable="true"]')
      : parent.parentElement?.closest('[contenteditable="true"]');

    if (!editable) return null;

    activeElement = editable;
    savedRange = range.cloneRange();
    selectedText = selection.toString().trim();
    fullMessage = editable.innerText || editable.textContent || "";

    const beforeRange = range.cloneRange();
    beforeRange.selectNodeContents(editable);
    beforeRange.setEnd(range.startContainer, range.startOffset);

    const afterRange = range.cloneRange();
    afterRange.selectNodeContents(editable);
    afterRange.setStart(range.endContainer, range.endOffset);

    beforeText = beforeRange.toString();
    afterText = afterRange.toString();

    const rect = range.getBoundingClientRect();
    return { text: selectedText, x: rect.left, y: rect.bottom + 8 };
  }

  document.addEventListener("mouseup", () => {
    setTimeout(() => {
      const details = getSelectionDetails();
      if (!details) {
        hidePip();
        return;
      }

      selectedText = details.text;
      $("selected").value = selectedText;
      $("result").style.display = "none";
      $("status").textContent = "";
      previousRewrite = "";
      showPip(details.x, details.y);
    }, 80);
  }, true);

  document.addEventListener("keyup", (event) => {
    if (["Shift", "ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(event.key)) {
      const details = getSelectionDetails();
      if (details) {
        selectedText = details.text;
        $("selected").value = selectedText;
        showPip(details.x, details.y);
      }
    }
  }, true);

  $("pip").addEventListener("click", () => {
    $("panel").style.display = "block";
    hidePip();
  });

  $("close").addEventListener("click", () => {
    $("panel").style.display = "none";
  });

  async function runCopilot(mode = "rewrite") {
    if (!selectedText) return;

    const trigger = mode === "grammar"
      ? $("grammar")
      : mode === "summarize"
        ? $("summarize")
        : mode === "bullets"
          ? $("bullets")
          : mode === "table"
            ? $("table")
            : $("rewrite");

    const originalLabel = mode === "grammar"
      ? "✓ Fix grammar"
      : mode === "summarize"
        ? "✧ Summarize"
        : mode === "bullets"
          ? "• Convert to bullets"
          : mode === "table"
            ? "▦ Convert to table"
            : "✧ Rewrite with context";

    trigger.disabled = true;
    trigger.textContent = mode === "grammar"
      ? "Correcting grammar..."
      : mode === "summarize"
        ? "Summarizing..."
        : mode === "bullets"
          ? "Creating bullet points..."
          : mode === "table"
            ? "Creating table..."
            : "Finding the right words...";

    $("status").textContent = "Pip is thinking ✿";

    const payload = {
      mode,
      selectedText,
      fullMessage,
      beforeText,
      afterText,
      tone: $("tone").value,
      targetLanguage: $("language").value,
      previousRewrite: mode === "rewrite" ? previousRewrite : ""
    };

    chrome.runtime.sendMessage(
      { action: "SAYLESS_REWRITE", payload },
      (response) => {
        trigger.disabled = false;
        trigger.textContent = originalLabel;

        if (chrome.runtime.lastError) {
          $("status").textContent = chrome.runtime.lastError.message;
          return;
        }

        if (!response?.success) {
          $("status").textContent =
            response?.error || "Unable to process your text. Please try again.";
          return;
        }

        const data = response.data;

        if (mode === "rewrite") {
          previousRewrite = data.rewritten;
        }

        $("rewritten").value = data.rewritten;
        $("reason").textContent = data.reasoning || "";
        $("result").style.display = "block";

        $("status").textContent = mode === "grammar"
          ? `Grammar corrected · ${data.detectedLanguage || "Original language preserved"}`
          : mode === "summarize"
            ? `Summary ready · ${data.detectedLanguage || "Language detected"}`
            : mode === "bullets"
              ? "Bullet points ready"
              : mode === "table"
                ? "Table ready"
                : `Source: ${data.detectedLanguage || "Auto-detected"} · Output: ${data.targetLanguage || $("language").value}`;
      }
    );
  }

  $("rewrite").addEventListener("click", () => runCopilot("rewrite"));
  $("grammar").addEventListener("click", () => runCopilot("grammar"));
  $("summarize").addEventListener("click", () => runCopilot("summarize"));
  $("bullets").addEventListener("click", () => runCopilot("bullets"));
  $("table").addEventListener("click", () => runCopilot("table"));
  $("regenerate").addEventListener("click", () => runCopilot("rewrite"));

  $("insert").addEventListener("click", () => {
    const replacement = $("rewritten").value;
    if (!replacement || !activeElement) return;

    if (
      activeElement instanceof HTMLTextAreaElement ||
      activeElement instanceof HTMLInputElement
    ) {
      activeElement.focus();
      activeElement.setRangeText(
        replacement,
        savedRange.start,
        savedRange.end,
        "end"
      );
    } else if (savedRange instanceof Range) {
      savedRange.deleteContents();
      savedRange.insertNode(document.createTextNode(replacement));
      activeElement.dispatchEvent(new InputEvent("input", {
        bubbles: true,
        inputType: "insertText",
        data: replacement
      }));
    }

    $("status").textContent = "Rewrite inserted. Nothing has been sent.";
    $("result").style.display = "none";
  });

  $("copy").addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText($("rewritten").value);
      $("status").textContent = "Copied to clipboard!";
    } catch {
      $("status").textContent = "Copy was blocked by this website.";
    }
  });
})();
