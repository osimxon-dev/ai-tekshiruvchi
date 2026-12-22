import { describe, expect, it, vi } from "vitest";
import { createApiClient } from "./api";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

function setup(response: Response | Error, token: string | null = "tok") {
  const fetchFn = vi.fn(async (_url: string, _init?: RequestInit) => {
    if (response instanceof Error) throw response;
    return response;
  });
  const onUnauthorized = vi.fn();
  const api = createApiClient({
    baseUrl: "https://example.test/",
    fetch: fetchFn as unknown as typeof fetch,
    getToken: () => token,
    onUnauthorized,
  });
  const sent = () => {
    const [url, init] = fetchFn.mock.calls[0]!;
    return { url, init: init!, headers: new Headers(init!.headers) };
  };
  return { api, sent, onUnauthorized };
}

describe("apiClient", () => {
  it("kodni yuboradi; token bo'lmasa authorization sarlavhasi yo'q", async () => {
    const { api, sent } = setup(json({ token: "t", tokenType: "Bearer", expiresIn: 60 }), null);
    await expect(api.connect("123456")).resolves.toEqual({ token: "t", tokenType: "Bearer", expiresIn: 60 });
    expect(sent().url).toBe("https://example.test/api/auth/connect");
    expect(JSON.parse(sent().init.body as string)).toEqual({ code: "123456" });
    expect(sent().headers.has("authorization")).toBe(false);
  });

  it("hujjatlar ro'yxatini Bearer token bilan oladi", async () => {
    const { api, sent } = setup(json({ documents: [{ id: "1" }] }));
    await expect(api.listDocuments()).resolves.toEqual([{ id: "1" }]);
    expect(sent().headers.get("authorization")).toBe("Bearer tok");
  });

  it("faylni multipart 'file' maydonida yuboradi", async () => {
    const { api, sent } = setup(json({ id: "1" }, 201));
    await api.uploadDocument(new File(["salom"], "a.txt"));
    expect((sent().init.body as FormData).get("file")).toBeInstanceOf(File);
  });

  it("hujjatni o'chiradi (204, tanasiz javob)", async () => {
    const { api, sent } = setup(new Response(null, { status: 204 }));
    await expect(api.deleteDocument("d-1")).resolves.toBeUndefined();
    expect(sent().url).toBe("https://example.test/api/documents/d-1");
    expect(sent().init.method).toBe("DELETE");
  });

  it("server xabarini xatoga aylantiradi va 401 da onUnauthorized chaqiradi", async () => {
    const { api, onUnauthorized } = setup(json({ error: { code: "UNAUTHORIZED", message: "Eskirgan" } }, 401));
    await expect(api.listDocuments()).rejects.toMatchObject({ message: "Eskirgan", status: 401, code: "UNAUTHORIZED" });
    expect(onUnauthorized).toHaveBeenCalled();
  });

  it("token yo'qligida 401 (noto'g'ri kod) sessiyani tozalamaydi", async () => {
    const { api, onUnauthorized } = setup(json({ error: { code: "UNAUTHORIZED", message: "Kod noto'g'ri" } }, 401), null);
    await expect(api.connect("000000")).rejects.toMatchObject({ message: "Kod noto'g'ri" });
    expect(onUnauthorized).not.toHaveBeenCalled();
  });

  it("tarmoq xatosi va JSON bo'lmagan javob uchun tushunarli xabar", async () => {
    await expect(setup(new Error("dns")).api.listDocuments()).rejects.toMatchObject({ code: "NETWORK" });
    await expect(setup(new Response("<html>", { status: 502 })).api.listDocuments()).rejects.toMatchObject({
      status: 502,
      code: "HTTP_ERROR",
    });
  });
});
