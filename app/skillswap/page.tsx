"use client";

import { useState } from "react";
import Link from "next/link";

type Member = {
  id: number;
  name: string;
  age: number;
  location: string;
  initials: string;
  color: string;
  headline: string;
  offers: string[];
  wants: string[];
  prompt: string;
  answer: string;
  availability: string;
  interests: string[];
};

const members: Member[] = [
  {
    id: 1,
    name: "Aditi Sharma",
    age: 24,
    location: "Bengaluru",
    initials: "AS",
    color: "from-[#e8dcf5] to-[#d9c9ed]",
    headline: "Designer by day, curious learner always.",
    offers: ["UI/UX Design", "Figma", "Prototyping"],
    wants: ["Python", "Data Analysis"],
    prompt: "A skill I could teach you",
    answer:
      "Making interfaces feel effortless. I can take you from a rough idea to a polished Figma prototype.",
    availability: "Weekends",
    interests: ["Design", "Coffee", "Creative projects"],
  },
  {
    id: 2,
    name: "Rahul Mehta",
    age: 26,
    location: "Mumbai",
    initials: "RM",
    color: "from-[#e4eadb] to-[#d1ddc6]",
    headline: "Developer who enjoys helping people grow.",
    offers: ["Python", "JavaScript", "Web Development"],
    wants: ["Public Speaking", "Presentation Skills"],
    prompt: "Something I've always wanted to learn",
    answer:
      "I'd love to become a more confident speaker. I can help you get started with Python and build practical projects.",
    availability: "Evenings",
    interests: ["Technology", "Startups", "Gaming"],
  },
  {
    id: 3,
    name: "Neha Kapoor",
    age: 23,
    location: "Pune",
    initials: "NK",
    color: "from-[#f3e4dc] to-[#ead3c8]",
    headline: "Communicator, storyteller and lifelong learner.",
    offers: ["Public Speaking", "Content Writing", "Storytelling"],
    wants: ["UI/UX Design", "Figma"],
    prompt: "My favourite thing to help others with",
    answer:
      "Finding the right words. I love helping people communicate their ideas clearly and speak with more confidence.",
    availability: "Flexible",
    interests: ["Writing", "Books", "Travel"],
  },
  {
    id: 4,
    name: "Ishaan Verma",
    age: 25,
    location: "Hyderabad",
    initials: "IV",
    color: "from-[#e1e4f2] to-[#cfd4e9]",
    headline: "Data enthusiast who loves creative projects.",
    offers: ["Power BI", "SQL", "Excel"],
    wants: ["Photography", "Video Editing"],
    prompt: "A skill I can share with the community",
    answer:
      "Turning messy data into dashboards that tell a story. Happy to help with SQL basics and practical analytics projects.",
    availability: "Weekends",
    interests: ["Analytics", "Photography", "Music"],
  },
];

type Tab = "Discover" | "Likes" | "Matches" | "My profile";
type MatchExchange = {
  teacher: string;
  learner: string;
  skills: string[];
};

type MatchItem = {
  type: string;
  members: { id: number; name: string }[];
  exchanges: MatchExchange[];
  compatibility: number;
};

type MatchResponse = {
  success: boolean;
  summary: {
    profilesAnalyzed: number;
    directMatchesFound: number;
    exchangeCyclesFound: number;
  };
  directMatches: MatchItem[];
  exchangeCycles: MatchItem[];
};

function SkillTags({
  items,
  tone,
}: {
  items: string[];
  tone: "purple" | "sand";
}) {
  return (
    <div className="mt-3 flex flex-wrap gap-2">
      {items.map((item) => (
        <span
          key={item}
          className={`rounded-full px-3 py-1.5 text-xs ${
            tone === "purple"
              ? "border border-[#e5dcf0] bg-white text-[#65527f]"
              : "border border-[#eee3d5] bg-white text-[#806b54]"
          }`}
        >
          {item}
        </span>
      ))}
    </div>
  );
}

