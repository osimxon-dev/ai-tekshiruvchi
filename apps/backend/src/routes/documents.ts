import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { z } from "zod";
import { AppError } from "../lib/errors";
import type { DocumentService, IndexingService } from "../services";
import { toDocumentDto } from "../services";
import type { AppEnv, UploadedFile } from "../types";

export interface DocumentRouteDeps {
  indexing: IndexingService;
  documents: DocumentService;
  maxUploadBytes: number;
}

const idSchema = z.uuid("Hujjat ID noto'g'ri");

/** multipart/form-data dagi "file" maydonini o'qiydi. */
export async function readUploadedFile(form: Record<string, unknown>): Promise<UploadedFile> {
  const file = form["file"];
  if (!(file instanceof File)) {
    throw new AppError("VALIDATION_ERROR", "Fayl topilmadi: multipart/form-data da 'file' maydonini yuboring.");
  }
  return { name: file.name, mimeType: file.type, bytes: new Uint8Array(await file.arrayBuffer()) };
}

export function documentRoutes(deps: DocumentRouteDeps) {
  const maxMb = Math.round(deps.maxUploadBytes / 1024 / 1024);
  return new Hono<AppEnv>()
    .post(
      "/",
      bodyLimit({
        maxSize: deps.maxUploadBytes,
        onError: () => {
          throw new AppError("FILE_TOO_LARGE", `Fayl hajmi ${maxMb} MB dan oshmasligi kerak.`);
        },
      }),
      async (c) => {
        const file = await readUploadedFile(await c.req.parseBody());
        const doc = await deps.indexing.indexDocument(c.get("user").id, file);
        return c.json(toDocumentDto(doc), 201);
      },
    )
    .get("/", async (c) => c.json({ documents: await deps.documents.list(c.get("user").id) }))
    .delete("/:id", async (c) => {
      const parsed = idSchema.safeParse(c.req.param("id"));
      if (!parsed.success) throw new AppError("VALIDATION_ERROR", "Hujjat ID noto'g'ri.");
      await deps.documents.remove(c.get("user").id, parsed.data);
      return c.body(null, 204);
    });
}
