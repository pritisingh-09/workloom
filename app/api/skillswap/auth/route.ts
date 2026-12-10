import { NextResponse } from "next/server";
import { promises as fs } from "fs";
import path from "path";
import crypto from "crypto";

type StoredUser = {
  name: string;
  email: string;
  salt: string;
  hash: string;
  color: string;
  createdAt: string;
};

// Accounts live in a JSON file so a credential registered once works on a
// later sign-in. The path sits under node_modules/.cache, which is ignored by
// the dev file watcher and by git.
const STORE_DIR = path.join(process.cwd(), "node_modules", ".cache", "skillswap");
const STORE_FILE = path.join(STORE_DIR, "users.json");

const AVATAR_COLORS = [
  "from-[#d7e3f5] to-[#c3d4ec]",
  "from-[#d8ecdf] to-[#c2e0cd]",
  "from-[#f3d9c8] to-[#e8c3ab]",
  "from-[#e8dcf5] to-[#d9c9ed]",
  "from-[#f6e3e6] to-[#eccfd6]",
];

async function readUsers(): Promise<StoredUser[]> {
  try {
    const raw = await fs.readFile(STORE_FILE, "utf8");
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as StoredUser[]) : [];
  } catch {
    return [];
  }
}

async function writeUsers(users: StoredUser[]): Promise<void> {
  await fs.mkdir(STORE_DIR, { recursive: true });
  await fs.writeFile(STORE_FILE, JSON.stringify(users, null, 2), "utf8");
}

function hashPassword(password: string, salt: string): string {
  return crypto.scryptSync(password, salt, 64).toString("hex");
}

function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && crypto.timingSafeEqual(left, right);
}

function colorFor(email: string): string {
  let sum = 0;
  for (let i = 0; i < email.length; i += 1) {
    sum = (sum + email.charCodeAt(i)) % AVATAR_COLORS.length;
  }
  return AVATAR_COLORS[sum];
}

export async function POST(request: Request) {
  let body: {
    action?: string;
    name?: string;
    email?: string;
    password?: string;
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  const action = body.action;
  const name = (body.name ?? "").trim();
  const email = (body.email ?? "").trim().toLowerCase();
  const password = body.password ?? "";

  if (!email || !password) {
    return NextResponse.json(
      { error: "Email and password are required." },
      { status: 400 },
    );
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return NextResponse.json(
      { error: "Enter a valid email address." },
      { status: 400 },
    );
  }
  if (password.length < 6) {
    return NextResponse.json(
      { error: "Password must be at least 6 characters." },
      { status: 400 },
    );
  }

  const users = await readUsers();

  if (action === "register") {
    if (!name) {
      return NextResponse.json(
        { error: "Please enter your name." },
        { status: 400 },
      );
    }
    if (users.some((user) => user.email === email)) {
      return NextResponse.json(
        { error: "An account with this email already exists." },
        { status: 409 },
      );
    }
    const salt = crypto.randomBytes(16).toString("hex");
    const user: StoredUser = {
      name,
      email,
      salt,
      hash: hashPassword(password, salt),
      color: colorFor(email),
      createdAt: new Date().toISOString(),
    };
    users.push(user);
    await writeUsers(users);
    return NextResponse.json({
      user: { name: user.name, email: user.email, color: user.color },
    });
  }

  if (action === "login") {
    const user = users.find((entry) => entry.email === email);
    if (!user || !safeEqual(user.hash, hashPassword(password, user.salt))) {
      return NextResponse.json(
        { error: "Incorrect email or password." },
        { status: 401 },
      );
    }
    return NextResponse.json({
      user: { name: user.name, email: user.email, color: user.color },
    });
  }

  return NextResponse.json({ error: "Unknown action." }, { status: 400 });
}
