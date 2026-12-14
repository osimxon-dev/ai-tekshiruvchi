import { createHmac, randomInt } from "node:crypto";
import type { ConnectCodeRepository } from "../repositories";
import { AppError } from "../lib/errors";

export const CONNECT_CODE_TTL_MS = 10 * 60 * 1000;
const MAX_ATTEMPTS = 5;

export interface ConnectService {
  createCode(userId: string): Promise<{ code: string; expiresAt: Date }>;
  redeemCode(code: string): Promise<string | null>;
}

export interface ConnectDeps {
  codes: ConnectCodeRepository;
  /** HMAC kaliti: 6 xonali kodni bazadan oddiy sha256 bilan tiklab bo'lmasin. */
  hashSecret: string;
  now?: () => number;
  random?: (max: number) => number;
}

/** Kriptografik tasodifiy 6 xonali kod (oldingi nollar saqlanadi). */
export function generateCode(random: (max: number) => number = (max) => randomInt(0, max)): string {
  return String(random(1_000_000)).padStart(6, "0");
}

/** Bazada faqat xesh saqlanadi. 3-bosqichda kodni tekshirish ham shu funksiya bilan bo'ladi. */
export function hashConnectCode(code: string, secret: string): string {
  return createHmac("sha256", secret).update(code).digest("hex");
}

export function createConnectService(deps: ConnectDeps): ConnectService {
  const now = deps.now ?? Date.now;
  return {
    async createCode(userId) {
      for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
        const code = generateCode(deps.random);
        const expiresAt = new Date(now() + CONNECT_CODE_TTL_MS);
        const result = await deps.codes.create({ userId, codeHash: hashConnectCode(code, deps.hashSecret), expiresAt });
        if (result === "ok") return { code, expiresAt };
      }
      throw new AppError("INTERNAL_ERROR", "Kod yaratib bo'lmadi. Birozdan so'ng qayta urinib ko'ring.");
    },
    async redeemCode(code) {
      return deps.codes.redeem(hashConnectCode(code, deps.hashSecret));
    },
  };
}
