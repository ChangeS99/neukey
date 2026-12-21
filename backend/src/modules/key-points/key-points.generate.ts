import type { Cradle } from "@/container/cradle";
import { BadGatewayError, BadRequestError, NotFoundError } from "@/shared/errors";
import { collectJsonSteps } from "@/shared/llm/json";
import { recordText } from "@/modules/flashcards/flashcards.generate";
import { isVideoUrl, pickPages, readPages, searchWeb } from "@/shared/web/research";
import { WebToolsError, type WebHit, type WebPage } from "@/shared/web/web-tools";
import { buildCompressJudgePrompt, buildGeneratePrompt, type PromptMaterial, type PromptParent } from "./key-points.generate-prompt";
import {
  llmCompressJudgeJson,
  llmCompressJudgeReply,
  llmTreeJson,
  llmTreeReply,
  type CompressJudgeResult,
  type ExpandDepth,
  type GenerateCoverage,
  type GenerateEvent,
  type GenerateKeyPointsDto,
  type GenerateTarget,
  type GeneratedCover,
  type GeneratedKeyPoint,
  type KeyPoint,
  type CreateKeyPointTreeDto,
} from "./key-points.dto";
import type { KeyPointsRepository } from "./key-points.repository";
import { nextPosition, pathTo } from "./key-points.service";

const MAX_OUTLINE_CHARS = 12000;
const MAX_NODES = 60;
const MAX_DEPTH = 4;
const EXPAND_CAPS: Record<GenerateCoverage, number> = { standard: 8, gaps: 12, comprehensive: 16 };
const MAX_WEB_HITS = 5;
const MAX_SNIPPET = 500;
const WEB_PAGES_TO_READ = 3;
const NOTE_CHARS = 1500;
const NOTES_BUDGET = 6000;
const MAX_ATTACHMENTS = 10;

/** What a generation needs once the request is validated. Web calls and the draft happen in `events`. */
export type GenerationPlan = {
  userId: string;
  mode: "outline" | "expand";
  target: GenerateTarget;
  subjectTitle: string;
  outline: string;
  parent?: PromptParent;
  guidance?: string;
  coverage: GenerateCoverage;
  query: string;
  /** The parent's own notes, sources, links and latest teaching record. Absent for the top level. */
  material?: PromptMaterial;
  /** The learner's own source and link URLs, read before any web result. */
  ownUrls: string[];
};

/** A validated generation. `events` runs it and streams its progress; nothing is saved. */
export type GenerationRun = {
  events: (signal: AbortSignal) => AsyncGenerator<GenerateEvent>;
};

/** Drafts key points with the LLM (preview only) and bulk-creates trees the user accepts. */
export class KeyPointsGenerator {
  private readonly repo: KeyPointsRepository;
  private readonly subjects: Cradle["subjectsRepository"];
  private readonly llm: Cradle["llmClient"];
  private readonly webTools: Cradle["webTools"];
  private readonly notes: Cradle["notesRepository"];
  private readonly attachments: Cradle["attachmentsRepository"];
  private readonly teaching: Cradle["teachingRepository"];

  constructor({
    keyPointsRepository,
    subjectsRepository,
    llmClient,
    webTools,
    notesRepository,
    attachmentsRepository,
    teachingRepository,
  }: Pick<
    Cradle,
    "keyPointsRepository" | "subjectsRepository" | "llmClient" | "webTools" | "notesRepository" | "attachmentsRepository" | "teachingRepository"
  >) {
    this.notes = notesRepository;
    this.attachments = attachmentsRepository;
    this.teaching = teachingRepository;
    this.repo = keyPointsRepository;
    this.subjects = subjectsRepository;
    this.llm = llmClient;
    this.webTools = webTools;
  }

