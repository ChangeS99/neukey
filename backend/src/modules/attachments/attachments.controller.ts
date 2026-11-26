import { ok, created } from "@/shared/http/response";
import type { Cradle } from "@/container/cradle";
import { BadRequestError } from "@/shared/errors";
import type { AppContext } from "@/shared/http/app-env";
import { jsonBody, uuidParam } from "@/shared/http/params";
import { attachmentKindQuery, createAttachmentDto, updateAttachmentDto } from "./attachments.dto";
import type { AttachmentsService } from "./attachments.service";

export class AttachmentsController {
  private readonly service: AttachmentsService;

  constructor({ attachmentsService }: Pick<Cradle, "attachmentsService">) {
    this.service = attachmentsService;
  }

  listByKp = async (c: AppContext) => {
    const kind = attachmentKindQuery.safeParse(c.req.query("kind"));
    if (!kind.success) throw new BadRequestError("kind must be 'source' or 'link'");
    return ok(c, await this.service.listByKp(c.get("userId"), uuidParam(c, "kpId"), kind.data));
  };

  create = async (c: AppContext) =>
    created(c, await this.service.create(c.get("userId"), uuidParam(c, "kpId"), await jsonBody(c, createAttachmentDto)), {
      message: "Attachment added",
    });

  update = async (c: AppContext) =>
    ok(c, await this.service.update(c.get("userId"), uuidParam(c, "id"), await jsonBody(c, updateAttachmentDto)), {
      message: "Attachment updated",
    });

  delete = async (c: AppContext) => {
    await this.service.delete(c.get("userId"), uuidParam(c, "id"));
    return ok(c, null, { message: "Attachment deleted" });
  };
}
