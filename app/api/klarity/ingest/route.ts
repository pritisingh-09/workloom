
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
const MAX_EVIDENCE_PER_FILE = 300;

const SUPPORTED_EXTENSIONS = new Set([
  ".json", ".css", ".scss", ".sass", ".pdf", ".docx",
  ".md", ".markdown", ".txt", ".png", ".jpg", ".jpeg",
  ".webp", ".js", ".jsx", ".ts", ".tsx", ".html", ".svg", ".zip",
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

/**
 * Retains only the remaining portion of the shared text budget.
 * Evidence extraction happens before this function, so evidence is preserved
 * even when the text budget is exhausted.
 */
function retainWithinTextBudget(
  value: string,
  context: ProcessingContext
) {
  const remaining = Math.max(
    0,
    MAX_TOTAL_TEXT - context.totalExtractedText
  );

  const text = value.slice(0, remaining);
  context.totalExtractedText += text.length;

  return {
    text,
    truncated: text.length < value.length,
  };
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

function addUniqueEvidence(
  evidence: DesignEvidence[],
  seen: Set<string>,
  item: DesignEvidence
) {
  if (evidence.length >= MAX_EVIDENCE_PER_FILE) return;
  if (seen.has(item.id)) return;

  seen.add(item.id);
  evidence.push(item);
}

function inferCategory(
  name: string,
  value: unknown
): EvidenceCategory {
  const key = name.toLowerCase();
  const text = String(value).trim().toLowerCase();

  if (
    /(^|[-_.])(color|colour|background|foreground|border-color|accent|primary|secondary|surface|success|warning|error|danger|info)([-_.]|$)/.test(key) ||
    /^#([0-9a-f]{3,8})$/i.test(text) ||
    /^rgba?\(/i.test(text) ||
    /^hsla?\(/i.test(text)
  ) {
    return "color";
  }

  if (
    /font|typography|line-height|letter-spacing|text-size|font-size|font-weight|typeface/.test(key)
  ) {
    return "typography";
  }

  if (/spacing|padding|margin|gap|space/.test(key)) {
    return "spacing";
  }

  if (/radius|rounded/.test(key)) return "radius";
  if (/shadow|elevation/.test(key)) return "shadow";

  if (
    /component|button|input|card|modal|navigation|navbar|table|dialog|dropdown|select/.test(key)
  ) {
    return "component";
  }

  return "token";
}

function isValidColor(value: string) {
  const text = value.trim();

  return (
    /^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(text) ||
    /^rgba?\(\s*[\d.%]+\s*,\s*[\d.%]+\s*,\s*[\d.%]+/i.test(text) ||
    /^hsla?\(\s*[\d.%]+\s*,/i.test(text) ||
    /^(transparent|currentColor)$/i.test(text)
  );
}

function isValidDimension(value: string) {
  return /^-?\d+(?:\.\d+)?(?:px|rem|em|%|vw|vh|ch)$/i.test(
    value.trim()
  );
}

/* -------------------------------------------------------------------------- */
/* CSS / SCSS / SASS EXTRACTION                                               */
/* -------------------------------------------------------------------------- */

function extractCssEvidence(
  source: string,
  fileName: string
): DesignEvidence[] {
  const evidence: DesignEvidence[] = [];
  const seen = new Set<string>();

  // Extract CSS custom properties with their theme scope preserved.
  const selectorPattern = /([^{}]+)\s*\{([^{}]*)\}/g;
  let match: RegExpExecArray | null;

  while ((match = selectorPattern.exec(source)) !== null) {
    const selector = match[1].trim();
    const properties = match[2];

    if (!selector || !properties) continue;

    const isDarkTheme =
      /(?:^|[\s,])(?:html|body)?\.dark\b/i.test(selector) ||
      /\[data-theme\s*=\s*["']dark["']\]/i.test(selector);

    const isLightTheme =
      /:root\b/i.test(selector) && !isDarkTheme;

    const themeSuffix = isDarkTheme
      ? " [dark]"
      : isLightTheme
        ? " [light]"
        : "";

    const variablePattern = /(--[\w-]+)\s*:\s*([^;{}]+)\s*;/g;
    let variableMatch: RegExpExecArray | null;

    while ((variableMatch = variablePattern.exec(properties)) !== null) {
      const name = variableMatch[1].trim();
      const value = variableMatch[2].trim();

      if (!value || value.length > 200) continue;

      const category = inferCategory(name, value);
      if (category === "token") continue;

      addUniqueEvidence(
        evidence,
        seen,
        makeEvidence(
          category,
          `${name}${themeSuffix}`,
          value,
          fileName
        )
      );
    }

    // Preserve component selector evidence.
    if (
      selector.length > 100 ||
      selector.startsWith("@") ||
      selector.includes(":root") ||
      selector.startsWith("/*")
    ) {
      continue;
    }

    if (
      !/[.#\[]/.test(selector) &&
      !/^(button|input|select|textarea|nav|header|main|aside|section)$/i.test(selector)
    ) {
      continue;
    }

    addUniqueEvidence(
      evidence,
      seen,
      makeEvidence(
        "component",
        selector,
        properties.trim().slice(0, 500),
        fileName,
        "medium",
        "source-text"
      )
    );
  }

  // Preserve Sass variable extraction.
  const sassVariablePattern = /^\s*\$([\w-]+)\s*:\s*([^;]+);/gm;

  while ((match = sassVariablePattern.exec(source)) !== null) {
    const name = `$${match[1].trim()}`;
    const value = match[2].trim();

    if (!value || value.length > 200) continue;

    const category = inferCategory(name, value);
    if (category === "token") continue;

    addUniqueEvidence(
      evidence,
      seen,
      makeEvidence(category, name, value, fileName)
    );
  }

  // Preserve font-family extraction.
  const fontPattern = /(?<![-\w])font-family\s*:\s*([^;{}]+)/gi;

  while ((match = fontPattern.exec(source)) !== null) {
    const value = match[1].trim();
    if (!value || value.length > 150) continue;

    addUniqueEvidence(
      evidence,
      seen,
      makeEvidence("typography", "font-family", value, fileName)
    );
  }

  return evidence;
}

/* -------------------------------------------------------------------------- */
/* SOURCE CODE EXTRACTION                                                     */
/* -------------------------------------------------------------------------- */

/**
 * Remove comments without removing string literals.
 * JSX/TSX Tailwind classes are frequently stored inside quoted strings.
 */
function stripSourceComments(source: string) {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, " ")
    .replace(/^\s*\/\/.*$/gm, " ");
}

function extractSourceEvidence(
  source: string,
  fileName: string
): DesignEvidence[] {
  const evidence: DesignEvidence[] = [];
  const seen = new Set<string>();
  const searchableSource = stripSourceComments(source);

  function add(
    category: EvidenceCategory,
    name: string,
    value: string
  ) {
    const key = `${category}:${name}:${value}`.toLowerCase();

    if (seen.has(key)) return;
    seen.add(key);

    addUniqueEvidence(
      evidence,
      new Set<string>(),
      makeEvidence(
        category,
        name,
        value,
        fileName,
        "medium",
        "source-text"
      )
    );
  }

  const colorTokens =
    searchableSource.match(
      /(?:[A-Za-z0-9_-]+:)*(?:bg|text|border|ring|outline|fill|stroke)-(?:\[[^\]\s]+\]|[a-z][a-z0-9-]*)/g
    ) || [];

  const standardColors =
    /^(white|black|transparent|current|inherit|slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)(?:-\d{2,3})?$/;

  for (const token of colorTokens) {
    const base = token.split(":").pop() || token;
    const match = base.match(
      /^(bg|text|border|ring|outline|fill|stroke)-(.+)$/
    );

    if (!match) continue;

    const [, prefix, value] = match;

    const arbitraryColor =
      /^\[(?:#(?:[0-9a-f]{3,8})|rgba?\(|hsla?\()/i.test(value);

    if (arbitraryColor || standardColors.test(value)) {
      add("color", `${prefix}-color`, value);
    }
  }

  // Extract spacing utilities only at class-token boundaries.
  // This prevents ordinary JS identifiers and icon names from matching.
  const spacingTokenPattern =
    /(?:^|[\s"'`])(?:[A-Za-z0-9_-]+:)*(p[xytrbl]?|m[xytrbl]?|gap(?:-[xy])?)-([a-z0-9./]+|\[[^\]\s]+\])(?=$|[\s"'`])/g;

  let spacingMatch: RegExpExecArray | null;

  while ((spacingMatch = spacingTokenPattern.exec(searchableSource)) !== null) {
    const property = spacingMatch[1];
    const value = spacingMatch[2];

    if (["auto", "px", "full"].includes(value)) continue;

    add("spacing", property, value);
  }

  const typographyPatterns = [
    {
      pattern:
        /(?:[A-Za-z0-9_-]+:)*text-(xs|sm|base|lg|[2-9]xl|\[(?:-?\d*\.?\d+(?:px|rem|em|vw|vh|%)|clamp\([^\]]+\)|var\(--[\w-]+\))\])/g,
      name: "font-size",
    },
    {
      pattern:
        /(?:[A-Za-z0-9_-]+:)*font-(thin|extralight|light|normal|medium|semibold|bold|extrabold|black)/g,
      name: "font-weight",
    },
    {
      pattern:
        /(?:[A-Za-z0-9_-]+:)*leading-([A-Za-z0-9.[\]/-]+)/g,
      name: "line-height",
    },
    {
      pattern:
        /(?:[A-Za-z0-9_-]+:)*tracking-([A-Za-z0-9.[\]/-]+)/g,
      name: "letter-spacing",
    },
  ];

  for (const item of typographyPatterns) {
    let match: RegExpExecArray | null;

    while ((match = item.pattern.exec(searchableSource)) !== null) {
      add("typography", item.name, match[1]);
    }
  }

  const radiusPattern =
    /(?:[A-Za-z0-9_-]+:)*rounded(?:-(none|sm|md|lg|xl|2xl|3xl|full|\[[^\]\s]+\]))?/g;

  let radiusMatch: RegExpExecArray | null;

  while ((radiusMatch = radiusPattern.exec(searchableSource)) !== null) {
    add("radius", "border-radius", radiusMatch[1] || "default");
  }

  const shadowPattern =
    /(?:[A-Za-z0-9_-]+:)*shadow(?:-(none|sm|md|lg|xl|2xl|\[[^\]\s]+\]))?/g;

  let shadowMatch: RegExpExecArray | null;

  while ((shadowMatch = shadowPattern.exec(searchableSource)) !== null) {
    add("shadow", "box-shadow", shadowMatch[1] || "default");
  }

  const componentPattern =
    /<(button|input|textarea|select|nav|header|aside|main|section|form|table)\b/gi;

  let componentMatch: RegExpExecArray | null;

  while ((componentMatch = componentPattern.exec(searchableSource)) !== null) {
    add("component", "html-element", componentMatch[1].toLowerCase());
  }

  // Extract explicit CSS declarations embedded in source files.
  const cssVariablePattern =
    /(--[\w-]+)\s*:\s*([^;{}'"`]+)\s*[;,]/g;

  let variableMatch: RegExpExecArray | null;

  while ((variableMatch = cssVariablePattern.exec(searchableSource)) !== null) {
    const name = variableMatch[1].trim();
    const value = variableMatch[2].trim();
    const category = inferCategory(name, value);

    if (category !== "token" && value.length <= 200) {
      add(category, name, value);
    }
  }

  return evidence;
}

/* -------------------------------------------------------------------------- */
/* MARKDOWN / TXT / DOCX / PDF EXTRACTION                                     */
/* -------------------------------------------------------------------------- */

function extractMarkdownEvidence(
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
    const cleanName = name.trim();
    const cleanValue = value.trim();

    if (!cleanName || !cleanValue || cleanValue.length > 200) return;

    addUniqueEvidence(
      evidence,
      seen,
      makeEvidence(category, cleanName, cleanValue, fileName)
    );
  }

  const lines = source.split(/\r?\n/);

  // Read Markdown tables with Variable | Light | Dark | Role columns.
  for (let index = 0; index < lines.length; index++) {
    const line = lines[index];
    if (!line.includes("|")) continue;

    const cells = line.split("|").map((cell) => cell.trim()).filter(Boolean);
    if (cells.length < 2) continue;

    const headers = cells.map((cell) => cell.toLowerCase());
    const variableIndex = headers.findIndex((cell) =>
      /^(variable|token|name)$/.test(cell)
    );
    const lightIndex = headers.findIndex((cell) =>
      /^(light|default|value)$/.test(cell)
    );
    const darkIndex = headers.findIndex((cell) => cell === "dark");

    if (
      variableIndex !== -1 &&
      lightIndex !== -1 &&
      lines[index + 1]?.includes("---")
    ) {
      index++;

      for (; index + 1 < lines.length; index++) {
        const row = lines[index + 1];
        if (!row.includes("|")) break;

        const values = row.split("|").map((cell) => cell.trim()).filter(Boolean);
        const tokenName = values[variableIndex];

        if (!tokenName || !tokenName.startsWith("--")) {
          continue;
        }

        const lightValue = values[lightIndex];
        if (lightValue && isValidColor(lightValue)) {
          add("color", `${tokenName} [light]`, lightValue.toUpperCase());
        }

        if (darkIndex !== -1) {
          const darkValue = values[darkIndex];
          if (darkValue && isValidColor(darkValue)) {
            add("color", `${tokenName} [dark]`, darkValue.toUpperCase());
          }
        }

      }
    }
  }

  // Explicit colour declarations.
  const colorPattern =
    /^\s*(?:[-*]\s*)?([A-Za-z][\w\s./-]{0,60}?)\s*[:=]\s*(#[0-9a-fA-F]{3,8})\s*$/;

  for (const line of lines) {
    const match = line.match(colorPattern);
    if (!match) continue;

    const value = match[2].toUpperCase();
    if (isValidColor(value)) add("color", match[1].trim(), value);
  }

  // Other common Markdown token tables.
  for (const line of lines) {
    if (!line.includes("|")) continue;

    const cells = line.split("|").map((cell) => cell.trim()).filter(Boolean);
    if (cells.length < 2) continue;
    if (cells.every((cell) => /^:?-{2,}:?$/.test(cell))) continue;

    const first = cells[0];
    const second = cells[1];

    if (
      /color|colour|background|foreground|surface|accent|primary|secondary/i.test(first) &&
      isValidColor(second)
    ) {
      add("color", first, second.toUpperCase());
    } else if (
      /font|typeface|typography/i.test(first) &&
      second.length <= 100
    ) {
      add("typography", first, second);
    } else if (
      /spacing|padding|margin|gap/i.test(first) &&
      (isValidDimension(second) || /^\d+(?:\.\d+)?$/.test(second))
    ) {
      add("spacing", first, second);
    } else if (
      /radius|rounded/i.test(first) &&
      (isValidDimension(second) || /^(none|full|small|medium|large|xs|sm|md|lg|xl)$/i.test(second))
    ) {
      add("radius", first, second);
    }
  }

  // Font-family declarations and prose.
  const fontPatterns = [
    /\bUse\s+([A-Za-z][A-Za-z0-9 ,'-]{0,60}?)\s+for\s+(?:all|interface|body|heading)/gi,
    /^\s*(?:font family|font-family|typeface)\s*:\s*([A-Za-z][A-Za-z0-9 ,'-]{0,80})\s*$/gim,
  ];

  for (const pattern of fontPatterns) {
    let match: RegExpExecArray | null;

    while ((match = pattern.exec(source)) !== null) {
      const value = match[1].trim();

      if (
        value.length > 0 &&
        value.length <= 100 &&
        !/\b(color|colour|canvas|description)\b/i.test(value)
      ) {
        add("typography", "font-family", value);
      }
    }
  }

  const weightPattern =
    /\b(headings?|body text|interface text)\b.{0,80}\b(regular|normal|medium|semibold|bold|extrabold|light)\s+weight/gi;

  let match: RegExpExecArray | null;

  while ((match = weightPattern.exec(source)) !== null) {
    add("typography", `${match[1].toLowerCase()}-weight`, match[2].toLowerCase());
  }

  const radiusPattern =
    /^\s*(?:[-*]\s*)?([A-Za-z][\w -]{0,40})\s*:\s*(\d+(?:\.\d+)?\s*(?:px|rem))\s+border radius\s*$/gim;

  while ((match = radiusPattern.exec(source)) !== null) {
    add("radius", `${match[1].toLowerCase().replace(/s$/, "")}-border-radius`, match[2].replace(/\s+/g, ""));
  }

  const scaleMatch = source.match(
    /\b(?:use|follow|maintain)\s+(?:a\s+)?(\d+(?:\.\d+)?\s*(?:px|rem))\s+spacing scale\b/i
  );

  if (scaleMatch) add("spacing", "spacing-scale", scaleMatch[1].replace(/\s+/g, ""));

  const paddingMatch = source.match(
    /\b(?:standard\s+)?page padding\s+(?:is|:)\s*(\d+(?:\.\d+)?\s*(?:px|rem))\b/i
  );

  if (paddingMatch) add("spacing", "page-padding", paddingMatch[1].replace(/\s+/g, ""));

  // General explicit token declarations, including CSS custom properties.
  const tokenLinePattern =
    /^\s*(?:[-*]\s*)?([A-Za-z][\w./-]{1,60}|--[\w-]{2,60})\s*:\s*(#[0-9a-fA-F]{3,8}|-?\d+(?:\.\d+)?(?:px|rem|em|%)|rgba?\([^)]+\)|hsla?\([^)]+\))\s*$/gim;

  while ((match = tokenLinePattern.exec(source)) !== null) {
    const name = match[1].trim();
    const value = match[2].trim();
    const category = inferCategory(name, value);

    if (category === "token") continue;
    if (category === "color" && !isValidColor(value)) continue;

    add(category, name, value);
  }

  return evidence;
}

function extractJsonEvidence(
  source: string,
  fileName: string
): DesignEvidence[] {
  const parsed: unknown = JSON.parse(source);

  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return [];
  }

  const evidence: DesignEvidence[] = [];
  const seen = new Set<string>();

  function add(
    name: string,
    value: unknown,
    typeHint = ""
  ) {
    if (typeof value !== "string" && typeof value !== "number") return;

    const text = String(value).trim();
    if (!text || text.length > 200) return;

    const type = typeHint.toLowerCase();
    let category = inferCategory(name, text);

    if (type === "color") {
      category = "color";
    } else if (
      /fontfamily|fontweight|fontsize|lineheight|typography/i.test(type)
    ) {
      category = "typography";
    } else if (type === "dimension") {
      category = inferCategory(name, text);
      if (category === "token") category = "spacing";
    } else if (type === "shadow") {
      category = "shadow";
    } else if (type === "border" || type === "borderradius") {
      category = "radius";
    }

    if (category === "token") return;
    if (category === "color" && !isValidColor(text)) return;

    if (
      category === "spacing" &&
      !isValidDimension(text) &&
      !/^(?:none|auto|small|medium|large|xs|sm|md|lg|xl|2xl|\d+)$/i.test(text)
    ) return;

    if (
      category === "radius" &&
      !isValidDimension(text) &&
      !/^(?:none|full|small|medium|large|xs|sm|md|lg|xl|2xl)$/i.test(text)
    ) return;

    if (category === "typography" && text.length > 100) return;

    addUniqueEvidence(
      evidence,
      seen,
      makeEvidence(category, name, text, fileName)
    );
  }

  function walk(
    value: unknown,
    path: string,
    depth: number
  ) {
    if (depth > 12 || evidence.length >= MAX_EVIDENCE_PER_FILE) return;
    if (!value || typeof value !== "object" || Array.isArray(value)) return;

    const record = value as Record<string, unknown>;
    const tokenValue = record["$value"];
    const tokenType =
      typeof record["$type"] === "string" ? record["$type"] : "";

    // W3C Design Tokens: capture the default value.
    if (tokenValue !== undefined) {
      add(path, tokenValue, tokenType);

      // Capture each named mode, such as dark, as separate evidence.
      const extensions = record["$extensions"];

      if (extensions && typeof extensions === "object") {
        const extensionRecord = extensions as Record<string, unknown>;
        const modes = extensionRecord["mode"];

        if (modes && typeof modes === "object" && !Array.isArray(modes)) {
          for (const [modeName, modeValue] of Object.entries(
            modes as Record<string, unknown>
          )) {
            add(`${path} [${modeName}]`, modeValue, tokenType);
          }
        }
      }
    }

    // Continue through nested token groups. Metadata is deliberately skipped.
    for (const [key, child] of Object.entries(record).slice(0, 300)) {
      if (
        key === "$value" ||
        key === "$type" ||
        key === "$description" ||
        key === "$extensions"
      ) continue;

      const nextPath = path ? `${path}.${key}` : key;
      walk(child, nextPath, depth + 1);
    }
  }

  walk(parsed, "", 0);
  return evidence;
}

/* PDF EXTRACTION                                                             */
/* -------------------------------------------------------------------------- */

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

  for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber++) {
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

    if (pages.join("\n").length >= MAX_TEXT_PER_FILE) break;
  }

  return pages.join("\n\n");
}

/* -------------------------------------------------------------------------- */
/* IMAGE ANALYSIS                                                             */
/* -------------------------------------------------------------------------- */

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

  let lastError: unknown;

  // Retry temporary Gemini availability/rate-limit failures.
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const response = await ai.models.generateContent({
        model: "gemini-3.5-flash-lite",
        contents: [
          {
            role: "user",
            parts: [
              {
                text: `Analyse this design-system or product UI screenshot.

File: ${fileName}

Extract only information directly supported by the visible image.

Identify:
1. Visible colours and approximate HEX values only when reasonably clear.
2. Typography styles, hierarchy and font characteristics.
3. Layout, spacing and alignment patterns.
4. Visible components such as buttons, inputs, cards, navigation, tables and dialogs.
5. Repeated visual patterns and design conventions.
6. Visible states such as hover, disabled, error or empty states, only when actually shown.
7. Potential visual inconsistencies.

IMPORTANT:
- Do not invent design tokens.
- Do not treat descriptive words as actual token names.
- Do not invent exact measurements from a screenshot.
- Label estimated colours and measurements as approximate.
- Do not claim interactions that cannot be seen.
- Do not report normal UI patterns as inconsistencies.
- Keep observations concise and specific.
- Do not repeat headings or create additional sections.

Return concise structured text using exactly these headings:

COLOURS
TYPOGRAPHY
LAYOUT AND SPACING
COMPONENTS
DESIGN PATTERNS
POTENTIAL INCONSISTENCIES

Use one observation per line.
Prefer a clear label followed by a colon and its observation.
If a section has no reliable observations, write: None observed.`,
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
    } catch (error) {
      lastError = error;

      const message =
        error instanceof Error ? error.message : String(error);

      const temporaryFailure =
        /503|429|500|UNAVAILABLE|RESOURCE_EXHAUSTED|high demand|temporarily/i.test(
          message
        );

      if (!temporaryFailure || attempt === 3) break;

      await new Promise((resolvePromise) =>
        setTimeout(resolvePromise, attempt * 1500)
      );
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error("Image analysis is currently unavailable.");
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

  function add(
    category: EvidenceCategory,
    name: string,
    value: string
  ) {
    const cleanValue = value.trim();

    if (
      !cleanValue ||
      /^(none observed|none|n\/a)$/i.test(cleanValue)
    ) {
      return;
    }

    const key = `${category}:${name}:${cleanValue}`.toLowerCase();
    if (seen.has(key)) return;

    seen.add(key);

    addUniqueEvidence(
      evidence,
      new Set<string>(),
      makeEvidence(
        category,
        name,
        cleanValue,
        fileName,
        "medium",
        "ai"
      )
    );
  }

  for (const rawLine of description.split("\n")) {
    const line = rawLine
      .trim()
      .replace(/^[-*#\d.)\s]+/, "")
      .trim();

    if (!line) continue;

    const heading = line.replace(/:$/, "").toUpperCase();

    if (headings.includes(heading)) {
      section = heading;
      continue;
    }

    if (/^(none observed|none|n\/a)$/i.test(line)) continue;

    if (section === "COLOURS") {
      const matches = [
        ...line.matchAll(
          /#(?:[0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})\b/g
        ),
      ];

      if (!matches.length) continue;

      const prefix = line
        .slice(0, matches[0].index)
        .replace(/[:()]/g, " ")
        .replace(/\bapprox(?:imately)?\b/gi, "")
        .replace(/\s+/g, " ")
        .trim();

      const values = [
        ...new Set(matches.map((item) => item[0].toUpperCase())),
      ];

      add("color", prefix || "Observed color", values.join(" / "));
      continue;
    }

    if (section === "TYPOGRAPHY") {
      const parts = line.split(":");
      const name =
        parts.length > 1 ? parts[0].trim() : "Typography observation";

      add("typography", name, line);
      continue;
    }

    if (section === "LAYOUT AND SPACING") {
      if (/^[^:]{1,80}:\s*$/.test(line)) continue;

      if (/\b(spacing|padding|gap|margin)\b/i.test(line)) {
        add("spacing", "Observed spacing", line);
      } else {
        add("guideline", "Layout observation", line);
      }

      continue;
    }

    if (section === "COMPONENTS") {
      if (/^[^:]{1,80}:\s*$/.test(line)) continue;

      const parts = line.split(":");
      add("component", parts[0].trim() || "Component observation", line);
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

/* -------------------------------------------------------------------------- */
/* FILE PROCESSING                                                            */
/* -------------------------------------------------------------------------- */

async function processFile(
  fileName: string,
  buffer: Buffer,
  context: ProcessingContext,
  allowZip = true
): Promise<ProcessedFile[]> {
  const extension = getExtension(fileName);

  if (!SUPPORTED_EXTENSIONS.has(extension)) {
    throw new Error(
      `Unsupported file format: ${extension || "unknown"}.`
    );
  }

  if (buffer.length === 0) {
    throw new Error(`${fileName} is empty.`);
  }

  if (extension !== ".zip" && buffer.length > MAX_FILE_SIZE) {
    throw new Error(`${fileName} exceeds the 10 MB file limit.`);
  }

  // ZIP handling.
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

    const entries = zip
      .getEntries()
      .filter((entry) => !entry.isDirectory);

    if (entries.length > MAX_ZIP_ENTRIES) {
      throw new Error(
        `${fileName} contains more than ${MAX_ZIP_ENTRIES} files.`
      );
    }

    const results: ProcessedFile[] = [];
    let expandedSize = 0;

    for (const entry of entries) {
      if (context.processedCount >= MAX_PROCESSED_FILES) {
        results.push({
          fileName,
          fileType: "ZIP",
          status: "failed",
          extractedText: "",
          evidence: [],
          message: "The 50-file processing limit was reached. Remaining archive entries were skipped.",
        });
        break;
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

      const unixMode = (entry.header.attr >>> 16) & 0o170000;
      if (unixMode === 0o120000) continue;

      const entryExtension = getExtension(entryName);

      if (
        !SUPPORTED_EXTENSIONS.has(entryExtension) ||
        entryExtension === ".zip"
      ) {
        continue;
      }

      if (entry.header.size > MAX_ZIP_ENTRY_SIZE) continue;

      expandedSize += entry.header.size;

      if (expandedSize > MAX_ZIP_EXPANDED_SIZE) {
        results.push({
          fileName,
          fileType: "ZIP",
          status: "failed",
          extractedText: "",
          evidence: [],
          message: "The archive exceeds the 25 MB expanded ZIP limit. Remaining entries were skipped.",
        });
        break;
      }

      const entryBuffer = entry.getData();
      if (entryBuffer.length > MAX_ZIP_ENTRY_SIZE) continue;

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
      throw new Error(`${fileName} did not contain any supported files.`);
    }

    return results;
  }

  // Image handling.
  if ([".png", ".jpg", ".jpeg", ".webp"].includes(extension)) {
    try {
      const description = await analyseImage(fileName, buffer);
      const evidence = extractImageEvidence(description, fileName);

      const fullText = `VISUAL DESIGN ANALYSIS:\n${description}`;
      const retained = retainWithinTextBudget(fullText, context);

      return [
        {
          fileName,
          fileType: extension.slice(1).toUpperCase(),
          status: "processed",
          extractedText: retained.text,
          evidence,
          ...(retained.truncated
            ? {
                message:
                  "The retained text was shortened because the combined 250,000-character limit was reached. Extracted design evidence has been preserved.",
              }
            : {}),
        },
      ];
    } catch (error) {
      return [
        {
          fileName,
          fileType: extension.slice(1).toUpperCase(),
          status: "needs_ai",
          extractedText: "",
          evidence: [],
          message:
            error instanceof Error
              ? error.message
              : "Image analysis is currently unavailable.",
        },
      ];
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
    case ".markdown": {
      extractedText = buffer.toString("utf8");
      evidence = extractMarkdownEvidence(extractedText, fileName);
      break;
    }

    case ".js":
    case ".jsx":
    case ".ts":
    case ".tsx": {
      extractedText = buffer.toString("utf8");

      evidence = [
        makeEvidence(
          "source",
          "Source file",
          `${extension.slice(1).toUpperCase()} source content extracted`,
          fileName,
          "high",
          "source-text"
        ),
        ...extractSourceEvidence(extractedText, fileName),
      ];

      break;
    }

    case ".html":
    case ".svg": {
      extractedText = buffer.toString("utf8");

      evidence = [
        makeEvidence(
          "source",
          "Source file",
          `${extension.slice(1).toUpperCase()} source content extracted`,
          fileName,
          "high",
          "source-text"
        ),
        ...extractCssEvidence(extractedText, fileName),
      ];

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

  // Preserve evidence even when the combined text budget is exhausted.
  const retained = retainWithinTextBudget(extractedText, context);

  return [
    {
      fileName,
      fileType: extension.slice(1).toUpperCase(),
      status: "processed",
      extractedText: retained.text,
      evidence,
      ...(retained.truncated
        ? {
            message:
              "The retained text was shortened because the combined 250,000-character limit was reached. Extracted design evidence has been preserved.",
          }
        : {}),
    },
  ];
}

/* -------------------------------------------------------------------------- */
/* API ROUTE                                                                  */
/* -------------------------------------------------------------------------- */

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

    // Validate optional Figma URL.
    const figmaUrl =
      typeof figmaUrlValue === "string"
        ? figmaUrlValue.trim()
        : "";

    let validFigmaUrl: string | null = null;

    if (figmaUrl) {
      try {
        const parsedUrl = new URL(figmaUrl);
        const hostname = parsedUrl.hostname.toLowerCase();

        if (
          parsedUrl.protocol === "https:" &&
          (hostname === "figma.com" ||
            hostname.endsWith(".figma.com"))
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

    const evidence = processedFiles.flatMap(
      (file) => file.evidence
    );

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
        extractedCharacters: context.totalExtractedText,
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
