import { GoogleGenAI } from "@google/genai";
import { NextResponse } from "next/server";

const MODEL = "gemini-3.5-flash-lite";
const LEVELS = ["Beginner", "Intermediate", "Advanced", "Expert"] as const;
const PRIORITIES = ["High", "Medium", "Low"] as const;
const STATUSES = ["Missing", "Weak", "Strong"] as const;

function cleanJSON(text: string) {
  return text.replace(/```json/gi, "").replace(/```/g, "").trim();
}

function isSkillList(value: unknown): value is { name: string; level: string }[] {
  return (
    Array.isArray(value) &&
    value.length <= 20 &&
    value.every(
      (item) =>
        item &&
        typeof item === "object" &&
        typeof (item as { name?: unknown }).name === "string" &&
        (item as { name: string }).name.trim().length > 0 &&
        (item as { name: string }).name.length <= 80 &&
        LEVELS.includes(
          (item as { level?: string }).level as (typeof LEVELS)[number]
        )
    )
  );
}

async function generateJSON(
  ai: GoogleGenAI,
  prompt: string,
  temperature: number
) {
  const response = await ai.models.generateContent({
    model: MODEL,
    contents: prompt,
    config: {
      responseMimeType: "application/json",
      temperature,
    },
  });

  const raw = response.text;

  if (!raw) {
    throw new Error("The AI returned an empty response.");
  }

  return JSON.parse(cleanJSON(raw));
}

// --- Response validators ----------------------------------------------------

function isValidSkillGap(data: any): boolean {
  return (
    data &&
    typeof data === "object" &&
    typeof data.summary === "string" &&
    typeof data.estimatedWeeks === "number" &&
    typeof data.hoursPerWeek === "string" &&
    Array.isArray(data.gaps) &&
    data.gaps.every(
      (gap: any) =>
        gap &&
        typeof gap.area === "string" &&
        typeof gap.youLevel === "number" &&
        typeof gap.neededLevel === "number" &&
        PRIORITIES.includes(gap.priority) &&
        STATUSES.includes(gap.status) &&
        typeof gap.note === "string"
    ) &&
    Array.isArray(data.learningOrder) &&
    data.learningOrder.every((item: any) => typeof item === "string") &&
    Array.isArray(data.milestones) &&
    data.milestones.every(
      (milestone: any) =>
        milestone &&
        typeof milestone.title === "string" &&
        typeof milestone.weeks === "number" &&
        typeof milestone.description === "string"
    )
  );
}

function isValidRoadmap(data: any): boolean {
  return (
    data &&
    typeof data === "object" &&
    typeof data.summary === "string" &&
    typeof data.totalWeeks === "number" &&
    Array.isArray(data.phases) &&
    data.phases.length >= 2 &&
    data.phases.every(
      (phase: any) =>
        phase &&
        typeof phase.title === "string" &&
        typeof phase.weeks === "number" &&
        typeof phase.focus === "string" &&
        Array.isArray(phase.outcomes) &&
        phase.outcomes.every((item: any) => typeof item === "string") &&
        Array.isArray(phase.resources) &&
        phase.resources.every((item: any) => typeof item === "string")
    )
  );
}

function isValidAssessment(data: any): boolean {
  return (
    data &&
    typeof data === "object" &&
    typeof data.skill === "string" &&
    typeof data.level === "string" &&
    Array.isArray(data.questions) &&
    data.questions.length === 10 &&
    data.questions.every(
      (question: any) =>
        question &&
        typeof question.question === "string" &&
        Array.isArray(question.options) &&
        question.options.length === 4 &&
        question.options.every((option: any) => typeof option === "string") &&
        typeof question.answerIndex === "number" &&
        question.answerIndex >= 0 &&
        question.answerIndex < 4 &&
        typeof question.explanation === "string"
    )
  );
}

