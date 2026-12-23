import { NextResponse } from "next/server";
import { GoogleGenAI } from "@google/genai";
import AdmZip from "adm-zip";
import mammoth from "mammoth";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { normalizeDesignEvidence } from "@/lib/klarity/normalize";

const MAX_FILES = 10;
const MAX_FILE_SIZE = 10 * 1024 * 1024;
const MAX_TOTAL_SIZE = 30 * 1024 * 1024;
const MAX_TEXT_PER_FILE = 80_000;
const MAX_TOTAL_TEXT = 250_000;

const MAX_ZIP_ENTRIES = 50;
const MAX_ZIP_ENTRY_SIZE = 5 * 1024 * 1024;
const MAX_ZIP_EXPANDED_SIZE = 25 * 1024 * 1024;
const MAX_PROCESSED_FILES = 50;

const SUPPORTED_EXTENSIONS = new Set([
  ".json",
  ".css",
  ".scss",
  ".sass",
  ".pdf",
  ".docx",
  ".md",
  ".markdown",
  ".txt",
  ".png",
  ".jpg",
  ".jpeg",
  ".webp",
  ".js",
  ".jsx",
  ".ts",
  ".tsx",
  ".html",
  ".svg",
  ".zip",
]);

type EvidenceCategory =
  | "color"
  | "typography"
  | "spacing"
  | "radius"
  | "shadow"
  | "token"
  | "component"
  | "guideline"
  | "source";

type DesignEvidence = {
  id: string;
  category: EvidenceCategory;
  name: string;
  value: string;
  sourceFile: string;
  confidence: "high" | "medium" | "low";
  extractionMethod: "deterministic" | "ai" | "source-text";
};

type ProcessedFile = {
  fileName: string;
  fileType: string;
  status: "processed" | "needs_ai" | "failed";
  extractedText: string;
  evidence: DesignEvidence[];
  message?: string;
};

type ProcessingContext = {
  totalExtractedText: number;
  processedCount: number;
};

function getExtension(fileName: string) {
  const index = fileName.lastIndexOf(".");
  return index >= 0 ? fileName.slice(index).toLowerCase() : "";
}

function cleanText(value: string, limit = MAX_TEXT_PER_FILE) {
  return value
    .replace(/\u0000/g, "")
    .replace(/\r\n/g, "\n")
    .replace(/[ \t]+\n/g, "\n")
    .trim()
    .slice(0, limit);
}

function makeEvidence(
  category: EvidenceCategory,
  name: string,
  value: string,
  sourceFile: string,
  confidence: DesignEvidence["confidence"] = "high",
  extractionMethod: DesignEvidence["extractionMethod"] = "deterministic"
): DesignEvidence {
  return {
    id: `${sourceFile}:${category}:${name}:${value}`.slice(0, 500),
    category,
    name: name.slice(0, 200),
    value: value.slice(0, 1000),
    sourceFile,
    confidence,
    extractionMethod,
  };
}

