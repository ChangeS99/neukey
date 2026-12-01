import type { Cradle } from "@/container/cradle";
import { NotFoundError } from "@/shared/errors";
import type { KeyPointsRepository } from "../key-points/key-points.repository";
import type { CreateSubjectDto, ExportFormat, Subject, SubjectSummary, UpdateSubjectDto } from "./subjects.dto";
import { buildSubjectExport, exportFilename, formatSubjectJson, formatSubjectMarkdown } from "./subjects.export";
import type { SubjectsRepository } from "./subjects.repository";

export class SubjectsService {
  private readonly repo: SubjectsRepository;
  private readonly keyPoints: KeyPointsRepository;

  constructor({ subjectsRepository, keyPointsRepository }: Pick<Cradle, "subjectsRepository" | "keyPointsRepository">) {
    this.repo = subjectsRepository;
    this.keyPoints = keyPointsRepository;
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
}
