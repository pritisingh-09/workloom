const DEFAULT_SERVER = "https://workloom-psi.vercel.app";

const input = document.getElementById("server");
const saveButton = document.getElementById("save");
const status = document.getElementById("status");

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

chrome.storage.local.get({ serverUrl: DEFAULT_SERVER }, (result) => {
  input.value = normalizeServer(result.serverUrl) || DEFAULT_SERVER;
});

saveButton.addEventListener("click", () => {
  const serverUrl = normalizeServer(input.value);

  if (!serverUrl) {
    status.textContent = "Enter a valid server URL, for example http://localhost:3000";
    return;
  }

  chrome.storage.local.set({ serverUrl }, () => {
    input.value = serverUrl;
    status.textContent = `Saved. Pip will use ${serverUrl}`;
  });
});
