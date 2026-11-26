import type { MiddlewareHandler } from "hono";
import type { Env } from "@/config/env";
import type { Database } from "@/database/client";
import type { AuthController } from "@/modules/auth/auth.controller";
import type { AuthRepository } from "@/modules/auth/auth.repository";
import type { AuthRouter } from "@/modules/auth/auth.router";
import type { AuthService } from "@/modules/auth/auth.service";
import type { TokenService } from "@/modules/auth/token.service";
import type { WorkspaceAdmin } from "@/modules/auth/workspace-admin";
import type { AttachmentsController } from "@/modules/attachments/attachments.controller";
import type { AttachmentsRepository } from "@/modules/attachments/attachments.repository";
import type { AttachmentsRouter } from "@/modules/attachments/attachments.router";
import type { AttachmentsService } from "@/modules/attachments/attachments.service";
import type { KeyPointsController } from "@/modules/key-points/key-points.controller";
import type { KeyPointsGenerator } from "@/modules/key-points/key-points.generate";
import type { KeyPointsRepository } from "@/modules/key-points/key-points.repository";
import type { KeyPointsRouter } from "@/modules/key-points/key-points.router";
import type { KeyPointsService } from "@/modules/key-points/key-points.service";
import type { NotesController } from "@/modules/notes/notes.controller";
import type { NotesRepository } from "@/modules/notes/notes.repository";
import type { NotesRouter } from "@/modules/notes/notes.router";
import type { NotesService } from "@/modules/notes/notes.service";
import type { FlashcardsController } from "@/modules/flashcards/flashcards.controller";
import type { FlashcardFactChecker } from "@/modules/flashcards/flashcards.factcheck";
import type { FlashcardGenerator } from "@/modules/flashcards/flashcards.generate";
import type { FlashcardsRepository } from "@/modules/flashcards/flashcards.repository";
import type { FlashcardsRouter } from "@/modules/flashcards/flashcards.router";
import type { FlashcardsService } from "@/modules/flashcards/flashcards.service";
import type { FsrsScheduler } from "@/modules/flashcards/fsrs";
import type { SubjectsController } from "@/modules/subjects/subjects.controller";
import type { SubjectsRepository } from "@/modules/subjects/subjects.repository";
import type { SubjectsRouter } from "@/modules/subjects/subjects.router";
import type { SubjectsService } from "@/modules/subjects/subjects.service";
import type { LlmClient } from "@/shared/llm/llm-client";
import type { SecretBox } from "@/shared/crypto/secret-box";
import type { AiController } from "@/modules/ai/ai.controller";
import type { AiRepository } from "@/modules/ai/ai.repository";
import type { AiRouter } from "@/modules/ai/ai.router";
import type { AiService } from "@/modules/ai/ai.service";
import type { TeachingController } from "@/modules/teaching/teaching.controller";
import type { TeachingRepository } from "@/modules/teaching/teaching.repository";
import type { TeachingRouter } from "@/modules/teaching/teaching.router";
import type { TeachingService } from "@/modules/teaching/teaching.service";
import type { UserWebTools } from "@/shared/web/web-router";
import type { AppEnv } from "@/shared/http/app-env";

/** Everything the container can provide. Classes depend on the pieces they need via `Pick<Cradle, ...>`. */
export interface Cradle {
  env: Env;
  db: Database;
  authGuard: MiddlewareHandler<AppEnv>;
  adminGuard: MiddlewareHandler<AppEnv>;
  workspaceAdmin: WorkspaceAdmin;
  llmClient: LlmClient;
  secretBox: SecretBox;
  webTools: UserWebTools;

  tokenService: TokenService;
  authRepository: AuthRepository;
  authService: AuthService;
  authController: AuthController;
  authRouter: AuthRouter;

  subjectsRepository: SubjectsRepository;
  subjectsService: SubjectsService;
  subjectsController: SubjectsController;
  subjectsRouter: SubjectsRouter;

  attachmentsRepository: AttachmentsRepository;
  attachmentsService: AttachmentsService;
  attachmentsController: AttachmentsController;
  attachmentsRouter: AttachmentsRouter;

  keyPointsRepository: KeyPointsRepository;
  keyPointsService: KeyPointsService;
  keyPointsGenerator: KeyPointsGenerator;
  keyPointsController: KeyPointsController;
  keyPointsRouter: KeyPointsRouter;

  notesRepository: NotesRepository;
  notesService: NotesService;
  notesController: NotesController;
  notesRouter: NotesRouter;

  fsrsScheduler: FsrsScheduler;
  flashcardsRepository: FlashcardsRepository;
  flashcardsService: FlashcardsService;
  flashcardsController: FlashcardsController;
  flashcardsRouter: FlashcardsRouter;
  flashcardGenerator: FlashcardGenerator;
  flashcardFactChecker: FlashcardFactChecker;

  aiRepository: AiRepository;
  aiService: AiService;
  aiController: AiController;
  aiRouter: AiRouter;

  teachingRepository: TeachingRepository;
  teachingService: TeachingService;
  teachingController: TeachingController;
  teachingRouter: TeachingRouter;
}
