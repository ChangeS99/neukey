import { readFile } from "node:fs/promises";
import path from "node:path";
import { and, eq } from "drizzle-orm";
import { loadEnv } from "@/config/env";
import { extractText } from "@/modules/notes/extract-text";
import { markdownToDoc } from "@/modules/notes/markdown-to-doc";
import { createDatabase } from "./client";
import { keyPoints, notes, subjects, users } from "./schema";

/** Local demo account. Safe to run more than once. */
const DEMO_EMAIL = "demo@neukey.dev";
const DEMO_PASSWORD = "demo-password-123";
const DEMO_SUBJECT = { title: "Biology", emoji: "🧬", color: "green" } as const;
const TARGET_KP_TITLE = "User and Group Accounts";
const REVISION_NOTE_TITLE = "User and Group Accounts — Revision Note";

type SeedKeyPointNode = {
  title: string;
  description: string;
  children: SeedKeyPointNode[];
};

type SubjectExportJson = {
  subject: { title: string; emoji: string | null; color: string | null };
  keyPoints: SeedKeyPointNode[];
};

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

  // Seed Linux Server Administration subject + nested key points from linux_neukey.json
  const repoRoot = path.resolve(import.meta.dir, "../../..");
  const linuxJson = JSON.parse(await readFile(path.join(repoRoot, "linux_neukey.json"), "utf8")) as SubjectExportJson;
  let linuxSubject = existing.find((s) => s.title === linuxJson.subject.title);
  let insertedKps = 0;

  if (!linuxSubject) {
    [linuxSubject] = await db
      .insert(subjects)
      .values({
        userId: user!.id,
        title: linuxJson.subject.title,
        emoji: linuxJson.subject.emoji ?? "🐧",
        color: linuxJson.subject.color ?? "slate",
      })
      .returning();

    const insertTree = async (nodes: SeedKeyPointNode[], parentId: string | null) => {
      for (const [position, node] of nodes.entries()) {
        const [created] = await db
          .insert(keyPoints)
          .values({
            subjectId: linuxSubject!.id,
            parentId,
            title: node.title,
            description: node.description,
            position,
          })
          .returning();
        insertedKps++;
        if (node.children.length > 0) {
          await insertTree(node.children, created!.id);
        }
      }
    };

    await insertTree(linuxJson.keyPoints, null);
    console.log(`Created subject "${linuxSubject!.title}" with ${insertedKps} key points`);
  } else {
    console.log(`Subject "${linuxSubject.title}" already exists`);
  }

  // Seed revision note from note-example.md for "User and Group Accounts"
  const [targetKp] = await db
    .select()
    .from(keyPoints)
    .where(and(eq(keyPoints.subjectId, linuxSubject!.id), eq(keyPoints.title, TARGET_KP_TITLE)));

  if (targetKp) {
    const existingNotes = await db
      .select({ id: notes.id, title: notes.title })
      .from(notes)
      .where(and(eq(notes.userId, user!.id), eq(notes.kpId, targetKp.id)));

    if (!existingNotes.some((n) => n.title === REVISION_NOTE_TITLE)) {
      const noteMarkdown = await readFile(path.join(repoRoot, "note-example.md"), "utf8");
      const { doc } = markdownToDoc(noteMarkdown, { keepTitle: true });
      await db.insert(notes).values({
        userId: user!.id,
        kpId: targetKp.id,
        title: REVISION_NOTE_TITLE,
        content: doc,
        contentText: extractText(doc),
      });
      console.log(`Created revision note "${REVISION_NOTE_TITLE}" under "${TARGET_KP_TITLE}"`);
    } else {
      console.log(`Revision note "${REVISION_NOTE_TITLE}" already exists`);
    }
  } else {
    console.warn(`Key point "${TARGET_KP_TITLE}" not found in "${linuxSubject!.title}"`);
  }
} finally {
  await close();
}
