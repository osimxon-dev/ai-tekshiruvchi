import { connectRequestSchema } from "@hujjat/shared";
import { useState, type FormEvent } from "react";
import { errorMessage } from "../lib/api";
import { api } from "../lib/client";

export function ConnectScreen({ notice, onConnected }: { notice: string | null; onConnected: (token: string) => Promise<void> }) {
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const parsed = connectRequestSchema.safeParse({ code });
    if (!parsed.success) return setError(parsed.error.issues[0]!.message);
    setBusy(true);
    setError(null);
    try {
      const { token } = await api.connect(parsed.data.code);
      await onConnected(token);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="flex h-full items-center justify-center p-6">
      <form onSubmit={submit} className="w-full max-w-sm rounded-xl border border-slate-200 bg-white p-6">
        <h1 className="text-xl font-semibold">Hujjat Yordamchi</h1>
        <p className="mt-2 text-sm text-slate-600">
          Telegram botda <code className="rounded bg-slate-100 px-1">/connect</code> buyrug'ini yuboring va kelgan 6 xonali
          kodni kiriting.
        </p>
        {notice && <p className="mt-3 text-sm text-amber-700">{notice}</p>}
        <label htmlFor="code" className="mt-4 block text-sm font-medium">
          Ulanish kodi
        </label>
        <input
          id="code"
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
          inputMode="numeric"
          autoFocus
          className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-center text-2xl tracking-[0.3em] focus:border-blue-600 focus:outline-none"
        />
        {error && (
          <p role="alert" className="mt-3 text-sm text-red-700">
            {error}
          </p>
        )}
        <button
          type="submit"
          disabled={busy || code.length !== 6}
          className="mt-4 w-full rounded-lg bg-blue-600 px-3 py-2 font-medium text-white hover:bg-blue-700 disabled:opacity-50"
        >
          {busy ? "Ulanmoqda…" : "Ulanish"}
        </button>
        {busy && <p className="mt-2 text-xs text-slate-500">Server uyqudan uyg'onayotgan bo'lsa, bir daqiqagacha kutish mumkin.</p>}
      </form>
    </main>
  );
}