  /**
   * Validates the request and loads the subject and tree. Throws before any stream opens.
   * Proposes a syllabus (empty subject) or one level of children under `parentId` (null = top level).
   */
  async prepare(userId: string, subjectId: string, dto: GenerateKeyPointsDto): Promise<GenerationRun> {
    const subject = await this.subjects.findForUser(userId, subjectId);
    if (!subject) throw new NotFoundError("Subject");
    const all = await this.repo.listBySubject(subjectId);
    const parentKp = dto.parentId ? all.find((k) => k.id === dto.parentId) : undefined;
    if (dto.parentId && !parentKp) throw new BadRequestError("Parent key point not found in this subject");

    const mode = dto.parentId === null && all.length === 0 ? "outline" : "expand";
    const parent: PromptParent | undefined =
      mode === "expand"
        ? {
            path: parentKp ? [...pathTo(all, parentKp.id), parentKp.title] : [],
            title: parentKp?.title ?? subject.title,
            description: parentKp?.description ?? "",
            children: childrenOf(all, parentKp?.id ?? null).map((k) => k.title),
          }
        : undefined;

    const material = parentKp ? await this.materialFor(userId, parentKp.id) : undefined;
    const ownUrls = [...new Set([...(material?.sources ?? []), ...(material?.links ?? [])].flatMap((a) => (a.url && !isVideoUrl(a.url) ? [a.url] : [])))];

    const query =
      mode === "outline"
        ? `${subject.title} syllabus topics`
        : parentKp
          ? `${[subject.title, ...(parent?.path ?? [])].join(" ")} in depth advanced concepts`
          : `${subject.title} subtopics`;
    const plan: GenerationPlan = {
      userId,
      mode,
      target: dto.target,
      subjectTitle: subject.title,
      outline: outlineText(all),
      parent,
      guidance: dto.guidance,
      coverage: dto.coverage,
      query,
      material,
      ownUrls,
    };
    return { events: (signal) => this.draft(plan, signal) };
  }

  /** What the learner has gathered on a key point: notes cut to a budget, sources, links and the latest teaching record. */
  private async materialFor(userId: string, kpId: string): Promise<PromptMaterial> {
    const [notes, attachments, records] = await Promise.all([
      this.notes.listByKp(userId, kpId),
      this.attachments.listByKp(userId, kpId),
      this.teaching.listRecords(userId, kpId),
    ]);
    let budget = NOTES_BUDGET;
    const noteTexts: PromptMaterial["notes"] = [];
    for (const n of notes) {
      const text = clip(n.contentText, Math.min(NOTE_CHARS, budget));
      if (!text) continue;
      noteTexts.push({ title: n.title || "Untitled note", text });
      budget -= text.length;
      if (budget <= 0) break;
    }
    const pick = (kind: "source" | "link") =>
      attachments
        .filter((a) => a.kind === kind)
        .slice(0, MAX_ATTACHMENTS)
        .map((a) => ({ title: a.title, url: a.url, note: clip(a.note, 300) }));
    const [latest] = records;
    return { notes: noteTexts, sources: pick("source"), links: pick("link"), record: latest ? recordText(latest) : null };
  }

  /** Saves a tree of key points under `parentId` (null = top level) in one transaction. */
  async createTree(userId: string, subjectId: string, dto: CreateKeyPointTreeDto): Promise<KeyPoint[]> {
    if (!(await this.subjects.findForUser(userId, subjectId))) throw new NotFoundError("Subject");
    const all = await this.repo.listBySubject(subjectId);
    const parentId = dto.parentId;
    if (parentId && !all.some((k) => k.id === parentId)) throw new BadRequestError("Parent key point not found in this subject");
    return this.repo.createTree(subjectId, parentId, dto.items, nextPosition(all, parentId));
  }

