import { asClass, asFunction, asValue, createContainer, InjectionMode } from "awilix";
import type { Env } from "@/config/env";
import type { Database } from "@/database/client";
import { AuthController } from "@/modules/auth/auth.controller";
import { DrizzleAuthRepository } from "@/modules/auth/auth.drizzle-repository";
import { AuthRouter } from "@/modules/auth/auth.router";
import { AuthService } from "@/modules/auth/auth.service";
import { TokenService } from "@/modules/auth/token.service";
import { WorkspaceAdmin } from "@/modules/auth/workspace-admin";
import { AttachmentsController } from "@/modules/attachments/attachments.controller";
import { DrizzleAttachmentsRepository } from "@/modules/attachments/attachments.drizzle-repository";
import { AttachmentsRouter } from "@/modules/attachments/attachments.router";
import { AttachmentsService } from "@/modules/attachments/attachments.service";
import { KeyPointsController } from "@/modules/key-points/key-points.controller";
import { KeyPointsGenerator } from "@/modules/key-points/key-points.generate";
import { DrizzleKeyPointsRepository } from "@/modules/key-points/key-points.drizzle-repository";
import { KeyPointsRouter } from "@/modules/key-points/key-points.router";
import { KeyPointsService } from "@/modules/key-points/key-points.service";
import { NotesController } from "@/modules/notes/notes.controller";
import { DrizzleNotesRepository } from "@/modules/notes/notes.drizzle-repository";
import { NotesRouter } from "@/modules/notes/notes.router";
import { NotesService } from "@/modules/notes/notes.service";
import { FlashcardsController } from "@/modules/flashcards/flashcards.controller";
import { DrizzleFlashcardsRepository } from "@/modules/flashcards/flashcards.drizzle-repository";
import { FlashcardsRouter } from "@/modules/flashcards/flashcards.router";
import { FlashcardFactChecker } from "@/modules/flashcards/flashcards.factcheck";
import { FlashcardGenerator } from "@/modules/flashcards/flashcards.generate";
import { FlashcardsService } from "@/modules/flashcards/flashcards.service";
import { FsrsScheduler } from "@/modules/flashcards/fsrs";
import { SubjectsController } from "@/modules/subjects/subjects.controller";
import { DrizzleSubjectsRepository } from "@/modules/subjects/subjects.drizzle-repository";
import { SubjectsRouter } from "@/modules/subjects/subjects.router";
import { SubjectsService } from "@/modules/subjects/subjects.service";
import { MockLlmClient } from "@/shared/llm/mock.client";
import { UserLlmRouter } from "@/shared/llm/llm-router";
import { secretBox } from "@/shared/crypto/secret-box";
import { AiController } from "@/modules/ai/ai.controller";
import { DrizzleAiRepository } from "@/modules/ai/ai.drizzle-repository";
import { AiRouter } from "@/modules/ai/ai.router";
import { AiService } from "@/modules/ai/ai.service";
import { TeachingController } from "@/modules/teaching/teaching.controller";
import { DrizzleTeachingRepository } from "@/modules/teaching/teaching.drizzle-repository";
import { TeachingRouter } from "@/modules/teaching/teaching.router";
import { TeachingService } from "@/modules/teaching/teaching.service";
import { UserWebTools } from "@/shared/web/web-router";
import { createAdminGuard } from "@/shared/middleware/admin-guard";
import { createAuthGuard } from "@/shared/middleware/auth-guard";
import type { Cradle } from "./cradle";

/** Wires every class. Swap an implementation here (or in a test) without touching its users. */
export function buildContainer(env: Env, db: Database) {
  const container = createContainer<Cradle>({ injectionMode: InjectionMode.PROXY, strict: true });

  container.register({
    env: asValue(env),
    db: asValue(db),
    authGuard: asFunction(({ tokenService }: Cradle) => createAuthGuard(tokenService)).singleton(),
    adminGuard: asFunction(({ workspaceAdmin }: Cradle) => createAdminGuard(workspaceAdmin)).singleton(),
    workspaceAdmin: asClass(WorkspaceAdmin).singleton(),
    secretBox: asFunction(({ env }: Cradle) => secretBox(env.AI_KEY_SECRET)).singleton(),
    llmClient: asFunction((cradle: Cradle) =>
      cradle.env.LLM_PROVIDER === "mock" ? new MockLlmClient() : new UserLlmRouter(cradle),
    ).singleton(),
    webTools: asClass(UserWebTools).singleton(),

    tokenService: asClass(TokenService).singleton(),
    authRepository: asClass(DrizzleAuthRepository).singleton(),
    authService: asClass(AuthService).singleton(),
    authController: asClass(AuthController).singleton(),
    authRouter: asClass(AuthRouter).singleton(),

    subjectsRepository: asClass(DrizzleSubjectsRepository).singleton(),
    subjectsService: asClass(SubjectsService).singleton(),
    subjectsController: asClass(SubjectsController).singleton(),
    subjectsRouter: asClass(SubjectsRouter).singleton(),

    attachmentsRepository: asClass(DrizzleAttachmentsRepository).singleton(),
    attachmentsService: asClass(AttachmentsService).singleton(),
    attachmentsController: asClass(AttachmentsController).singleton(),
    attachmentsRouter: asClass(AttachmentsRouter).singleton(),

    keyPointsRepository: asClass(DrizzleKeyPointsRepository).singleton(),
    keyPointsService: asClass(KeyPointsService).singleton(),
    keyPointsGenerator: asClass(KeyPointsGenerator).singleton(),
    keyPointsController: asClass(KeyPointsController).singleton(),
    keyPointsRouter: asClass(KeyPointsRouter).singleton(),

    notesRepository: asClass(DrizzleNotesRepository).singleton(),
    notesService: asClass(NotesService).singleton(),
    notesController: asClass(NotesController).singleton(),
    notesRouter: asClass(NotesRouter).singleton(),

    fsrsScheduler: asFunction(() => new FsrsScheduler({ enableFuzz: true })).singleton(),
    flashcardsRepository: asClass(DrizzleFlashcardsRepository).singleton(),
    flashcardsService: asClass(FlashcardsService).singleton(),
    flashcardsController: asClass(FlashcardsController).singleton(),
    flashcardsRouter: asClass(FlashcardsRouter).singleton(),
    flashcardFactChecker: asClass(FlashcardFactChecker).singleton(),
    flashcardGenerator: asClass(FlashcardGenerator).singleton(),

    aiRepository: asClass(DrizzleAiRepository).singleton(),
    aiService: asClass(AiService).singleton(),
    aiController: asClass(AiController).singleton(),
    aiRouter: asClass(AiRouter).singleton(),

    teachingRepository: asClass(DrizzleTeachingRepository).singleton(),
    teachingService: asClass(TeachingService).singleton(),
    teachingController: asClass(TeachingController).singleton(),
    teachingRouter: asClass(TeachingRouter).singleton(),
  });

  return container;
}
