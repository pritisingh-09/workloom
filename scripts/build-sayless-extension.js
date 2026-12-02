const fs = require("fs");
const path = require("path");
const AdmZip = require("adm-zip");

const extensionDir = path.join(process.cwd(), "extension");
const outputDir = path.join(process.cwd(), "public", "downloads");
const outputFile = path.join(outputDir, "SayLess-Chrome-Extension.zip");

const requiredFiles = [
  "manifest.json",
  "background.js",
  "content.js",
  "popup.html",
  "popup.js"
];

for (const file of requiredFiles) {
  if (!fs.existsSync(path.join(extensionDir, file))) {
    throw new Error(`Missing extension file: ${file}`);
  }
}

const manifest = JSON.parse(
  fs.readFileSync(path.join(extensionDir, "manifest.json"), "utf8")
);

if (manifest.manifest_version !== 3) {
  throw new Error("Manifest V3 is required.");
}

fs.mkdirSync(outputDir, { recursive: true });

const zip = new AdmZip();

for (const file of fs.readdirSync(extensionDir)) {
  const fullPath = path.join(extensionDir, file);

  if (fs.statSync(fullPath).isFile()) {
    zip.addLocalFile(fullPath);
  } else if (file === "icons") {
    zip.addLocalFolder(fullPath, "icons");
  }
}

zip.writeZip(outputFile);

console.log("SayLess Chrome Extension ZIP created successfully!");
console.log(`Location: ${outputFile}`);
