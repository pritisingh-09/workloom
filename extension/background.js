const API_BASE_URL = "https://workloom-psi.vercel.app";

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.action !== "SAYLESS_REWRITE") return;

  (async () => {
    try {
      const response = await fetch(`${API_BASE_URL}/api/sayless/copilot`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify(message.payload)
      });

      const responseText = await response.text();
      let data = {};

      if (responseText.trim()) {
        try {
          data = JSON.parse(responseText);
        } catch {
          throw new Error(
            `The Workloom server returned an unexpected response (${response.status}). Please try again.`
          );
        }
      }

      if (!response.ok) {
        throw new Error(
          data.error || `Workloom request failed (${response.status}).`
        );
      }

      if (!data || typeof data.rewritten !== "string") {
        throw new Error(
          "Workloom returned an incomplete rewrite. Please try again."
        );
      }

      sendResponse({ success: true, data });
    } catch (error) {
      sendResponse({
        success: false,
        error: error instanceof Error
          ? error.message
          : "Unable to connect to Workloom. Please try again."
      });
    }
  })();

  return true;
});
