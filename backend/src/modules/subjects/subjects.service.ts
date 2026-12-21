import type { Cradle } from "@/container/cradle";
import { BadGatewayError, BadRequestError, NotFoundError } from "@/shared/errors";
import { collectJsonSteps } from "@/shared/llm/json";
import type { KeyPointsRepository } from "../key-points/key-points.repository";
import type { TeachingRepository } from "../teaching/teaching.repository";
import { llmSubjectGuideJson, llmSubjectGuideSchema, type CreateSubjectDto, type ExportFormat, type Subject, type SubjectGuide, type SubjectSummary, type UpdateSubjectDto } from "./subjects.dto";
import { buildSubjectExport, exportFilename, formatSubjectJson, formatSubjectMarkdown } from "./subjects.export";
import type { SubjectsRepository } from "./subjects.repository";
import type { SubjectGuideData } from "./subjects.schema";

export class SubjectsService {
  private readonly repo: SubjectsRepository;
  private readonly keyPoints: KeyPointsRepository;
  private readonly teaching: TeachingRepository;
  private readonly llm: Cradle["llmClient"];

  constructor({
    subjectsRepository,
    keyPointsRepository,
    teachingRepository,
    llmClient,
  }: Pick<Cradle, "subjectsRepository" | "keyPointsRepository" | "teachingRepository" | "llmClient">) {
    this.repo = subjectsRepository;
    this.keyPoints = keyPointsRepository;
    this.teaching = teachingRepository;
    this.llm = llmClient;
  }

  list(userId: string): Promise<SubjectSummary[]> {
    return this.repo.listSummaries(userId);
  }

  async get(userId: string, id: string): Promise<Subject> {
    return (await this.repo.findForUser(userId, id)) ?? Promise.reject(new NotFoundError("Subject"));
  }

  create(userId: string, input: CreateSubjectDto): Promise<Subject> {
    return this.repo.create(userId, input);
  }

  async update(userId: string, id: string, input: UpdateSubjectDto): Promise<Subject> {
    return (await this.repo.update(userId, id, input)) ?? Promise.reject(new NotFoundError("Subject"));
  }

  async delete(userId: string, id: string): Promise<void> {
    if (!(await this.repo.delete(userId, id))) throw new NotFoundError("Subject");
  }

  async export(userId: string, id: string, format: ExportFormat): Promise<{ content: string; contentType: string; filename: string }> {
    const subject = await this.get(userId, id);
    const rows = await this.keyPoints.listBySubject(id);
    const payload = buildSubjectExport(subject, rows);
    const content = format === "json" ? formatSubjectJson(payload) : formatSubjectMarkdown(payload);
    const contentType = format === "json" ? "application/json; charset=utf-8" : "text/markdown; charset=utf-8";
    return { content, contentType, filename: exportFilename(subject.title, format) };
  }

  async getGuide(userId: string, subjectId: string): Promise<SubjectGuide | null> {
    await this.get(userId, subjectId);
    return this.repo.findGuide(userId, subjectId);
  }

  async generateGuide(userId: string, subjectId: string, signal: AbortSignal): Promise<SubjectGuide> {
    const subject = await this.get(userId, subjectId);
    const allKps = await this.keyPoints.listBySubject(subjectId);
    if (allKps.length === 0) throw new BadRequestError("Add some key points before generating a study guide");

    const [records, studyCounts, previous] = await Promise.all([
      this.teaching.latestRecordsForSubject(userId, subjectId),
      this.keyPoints.countStudyData(allKps.map((k) => k.id)),
      this.repo.findGuide(userId, subjectId),
    ]);

    const recordByKp = new Map(records.map((r) => [r.kpId, r]));
    const childrenCount = new Map<string, number>();
    for (const k of allKps) {
      if (k.parentId) childrenCount.set(k.parentId, (childrenCount.get(k.parentId) ?? 0) + 1);
    }

    const kpLines = allKps.map((kp) => {
      const rec = recordByKp.get(kp.id);
      const fc = studyCounts[kp.id]?.flashcards ?? 0;
      const kids = childrenCount.get(kp.id) ?? 0;
      const taught = rec ? `taught(${rec.bloomLevel}${rec.gaps.length ? `; gaps: ${rec.gaps.join(", ")}` : ""})` : "untaught";
      return `- [${kp.id}] ${kp.title} | priority=${kp.priority} | children=${kids} | covers=${kp.covers.length} | flashcards=${fc} | ${taught}${kp.description ? ` | ${kp.description.slice(0, 140)}` : ""}`;
    });

    const system = [
      "You are a study advisor creating a personalized, progress-aware study guide for a subject's key point tree.",
      'Reply with ONLY a JSON object {"summary":"...","tiers":{"beginner":{"focusNow":["kpId"],"next":["kpId"]},"intermediate":{"focusNow":["kpId"],"next":["kpId"]},"advanced":{"focusNow":["kpId"],"next":["kpId"]}},"expansions":[{"kpId":"...","reason":"...","helperPrompt":"...","target":"nested"|"cover"}]}, no prose, no code fences.',
      "Rules:",
      "- Use ONLY exact kpId UUIDs from <key_points>. Never invent IDs.",
      "- For each tier (beginner, intermediate, advanced), list 3-8 kpIds in focusNow (what the learner should study right now at that tier, prioritizing untaught/gap KPs and prerequisites) and 3-12 kpIds in next (what comes after).",
      "- Respect top-down, breadth-first learning priority and each KP's priority (core before standard before deep).",
      "- In expansions, flag 2-6 KPs that look too broad/thin (e.g., 0 children and 0 covers, or thin description) and provide a specific helperPrompt the learner can use to expand them properly (target: 'cover' for small/leaf topics, 'nested' for broad modules).",
      "- When <previous_guide> is given, preserve continuity where still valid, drop deleted KPs, incorporate new/compressed KPs, and update focusNow/expansions based on the learner's current progress.",
    ].join("\n");

    const userParts = [
      `Subject: ${subject.title}`,
      "",
      "<key_points>",
      ...kpLines,
      "</key_points>",
    ];
    if (previous) {
      userParts.push("", "<previous_guide>", JSON.stringify(previous.guide), "</previous_guide>");
    }

    const steps = collectJsonSteps(
      this.llm,
      { userId, system, messages: [{ role: "user", content: userParts.join("\n") }], maxTokens: 4000, json: { kind: "outline", schema: llmSubjectGuideJson }, signal },
      llmSubjectGuideSchema,
    );
    let raw: SubjectGuideData | undefined;
    while (!raw) {
      const step = await steps.next();
      if (step.done) raw = step.value;
    }
    if (!raw) throw new BadGatewayError("Couldn't generate study guide");

    const validIds = new Set(allKps.map((k) => k.id));
    const filterIds = (ids: string[]) => [...new Set(ids)].filter((id) => validIds.has(id));
    const cleaned: SubjectGuideData = {
      summary: raw.summary.trim(),
      tiers: {
        beginner: { focusNow: filterIds(raw.tiers.beginner.focusNow), next: filterIds(raw.tiers.beginner.next) },
        intermediate: { focusNow: filterIds(raw.tiers.intermediate.focusNow), next: filterIds(raw.tiers.intermediate.next) },
        advanced: { focusNow: filterIds(raw.tiers.advanced.focusNow), next: filterIds(raw.tiers.advanced.next) },
      },
      expansions: raw.expansions.filter((e) => validIds.has(e.kpId) && e.helperPrompt.trim().length > 0),
    };

    return this.repo.upsertGuide(userId, subjectId, cleaned, allKps.length);
  }
}
