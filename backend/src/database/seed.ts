import { eq } from "drizzle-orm";
import { loadEnv } from "@/config/env";
import { createDatabase } from "./client";
import { subjects, users } from "./schema";

/** Local demo account. Safe to run more than once. */
const DEMO_EMAIL = "demo@neukey.dev";
const DEMO_PASSWORD = "demo-password-123";
const DEMO_SUBJECT = { title: "Biology", emoji: "🧬", color: "green" } as const;

const env = loadEnv();
const { db, close } = createDatabase(env.DATABASE_URL);

try {
  let [user] = await db.select().from(users).where(eq(users.email, DEMO_EMAIL));
  if (!user) {
    const [existingAdmin] = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.isAdmin, true))
      .limit(1);
    [user] = await db
      .insert(users)
      .values({
        email: DEMO_EMAIL,
        passwordHash: await Bun.password.hash(DEMO_PASSWORD),
        isAdmin: !existingAdmin,
      })
      .returning();
    console.log(`Created user ${DEMO_EMAIL}${user!.isAdmin ? " (admin)" : ""}`);
  } else {
    console.log(`User ${DEMO_EMAIL} already exists`);
  }

  const existing = await db.select().from(subjects).where(eq(subjects.userId, user!.id));
  if (existing.length === 0) {
    await db.insert(subjects).values({ userId: user!.id, ...DEMO_SUBJECT });
    console.log(`Created subject "${DEMO_SUBJECT.title}"`);
  } else {
    console.log(`User already has ${existing.length} subject(s)`);
  }
} finally {
  await close();
}
