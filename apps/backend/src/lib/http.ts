import { AppError } from "./errors";

/** So'rov tanasini JSON sifatida o'qiydi; noto'g'ri JSON bo'lsa VALIDATION_ERROR tashlaydi. */
export async function readJson(req: Request): Promise<unknown> {
  try {
    return await req.json();
  } catch {
    throw new AppError("VALIDATION_ERROR", "So'rov tanasi to'g'ri JSON bo'lishi kerak.");
  }
}