function inferCategory(name: string, value: unknown): EvidenceCategory {
  const key = name.toLowerCase();
  const text = String(value).toLowerCase();

  if (
    /color|colour|background|foreground|border-color|accent|primary|secondary/.test(key) ||
    /^#([0-9a-f]{3,8})$/i.test(text) ||
    /^rgba?\(/i.test(text) ||
    /^hsla?\(/i.test(text)
  ) {
    return "color";
  }

  if (/font|typography|line-height|letter-spacing|text-size/.test(key)) {
    return "typography";
  }

  if (/spacing|padding|margin|gap|space/.test(key)) {
    return "spacing";
  }

  if (/radius|rounded/.test(key)) {
    return "radius";
  }

  if (/shadow|elevation/.test(key)) {
    return "shadow";
  }

  if (/component|button|input|card|modal|navigation/.test(key)) {
    return "component";
  }

  return "token";
}

function extractCssEvidence(
  source: string,
  fileName: string
): DesignEvidence[] {
  const evidence: DesignEvidence[] = [];

  const variablePattern = /(--[\w-]+)\s*:\s*([^;{}]+)\s*;/g;
  let match: RegExpExecArray | null;

  while ((match = variablePattern.exec(source)) !== null) {
    const name = match[1].trim();
    const value = match[2].trim();

    evidence.push(
      makeEvidence(
        inferCategory(name, value),
        name,
        value,
        fileName
      )
    );
  }

  const fontPattern = /(?<![-\w])font-family\s*:\s*([^;{}]+)/gi;

  while ((match = fontPattern.exec(source)) !== null) {
    evidence.push(
      makeEvidence(
        "typography",
        "font-family",
        match[1].trim(),
        fileName
      )
    );
  }

  const selectorPattern = /([^{}]+)\s*\{([^{}]*)\}/g;

  while ((match = selectorPattern.exec(source)) !== null) {
    const selector = match[1].trim();

    if (
      selector.length < 100 &&
      !selector.startsWith("@") &&
      !selector.includes(":root")
    ) {
      const properties = match[2].trim();

      if (properties) {
        evidence.push(
          makeEvidence(
            "component",
            selector,
            properties.slice(0, 500),
            fileName,
            "medium",
            "source-text"
          )
        );
      }
    }
  }

  return evidence;
}


function extractSourceEvidence(
  source: string,
  fileName: string
): DesignEvidence[] {
  const evidence: DesignEvidence[] = [];
  const seen = new Set<string>();

  function add(
    category: EvidenceCategory,
    name: string,
    value: string
  ) {
    const key = `${category}:${name}:${value}`;
    if (seen.has(key)) return;
    seen.add(key);
    evidence.push(
      makeEvidence(category, name, value, fileName, "medium", "source-text")
    );
  }

  const tokens = source.match(
    /(?:[A-Za-z0-9_-]+:)*(?:bg|text|border|ring|outline|fill|stroke)-(?:\[[^\]\s]+\]|[a-z][a-z0-9-]*)/g
  ) || [];

  const standardColors =
    /^(white|black|transparent|current|inherit|slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)(?:-\d{2,3})?$/;

  for (const token of tokens) {
    const base = token.split(":").pop() || token;
    const match = base.match(
      /^(bg|text|border|ring|outline|fill|stroke)-(.+)$/
    );
    if (!match) continue;

    const [, prefix, value] = match;
    const isArbitraryColor =
      /^\[(?:#(?:[0-9a-f]{3,8})|rgba?\(|hsla?\()/i.test(value);

    if (isArbitraryColor || standardColors.test(value)) {
      add("color", `${prefix}-color`, value);
    }
  }

  const classTokens = source.match(
    /(?:[A-Za-z0-9_-]+:)*(?:p[xytrbl]?|m[xytrbl]?|gap(?:-[xy])?)-(?:\[[^\]\s]+\]|[a-z0-9./-]+)/g
  ) || [];

  for (const token of classTokens) {
    const base = token.split(":").pop() || token;
    const match = base.match(
      /^(p[xytrbl]?|m[xytrbl]?|gap(?:-[xy])?)-(.+)$/
    );
    if (match && match[2] !== "auto") add("spacing", match[1], match[2]);
  }

  const typographyPatterns = [
    {
      pattern: /(?:[A-Za-z0-9_-]+:)*text-(xs|sm|base|lg|[2-9]xl|\[(?:-?\d*\.?\d+(?:px|rem|em|vw|vh|%)|clamp\([^\]]+\)|var\(--[\w-]+\))\])/g,
      name: "font-size",
    },
    {
      pattern: /(?:[A-Za-z0-9_-]+:)*font-(thin|extralight|light|normal|medium|semibold|bold|extrabold|black)/g,
      name: "font-weight",
    },
    {
      pattern: /(?:[A-Za-z0-9_-]+:)*leading-([A-Za-z0-9.[\]/-]+)/g,
      name: "line-height",
    },
    {
      pattern: /(?:[A-Za-z0-9_-]+:)*tracking-([A-Za-z0-9.[\]/-]+)/g,
      name: "letter-spacing",
    },
  ];

  for (const item of typographyPatterns) {
    let match: RegExpExecArray | null;
    while ((match = item.pattern.exec(source)) !== null) {
      add("typography", item.name, match[1]);
    }
  }

  const radiusPattern =
    /(?:[A-Za-z0-9_-]+:)*rounded(?:-(none|sm|md|lg|xl|2xl|3xl|full|\[[^\]\s]+\]))?/g;

  let radiusMatch: RegExpExecArray | null;
  while ((radiusMatch = radiusPattern.exec(source)) !== null) {
    add("radius", "border-radius", radiusMatch[1] || "default");
  }

  const shadowPattern =
    /(?:[A-Za-z0-9_-]+:)*shadow(?:-(none|sm|md|lg|xl|2xl|\[[^\]\s]+\]))?/g;

  let shadowMatch: RegExpExecArray | null;
  while ((shadowMatch = shadowPattern.exec(source)) !== null) {
    add("shadow", "box-shadow", shadowMatch[1] || "default");
  }

  const componentPattern =
    /<(button|input|textarea|select|nav|header|aside|main|section|form)\b/gi;

  let componentMatch: RegExpExecArray | null;
  while ((componentMatch = componentPattern.exec(source)) !== null) {
    const name = componentMatch[1].toLowerCase();
    add("component", "html-element", name);
  }

  return evidence;
}


