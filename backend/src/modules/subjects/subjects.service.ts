import type { Cradle } from "@/container/cradle";
import { NotFoundError } from "@/shared/errors";
import type { CreateSubjectDto, Subject, SubjectSummary, UpdateSubjectDto } from "./subjects.dto";
import type { SubjectsRepository } from "./subjects.repository";

export class SubjectsService {
  private readonly repo: SubjectsRepository;

  constructor({ subjectsRepository }: Pick<Cradle, "subjectsRepository">) {
    this.repo = subjectsRepository;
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
}
