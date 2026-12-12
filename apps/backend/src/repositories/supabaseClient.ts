import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { AppError } from "../lib/errors";

export type Db = SupabaseClient;

export function createSupabase(url: string, serviceRoleKey: string): Db {
  return createClient(url, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

/** Supabase xatosini AppError ga aylantiradi (ichki tafsilot logga, foydalanuvchiga umumiy xabar). */
export function throwIfDbError(error: { message: string; code?: string } | null, action: string): void {
  if (error) {
    throw new AppError("DATABASE_ERROR", "Bazada xatolik yuz berdi.", { action, code: error.code, message: error.message });
  }
}
