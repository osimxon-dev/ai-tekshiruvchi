import { throwIfDbError, type Db } from "./supabaseClient";

export interface NewConnectCode {
  userId: string;
  codeHash: string;
  expiresAt: Date;
}

export interface ConnectCodeRepository {
  /** Foydalanuvchining oldingi faol kodlarini bekor qilib, yangisini yozadi. Xesh band bo'lsa "collision". */
  create(code: NewConnectCode): Promise<"ok" | "collision">;
  /** 3-bosqich (desktop): kodni atomar ishlatadi. Yaroqsiz bo'lsa null. */
  redeem(codeHash: string): Promise<string | null>;
}

const UNIQUE_VIOLATION = "23505";

export function createConnectCodeRepository(db: Db): ConnectCodeRepository {
  const table = () => db.from("connect_codes");
  return {
    async create({ userId, codeHash, expiresAt }) {
      const now = new Date().toISOString();
      const revoke = await table().update({ used_at: now }).eq("user_id", userId).is("used_at", null);
      throwIfDbError(revoke.error, "connect_codes.revokePrevious");
      // Muddati o'tganlar faol indeksni band qilmasin
      const expire = await table().update({ used_at: now }).is("used_at", null).lt("expires_at", now);
      throwIfDbError(expire.error, "connect_codes.expireOld");

      const { error } = await table().insert({ user_id: userId, code_hash: codeHash, expires_at: expiresAt.toISOString() });
      if (error?.code === UNIQUE_VIOLATION) return "collision";
      throwIfDbError(error, "connect_codes.insert");
      return "ok";
    },
    async redeem(codeHash) {
      const { data, error } = await db.rpc("redeem_connect_code", { p_code_hash: codeHash });
      throwIfDbError(error, "rpc.redeem_connect_code");
      return (data as string | null) ?? null;
    },
  };
}
