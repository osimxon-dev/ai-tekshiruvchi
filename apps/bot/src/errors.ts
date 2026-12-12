import { TEXT } from "./messages";

/**
 * Backend AppError ({code, message}) xabarlari allaqachon o'zbekcha va foydalanuvchi uchun yozilgan.
 * Boshqa xatolarning ichki tafsiloti (URL, token, stack) foydalanuvchiga ko'rsatilmaydi.
 */
export function userMessageFor(err: unknown): string {
  if (
    err instanceof Error &&
    typeof (err as { code?: unknown }).code === "string" &&
    /^[A-Z_]+$/.test((err as unknown as { code: string }).code)
  ) {
    return err.message;
  }
  return TEXT.genericError;
}

export function errorCode(err: unknown): string | undefined {
  const code = (err as { code?: unknown } | null)?.code;
  return typeof code === "string" ? code : undefined;
}