function extractMarkdownEvidence(
  source: string,
  fileName: string
): DesignEvidence[] {
  const evidence: DesignEvidence[] = [];
  const colorPattern =
    /\b([^:\n]{1,60}?(?:color|colour)[^:\n]{0,30})\s*:\s*(#[0-9a-fA-F]{3,8})\b/gi;

  let match: RegExpExecArray | null;

  while ((match = colorPattern.exec(source)) !== null) {
    const name = match[1].trim().replace(/^[-*\s]+/, "");
    evidence.push(makeEvidence("color", name, match[2], fileName));
  }

  const fontPattern =
    /\bUse\s+([A-Za-z][A-Za-z0-9 -]*?)\s+for\s+(?:all|interface|body|heading)/gi;

  while ((match = fontPattern.exec(source)) !== null) {
    evidence.push(
      makeEvidence("typography", "font-family", match[1].trim(), fileName)
    );
  }

  const weightPattern =
    /\b(headings?|body text|interface text)\b.{0,80}\b(regular|normal|medium|semibold|bold|extrabold|light)\s+weight/gi;

  while ((match = weightPattern.exec(source)) !== null) {
    evidence.push(
      makeEvidence(
        "typography",
        `${match[1].toLowerCase()}-weight`,
        match[2].toLowerCase(),
        fileName
      )
    );
  }

  const radiusPattern =
    /\b(buttons?|cards?|inputs?|modals?|dialogs?)\s*:\s*(\d+(?:\.\d+)?\s*px)\s+border radius\b/gi;

  while ((match = radiusPattern.exec(source)) !== null) {
    evidence.push(
      makeEvidence(
        "radius",
        `${match[1].toLowerCase().replace(/s$/, "")}-border-radius`,
        match[2].replace(/\s+/g, ""),
        fileName
      )
    );
  }

  const scalePattern =
    /\b(?:use|follow|maintain)\s+(?:a\s+)?(\d+(?:\.\d+)?\s*px)\s+spacing scale\b/i;

  const scaleMatch = source.match(scalePattern);
  if (scaleMatch) {
    evidence.push(
      makeEvidence(
        "spacing",
        "spacing-scale",
        scaleMatch[1].replace(/\s+/g, ""),
        fileName
      )
    );
  }

  const paddingPattern =
    /\b(?:standard\s+)?page padding\s+(?:is|:)\s*(\d+(?:\.\d+)?\s*px)\b/i;

  const paddingMatch = source.match(paddingPattern);
  if (paddingMatch) {
    evidence.push(
      makeEvidence(
        "spacing",
        "page-padding",
        paddingMatch[1].replace(/\s+/g, ""),
        fileName
      )
    );
  }

  return evidence;
}

function extractJsonEvidence(
  source: string,
  fileName: string
): DesignEvidence[] {
  const parsed: unknown = JSON.parse(source);
  const evidence: DesignEvidence[] = [];
  const seen = new Set<string>();

  function add(name: string, value: unknown) {
    const text = String(value).trim();
    if (!text) return;

    const category = inferCategory(name, value);
    const key = name.toLowerCase();
    const isColor =
      /^#([0-9a-f]{3,8})$/i.test(text) ||
      /^rgba?\(/i.test(text) ||
      /^hsla?\(/i.test(text);

    const isDimension =
      /^-?\d+(?:\.\d+)?(px|rem|em|%|vw|vh)$/i.test(text);

    const isDesignProperty =
      category !== "token" ||
      isColor ||
      (isDimension && /spacing|padding|margin|gap|space|radius|rounded|width|height|size/i.test(key));

    if (!isDesignProperty) return;

    const item = makeEvidence(category, name, text, fileName);
    if (seen.has(item.id)) return;

    seen.add(item.id);
    evidence.push(item);
  }

  function walk(value: unknown, path: string, depth: number) {
    if (depth > 10 || evidence.length >= 500) return;

    if (typeof value === "string" || typeof value === "number") {
      add(path || "value", value);
      return;
    }

    if (Array.isArray(value)) {
      value.slice(0, 100).forEach((item, index) => {
        walk(item, `${path}[${index}]`, depth + 1);
      });
      return;
    }

    if (value && typeof value === "object") {
      Object.entries(value as Record<string, unknown>)
        .slice(0, 200)
        .forEach(([key, child]) => {
          walk(child, path ? `${path}.${key}` : key, depth + 1);
        });
    }
  }

  walk(parsed, "", 0);
  return evidence;
}

async function extractPdf(buffer: Buffer) {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");

  const workerPath = resolve(
    process.cwd(),
    "node_modules/pdfjs-dist/legacy/build/pdf.worker.mjs"
  );

  pdfjs.GlobalWorkerOptions.workerSrc =
    pathToFileURL(workerPath).href;

  const pdf = await pdfjs.getDocument({
    data: new Uint8Array(buffer),
    useSystemFonts: true,
  }).promise;

  const pages: string[] = [];

  for (
    let pageNumber = 1;
    pageNumber <= pdf.numPages;
    pageNumber++
  ) {
    const page = await pdf.getPage(pageNumber);
    const content = await page.getTextContent();

    const pageText = content.items
      .filter(
        (item): item is typeof item & { str: string } =>
          "str" in item
      )
      .map((item) => item.str)
      .join(" ");

    pages.push(`Page ${pageNumber}\n${pageText}`);

    if (pages.join("\n").length >= MAX_TEXT_PER_FILE) {
      break;
    }
  }

  return pages.join("\n\n");
}
function getImageMimeType(extension: string) {
  const mimeTypes: Record<string, string> = {
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".webp": "image/webp",
  };

  return mimeTypes[extension];
}

async function analyseImage(
  fileName: string,
  buffer: Buffer
): Promise<string> {
  const apiKey = process.env.GEMINI_API_KEY;

  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not configured.");
  }

  const extension = getExtension(fileName);
  const mimeType = getImageMimeType(extension);

  if (!mimeType) {
    throw new Error("Unsupported image format.");
  }

  const ai = new GoogleGenAI({ apiKey });

  const response = await ai.models.generateContent({
    model: "gemini-3.5-flash-lite",
    contents: [
      {
        role: "user",
        parts: [
          {
            text: `Analyse this design-system or product UI screenshot.

File: ${fileName}

Extract only information supported by the visible image.

Identify:
1. Visible colours and approximate HEX values where reasonably clear.
2. Typography styles, hierarchy and font characteristics.
3. Layout, spacing and alignment patterns.
4. Components such as buttons, inputs, cards, navigation, tables and dialogs.
5. Repeated visual patterns and design conventions.
6. Visible states such as hover, disabled, error or empty states, only when actually shown.
7. Any visible design inconsistencies.

Return concise structured text with these headings:
COLOURS
TYPOGRAPHY
LAYOUT AND SPACING
COMPONENTS
DESIGN PATTERNS
POTENTIAL INCONSISTENCIES

Clearly label visually estimated values as approximate.
Never invent hidden interactions, design tokens or unseen content.`,
          },
          {
            inlineData: {
              mimeType,
              data: buffer.toString("base64"),
            },
          },
        ],
      },
    ],
    config: {
      temperature: 0.2,
    },
  });

  const result = response.text?.trim();

  if (!result) {
    throw new Error("Gemini returned no image analysis.");
  }

  return cleanText(result);
}


function extractImageEvidence(
  description: string,
  fileName: string
): DesignEvidence[] {
  const evidence: DesignEvidence[] = [];
  const seen = new Set<string>();
  let section = "";

  const headings = [
    "COLOURS",
    "TYPOGRAPHY",
    "LAYOUT AND SPACING",
    "COMPONENTS",
    "DESIGN PATTERNS",
    "POTENTIAL INCONSISTENCIES",
  ];

  function add(category: EvidenceCategory, name: string, value: string) {
    const key = `${category}:${name}:${value}`.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    evidence.push(
      makeEvidence(category, name, value, fileName, "medium", "ai")
    );
  }

  const nonEvidenceLabels = [
    "HIERARCHY:",
    "FILTERS/INPUTS:",
    "ACTION BUTTONS:",
    "INPUTS & CONTROLS:",
  ];

  for (const rawLine of description.split("\n")) {
    const line = rawLine.trim().replace(/^[-*#\d.)\s]+/, "").trim();
    if (!line) continue;

    const heading = line.toUpperCase();
    if (headings.includes(heading)) {
      section = heading;
      continue;
    }

    if (nonEvidenceLabels.includes(heading)) continue;

    if (section === "COLOURS") {
      const matches = [...line.matchAll(/#[0-9a-fA-F]{3,8}\b/g)];
      if (!matches.length) continue;

      const prefix = line.slice(0, matches[0].index).trim();
      const name = prefix
        .replace(/[():]/g, " ")
        .replace(/\bapprox(?:imately)?\b/gi, "")
        .replace(/\s+/g, " ")
        .trim() || "Observed color";

      const values = [...new Set(matches.map((m) => m[0].toUpperCase()))];
      add("color", name, values.join(" / "));
      continue;
    }

    if (section === "TYPOGRAPHY") {
      add(
        "typography",
        line.split(":")[0].trim() || "Typography",
        line
      );
      continue;
    }

    if (section === "LAYOUT AND SPACING") {
      if (/^\s*[^:]+:\s*$/.test(line)) continue;

      if (/\b(spacing|padding|gap|margin)\b/i.test(line)) {
        add("spacing", "Observed spacing", line);
        const measurements = [...line.matchAll(
          /(\d+(?:\.\d+)?)\s*(px|rem|em)\b/gi
        )];
        for (const match of measurements) {
          add("spacing", "Spacing measurement", `${match[1]}${match[2]}`);
        }
      } else {
        add("guideline", "Layout observation", line);
      }
      continue;
    }

    if (section === "COMPONENTS") {
      if (/^[^:]+:\s*$/.test(line)) continue;
      add(
        "component",
        line.split(":")[0].trim() || "Component",
        line
      );
      continue;
    }

    if (section === "DESIGN PATTERNS") {
      add("guideline", "Design pattern", line);
      continue;
    }

    if (section === "POTENTIAL INCONSISTENCIES") {
      add("guideline", "Potential inconsistency", line);
    }
  }

  return evidence;
}

async function processFile(
  fileName: string,
  buffer: Buffer,
  context: ProcessingContext,
  allowZip = true
): Promise<ProcessedFile[]> {
  const extension = getExtension(fileName);

  if (!SUPPORTED_EXTENSIONS.has(extension)) {
    throw new Error(`Unsupported file format: ${extension || "unknown"}.`);
  }

  if (buffer.length === 0) {
    throw new Error(`${fileName} is empty.`);
  }

  if (extension !== ".zip" && buffer.length > MAX_FILE_SIZE) {
    throw new Error(`${fileName} exceeds the 10 MB file limit.`);
  }

  if (extension === ".zip") {
    if (!allowZip) {
      throw new Error("Nested ZIP archives are not supported.");
    }

    if (
      buffer.length < 4 ||
      buffer[0] !== 0x50 ||
      buffer[1] !== 0x4b
    ) {
      throw new Error(`${fileName} is not a valid ZIP archive.`);
    }

    const zip = new AdmZip(buffer);
    const entries = zip.getEntries().filter((entry) => !entry.isDirectory);

    if (entries.length > MAX_ZIP_ENTRIES) {
      throw new Error(
        `${fileName} contains more than ${MAX_ZIP_ENTRIES} files.`
      );
    }

    const results: ProcessedFile[] = [];
    let expandedSize = 0;

    for (const entry of entries) {
      if (context.processedCount >= MAX_PROCESSED_FILES) {
        throw new Error("The upload contains too many files to process.");
      }

      const entryName = entry.entryName.replace(/\\/g, "/");

      if (
        entryName.startsWith("/") ||
        /^[a-zA-Z]:/.test(entryName) ||
        entryName.split("/").includes("..") ||
        entryName.includes("\0")
      ) {
        continue;
      }

      // Skip Unix symbolic links.
      const unixMode = (entry.header.attr >>> 16) & 0o170000;
      if (unixMode === 0o120000) continue;

      const entryExtension = getExtension(entryName);

      if (
        !SUPPORTED_EXTENSIONS.has(entryExtension) ||
        entryExtension === ".zip"
      ) {
        continue;
      }

      if (entry.header.size > MAX_ZIP_ENTRY_SIZE) {
        continue;
      }

      expandedSize += entry.header.size;

      if (expandedSize > MAX_ZIP_EXPANDED_SIZE) {
        throw new Error(
          `${fileName} exceeds the 25 MB expanded ZIP limit.`
        );
      }

      const entryBuffer = entry.getData();

      if (entryBuffer.length > MAX_ZIP_ENTRY_SIZE) {
        continue;
      }

      context.processedCount++;

      try {
        const extracted = await processFile(
          `${fileName} / ${entryName}`,
          entryBuffer,
          context,
          false
        );

        results.push(...extracted);
      } catch (error) {
        results.push({
          fileName: `${fileName} / ${entryName}`,
          fileType: entryExtension.slice(1).toUpperCase(),
          status: "failed",
          extractedText: "",
          evidence: [],
          message:
            error instanceof Error
              ? error.message
              : "Unable to process this archive entry.",
        });
      }
    }

    if (results.length === 0) {
      throw new Error(
        `${fileName} did not contain any supported files.`
      );
    }

    return results;
  }

  if ([".png", ".jpg", ".jpeg", ".webp"].includes(extension)) {
    try {
      const description = await analyseImage(fileName, buffer);

      const evidence = extractImageEvidence(description, fileName);

      return [{
        fileName,
        fileType: extension.slice(1).toUpperCase(),
        status: "processed",
        extractedText: `VISUAL DESIGN ANALYSIS:\n${description}`,
        evidence,
      }];
    } catch (error) {
      return [{
        fileName,
        fileType: extension.slice(1).toUpperCase(),
        status: "needs_ai",
        extractedText: "",
        evidence: [],
        message:
          error instanceof Error
            ? error.message
            : "Image analysis is currently unavailable.",
      }];
    }
  }

  let extractedText = "";
  let evidence: DesignEvidence[] = [];

  switch (extension) {
    case ".json": {
      const source = buffer.toString("utf8");
      const parsed = JSON.parse(source);

      extractedText = JSON.stringify(parsed, null, 2);
      evidence = extractJsonEvidence(source, fileName);
      break;
    }

    case ".css":
    case ".scss":
    case ".sass": {
      extractedText = buffer.toString("utf8");
      evidence = extractCssEvidence(extractedText, fileName);
      break;
    }

    case ".txt":
    case ".md":
    case ".markdown":
    case ".js":
    case ".jsx":
    case ".ts":
    case ".tsx":
    case ".html":
    case ".svg": {
      extractedText = buffer.toString("utf8");

      if (
        extension === ".txt" ||
        extension === ".md" ||
        extension === ".markdown"
      ) {
        evidence = extractMarkdownEvidence(extractedText, fileName);
      }

      if ([".js", ".jsx", ".ts", ".tsx", ".html", ".svg"].includes(extension)) {
        evidence = [
          makeEvidence(
            "source",
            "Source file",
            `${extension.slice(1).toUpperCase()} source content extracted`,
            fileName,
            "high",
            "source-text"
          ),
        ];

        if ([".js", ".jsx", ".ts", ".tsx"].includes(extension)) {
          evidence.push(...extractSourceEvidence(extractedText, fileName));
        }

        if (extension === ".html" || extension === ".svg") {
          evidence.push(...extractCssEvidence(extractedText, fileName));
        }
      }

      break;
    }

    case ".docx": {
      const result = await mammoth.extractRawText({ buffer });
      extractedText = result.value;
      evidence = extractMarkdownEvidence(extractedText, fileName);
      break;
    }

    case ".pdf": {
      extractedText = await extractPdf(buffer);
      evidence = extractMarkdownEvidence(extractedText, fileName);
      break;
    }

    default:
      throw new Error(`Processing is not available for ${extension}.`);
  }

  extractedText = cleanText(extractedText);

  if (!extractedText) {
    throw new Error(`${fileName} contains no extractable text.`);
  }

  context.totalExtractedText += extractedText.length;

  if (context.totalExtractedText > MAX_TOTAL_TEXT) {
    throw new Error(
      "Combined extracted content exceeds the 250,000 character limit."
    );
  }

  return [{
    fileName,
    fileType: extension.slice(1).toUpperCase(),
    status: "processed",
    extractedText,
    evidence,
  }];
}

export async function POST(request: Request) {
  try {
    const formData = await request.formData();
    const uploadedFiles = formData.getAll("files");
    const figmaUrlValue = formData.get("figmaUrl");

    if (uploadedFiles.length === 0) {
      return NextResponse.json(
        { error: "Please select at least one file." },
        { status: 400 }
      );
    }

    if (uploadedFiles.length > MAX_FILES) {
      return NextResponse.json(
        { error: `You can upload a maximum of ${MAX_FILES} files.` },
        { status: 400 }
      );
    }

    const files = uploadedFiles.filter(
      (item): item is File => item instanceof File
    );

    if (files.length !== uploadedFiles.length) {
      return NextResponse.json(
        { error: "One or more uploaded items are invalid." },
        { status: 400 }
      );
    }

    let totalSize = 0;
    const context: ProcessingContext = {
      totalExtractedText: 0,
      processedCount: 0,
    };

    const processedFiles: ProcessedFile[] = [];

    for (const file of files) {
      if (!file.name || file.name.length > 255) {
        return NextResponse.json(
          { error: "A file has an invalid name." },
          { status: 400 }
        );
      }

      if (file.size === 0) {
        return NextResponse.json(
          { error: `${file.name} is empty.` },
          { status: 400 }
        );
      }

      if (file.size > MAX_FILE_SIZE) {
        return NextResponse.json(
          { error: `${file.name} exceeds the 10 MB file limit.` },
          { status: 413 }
        );
      }

      totalSize += file.size;

      if (totalSize > MAX_TOTAL_SIZE) {
        return NextResponse.json(
          { error: "Combined upload size exceeds 30 MB." },
          { status: 413 }
        );
      }

      const extension = getExtension(file.name);

      if (!SUPPORTED_EXTENSIONS.has(extension)) {
        return NextResponse.json(
          { error: `${file.name} has an unsupported file format.` },
          { status: 400 }
        );
      }

      const buffer = Buffer.from(await file.arrayBuffer());
      context.processedCount++;

      try {
        const results = await processFile(
          file.name,
          buffer,
          context
        );

        processedFiles.push(...results);
      } catch (error) {
        processedFiles.push({
          fileName: file.name,
          fileType: extension.slice(1).toUpperCase(),
          status: "failed",
          extractedText: "",
          evidence: [],
          message:
            error instanceof Error
              ? error.message
              : "Unable to process this file.",
        });
      }
    }

    const figmaUrl =
      typeof figmaUrlValue === "string"
        ? figmaUrlValue.trim()
        : "";

    let validFigmaUrl: string | null = null;

    if (figmaUrl) {
      try {
        const parsedUrl = new URL(figmaUrl);

        if (
          parsedUrl.protocol === "https:" &&
          (parsedUrl.hostname === "figma.com" ||
            parsedUrl.hostname.endsWith(".figma.com"))
        ) {
          validFigmaUrl = parsedUrl.toString();
        } else {
          return NextResponse.json(
            { error: "Please provide a valid HTTPS Figma URL." },
            { status: 400 }
          );
        }
      } catch {
        return NextResponse.json(
          { error: "Please provide a valid Figma URL." },
          { status: 400 }
        );
      }
    }

    const extractedText = processedFiles
      .filter((file) => file.status === "processed")
      .map(
        (file) =>
          `FILE: ${file.fileName}\nTYPE: ${file.fileType}\n\n${file.extractedText}`
      )
      .join("\n\n---\n\n");

    const evidence = processedFiles.flatMap((file) => file.evidence);
    const normalized = normalizeDesignEvidence(evidence);
    const successfulFiles = processedFiles.filter(
      (file) => file.status === "processed"
    ).length;

    const failedFiles = processedFiles.filter(
      (file) => file.status === "failed"
    ).length;

    const imagesPending = processedFiles.filter(
      (file) => file.status === "needs_ai"
    ).length;

    return NextResponse.json({
      success: successfulFiles > 0 || imagesPending > 0,
      files: processedFiles,
      extractedText,
      evidence,
      normalized,
      figma: validFigmaUrl
        ? {
            url: validFigmaUrl,
            status: "pending_integration",
          }
        : null,
      summary: {
        filesReceived: files.length,
        filesProcessed: successfulFiles,
        imagesPending,
        failedFiles,
        extractedCharacters: extractedText.length,
        evidenceCount: evidence.length,
        normalization: normalized.summary,
        figmaLinksReceived: validFigmaUrl ? 1 : 0,
      },
    });
  } catch (error) {
    console.error("Klarity ingestion error:", error);

    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Unable to process uploaded files.",
      },
      { status: 500 }
    );
  }
}
