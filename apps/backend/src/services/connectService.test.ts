import { describe, expect, it, vi } from "vitest";
import { USER } from "../test/fakes";
import { CONNECT_CODE_TTL_MS, createConnectService, generateCode, hashConnectCode } from "./connectService";

const SECRET = "test-secret-1234567890";

describe("generateCode", () => {
  it("har doim 6 xonali, oldingi nollar saqlanadi", () => {
    expect(generateCode(() => 42)).toBe("000042");
    expect(generateCode(() => 999_999)).toBe("999999");
    for (let i = 0; i < 50; i++) expect(generateCode()).toMatch(/^\d{6}$/);
  });
});

describe("hashConnectCode", () => {
  it("kodning o'zi saqlanmaydi; kalitga bog'liq HMAC", () => {
    const h = hashConnectCode("123456", SECRET);
    expect(h).toMatch(/^[0-9a-f]{64}$/);
    expect(h).not.toContain("123456");
    expect(hashConnectCode("123456", SECRET)).toBe(h);
    expect(hashConnectCode("123456", "boshqa-kalit-123456")).not.toBe(h);
  });
});

describe("connectService.createCode", () => {
  it("10 daqiqalik kod yaratadi va faqat xeshini saqlaydi", async () => {
    const codes = { create: vi.fn(async () => "ok" as const), redeem: vi.fn() };
    const service = createConnectService({ codes, hashSecret: SECRET, now: () => 1_000, random: () => 7 });
    const res = await service.createCode(USER.id);
    expect(res).toEqual({ code: "000007", expiresAt: new Date(1_000 + CONNECT_CODE_TTL_MS) });
    expect(codes.create).toHaveBeenCalledWith({
      userId: USER.id,
      codeHash: hashConnectCode("000007", SECRET),
      expiresAt: new Date(1_000 + CONNECT_CODE_TTL_MS),
    });
  });

  it("xesh band bo'lsa (collision) yangi kod bilan qayta urinadi", async () => {
    const codes = {
      create: vi.fn<() => Promise<"ok" | "collision">>().mockResolvedValueOnce("collision").mockResolvedValueOnce("ok"),
      redeem: vi.fn(),
    };
    let n = 0;
    const service = createConnectService({ codes, hashSecret: SECRET, random: () => ++n });
    expect((await service.createCode(USER.id)).code).toBe("000002");
    expect(codes.create).toHaveBeenCalledTimes(2);
  });

  it("doimiy collision — tushunarli xato", async () => {
    const codes = { create: vi.fn(async () => "collision" as const), redeem: vi.fn() };
    await expect(createConnectService({ codes, hashSecret: SECRET }).createCode(USER.id)).rejects.toMatchObject({
      code: "INTERNAL_ERROR",
    });
    expect(codes.create).toHaveBeenCalledTimes(5);
  });
});
