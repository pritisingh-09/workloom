export type EvidenceCategory =
  | "color"
  | "typography"
  | "spacing"
  | "radius"
  | "shadow"
  | "token"
  | "component"
  | "guideline"
  | "source";

export type DesignEvidence = {
  id: string;
  category: EvidenceCategory;
  name: string;
  value: string;
  sourceFile: string;
  confidence: "high" | "medium" | "low";
  extractionMethod: "deterministic" | "ai" | "source-text";
};

export type NormalizedToken = {
  id: string;
  category: EvidenceCategory;
  name: string;
  value: string;
  sources: string[];
  confidence: "high" | "medium" | "low";
  extractionMethods: DesignEvidence["extractionMethod"][];
  reviewStatus: "pending" | "conflict";
};

export type NormalizationConflict = {
  id: string;
  tokenName: string;
  category: EvidenceCategory;
  values: {
    value: string;
    sources: string[];
  }[];
  reason: string;
};

export type NormalizationResult = {
  tokens: NormalizedToken[];
  conflicts: NormalizationConflict[];
  observations: DesignEvidence[];
  summary: {
    totalEvidence: number;
    uniqueTokens: number;
    duplicateEvidence: number;
    conflicts: number;
    pendingReview: number;
  };
};

function normalizeName(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/#[0-9a-f]{3,8}/gi, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .replace(/-+/g, "-");
}

function canonicalName(name: string): string {
  const normalized = normalizeName(
    name
      .replace(/^--/, "")
      .replace(/\./g, "-")
      .replace(/^colors?-/, "")
  );

  const aliases: Record<string, string> = {
    primary: "primary-color",
    "primary-color": "primary-color",
    secondary: "secondary-color",
    "secondary-color": "secondary-color",
    background: "background-color",
    "background-color": "background-color",
    foreground: "text-color",
    "text-color": "text-color",
    font: "font-family",
    "font-family": "font-family",
    "spacing-scale": "spacing-scale",
    "border-radius": "default-radius",
  };

  return aliases[normalized] ?? normalized;
}

function normalizeValue(
  value: string,
  category: EvidenceCategory
): string {
  const trimmed = value.trim().replace(/\s+/g, " ");

  if (category === "color") {
    return trimmed
      .replace(
        /#[0-9a-f]{3,8}\b/gi,
        (hex) => hex.toLowerCase()
      )
      .replace(
        /\b(RGBA?|HSLA?)\s*\(/gi,
        (fn) => `${fn.trim().toLowerCase()}(`
      );
  }

  return trimmed;
}

function isTokenEvidence(
  evidence: DesignEvidence
): boolean {
  return [
    "color",
    "typography",
    "spacing",
    "radius",
    "shadow",
    "token",
  ].includes(evidence.category);
}

function confidenceRank(
  confidence: DesignEvidence["confidence"]
): number {
  return {
    high: 3,
    medium: 2,
    low: 1,
  }[confidence];
}

function highestConfidence(
  items: DesignEvidence[]
): DesignEvidence["confidence"] {
  return items.reduce(
    (highest, item) =>
      confidenceRank(item.confidence) >
      confidenceRank(highest)
        ? item.confidence
        : highest,
    "low" as DesignEvidence["confidence"]
  );
}

export function normalizeDesignEvidence(
  evidence: DesignEvidence[]
): NormalizationResult {
  const tokenGroups = new Map<string, DesignEvidence[]>();
  const observations: DesignEvidence[] = [];

  for (const item of evidence) {
    if (!isTokenEvidence(item)) {
      observations.push(item);
      continue;
    }

    const name = canonicalName(item.name);
    const key = `${item.category}:${name}`;

    const group = tokenGroups.get(key) ?? [];
    group.push(item);
    tokenGroups.set(key, group);
  }

  const tokens: NormalizedToken[] = [];
  const conflicts: NormalizationConflict[] = [];
  let duplicateEvidence = 0;

  for (const [key, items] of tokenGroups.entries()) {
    const separatorIndex = key.indexOf(":");
    const category = key.slice(
      0,
      separatorIndex
    ) as EvidenceCategory;
    const name = key.slice(separatorIndex + 1);

    const valueGroups = new Map<string, DesignEvidence[]>();

    for (const item of items) {
      const value = normalizeValue(item.value, category);
      const group = valueGroups.get(value) ?? [];

      group.push(item);
      valueGroups.set(value, group);
    }

    const uniqueValues = [...valueGroups.keys()];
    const hasConflict = uniqueValues.length > 1;

    duplicateEvidence += items.length - uniqueValues.length;

    const sources = [
      ...new Set(items.map((item) => item.sourceFile)),
    ];

    const token: NormalizedToken = {
      id: key,
      category,
      name,
      value: uniqueValues.join(" | "),
      sources,
      confidence: highestConfidence(items),
      extractionMethods: [
        ...new Set(
          items.map((item) => item.extractionMethod)
        ),
      ],
      reviewStatus: hasConflict ? "conflict" : "pending",
    };

    tokens.push(token);

    if (hasConflict) {
      conflicts.push({
        id: `conflict:${key}`,
        tokenName: name,
        category,
        values: [...valueGroups.entries()].map(
          ([value, records]) => ({
            value,
            sources: [
              ...new Set(
                records.map((record) => record.sourceFile)
              ),
            ],
          })
        ),
        reason:
          "Different values were extracted for the same normalized design token. Review the source files before approval.",
      });
    }
  }

  return {
    tokens,
    conflicts,
    observations,
    summary: {
      totalEvidence: evidence.length,
      uniqueTokens: tokens.length,
      duplicateEvidence,
      conflicts: conflicts.length,
      pendingReview: tokens.filter(
        (token) => token.reviewStatus === "pending"
      ).length,
    },
  };
}
