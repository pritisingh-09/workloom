
import { NextResponse } from "next/server";
import { GoogleGenAI } from "@google/genai";
import mammoth from "mammoth";
import AdmZip from "adm-zip";
import * as XLSX from "xlsx";

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
});

async function analyseImage(fileName: string, buffer: Buffer) {
  if (!process.env.GEMINI_API_KEY) {
    throw new Error("Gemini API key is not configured. Image analysis is unavailable.");
  }

  const extension = fileName.slice(fileName.lastIndexOf(".")).toLowerCase();

  const mimeTypes: Record<string, string> = {
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".webp": "image/webp",
  };

  const mimeType = mimeTypes[extension];

  if (!mimeType) {
    throw new Error("Unsupported image format.");
  }

  const response = await ai.models.generateContent({
    model: "gemini-3.5-flash-lite",
    contents: [
      {
        role: "user",
        parts: [
          {
            text: `Analyse this image for a product usability testing exercise.

File name: ${fileName}

Describe only what is visibly present. Pay particular attention to:
- Screens, pages, interfaces and UI components
- Navigation, buttons, forms, labels and visible text
- Layout, hierarchy, spacing, visual consistency and accessibility cues
- Error messages, empty states, confusing elements or potential usability barriers
- Any visible workflow or product context

If this is not a product interface, describe its actual contents accurately.
Do not invent text, interactions, functionality or details that cannot be seen.
Clearly distinguish observations from potential usability concerns.
Return a concise but useful structured description for an AI product usability simulation.`,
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

  const description = response.text?.trim();

  if (!description) {
    throw new Error(`Gemini could not analyse ${fileName}.`);
  }

  return cleanText(description);
}

const MAX_FILES = 10;
const MAX_FILE_SIZE = 10 * 1024 * 1024;
const MAX_TOTAL_SIZE = 30 * 1024 * 1024;
const MAX_TEXT_PER_FILE = 100_000;
const MAX_TOTAL_TEXT = 300_000;

const MAX_ZIP_ENTRIES = 20;
const MAX_ZIP_ENTRY_SIZE = 5 * 1024 * 1024;
const MAX_ZIP_EXPANDED_SIZE = 20 * 1024 * 1024;

const SUPPORTED_EXTENSIONS = new Set([
  ".pdf",
  ".docx",
  ".txt",
  ".md",
  ".csv",
  ".json",
  ".xlsx",
  ".pptx",
  ".zip",
  ".png",
  ".jpg",
  ".jpeg",
  ".webp",
]);

type ProcessedFile = {
  fileName: string;
  fileType: string;
  status: "processed" | "image_pending" | "failed";
  extractedText: string;
  message?: string;
};

function getExtension(fileName: string) {
  const lastDot = fileName.lastIndexOf(".");
  return lastDot >= 0
    ? fileName.slice(lastDot).toLowerCase()
    : "";
}

function cleanText(value: string) {
  return value
    .replace(/\u0000/g, "")
    .replace(/\r\n/g, "\n")
    .replace(/[ \t]+\n/g, "\n")
    .trim()
    .slice(0, MAX_TEXT_PER_FILE);
}

function decodeXml(value: string) {
  return value
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, code: string) =>
      String.fromCodePoint(Number(code))
    )
    .replace(/&#x([0-9a-f]+);/gi, (_, code: string) =>
      String.fromCodePoint(parseInt(code, 16))
    );
}

async function extractPptx(buffer: Buffer) {
  const zip = new AdmZip(buffer);

  const slides = zip
    .getEntries()
    .filter((entry) =>
      /^ppt\/slides\/slide\d+\.xml$/i.test(entry.entryName)
    )
    .sort((a, b) => {
      const aNumber = Number(
        a.entryName.match(/slide(\d+)\.xml/i)?.[1] || 0
      );
      const bNumber = Number(
        b.entryName.match(/slide(\d+)\.xml/i)?.[1] || 0
      );

      return aNumber - bNumber;
    });

  const output: string[] = [];

  for (let index = 0; index < slides.length; index++) {
    const xml = slides[index].getData().toString("utf8");

    const text = Array.from(
      xml.matchAll(/<a:t(?:\s[^>]*)?>([\s\S]*?)<\/a:t>/g)
    )
      .map((match) => decodeXml(match[1]))
      .join(" ");

    if (text.trim()) {
      output.push(`Slide ${index + 1}\n${text}`);
    }
  }

  return cleanText(output.join("\n\n"));
}

async function extractDocument(
  fileName: string,
  buffer: Buffer,
  allowZip = true
): Promise<ProcessedFile[]> {
  const extension = getExtension(fileName);

  if (!SUPPORTED_EXTENSIONS.has(extension)) {
    throw new Error(`Unsupported file format: ${extension || "unknown"}`);
  }

  if (buffer.length > MAX_FILE_SIZE && extension !== ".zip") {
    throw new Error(`${fileName} exceeds the 10 MB file limit.`);
  }

  if ([".png", ".jpg", ".jpeg", ".webp"].includes(extension)) {
    const description = await analyseImage(fileName, buffer);

    return [
      {
        fileName,
        fileType: extension.slice(1).toUpperCase(),
        status: "processed",
        extractedText: `VISUAL IMAGE ANALYSIS:\n${description}`,
        message: "Image successfully analysed by Gemini.",
      },
    ];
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
    const entries = zip
      .getEntries()
      .filter((entry) => !entry.isDirectory);

    if (entries.length > MAX_ZIP_ENTRIES) {
      throw new Error(
        `${fileName} contains too many files. Maximum: ${MAX_ZIP_ENTRIES}.`
      );
    }

    const results: ProcessedFile[] = [];
    let expandedSize = 0;

    for (const entry of entries) {
      const entryName = entry.entryName.replace(/\\/g, "/");

      if (
        entryName.startsWith("/") ||
        entryName.split("/").includes("..") ||
        entryName.includes("\0")
      ) {
        continue;
      }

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
          `${fileName} exceeds the ZIP extraction size limit.`
        );
      }

      const entryBuffer = entry.getData();

      if (entryBuffer.length > MAX_ZIP_ENTRY_SIZE) {
        continue;
      }

      try {
        const extracted = await extractDocument(
          entryName,
          entryBuffer,
          false
        );

        results.push(...extracted);
      } catch {
        results.push({
          fileName: entryName,
          fileType: entryExtension.slice(1).toUpperCase(),
          status: "failed",
          extractedText: "",
          message: "This archive entry could not be processed.",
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

  let extractedText = "";

  switch (extension) {
    case ".txt":
    case ".md":
      extractedText = buffer.toString("utf8");
      break;

    case ".json": {
      const parsed = JSON.parse(buffer.toString("utf8"));
      extractedText = JSON.stringify(parsed, null, 2);
      break;
    }

    case ".csv":
    case ".xlsx": {
      const workbook = XLSX.read(buffer, {
        type: "buffer",
        cellDates: true,
      });

      const sections: string[] = [];

      for (const sheetName of workbook.SheetNames) {
        const sheet = workbook.Sheets[sheetName];

        const csv = XLSX.utils.sheet_to_csv(sheet);

        sections.push(
          `Sheet: ${sheetName}\n${csv}`
        );
      }

      extractedText = sections.join("\n\n");
      break;
    }

    case ".docx": {
      const result = await mammoth.extractRawText({
        buffer,
      });

      extractedText = result.value;
      break;
    }

    case ".pdf": {
      const pdfjs = await import(
        "pdfjs-dist/legacy/build/pdf.mjs"
      );

      const pdf = await pdfjs.getDocument({
        data: new Uint8Array(buffer),
        useSystemFonts: true,
      }).promise;

      const pages: string[] = [];

      try {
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

          if (
            pages.join("\n").length >= MAX_TEXT_PER_FILE
          ) {
            break;
          }
        }
      } finally {
        await pdf.cleanup();
      }

      extractedText = pages.join("\n\n");
      break;
    }

    case ".pptx":
      extractedText = await extractPptx(buffer);
      break;

    default:
      throw new Error(`Processing is not available for ${extension}.`);
  }

  extractedText = cleanText(extractedText);

  if (!extractedText) {
    throw new Error(
      `${fileName} did not contain extractable text.`
    );
  }

  return [
    {
      fileName,
      fileType: extension.slice(1).toUpperCase(),
      status: "processed",
      extractedText,
    },
  ];
}

export async function POST(request: Request) {
  try {
    const formData = await request.formData();
    const files = formData.getAll("files");

    if (files.length === 0) {
      return NextResponse.json(
        { error: "Please select at least one file." },
        { status: 400 }
      );
    }

    if (files.length > MAX_FILES) {
      return NextResponse.json(
        { error: `You can upload a maximum of ${MAX_FILES} files.` },
        { status: 400 }
      );
    }

    let totalSize = 0;
    let totalExtractedText = 0;

    const processedFiles: ProcessedFile[] = [];

    for (const item of files) {
      if (!(item instanceof File)) {
        return NextResponse.json(
          { error: "Invalid file upload." },
          { status: 400 }
        );
      }

      if (!item.name || item.name.length > 255) {
        return NextResponse.json(
          { error: "A file has an invalid name." },
          { status: 400 }
        );
      }

      if (item.size === 0) {
        return NextResponse.json(
          { error: `${item.name} is empty.` },
          { status: 400 }
        );
      }

      if (item.size > MAX_FILE_SIZE) {
        return NextResponse.json(
          { error: `${item.name} exceeds the 10 MB file limit.` },
          { status: 413 }
        );
      }

      totalSize += item.size;

      if (totalSize > MAX_TOTAL_SIZE) {
        return NextResponse.json(
          { error: "Combined upload size exceeds 30 MB." },
          { status: 413 }
        );
      }

      const extension = getExtension(item.name);

      if (!SUPPORTED_EXTENSIONS.has(extension)) {
        return NextResponse.json(
          {
            error: `${item.name} has an unsupported file format.`,
          },
          { status: 400 }
        );
      }

      const buffer = Buffer.from(await item.arrayBuffer());

      const results = await extractDocument(
        item.name,
        buffer
      );

      for (const result of results) {
        totalExtractedText += result.extractedText.length;

        if (totalExtractedText > MAX_TOTAL_TEXT) {
          return NextResponse.json(
            {
              error:
                "Extracted content exceeds the 300,000 character limit. Please upload fewer or smaller documents.",
            },
            { status: 413 }
          );
        }

        processedFiles.push(result);
      }
    }

    const extractedText = processedFiles
      .filter((file) => file.status === "processed")
      .map(
        (file) =>
          `FILE: ${file.fileName}\nTYPE: ${file.fileType}\n\n${file.extractedText}`
      )
      .join("\n\n---\n\n");

    const images = processedFiles
      .filter((file) => file.status === "image_pending")
      .map((file) => ({
        fileName: file.fileName,
        fileType: file.fileType,
        status: file.status,
      }));

    return NextResponse.json({
      success: true,
      files: processedFiles,
      extractedText,
      images,
      summary: {
        filesReceived: files.length,
        filesProcessed: processedFiles.filter(
          (file) => file.status === "processed"
        ).length,
        imagesPending: images.length,
        failedFiles: processedFiles.filter(
          (file) => file.status === "failed"
        ).length,
        extractedCharacters: extractedText.length,
      },
    });
  } catch (error) {
    console.error("SimUser upload error:", error);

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
