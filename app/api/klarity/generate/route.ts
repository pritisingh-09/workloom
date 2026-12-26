import { NextResponse } from "next/server";
import { GoogleGenAI } from "@google/genai";

type GenerateRequest = {
  prompt?: unknown;
  designSystem?: unknown;
  previousHtml?: unknown;
};

const MAX_PROMPT_LENGTH = 10_000;
const MAX_DESIGN_CONTEXT_LENGTH = 160_000;
const MAX_PREVIOUS_HTML_LENGTH = 100_000;

function getString(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function cleanGeneratedHtml(value: string): string {
  return value
    .trim()
    .replace(/^```(?:html)?\s*/i, "")
    .replace(/\s*```$/, "")
    .trim();
}

export async function POST(request: Request) {
  try {
    const apiKey = process.env.GEMINI_API_KEY;

    if (!apiKey) {
      return NextResponse.json(
        { error: "GEMINI_API_KEY is not configured." },
        { status: 500 }
      );
    }

    const body = (await request.json()) as GenerateRequest;

    const prompt = getString(body.prompt).trim();
    const previousHtml = getString(body.previousHtml).slice(
      0,
      MAX_PREVIOUS_HTML_LENGTH
    );

    if (!prompt) {
      return NextResponse.json(
        { error: "Describe the product you want to create." },
        { status: 400 }
      );
    }

    if (prompt.length > MAX_PROMPT_LENGTH) {
      return NextResponse.json(
        { error: "Your prompt is too long. Please shorten it and try again." },
        { status: 400 }
      );
    }

    if (!body.designSystem) {
      return NextResponse.json(
        { error: "Upload and analyse a design system before generating a prototype." },
        { status: 400 }
      );
    }

    const designSystemContext = JSON.stringify(body.designSystem).slice(
      0,
      MAX_DESIGN_CONTEXT_LENGTH
    );

    const isIteration = previousHtml.length > 0;

    const instructions = `
You are Klarity, an AI product prototyping assistant.

Your task is to generate a polished, functional product prototype that follows
the user's uploaded design system.

UPLOADED DESIGN SYSTEM:
The following context was extracted from the user's uploaded files. Treat it
as the source of truth for the prototype's visual design.

${designSystemContext}

USER'S PRODUCT IDEA OR REQUEST:
${prompt}

${isIteration ? `
CURRENT PROTOTYPE:
The user is iterating on an existing prototype. Modify the existing prototype
according to the latest request. Preserve all unrelated screens, features,
visual patterns and interactions.

${previousHtml}
` : `
Create a complete first version of the product based on the user's idea.
Make sensible product and UX decisions where details are missing.
`}

DESIGN REQUIREMENTS:
- Follow the uploaded design system as closely as the available evidence allows.
- Reuse its actual colours, typography, spacing, radii, shadows and component
  patterns wherever those are identifiable.
- Respect its layout conventions, navigation patterns, button styles, inputs,
  tables, cards and other documented components.
- Do not replace the uploaded design language with a generic template.
- If the uploaded context contains conflicting values, prefer the most
  consistently supported visual patterns.
- Do not invent a different brand identity.
- Make the prototype visually coherent and responsive.

PROTOTYPE REQUIREMENTS:
- Return one complete, self-contained HTML document.
- Include all CSS inside a style element.
- Include all JavaScript inside a script element.
- Use semantic HTML and accessible labels.
- Implement meaningful interactions for visible controls.
- Use realistic sample content where the user has not provided data.
- Make buttons, navigation, tabs, forms, filters and other visible controls
  work where appropriate.
- Do not use React, JSX, TypeScript, npm packages or build tools.
- Do not depend on external stylesheets, fonts, scripts, APIs or assets.
- Inline SVG is allowed for icons and simple illustrations.
- Do not include explanations, Markdown fences or commentary outside the HTML.

Return only the complete HTML document, beginning with <!DOCTYPE html>.
`;

    const ai = new GoogleGenAI({ apiKey });

    const response = await ai.models.generateContent({
      model: "gemini-3.5-flash-lite",
      contents: instructions,
      config: {
        temperature: 0.3,
      },
    });

    const rawHtml = response.text?.trim();

    if (!rawHtml) {
      throw new Error("Gemini returned an empty prototype.");
    }

    const html = cleanGeneratedHtml(rawHtml);

    if (!/<html[\s>]/i.test(html) || !/<body[\s>]/i.test(html)) {
      throw new Error(
        "The generated prototype was incomplete. Please try generating it again."
      );
    }

    return NextResponse.json({
      success: true,
      html,
      mode: isIteration ? "iteration" : "initial",
    });
  } catch (error) {
    console.error("Klarity prototype generation error:", error);

    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Unable to generate the prototype. Please try again.",
      },
      { status: 500 }
    );
  }
}
