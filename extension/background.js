chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.action !== "SAYLESS_REWRITE") return;

  (async () => {
    try {
      const settings = await chrome.storage.local.get(["apiBaseUrl"]);
      const apiBaseUrl = (settings.apiBaseUrl || "").trim().replace(/\/+$/, "");

      if (!apiBaseUrl) {
        throw new Error("Connect SayLess to your Workloom server in the extension settings first.");
      }

      const response = await fetch(`${apiBaseUrl}/api/sayless/copilot`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify(message.payload)
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Unable to generate your rewrite.");
      }

      sendResponse({ success: true, data });
    } catch (error) {
      sendResponse({
        success: false,
        error: error instanceof Error ? error.message : "Something went wrong."
      });
    }
  })();

  return true;
});