  /**
   * Web search and page reads are optional: a failure becomes a notice and the draft goes on.
   * Ends with `done` after a `result`; a failure throws and the stream helper reports it.
   */
  private async *draft(plan: GenerationPlan, signal: AbortSignal): AsyncGenerator<GenerateEvent> {
    yield { type: "status", text: "Reading your key points" };

    let hits: WebHit[] = [];
    let pages: WebPage[] = [];
    const web = await this.webTools.forUser(plan.userId);
    if (web.enabled) {
      yield { type: "status", text: "Searching the web" };
      try {
        hits = await searchWeb(web, plan.query, signal);
      } catch (err) {
        if (!(err instanceof WebToolsError)) throw err;
        yield { type: "notice", text: `Web search was skipped: ${err.message}` };
      }
      const own = plan.ownUrls.slice(0, WEB_PAGES_TO_READ);
      const urls = web.canRead ? [...own, ...pickPages(hits, { pages: WEB_PAGES_TO_READ - own.length, skip: own })] : [];
      if (urls.length > 0) {
        yield { type: "status", text: `Reading ${urls.length} pages` };
        const read = await readPages(web, urls, signal);
        pages = read.pages;
        if (read.failed.length > 0) yield { type: "notice", text: `Could not read ${read.failed.length} web pages` };
      }
    }

    const snippets = hits.slice(0, MAX_WEB_HITS).map((h) => ({ ...h, snippet: h.snippet.slice(0, MAX_SNIPPET) }));
    const { system, user } = buildGeneratePrompt({
      mode: plan.mode,
      target: plan.target,
      subjectTitle: plan.subjectTitle,
      outline: plan.outline,
      parent: plan.parent,
      guidance: plan.guidance,
      coverage: plan.coverage,
      material: plan.material,
      web: snippets,
      pages,
    });

    yield { type: "status", text: "Drafting key points" };
    const steps = collectJsonSteps(
      this.llm,
      {
        userId: plan.userId,
        system,
        messages: [{ role: "user", content: user }],
        maxTokens: plan.mode === "outline" ? 8000 : 4000,
        json: { kind: plan.mode, schema: llmTreeJson },
        signal,
      },
      llmTreeReply,
    );
    let reply: { items: GeneratedKeyPoint[]; covers?: GeneratedCover[]; opinion?: string; depth?: ExpandDepth } | undefined;
    while (!reply) {
      const step = await steps.next();
      if (step.done) reply = step.value;
      else yield { type: "status", text: "Retrying the draft" };
    }

    yield { type: "status", text: "Checking the draft" };
    const isCoverTarget = plan.mode === "expand" && plan.target === "cover" && Boolean(plan.parent?.path.length);
    if (isCoverTarget) {
      const covers = (reply.covers ?? [])
        .map((c) => ({ title: clip(c.title, 200), description: clip(c.description, 2000) }))
        .filter((c) => c.title.length > 0)
        .slice(0, EXPAND_CAPS[plan.coverage]);
      if (covers.length === 0 && plan.coverage !== "gaps") {
        throw new BadGatewayError("The AI did not suggest any cover items, try again");
      }
      yield {
        type: "result",
        mode: plan.mode,
        target: "cover",
        items: [],
        covers,
        ...(reply.opinion ? { opinion: reply.opinion } : {}),
      };
      yield { type: "done" };
      return;
    }

    const items =
      plan.mode === "outline"
        ? cleanOutline(reply.items)
        : cleanExpand(reply.items, plan.parent?.children ?? [], EXPAND_CAPS[plan.coverage]);
    // Only a key point inside the tree gets a depth verdict; the subject's top level always expands.
    const depth = plan.mode === "expand" && plan.parent?.path.length ? reply.depth : undefined;
    if (items.length === 0 && depth?.verdict !== "basic" && plan.coverage !== "gaps") {
      throw new BadGatewayError("The AI did not suggest any key points, try again");
    }
    yield {
      type: "result",
      mode: plan.mode,
      target: "nested",
      items,
      ...(reply.opinion ? { opinion: reply.opinion } : {}),
      ...(depth ? { depth } : {}),
    };
    yield { type: "done" };
  }