export async function POST(request: Request) {
  try {
    const apiKey = process.env.GEMINI_API_KEY;

    if (!apiKey) {
      return NextResponse.json(
        { error: "Gemini API key is not configured." },
        { status: 500 }
      );
    }

    const ai = new GoogleGenAI({ apiKey });
    const body = await request.json();
    const action = body?.action;

    // --- SKILL GAP ANALYZER -------------------------------------------------
    if (action === "skillgap") {
      const goal = typeof body.goal === "string" ? body.goal.trim() : "";
      const skills = body.skills;

      if (!goal || goal.length > 200 || !isSkillList(skills)) {
        return NextResponse.json(
          {
            error:
              "Provide a career goal and up to 20 current skills with valid levels.",
          },
          { status: 400 }
        );
      }

      const skillLines = skills
        .map((skill: { name: string; level: string }) => `- ${skill.name}: ${skill.level}`)
        .join("\n");

      const prompt = `
You are an expert career and learning advisor.
Analyse the skill gap between where the learner is now and what the goal requires.

CAREER GOAL: ${goal}

CURRENT SKILLS AND LEVELS:
${skillLines || "- No skills provided"}

Rules:
- Break the goal into 5 to 8 competency areas.
- For every area, score youLevel (0-100) from the current skills and neededLevel (0-100) for the goal.
- priority is High, Medium or Low based on how urgently it is needed.
- status is Missing (youLevel 0), Weak (below needed) or Strong (meets needed).
- note must be one clear sentence explaining why the area matters.

Return ONLY valid JSON:
{
  "goal": "${goal}",
  "summary": "2-3 sentence overview of the gap",
  "estimatedWeeks": 36,
  "hoursPerWeek": "10-12 hours per week",
  "gaps": [
    {
      "area": "Software engineering",
      "youLevel": 0,
      "neededLevel": 60,
      "priority": "High",
      "status": "Missing",
      "note": "Git, testing and API development help build maintainable systems."
    }
  ],
  "learningOrder": ["python", "Software engineering", "Mathematics and statistics"],
  "milestones": [
    { "title": "Build a tested application", "weeks": 8, "description": "One sentence describing the milestone." }
  ]
}
`;

      const data = await generateJSON(ai, prompt, 0.6);

      if (!isValidSkillGap(data)) {
        return NextResponse.json(
          { error: "The AI returned an unexpected analysis format." },
          { status: 502 }
        );
      }

      return NextResponse.json({ analysis: data });
    }

    // --- ROADMAP ------------------------------------------------------------
    if (action === "roadmap") {
      const goal = typeof body.goal === "string" ? body.goal.trim() : "";
      const skills = body.skills ?? [];

      if (!goal || goal.length > 200 || !isSkillList(skills)) {
        return NextResponse.json(
          { error: "Provide a goal (up to 200 characters) and valid skills." },
          { status: 400 }
        );
      }

      const skillLines = skills
        .map((skill: { name: string; level: string }) => `- ${skill.name}: ${skill.level}`)
        .join("\n");

      const prompt = `
You are an expert learning-path designer.
Create a practical, week-by-week roadmap to reach the learner's goal.

GOAL: ${goal}

CURRENT SKILLS:
${skillLines || "- None provided"}

Rules:
- Produce 3 to 6 sequential phases.
- Each phase has a title, an approximate number of weeks, a focus, concrete outcomes and named resources (courses, docs, books, practice sites).
- Keep the language clear and actionable.

Return ONLY valid JSON:
{
  "goal": "${goal}",
  "summary": "Short overview of the roadmap approach.",
  "totalWeeks": 24,
  "phases": [
    {
      "title": "Phase 1 - Foundations",
      "weeks": 6,
      "focus": "What this phase concentrates on.",
      "outcomes": ["Concrete outcome one", "Concrete outcome two"],
      "resources": ["Resource name", "Resource name"]
    }
  ],
  "disclaimer": "Estimates from AI, not a guarantee."
}
`;

      const data = await generateJSON(ai, prompt, 0.6);

      if (!isValidRoadmap(data)) {
        return NextResponse.json(
          { error: "The AI returned an unexpected roadmap format." },
          { status: 502 }
        );
      }

      return NextResponse.json({ roadmap: data });
    }

    // --- ASSESSMENT ---------------------------------------------------------
    if (action === "assessment") {
      const skill = typeof body.skill === "string" ? body.skill.trim() : "";
      const level = typeof body.level === "string" ? body.level : "";

      if (
        !skill ||
        skill.length > 80 ||
        !LEVELS.includes(level as (typeof LEVELS)[number])
      ) {
        return NextResponse.json(
          { error: "Provide a skill and a valid level to assess." },
          { status: 400 }
        );
      }

      const prompt = `
You are an expert technical assessor.
Write a multiple-choice assessment for the skill "${skill}" at ${level} level.

Rules:
- Create exactly 10 questions with 4 options each.
- Every question is multiple-choice, do not include any practical or free-text question.
- Exactly one option is correct. answerIndex is the 0-based index of the correct option.
- explanation is one sentence describing why the answer is correct.
- Questions must match the ${level} difficulty.

Return ONLY valid JSON:
{
  "skill": "${skill}",
  "level": "${level}",
  "passingScore": 60,
  "questions": [
    {
      "question": "Question text?",
      "options": ["A", "B", "C", "D"],
      "answerIndex": 0,
      "explanation": "Why this is correct."
    }
  ]
}
`;

      const data = await generateJSON(ai, prompt, 0.7);

      if (!isValidAssessment(data)) {
        return NextResponse.json(
          { error: "The AI returned an unexpected assessment format." },
          { status: 502 }
        );
      }

      return NextResponse.json({ assessment: data });
    }

    // --- ASSISTANT ----------------------------------------------------------
    if (action === "assistant") {
      const messages = body.messages;

      if (
        !Array.isArray(messages) ||
        messages.length === 0 ||
        messages.length > 30 ||
        !messages.every(
          (message: any) =>
            message &&
            (message.role === "user" || message.role === "model") &&
            typeof message.text === "string" &&
            message.text.length <= 4000
        )
      ) {
        return NextResponse.json(
          { error: "Provide a valid conversation to continue." },
          { status: 400 }
        );
      }

      const conversation = messages
        .map(
          (message: { role: string; text: string }) =>
            `${message.role === "user" ? "Learner" : "Assistant"}: ${message.text}`
        )
        .join("\n");

      const prompt = `
You are the SkillSwap AI assistant, a friendly, encouraging learning coach.
Help the learner plan their skill exchange, choose what to learn, stay motivated and find practical resources.
Keep answers concise (under 180 words), concrete and supportive. Use short paragraphs or bullet lines.

CONVERSATION SO FAR:
${conversation}

Reply to the learner's most recent message.

Return ONLY valid JSON:
{ "reply": "Your response to the learner." }
`;

      const data = await generateJSON(ai, prompt, 0.8);

      if (!data || typeof data.reply !== "string" || !data.reply.trim()) {
        return NextResponse.json(
          { error: "The AI returned an unexpected reply format." },
          { status: 502 }
        );
      }

      return NextResponse.json({ reply: data.reply.trim() });
    }

    return NextResponse.json(
      { error: "Invalid action. Use skillgap, roadmap, assessment or assistant." },
      { status: 400 }
    );
  } catch (error) {
    console.error("SkillSwap AI error:", error);

    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Something went wrong while generating your result.",
      },
      { status: 500 }
    );
  }
}
