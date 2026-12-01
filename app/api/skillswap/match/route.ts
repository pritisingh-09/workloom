import { NextResponse } from "next/server";

type Profile = {
  id: string | number;
  name: string;
  offers: string[];
  wants: string[];
};

function normalize(skill: string): string {
  return skill.trim().toLowerCase().replace(/\s+/g, " ");
}

function overlap(first: string[], second: string[]): string[] {
  const secondSkills = new Set(second.map(normalize));

  return first.filter((skill) => secondSkills.has(normalize(skill)));
}

function validateProfiles(value: unknown): Profile[] | null {
  if (!Array.isArray(value) || value.length < 2 || value.length > 50) {
    return null;
  }

  const profiles: Profile[] = [];

  for (const item of value) {
    if (
      !item ||
      typeof item !== "object" ||
      !("id" in item) ||
      !("name" in item) ||
      !("offers" in item) ||
      !("wants" in item)
    ) {
      return null;
    }

    const profile = item as Record<string, unknown>;

    if (
      (typeof profile.id !== "string" &&
        typeof profile.id !== "number") ||
      typeof profile.name !== "string" ||
      !Array.isArray(profile.offers) ||
      !Array.isArray(profile.wants) ||
      !profile.offers.every((skill) => typeof skill === "string") ||
      !profile.wants.every((skill) => typeof skill === "string")
    ) {
      return null;
    }

    profiles.push({
      id: profile.id,
      name: profile.name,
      offers: profile.offers,
      wants: profile.wants,
    });
  }

  return profiles;
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const profiles = validateProfiles(body.profiles);

    if (!profiles) {
      return NextResponse.json(
        {
          error:
            "Provide between 2 and 50 valid profiles, each with an id, name, offers and wants.",
        },
        { status: 400 }
      );
    }

    const directMatches = [];

    // Find reciprocal skill exchanges between pairs.
    for (let i = 0; i < profiles.length; i++) {
      for (let j = i + 1; j < profiles.length; j++) {
        const first = profiles[i];
        const second = profiles[j];

        const firstReceives = overlap(first.wants, second.offers);
        const secondReceives = overlap(second.wants, first.offers);

        if (
          firstReceives.length === 0 ||
          secondReceives.length === 0
        ) {
          continue;
        }

        const score = Math.round(
          ((firstReceives.length + secondReceives.length) /
            (Math.min(first.wants.length, 3) +
              Math.min(second.wants.length, 3))) *
            100
        );

        directMatches.push({
          type: "direct",
          members: [
            { id: first.id, name: first.name },
            { id: second.id, name: second.name },
          ],
          exchanges: [
            {
              teacher: first.name,
              learner: second.name,
              skills: secondReceives,
            },
            {
              teacher: second.name,
              learner: first.name,
              skills: firstReceives,
            },
          ],
          compatibility: Math.min(score, 100),
        });
      }
    }

    const exchangeCycles = [];
    const seenCycles = new Set<string>();

    // Find three-person cycles:
    // A teaches B, B teaches C, and C teaches A.
    for (let i = 0; i < profiles.length; i++) {
      for (let j = 0; j < profiles.length; j++) {
        for (let k = 0; k < profiles.length; k++) {
          if (i === j || j === k || k === i) continue;

          const first = profiles[i];
          const second = profiles[j];
          const third = profiles[k];

          const firstToSecond = overlap(
            second.wants,
            first.offers
          );

          const secondToThird = overlap(
            third.wants,
            second.offers
          );

          const thirdToFirst = overlap(
            first.wants,
            third.offers
          );

          if (
            firstToSecond.length === 0 ||
            secondToThird.length === 0 ||
            thirdToFirst.length === 0
          ) {
            continue;
          }

          const ids = [first.id, second.id, third.id].map(String);
          const key = [...ids].sort().join("|");

          if (seenCycles.has(key)) continue;
          seenCycles.add(key);

          exchangeCycles.push({
            type: "three-person-cycle",
            members: [
              { id: first.id, name: first.name },
              { id: second.id, name: second.name },
              { id: third.id, name: third.name },
            ],
            exchanges: [
              {
                teacher: first.name,
                learner: second.name,
                skills: firstToSecond,
              },
              {
                teacher: second.name,
                learner: third.name,
                skills: secondToThird,
              },
              {
                teacher: third.name,
                learner: first.name,
                skills: thirdToFirst,
              },
            ],
            compatibility: 100,
          });
        }
      }
    }

    directMatches.sort(
      (a, b) => b.compatibility - a.compatibility
    );

    return NextResponse.json({
      success: true,
      summary: {
        profilesAnalyzed: profiles.length,
        directMatchesFound: directMatches.length,
        exchangeCyclesFound: exchangeCycles.length,
      },
      directMatches,
      exchangeCycles,
      note:
        "Matches are based on exact normalized skill-name overlaps. These are algorithmic suggestions, not confirmed agreements.",
    });
  } catch {
    return NextResponse.json(
      { error: "Unable to process matching request." },
      { status: 500 }
    );
  }
}
