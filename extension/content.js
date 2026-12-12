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
        border: 0;
        background: transparent;
        color: #8d75bb;
        font-size: 23px;
        cursor: pointer;
        box-shadow: none;
        display: none;
      }
      #panel {
        position: fixed;
        z-index: 2147483647;
        right: 24px;
        bottom: 24px;
        width: 350px;
        height: min(80vh, 760px);
        max-height: 80vh;
        overflow-y: auto;
        overscroll-behavior: contain;
        padding: 20px;
        border: 1px solid #e8e0ef;
        border-radius: 20px;
        background: #faf9f6;
        color: #292720;
        box-shadow: 0 15px 55px #29272030;
        font: 13px Arial, sans-serif;
        display: none;
      }

      .header {
        display:flex;
        justify-content:space-between;
        align-items:center;
        cursor:grab;
        user-select:none;
        touch-action:none;
        position:sticky;
        top:-20px;
        z-index:10;
        margin:-20px -20px 14px;
        padding:14px 20px 12px;
        background:#faf9f6;
        border-bottom:1px solid #eee8f3;
        border-radius:20px 20px 0 0;
        box-shadow:0 5px 12px #29272008;
      }
      .header:active { cursor:grabbing; }
      .brand-wrap { display:flex; align-items:center; gap:10px; }
      .pip-character {
        position:relative;
        display:inline-flex;
        flex-shrink:0;
        width:34px;
        height:34px;
        align-items:center;
        justify-content:center;
        border-radius:42% 48% 45% 50%;
        background:radial-gradient(circle at 32% 25%, #fff 0%, #e9ddff 27%, #b69be5 65%, #8d75bb 100%);
        box-shadow:inset -4px -5px 8px #70569b55,
                   inset 3px 3px 7px #ffffffcc,
                   0 4px 9px #8068a933;
        animation:pipFloat 4s ease-in-out infinite;
      }
      .pip-character::before {
        content:"";
        position:absolute;
        width:4px;
        height:5px;
        left:10px;
        top:13px;
        border-radius:50%;
        background:#514366;
        box-shadow:10px 0 #514366;
      }
      .pip-character::after {
        content:"";
        position:absolute;
        width:7px;
        height:3px;
        left:14px;
        top:21px;
        border-bottom:1.5px solid #514366;
        border-radius:50%;
      }
      #pip {
        display:none;
        align-items:center;
        justify-content:center;
        padding:0;
        border-radius:16px;
        transition:transform .2s ease, box-shadow .2s ease;
      }
      #pip:hover {
        transform:translateY(-2px) scale(1.04);
        box-shadow:none;
      }
      #pip .pip-character { width:39px; height:39px; }
      @keyframes pipFloat {
        0%, 100% { transform:translateY(0) rotate(-2deg); }
        50% { transform:translateY(-3px) rotate(2deg); }
      }
      @media (prefers-reduced-motion: reduce) {
        .pip-character { animation:none; }
      }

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
      .menu-action {
        display:block;
        width:100%;
        padding:10px;
        border:0;
        border-radius:7px;
        background:white;
        color:#51466b;
        text-align:left;
        font-size:12px;
        cursor:pointer;
      }
      .menu-action:hover { background:#f7f4fb; }
      #actionMenu {
        display:block;
        max-height:0;
        opacity:0;
        overflow:hidden;
        margin-top:0;
        padding:0 5px;
        border:1px solid transparent;
        border-radius:12px;
        background:white;
        transform:translateY(-5px);
        pointer-events:none;
        transition:
          max-height .32s cubic-bezier(.2,.8,.2,1),
          opacity .22s ease,
          transform .28s ease,
          margin .28s ease,
          padding .28s ease,
          border-color .28s ease;
      }
      #actionMenu.open {
        max-height:180px;
        opacity:1;
        margin-top:7px;
        padding:5px;
        border-color:#e4dbea;
        transform:translateY(0);
        pointer-events:auto;
      }
      .menu-action {
        display:flex;
        align-items:center;
        gap:10px;
        min-height:38px;
        text-align:left;
        padding:10px 12px;
        border-radius:8px;
        background:transparent;
        transition:background .18s ease, transform .18s ease;
      }
      .menu-action:hover {
        background:#f5f0fb;
        transform:translateX(3px);
      }
      .menu-chevron {
        display:inline-block;
        transition:transform .25s ease;
      }
      #moreActions[aria-expanded="true"] .menu-chevron {
        transform:rotate(180deg);
      }
      @media (prefers-reduced-motion: reduce) {
        #actionMenu, .menu-action, .menu-chevron {
          transition:none;
        }
      }
      .dark { background:#292720; color:white; }
      #result { display:none; margin-top:15px; }
      #reason { margin:8px 0 12px; color:#898278; line-height:1.5; }
      .buttons { display:flex; gap:8px; margin-top:10px; }
      .buttons button { flex:1; }
      #status { margin-top:10px; color:#8d75bb; font-size:12px; line-height:1.5; }
    </style>

    <button id="pip" title="Ask SayLess"><span class="pip-character" aria-hidden="true"></span></button>

    <section id="panel">
      <div class="header">
        
        <div class="brand-wrap">
          <span class="pip-character" aria-hidden="true"></span>
          <div class="brand">SayLess Pip</div>
        </div>
        <button class="close" id="close">×</button>
      </div>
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

      <button class="action secondary" id="moreActions"
        style="width:100%;margin-top:8px;display:flex;align-items:center;justify-content:space-between"
        aria-expanded="false" aria-controls="actionMenu">
        <span>More actions</span>
        <span class="menu-chevron" aria-hidden="true">⌄</span>
      </button>

      <div id="actionMenu" aria-hidden="true">
        <button class="menu-action" data-mode="grammar">Fix grammar</button>
        <button class="menu-action" data-mode="summarize">Summarize</button>
        <button class="menu-action" data-mode="bullets">Convert to bullets</button>
      </div>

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

    function findEditable(node) {
      let current = node?.nodeType === 1
        ? node
        : node?.parentElement;

      while (current && current !== document.documentElement) {
        const value = current.getAttribute("contenteditable");

        if (
          value === "true" ||
          value === "" ||
          value === "plaintext-only"
        ) {
          return current;
        }

        if (value === "false") return null;

        current = current.parentElement;
      }

      return null;
    }

    const editable =
      findEditable(range.startContainer) ||
      findEditable(range.endContainer) ||
      findEditable(range.commonAncestorContainer);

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

  function refreshSelection() {
    // Keep generated output visible while Pip is displaying a result.
    if ($("panel").style.display === "block" && $("result").style.display === "block") return;

    const details = getSelectionDetails();

    if (!details) {
      if ($("panel").style.display !== "block") hidePip();
      return;
    }

    selectedText = details.text;
    $("selected").value = selectedText;
    $("result").style.display = "none";
    $("status").textContent = "";
    previousRewrite = "";
    showPip(details.x, details.y);
  }

  let selectionCheckPending = false;

  function scheduleSelectionCheck() {
    if (selectionCheckPending) return;
    selectionCheckPending = true;

    setTimeout(() => {
      selectionCheckPending = false;
      refreshSelection();
    }, 40);
  }

  // Mouse selection
  document.addEventListener("mouseup", scheduleSelectionCheck, true);

  // Keyboard selection, including Ctrl+A, Cmd+A, Shift+Arrow,
  // Ctrl+Shift+Arrow and other keyboard selection shortcuts.
  document.addEventListener("keyup", scheduleSelectionCheck, true);

  // Also catch selection changes made by browser and editor shortcuts.
  document.addEventListener("selectionchange", scheduleSelectionCheck, true);

  // Preserve the editor selection when Pip is pressed.
  // Preventing the default pointer action stops Gmail from collapsing
  // the selection before the click handler can open the panel.
  $("pip").addEventListener("pointerdown", (event) => {
    event.preventDefault();
    event.stopPropagation();
  });

  $("pip").addEventListener("click", (event) => {
    event.preventDefault();
    event.stopPropagation();
    $("panel").style.display = "block";
    hidePip();
  });


  $("close").addEventListener("click", () => {
    $("panel").style.display = "none";
  });

  // Drag the complete Pip panel by its header.
  const panel = $("panel");
  const dragHandle = panel.querySelector(".header");
  let draggingPanel = false;
  let dragOffsetX = 0;
  let dragOffsetY = 0;

  dragHandle.addEventListener("pointerdown", (event) => {
    if (event.target.closest("#close")) return;
    if (event.button !== 0) return;

    const rect = panel.getBoundingClientRect();

    panel.style.left = `${rect.left}px`;
    panel.style.top = `${rect.top}px`;
    panel.style.right = "auto";
    panel.style.bottom = "auto";

    dragOffsetX = event.clientX - rect.left;
    dragOffsetY = event.clientY - rect.top;
    draggingPanel = true;

    dragHandle.setPointerCapture(event.pointerId);
    event.preventDefault();
  });

  dragHandle.addEventListener("pointermove", (event) => {
    if (!draggingPanel) return;

    const maxLeft = Math.max(0, window.innerWidth - panel.offsetWidth);
    const maxTop = Math.max(0, window.innerHeight - panel.offsetHeight);

    const left = Math.min(maxLeft, Math.max(0, event.clientX - dragOffsetX));
    const top = Math.min(maxTop, Math.max(0, event.clientY - dragOffsetY));

    panel.style.left = `${left}px`;
    panel.style.top = `${top}px`;
  });

  function stopPanelDrag() {
    draggingPanel = false;
  }

  dragHandle.addEventListener("pointerup", stopPanelDrag);
  dragHandle.addEventListener("pointercancel", stopPanelDrag);

  async function runCopilot(mode = "rewrite") {
    if (!selectedText) return;


    const trigger = mode === "rewrite"
      ? $("rewrite")
      : $("moreActions");

    const originalLabel = mode === "rewrite"
      ? "✧ Rewrite with context"
      : "More actions";

    trigger.disabled = true;
    if (mode === "rewrite") {
      trigger.textContent = "Finding the right words...";
    }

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
        if (mode === "rewrite") {
          trigger.textContent = originalLabel;
        }

        if (chrome.runtime.lastError) {
          console.error("[SayLess] Extension message error:", chrome.runtime.lastError.message);
          $("status").textContent = chrome.runtime.lastError.message;
          return;
        }

        console.log("[SayLess] Copilot response:", {
          success: response?.success,
          error: response?.error,
          hasData: !!response?.data,
          hasRewrite: typeof response?.data?.rewritten === "string",
          rewriteLength: response?.data?.rewritten?.length
        });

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
              : `Source: ${data.detectedLanguage || "Auto-detected"} · Output: ${data.targetLanguage || $("language").value}`;
      }
    );
  }

  $("rewrite").addEventListener("click", () => runCopilot("rewrite"));

  $("moreActions").addEventListener("click", () => {
    const menu = $("actionMenu");
    const isOpen = menu.classList.toggle("open");

    $("moreActions").setAttribute("aria-expanded", String(isOpen));
    menu.setAttribute("aria-hidden", String(!isOpen));
  });

  $("actionMenu").addEventListener("click", (event) => {
    const button = event.target.closest("button[data-mode]");
    if (!button) return;

    $("actionMenu").classList.remove("open");
    $("moreActions").setAttribute("aria-expanded", "false");
    $("actionMenu").setAttribute("aria-hidden", "true");

    runCopilot(button.dataset.mode);
  });

  $("regenerate").addEventListener("click", () => runCopilot("rewrite"));

  $("insert").addEventListener("click", () => {
    const replacement = $("rewritten").value;

    if (!replacement || !activeElement || !activeElement.isConnected || !savedRange) {
      $("status").textContent = "Please select the original text again before inserting.";
      return;
    }

    try {
      if (
        activeElement instanceof HTMLTextAreaElement ||
        activeElement instanceof HTMLInputElement
      ) {
        const { start, end } = savedRange;

        if (
          typeof start !== "number" ||
          typeof end !== "number" ||
          start < 0 ||
          end < start
        ) {
          throw new Error("The original text selection is no longer available.");
        }

        activeElement.focus();
        activeElement.setRangeText(replacement, start, end, "end");
        activeElement.dispatchEvent(new Event("input", { bubbles: true }));
        activeElement.dispatchEvent(new Event("change", { bubbles: true }));

      } else if (savedRange instanceof Range) {
        if (
          !savedRange.startContainer.isConnected ||
          !savedRange.endContainer.isConnected
        ) {
          throw new Error("The original text selection is no longer available.");
        }

        activeElement.focus();

        const range = savedRange.cloneRange();
        range.deleteContents();

        const textNode = document.createTextNode(replacement);
        range.insertNode(textNode);

        const selection = window.getSelection();
        if (selection) {
          selection.removeAllRanges();
          const cursor = document.createRange();
          cursor.setStartAfter(textNode);
          cursor.collapse(true);
          selection.addRange(cursor);
        }

        activeElement.dispatchEvent(new InputEvent("input", {
          bubbles: true,
          inputType: "insertText",
          data: replacement
        }));

      } else {
        throw new Error("This editor does not support direct text insertion.");
      }

      $("status").textContent = "Content inserted. Nothing has been sent.";
      $("result").style.display = "none";

    } catch (error) {
      $("status").textContent =
        error instanceof Error
          ? error.message
          : "Unable to insert the rewrite. Please try again.";
    }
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
