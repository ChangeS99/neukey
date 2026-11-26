import type { Cradle } from "@/container/cradle";
import type { AuthRepository } from "./auth.repository";

/**
 * Knows who the admin is: the first user to sign up. The AI models and web search the admin sets up are used by
 * everyone. The admin never changes, so the id is cached once found.
 */
export class WorkspaceAdmin {
  private readonly repo: AuthRepository;
  private cached: string | null = null;

  constructor({ authRepository }: Pick<Cradle, "authRepository">) {
    this.repo = authRepository;
  }

  /** The admin's id, or null before anyone has signed up. */
  async id(): Promise<string | null> {
    if (this.cached) return this.cached;
    this.cached = await this.repo.findAdminId();
    return this.cached;
  }

  async is(userId: string): Promise<boolean> {
    return (await this.id()) === userId;
  }
}