  /** Evaluates whether a key point's nested children should be compressed into cover items. */
  async judgeCompress(userId: string, kpId: string, signal: AbortSignal): Promise<CompressJudgeResult> {
    const kp = await this.repo.findForUser(userId, kpId);
    if (!kp) throw new NotFoundError("Key point");
    const [all, noteCounts, attachmentCounts] = await Promise.all([
      this.repo.listBySubject(kp.subjectId),
      this.notes.countByKp(userId, kp.subjectId),
      this.attachments.countByKp(userId, kp.subjectId),
    ]);
    const descendants: {
      id: string;
      title: string;
      description: string;
      noteCount: number;
      sourceCount: number;
      linkCount: number;
      depth: number;
    }[] = [];
    const walk = (parentId: string, depth: number) => {
      for (const child of childrenOf(all, parentId)) {
        descendants.push({
          id: child.id,
          title: child.title,
          description: child.description,
          noteCount: noteCounts[child.id] ?? 0,
          sourceCount: attachmentCounts[child.id]?.source ?? 0,
          linkCount: attachmentCounts[child.id]?.link ?? 0,
          depth,
        });
        walk(child.id, depth + 1);
      }
    };
    walk(kpId, 1);
    if (descendants.length === 0) throw new BadRequestError("This key point has no nested key points to compress");

    const studyCounts = await this.repo.countStudyData(descendants.map((d) => d.id));
    const { system, user } = buildCompressJudgePrompt({
      parentTitle: kp.title,
      parentDescription: kp.description,
      children: descendants.map((d) => ({
        ...d,
        flashcardCount: studyCounts[d.id]?.flashcards ?? 0,
        teachingRecordCount: studyCounts[d.id]?.teachingRecords ?? 0,
      })),
    });
    const steps = collectJsonSteps(
      this.llm,
      { userId, system, messages: [{ role: "user", content: user }], maxTokens: 3000, json: { kind: "expand", schema: llmCompressJudgeJson }, signal },
      llmCompressJudgeReply,
    );
    let reply: CompressJudgeResult | undefined;
    while (!reply) {
      const step = await steps.next();
      if (step.done) reply = step.value;
    }
    return reply;
  }
}

const clip = (s: string, max: number) => s.trim().slice(0, max).trim();

/** Children of `parentId` (null = top level), in display order. */
const childrenOf = (all: KeyPoint[], parentId: string | null) => all.filter((k) => k.parentId === parentId);

/** The tree as indented "- title" lines in display order, cut to a size the prompt can take. */
function outlineText(all: KeyPoint[]): string {
  const lines: string[] = [];
  const walk = (parentId: string | null, depth: number) => {
    for (const k of childrenOf(all, parentId)) {
      lines.push(`${"  ".repeat(depth)}- ${k.title}`);
      walk(k.id, depth + 1);
    }
  };
  walk(null, 0);
  return lines.join("\n").slice(0, MAX_OUTLINE_CHARS);
}

/** Keeps at most MAX_NODES in total and MAX_DEPTH levels, in depth-first order. */
function cleanOutline(nodes: GeneratedKeyPoint[]): GeneratedKeyPoint[] {
  let count = 0;
  const walk = (list: GeneratedKeyPoint[], depth: number): GeneratedKeyPoint[] => {
    const out: GeneratedKeyPoint[] = [];
    const seen = new Set<string>();
    for (const n of list) {
      if (count >= MAX_NODES) break;
      const title = clip(n.title, 200);
      const key = title.toLowerCase();
      if (!title || seen.has(key)) continue;
      seen.add(key);
      count++;
      const children = depth < MAX_DEPTH ? walk(n.children, depth + 1) : [];
      out.push({ title, description: clip(n.description, 2000), children });
    }
    return out;
  };
  return walk(nodes, 1);
}

/** Flat list of new children: drops existing titles, duplicates and any nested children. */
function cleanExpand(nodes: GeneratedKeyPoint[], existingTitles: string[], cap: number): GeneratedKeyPoint[] {
  const taken = new Set(existingTitles.map((t) => t.trim().toLowerCase()));
  const out: GeneratedKeyPoint[] = [];
  for (const n of nodes) {
    if (out.length >= cap) break;
    const title = clip(n.title, 200);
    const key = title.toLowerCase();
    if (!title || taken.has(key)) continue;
    taken.add(key);
    out.push({ title, description: clip(n.description, 2000), children: [] });
  }
  return out;
}