export default function SkillSwapPage() {
  const [activeTab, setActiveTab] = useState<Tab>("Discover");
  const [currentIndex, setCurrentIndex] = useState(0);
  const [liked, setLiked] = useState<number[]>([]);
  const [passed, setPassed] = useState<number[]>([]);
  const [comments, setComments] = useState<Record<number, string>>({});
  const [commentingOn, setCommentingOn] = useState<number | null>(null);
  const [sentComments, setSentComments] = useState<Record<number, string[]>>(
    {}
  );
  const [matchResults, setMatchResults] = useState<MatchResponse | null>(null);
  const [matchLoading, setMatchLoading] = useState(false);
  const [matchError, setMatchError] = useState("");

  const currentMember = members[currentIndex];
  const remaining = members.length - currentIndex;

  const nextProfile = (id: number, action: "like" | "pass") => {
    if (action === "like") {
      setLiked((previous) =>
        previous.includes(id) ? previous : [...previous, id]
      );
    } else {
      setPassed((previous) =>
        previous.includes(id) ? previous : [...previous, id]
      );
    }

    setCurrentIndex((previous) => Math.min(previous + 1, members.length));
  };

  const resetDiscovery = () => {
    setCurrentIndex(0);
    setPassed([]);
  };

  const submitComment = (id: number) => {
    const message = comments[id]?.trim();
    if (!message) return;

    setSentComments((previous) => ({
      ...previous,
      [id]: [...(previous[id] || []), message],
    }));
    setComments((previous) => ({ ...previous, [id]: "" }));
    setCommentingOn(null);
  };

  const loadMatches = async () => {
    if (matchLoading || matchResults) return;

    setMatchLoading(true);
    setMatchError("");

    try {
      const response = await fetch("/api/skillswap/match", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          profiles: members.map(({ id, name, offers, wants }) => ({
            id,
            name,
            offers,
            wants,
          })),
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Unable to find matches.");
      }

      setMatchResults(data);
    } catch (error) {
      setMatchError(
        error instanceof Error ? error.message : "Something went wrong."
      );
    } finally {
      setMatchLoading(false);
    }
  };

  const tabs: Tab[] = ["Discover", "Likes", "Matches", "My profile"];

  return (
    <main className="min-h-screen bg-[#faf9f6] text-[#24231f]">
      <nav className="sticky top-0 z-30 border-b border-[#e9e5dd] bg-[#faf9f6]/95 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-4 md:px-12">
          <Link href="/" className="text-2xl font-semibold tracking-tight">
            workloom<span className="text-[#9b83c9]">.</span>
          </Link>

          <div className="hidden text-xs tracking-[0.2em] text-[#99948b] sm:block">
            THE SKILL EXCHANGE COMMUNITY
          </div>

          <div className="rounded-full border border-[#e7dff0] bg-[#f2eff7] px-4 py-2 text-xs font-medium text-[#8069a9]">
            BETA COMMUNITY
          </div>
        </div>
      </nav>

      <header className="mx-auto max-w-7xl px-6 pb-8 pt-12 md:px-12 md:pt-16">
        <div className="flex flex-col justify-between gap-8 md:flex-row md:items-end">
          <div className="max-w-2xl">
            <p className="text-[10px] font-semibold tracking-[0.24em] text-[#8d75bb]">
              YOUR SKILLS HAVE VALUE
            </p>
            <h1 className="mt-5 text-4xl font-medium leading-[1.12] tracking-tight md:text-6xl">
              Learn from people.
              <br />
              <span className="text-[#9b83c9]">Grow with people.</span>
            </h1>
            <p className="mt-5 max-w-xl text-sm leading-7 text-[#77736d] md:text-base">
              You teach something you know. Someone teaches you something new.
              No course fees, no awkward transactions. Just people helping
              people grow.
            </p>
          </div>

          <div className="rounded-2xl border border-[#e9e5dd] bg-white px-5 py-4 md:min-w-[190px]">
            <p className="text-[10px] tracking-[0.17em] text-[#99948b]">
              COMMUNITY PREVIEW
            </p>
            <p className="mt-2 text-2xl font-medium">{members.length} profiles</p>
            <p className="mt-1 text-xs text-[#99948b]">
              Sample members
            </p>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-7xl px-6 md:px-12">
        <div className="flex gap-2 overflow-x-auto border-b border-[#e9e5dd] pb-3">
          {tabs.map((tab) => (
            <button
              key={tab}
              onClick={() => {
                setActiveTab(tab);

                if (tab === "Matches") {
                  void loadMatches();
                }
              }}
              className={`shrink-0 rounded-full px-5 py-2.5 text-sm transition ${
                activeTab === tab
                  ? "bg-[#292720] text-white"
                  : "text-[#77736d] hover:bg-[#f0ebf7]"
              }`}
            >
              {tab}
              {tab === "Likes" && liked.length > 0 && (
                <span className="ml-2 text-[#c5b4e2]">{liked.length}</span>
              )}
            </button>
          ))}
        </div>
      </div>

      {activeTab === "Discover" && (
        <section className="mx-auto max-w-7xl px-6 py-8 md:px-12">
          <div className="mb-7 flex items-center justify-between">
            <div>
              <h2 className="text-lg font-medium">Discover your people</h2>
              <p className="mt-1 text-xs text-[#99948b]">
                Take a look at their skills and see what you could exchange.
              </p>
            </div>
            <span className="text-xs tabular-nums text-[#99948b]">
              {Math.min(currentIndex + 1, members.length)} / {members.length}
            </span>
          </div>

          <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_300px]">
            <div className="mx-auto w-full max-w-[650px]">
              {currentMember ? (
                <article className="overflow-hidden rounded-[28px] border border-[#e9e5dd] bg-white shadow-[0_15px_55px_rgba(52,43,72,0.06)]">
                  <div
                    className={`relative flex min-h-[210px] items-center justify-center bg-gradient-to-br ${currentMember.color}`}
                  >
                    <div className="absolute left-6 top-6 rounded-full border border-white/70 bg-white/65 px-4 py-2 text-[10px] tracking-[0.14em] text-[#65527f] backdrop-blur">
                      SKILL SWAP MEMBER
                    </div>
                    <div className="flex h-28 w-28 items-center justify-center rounded-full border-[5px] border-white/70 bg-white/60 text-3xl font-medium text-[#51466b] shadow-sm">
                      {currentMember.initials}
                    </div>
                    <div className="absolute bottom-5 right-6 rounded-full bg-white/75 px-3 py-1.5 text-xs text-[#65527f] backdrop-blur">
                      {currentMember.location}
                    </div>
                  </div>

                  <div className="p-6 md:p-8">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <div>
                        <h3 className="text-2xl font-medium tracking-tight">
                          {currentMember.name}
                        </h3>
                        <p className="mt-1 text-xs text-[#99948b]">
                          {currentMember.age} years · {currentMember.location}
                        </p>
                      </div>
                      <span className="rounded-full bg-[#f5f2f8] px-3 py-1.5 text-[10px] text-[#8069a9]">
                        {currentMember.availability}
                      </span>
                    </div>

                    <p className="mt-4 text-sm leading-6 text-[#77736d]">
                      {currentMember.headline}
                    </p>

                    <div className="mt-7 grid gap-4 sm:grid-cols-2">
                      <div className="rounded-2xl bg-[#f5f1f9] p-5">
                        <div className="flex items-center gap-2">
                          <span className="text-sm text-[#9b83c9]">↗</span>
                          <p className="text-[10px] font-semibold tracking-[0.16em] text-[#8069a9]">
                            I CAN TEACH
                          </p>
                        </div>
                        <SkillTags items={currentMember.offers} tone="purple" />
                      </div>

                      <div className="rounded-2xl bg-[#f8f4ee] p-5">
                        <div className="flex items-center gap-2">
                          <span className="text-sm text-[#a18462]">✳</span>
                          <p className="text-[10px] font-semibold tracking-[0.16em] text-[#987c5d]">
                            I WANT TO LEARN
                          </p>
                        </div>
                        <SkillTags items={currentMember.wants} tone="sand" />
                      </div>
                    </div>

                    <div className="mt-5 rounded-2xl border border-[#eee9e2] p-5">
                      <p className="text-[10px] font-semibold tracking-[0.17em] text-[#9b83c9]">
                        {currentMember.prompt.toUpperCase()}
                      </p>
                      <p className="mt-3 text-sm leading-7 text-[#514b40]">
                        {currentMember.answer}
                      </p>
                    </div>

                    <div className="mt-5">
                      <p className="text-[10px] font-semibold tracking-[0.15em] text-[#99948b]">
                        A FEW MORE THINGS
                      </p>
                      <div className="mt-3 flex flex-wrap gap-2">
                        {currentMember.interests.map((interest) => (
                          <span
                            key={interest}
                            className="rounded-full border border-[#eeeae4] px-3 py-1.5 text-xs text-[#77736d]"
                          >
                            {interest}
                          </span>
                        ))}
                      </div>
                    </div>

                    <div className="mt-8 border-t border-[#eeeae4] pt-6">
                      <div className="flex items-center justify-center gap-5">
                        <button
                          onClick={() => nextProfile(currentMember.id, "pass")}
                          aria-label="Pass on this profile"
                          className="flex h-14 w-14 items-center justify-center rounded-full border border-[#e9e5dd] bg-white text-2xl text-[#8b8278] shadow-sm transition hover:-translate-y-1 hover:border-[#d8c9c1] hover:bg-[#faf5f2] hover:text-[#a36f61]"
                        >
                          ×
                        </button>
                        <div className="text-center">
                          <p className="text-[10px] tracking-[0.14em] text-[#99948b]">
                            INTERESTED?
                          </p>
                          <p className="mt-1 text-xs text-[#77736d]">
                            Let them know
                          </p>
                        </div>
                        <button
                          onClick={() => nextProfile(currentMember.id, "like")}
                          aria-label="Like this profile"
                          className="flex h-16 w-16 items-center justify-center rounded-full bg-[#9b83c9] text-2xl text-white shadow-lg shadow-[#9b83c9]/20 transition hover:-translate-y-1 hover:bg-[#8069a9]"
                        >
                          ♥
                        </button>
                      </div>
                      <p className="mt-4 text-center text-[10px] text-[#aaa49a]">
                        Pass or express interest. You can revisit your likes.
                      </p>
                    </div>
                  </div>
                </article>
              ) : (
                <div className="rounded-[28px] border border-[#e9e5dd] bg-white px-8 py-16 text-center shadow-sm">
                  <div className="text-4xl text-[#9b83c9]">✳</div>
                  <h3 className="mt-5 text-2xl font-medium">
                    You've seen everyone!
                  </h3>
                  <p className="mx-auto mt-3 max-w-sm text-sm leading-7 text-[#77736d]">
                    That's everyone in this sample community. You can revisit
                    your likes or start exploring again.
                  </p>
                  <button
                    onClick={resetDiscovery}
                    className="mt-7 rounded-full bg-[#292720] px-6 py-3 text-sm text-white transition hover:bg-[#514b40]"
                  >
                    Discover again
                  </button>
                </div>
              )}

              <div className="mt-4 flex justify-center gap-2">
                {members.map((member, index) => (
                  <div
                    key={member.id}
                    className={`h-1.5 rounded-full transition-all ${
                      index < currentIndex
                        ? "w-7 bg-[#9b83c9]"
                        : index === currentIndex
                          ? "w-7 bg-[#51466b]"
                          : "w-3 bg-[#e5e0d8]"
                    }`}
                  />
                ))}
              </div>
            </div>

            <aside className="space-y-5">
              <div className="rounded-3xl border border-[#e9e5dd] bg-white p-6">
                <p className="text-[10px] font-semibold tracking-[0.18em] text-[#8d75bb]">
                  THE IDEA
                </p>
                <h3 className="mt-3 text-xl font-medium">
                  Your knowledge is someone's opportunity.
                </h3>
                <p className="mt-3 text-sm leading-7 text-[#77736d]">
                  Skill Swap is built around mutual learning. Instead of paying
                  for every new skill, exchange your time and knowledge with
                  someone who needs what you know.
                </p>
              </div>

              <div className="rounded-3xl border border-[#e5dcef] bg-[#f3eff8] p-6">
                <div className="flex items-center justify-between">
                  <p className="text-[10px] font-semibold tracking-[0.16em] text-[#8069a9]">
                    MATCHMAKING PREVIEW
                  </p>
                  <span className="rounded-full bg-white/80 px-2.5 py-1 text-[9px] text-[#8069a9]">
                    DEMO
                  </span>
                </div>
                <h3 className="mt-3 text-xl font-medium">
                  More than a shared interest.
                </h3>
                <p className="mt-3 text-sm leading-7 text-[#655b72]">
                  The matching engine will look for complementary skills,
                  explain potential exchanges and find opportunities across
                  multiple people.
                </p>
                <div className="mt-5 rounded-2xl bg-white/80 p-4">
                  <p className="text-xs font-medium text-[#51466b]">
                    Example exchange
                  </p>
                  <p className="mt-2 text-xs leading-6 text-[#77736d]">
                    A designer teaches UI/UX → a developer teaches Python →
                    a communicator teaches public speaking → back to the
                    designer.
                  </p>
                </div>
              </div>

              <div className="rounded-3xl border border-[#e9e5dd] bg-white p-6">
                <p className="text-[10px] font-semibold tracking-[0.16em] text-[#99948b]">
                  YOUR ACTIVITY
                </p>
                <div className="mt-4 grid grid-cols-2 gap-3">
                  <div className="rounded-2xl bg-[#f6f3f9] p-4">
                    <p className="text-2xl font-medium text-[#8069a9]">
                      {liked.length}
                    </p>
                    <p className="mt-1 text-xs text-[#77736d]">Interested</p>
                  </div>
                  <div className="rounded-2xl bg-[#f8f5f0] p-4">
                    <p className="text-2xl font-medium text-[#987c5d]">
                      {passed.length}
                    </p>
                    <p className="mt-1 text-xs text-[#77736d]">Passed</p>
                  </div>
                </div>
              </div>
            </aside>
          </div>
        </section>
      )}

      {activeTab === "Likes" && (
        <section className="mx-auto max-w-7xl px-6 py-10 md:px-12">
          <div className="mb-7">
            <p className="text-[10px] tracking-[0.2em] text-[#8d75bb]">
              YOUR SHORTLIST
            </p>
            <h2 className="mt-3 text-2xl font-medium">People you're interested in.</h2>
            <p className="mt-2 text-sm text-[#99948b]">
              Revisit profiles you selected while discovering the community.
            </p>
          </div>

          {liked.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-[#dcd4e8] bg-white py-16 text-center">
              <div className="text-4xl text-[#9b83c9]">♡</div>
              <h3 className="mt-4 text-xl font-medium">Your shortlist is empty.</h3>
              <p className="mt-2 text-sm text-[#99948b]">
                Find someone whose skills you'd love to learn.
              </p>
              <button
                onClick={() => setActiveTab("Discover")}
                className="mt-6 rounded-full bg-[#292720] px-6 py-3 text-sm text-white"
              >
                Explore people
              </button>
            </div>
          ) : (
            <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
              {members
                .filter((member) => liked.includes(member.id))
                .map((member) => (
                  <article
                    key={member.id}
                    className="rounded-3xl border border-[#e9e5dd] bg-white p-6"
                  >
                    <div className="flex items-center gap-4">
                      <div
                        className={`flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br ${member.color} font-medium text-[#51466b]`}
                      >
                        {member.initials}
                      </div>
                      <div>
                        <h3 className="font-medium">{member.name}</h3>
                        <p className="mt-1 text-xs text-[#99948b]">
                          {member.location}
                        </p>
                      </div>
                    </div>
                    <p className="mt-4 text-sm leading-6 text-[#77736d]">
                      {member.headline}
                    </p>
                    <p className="mt-5 text-[10px] font-semibold tracking-wider text-[#8069a9]">
                      CAN TEACH
                    </p>
                    <SkillTags items={member.offers} tone="purple" />
                    <p className="mt-5 text-[10px] font-semibold tracking-wider text-[#987c5d]">
                      WANTS TO LEARN
                    </p>
                    <SkillTags items={member.wants} tone="sand" />
                    <div className="mt-5 border-t border-[#eeeae4] pt-4">
                      <button
                        onClick={() => {
                          setActiveTab("Discover");
                          setCurrentIndex(members.findIndex((m) => m.id === member.id));
                        }}
                        className="text-sm font-medium text-[#8069a9] hover:text-[#51466b]"
                      >
                        View profile →
                      </button>
                    </div>
                  </article>
                ))}
            </div>
          )}
        </section>
      )}

      {activeTab === "Matches" && (
        <section className="mx-auto max-w-7xl px-6 py-10 md:px-12">
          <div className="mb-8">
            <p className="text-[10px] tracking-[0.2em] text-[#8d75bb]">
              INTELLIGENT SKILL MATCHING
            </p>
            <h2 className="mt-3 text-3xl font-medium">
              Good exchanges go both ways.
            </h2>
            <p className="mt-3 max-w-2xl text-sm leading-7 text-[#77736d]">
              A great match isn't just someone who has the skill you want.
              It's someone who can learn from you, too. We look for direct
              exchanges and opportunities where three people can help one
              another grow.
            </p>
          </div>

          {matchLoading && (
            <div className="rounded-3xl border border-[#e9e5dd] bg-white px-6 py-16 text-center">
              <div className="mx-auto h-8 w-8 animate-spin rounded-full border-2 border-[#e8e0f0] border-t-[#9b83c9]" />
              <h3 className="mt-5 text-lg font-medium">
                Finding your skill exchanges...
              </h3>
              <p className="mt-2 text-sm text-[#99948b]">
                Comparing what everyone can teach with what others want to learn.
              </p>
            </div>
          )}

          {!matchLoading && matchError && (
            <div className="rounded-3xl border border-[#ead8d4] bg-white p-7">
              <h3 className="text-lg font-medium text-[#8d554c]">
                We couldn't load matches.
              </h3>
              <p className="mt-2 text-sm leading-6 text-[#77736d]">
                {matchError}
              </p>
              <button
                onClick={() => {
                  setMatchResults(null);
                  void loadMatches();
                }}
                className="mt-5 rounded-full bg-[#292720] px-5 py-2.5 text-sm text-white transition hover:bg-[#514b40]"
              >
                Try again
              </button>
            </div>
          )}

          {!matchLoading && !matchError && matchResults && (
            <>
              <div className="mb-7 grid gap-3 sm:grid-cols-3">
                <div className="rounded-2xl border border-[#e9e5dd] bg-white p-5">
                  <p className="text-xs text-[#99948b]">Profiles analysed</p>
                  <p className="mt-2 text-2xl font-medium">
                    {matchResults.summary.profilesAnalyzed}
                  </p>
                </div>
                <div className="rounded-2xl border border-[#e9e5dd] bg-white p-5">
                  <p className="text-xs text-[#99948b]">Direct matches</p>
                  <p className="mt-2 text-2xl font-medium text-[#8069a9]">
                    {matchResults.summary.directMatchesFound}
                  </p>
                </div>
                <div className="rounded-2xl border border-[#e5dcef] bg-[#f3eff8] p-5">
                  <p className="text-xs text-[#8069a9]">Exchange cycles</p>
                  <p className="mt-2 text-2xl font-medium text-[#51466b]">
                    {matchResults.summary.exchangeCyclesFound}
                  </p>
                </div>
              </div>

              {matchResults.directMatches.length === 0 &&
                matchResults.exchangeCycles.length === 0 && (
                  <div className="rounded-3xl border border-dashed border-[#dcd4e8] bg-white px-6 py-14 text-center">
                    <div className="text-4xl text-[#9b83c9]">✳</div>
                    <h3 className="mt-4 text-xl font-medium">
                      No complementary exchanges yet.
                    </h3>
                    <p className="mx-auto mt-2 max-w-md text-sm leading-7 text-[#99948b]">
                      As more people join and add their skills, we'll look for
                      combinations that help everyone learn something new.
                    </p>
                  </div>
                )}

              {matchResults.directMatches.length > 0 && (
                <div className="mb-9">
                  <div className="mb-4">
                    <p className="text-[10px] font-semibold tracking-[0.18em] text-[#8d75bb]">
                      ONE-TO-ONE EXCHANGES
                    </p>
                    <h3 className="mt-2 text-xl font-medium">
                      Mutual skill matches
                    </h3>
                  </div>
                  <div className="grid gap-4 md:grid-cols-2">
                    {matchResults.directMatches.map((match, index) => (
                      <article
                        key={`direct-${index}`}
                        className="rounded-3xl border border-[#e9e5dd] bg-white p-6"
                      >
                        <div className="flex items-center justify-between gap-3">
                          <span className="text-xs text-[#99948b]">
                            {match.members.map((member) => member.name).join(" + ")}
                          </span>
                          <span className="rounded-full bg-[#f3eff8] px-3 py-1.5 text-xs text-[#8069a9]">
                            {match.compatibility}% compatible
                          </span>
                        </div>
                        <div className="mt-5 space-y-3">
                          {match.exchanges.map((exchange, exchangeIndex) => (
                            <div
                              key={`direct-exchange-${exchangeIndex}`}
                              className="rounded-2xl bg-[#faf9f6] p-4"
                            >
                              <p className="text-sm font-medium">
                                {exchange.teacher} teaches {exchange.learner}
                              </p>
                              <p className="mt-1 text-sm text-[#8069a9]">
                                {exchange.skills.join(", ")}
                              </p>
                            </div>
                          ))}
                        </div>
                      </article>
                    ))}
                  </div>
                </div>
              )}

              {matchResults.exchangeCycles.length > 0 && (
                <div>
                  <div className="mb-4">
                    <p className="text-[10px] font-semibold tracking-[0.18em] text-[#8d75bb]">
                      MULTI-PERSON EXCHANGES
                    </p>
                    <h3 className="mt-2 text-xl font-medium">
                      Everyone teaches. Everyone learns.
                    </h3>
                    <p className="mt-2 max-w-2xl text-sm leading-6 text-[#77736d]">
                      These people form a learning circle: each person teaches
                      one member and receives help from another.
                    </p>
                  </div>

                  <div className="space-y-5">
                    {matchResults.exchangeCycles.map((match, index) => (
                      <article
                        key={`cycle-${index}`}
                        className="rounded-3xl border border-[#e5dcef] bg-[#f3eff8] p-6 md:p-8"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div>
                            <p className="text-[10px] font-semibold tracking-[0.16em] text-[#8069a9]">
                              THREE-PERSON EXCHANGE
                            </p>
                            <h4 className="mt-2 text-xl font-medium text-[#292720]">
                              {match.members.map((member) => member.name).join(" · ")}
                            </h4>
                          </div>
                          <span className="rounded-full bg-white/80 px-3 py-2 text-xs text-[#8069a9]">
                            {match.compatibility}% compatible
                          </span>
                        </div>

                        <div className="mt-6 grid gap-3 md:grid-cols-3">
                          {match.exchanges.map((exchange, exchangeIndex) => (
                            <div
                              key={`cycle-exchange-${exchangeIndex}`}
                              className="rounded-2xl bg-white/85 p-5"
                            >
                              <p className="text-[10px] font-semibold tracking-[0.12em] text-[#99948b]">
                                EXCHANGE {exchangeIndex + 1}
                              </p>
                              <p className="mt-3 text-sm font-medium text-[#51466b]">
                                {exchange.teacher}
                              </p>
                              <p className="my-1 text-xs text-[#99948b]">
                                teaches
                              </p>
                              <p className="text-sm font-medium">
                                {exchange.learner}
                              </p>
                              <div className="mt-4 border-t border-[#eee9f3] pt-3">
                                <p className="text-xs text-[#99948b]">
                                  Skills shared
                                </p>
                                <p className="mt-1 text-sm text-[#8069a9]">
                                  {exchange.skills.join(", ")}
                                </p>
                              </div>
                            </div>
                          ))}
                        </div>
                      </article>
                    ))}
                  </div>
                </div>
              )}

              <p className="mt-7 text-xs leading-6 text-[#99948b]">
                These are algorithmic suggestions based on matching skill names,
                not confirmed agreements between members.
              </p>
            </>
          )}
        </section>
      )}

      {activeTab === "My profile" && (
        <section className="mx-auto max-w-3xl px-6 py-12 md:px-12">
          <div className="rounded-3xl border border-[#e9e5dd] bg-white p-7 md:p-10">
            <p className="text-[10px] tracking-[0.2em] text-[#8d75bb]">
              YOUR SKILL SWAP IDENTITY
            </p>
            <h2 className="mt-4 text-3xl font-medium">
              What can you teach the world?
            </h2>
            <p className="mt-3 text-sm leading-7 text-[#77736d]">
              Your profile will help the matchmaking engine find people with
              complementary skills and learning goals.
            </p>

            <div className="mt-8 space-y-4">
              {[
                "Your introduction and profile photo",
                "Skills you can teach",
                "Skills you want to learn",
                "Your preferred learning format",
                "Your availability",
              ].map((item, index) => (
                <div
                  key={item}
                  className="flex items-center gap-4 rounded-2xl bg-[#faf9f6] p-4"
                >
                  <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#eee8f5] text-xs text-[#8069a9]">
                    0{index + 1}
                  </span>
                  <p className="text-sm text-[#514b40]">{item}</p>
                </div>
              ))}
            </div>

            <div className="mt-7 rounded-2xl bg-[#f3eff8] p-5">
              <p className="text-sm font-medium text-[#51466b]">
                Profile creation is the next milestone.
              </p>
              <p className="mt-2 text-xs leading-6 text-[#77736d]">
                We'll make these fields editable and connect them to your
                matching recommendations.
              </p>
            </div>
          </div>
        </section>
      )}

      <footer className="mt-12 border-t border-[#e9e5dd] px-6 py-8 md:px-12">
        <div className="mx-auto flex max-w-7xl flex-col justify-between gap-3 text-sm text-[#99948b] sm:flex-row">
          <Link href="/" className="transition hover:text-[#8069a9]">
            ← Back to Workloom
          </Link>
          <p>Skill Swap · Learn something. Teach something.</p>
        </div>
      </footer>
    </main>
  );
}
