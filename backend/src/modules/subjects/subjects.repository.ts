import type { CreateSubjectDto, Subject, SubjectSummary, UpdateSubjectDto } from "./subjects.dto";

export interface SubjectsRepository {
  listByUser(userId: string): Promise<Subject[]>;
  /** Subjects with key-point and note counts and their top-level key point titles. */
  listSummaries(userId: string): Promise<SubjectSummary[]>;
  findForUser(userId: string, id: string): Promise<Subject | null>;
  create(userId: string, input: CreateSubjectDto): Promise<Subject>;
  update(userId: string, id: string, patch: UpdateSubjectDto): Promise<Subject | null>;
  /** Returns false when nothing matched. */
  delete(userId: string, id: string): Promise<boolean>;
}
