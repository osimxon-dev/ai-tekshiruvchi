import type { ApiError, ChatRequest, ChatResponse, ConnectResponse, DocumentDto } from "@hujjat/shared";

export class ApiRequestError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code: string,
  ) {
    super(message);
    this.name = "ApiRequestError";
  }
}

export interface ApiClientDeps {
  baseUrl: string;
  fetch: typeof fetch;
  getToken: () => string | null;
  /** Token rad etildi (muddati tugagan yoki bekor qilingan). */
  onUnauthorized?: () => void;
}

export interface ApiClient {
  connect(code: string): Promise<ConnectResponse>;
  listDocuments(): Promise<DocumentDto[]>;
  uploadDocument(file: File): Promise<DocumentDto>;
  deleteDocument(id: string): Promise<void>;
  ask(request: ChatRequest): Promise<ChatResponse>;
}

export function createApiClient(deps: ApiClientDeps): ApiClient {
  const base = deps.baseUrl.replace(/\/+$/, "");

  async function send(path: string, init: RequestInit = {}): Promise<Response> {
    const headers = new Headers(init.headers);
    const token = deps.getToken();
    if (token) headers.set("authorization", `Bearer ${token}`);

    let response: Response;
    try {
      response = await deps.fetch(`${base}${path}`, { ...init, headers });
    } catch {
      throw new ApiRequestError("Serverga ulanib bo'lmadi. Internetni tekshirib, qayta urinib ko'ring.", 0, "NETWORK");
    }
    if (response.ok) return response;

    const body = (await response.json().catch(() => null)) as ApiError | null;
    if (response.status === 401 && token) deps.onUnauthorized?.();
    throw new ApiRequestError(
      body?.error.message ?? `Server xatosi (${response.status}). Birozdan so'ng urinib ko'ring.`,
      response.status,
      body?.error.code ?? "HTTP_ERROR",
    );
  }

  const json = async <T>(path: string, init?: RequestInit) => (await send(path, init)).json() as Promise<T>;
  const post = (body: unknown): RequestInit => ({
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });

  return {
    connect: (code) => json<ConnectResponse>("/api/auth/connect", post({ code })),
    async listDocuments() {
      return (await json<{ documents: DocumentDto[] }>("/api/documents")).documents;
    },
    uploadDocument(file) {
      const form = new FormData();
      form.append("file", file);
      return json<DocumentDto>("/api/documents", { method: "POST", body: form });
    },
    async deleteDocument(id) {
      await send(`/api/documents/${encodeURIComponent(id)}`, { method: "DELETE" });
    },
    ask: (request) => json<ChatResponse>("/api/chat", post(request)),
  };
}

export function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}
