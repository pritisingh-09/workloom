const serverInput = document.getElementById("server");
const status = document.getElementById("status");
const saveButton = document.getElementById("save");

chrome.storage.local.get(["apiBaseUrl"], (settings) => {
  serverInput.value = settings.apiBaseUrl || "";
});

saveButton.addEventListener("click", async () => {
  const url = serverInput.value.trim().replace(/\/+$/, "");

  if (!url || !/^https:\/\/.+/i.test(url)) {
    status.textContent = "Please enter a valid HTTPS server URL.";
    return;
  }

  try {
    await chrome.storage.local.set({ apiBaseUrl: url });
    status.textContent = "Connection URL saved successfully!";
  } catch {
    status.textContent = "Unable to save. Please try again.";
  }
});
