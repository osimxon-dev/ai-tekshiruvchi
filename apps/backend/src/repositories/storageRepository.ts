import { AppError } from "../lib/errors";
import type { Db } from "./supabaseClient";

export interface StorageRepository {
  upload(path: string, bytes: Uint8Array, contentType: string): Promise<void>;
  remove(path: string): Promise<void>;
}

export function createStorageRepository(db: Db, bucket: string): StorageRepository {
  return {
    async upload(path, bytes, contentType) {
      const { error } = await db.storage.from(bucket).upload(path, bytes, { contentType, upsert: false });
      if (error) throw new AppError("STORAGE_ERROR", "Faylni saqlab bo'lmadi.", { message: error.message });
    },
    async remove(path) {
      const { error } = await db.storage.from(bucket).remove([path]);
      if (error) throw new AppError("STORAGE_ERROR", "Faylni o'chirib bo'lmadi.", { message: error.message });
    },
  };
}
