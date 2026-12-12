const DEFAULT_SERVER = "https://workloom-psi.vercel.app";

// The server URL is whatever the user saved from the extension popup, so the
// same build works against a deployed Workloom or a local development server.
function normalizeServer(raw) {
  const trimmed = String(raw || "").trim();
  if (!trimmed) return "";

  const withProtocol = /^https?:\/\//i.test(trimmed)
    ? trimmed
    : `https://${trimmed}`;

  try {
    return new URL(withProtocol).origin;
  } catch {
    return "";
  }
}

function getServerUrl() {
  return new Promise((resolve) => {
    chrome.storage.local.get({ serverUrl: DEFAULT_SERVER }, (result) => {
      resolve(normalizeServer(result.serverUrl) || DEFAULT_SERVER);
    });
  });
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.action !== "SAYLESS_REWRITE") return;

  (async () => {
    try {
      const serverUrl = await getServerUrl();

      const response = await fetch(`${serverUrl}/api/sayless/copilot`, {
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
          : "Unable to connect to Workloom. Open the Pip popup and check your server URL, then try again."
      });
    }
  })();

  return true;
});
