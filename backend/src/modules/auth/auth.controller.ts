import { ok, created } from "@/shared/http/response";
import type { Cradle } from "@/container/cradle";
import type { AppContext } from "@/shared/http/app-env";
import { jsonBody, uuidParam } from "@/shared/http/params";
import { changePasswordDto, credentialsDto, refreshDto, registerDto, updatePreferencesDto, type SessionMetadata } from "./auth.dto";
import type { AuthService } from "./auth.service";

function sessionMeta(c: AppContext): SessionMetadata {
  const userAgent = c.req.header("user-agent")?.slice(0, 512) ?? null;
  const forwarded = c.req.header("x-forwarded-for")?.split(",")[0]?.trim();
  const ipAddress = (forwarded || c.req.header("x-real-ip")?.trim() || null)?.slice(0, 128) ?? null;
  return { userAgent, ipAddress };
}

export class AuthController {
  private readonly service: AuthService;

  constructor({ authService }: Pick<Cradle, "authService">) {
    this.service = authService;
  }

  register = async (c: AppContext) =>
    created(c, await this.service.register(await jsonBody(c, registerDto), sessionMeta(c)), {
      message: "Account created",
    });

  login = async (c: AppContext) =>
    ok(c, await this.service.login(await jsonBody(c, credentialsDto), sessionMeta(c)));

  refresh = async (c: AppContext) =>
    ok(c, await this.service.refresh((await jsonBody(c, refreshDto)).refreshToken, sessionMeta(c)));

  logout = async (c: AppContext) => {
    await this.service.logout((await jsonBody(c, refreshDto)).refreshToken);
    return ok(c, null, { message: "Signed out" });
  };

  me = async (c: AppContext) => ok(c, await this.service.me(c.get("userId")));

  updatePreferences = async (c: AppContext) =>
    ok(c, await this.service.updatePreferences(c.get("userId"), await jsonBody(c, updatePreferencesDto)), {
      message: "Study goals saved",
    });

  sessions = async (c: AppContext) =>
    ok(c, await this.service.listSessions(c.get("userId"), c.get("sessionFamilyId")));

  revokeSession = async (c: AppContext) => {
    await this.service.revokeSession(c.get("userId"), uuidParam(c, "id"));
    return ok(c, null, { message: "Session signed out" });
  };

  logoutAll = async (c: AppContext) => {
    await this.service.logoutAll(c.get("userId"));
    return ok(c, null, { message: "Signed out everywhere" });
  };

  changePassword = async (c: AppContext) => {
    await this.service.changePassword(c.get("userId"), await jsonBody(c, changePasswordDto));
    return ok(c, null, { message: "Password changed" });
  };
}
