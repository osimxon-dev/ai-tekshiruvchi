import { chatRequestSchema, type DocumentDto } from "@hujjat/shared";
import { useEffect, useRef, useState, type Dispatch, type FormEvent, type SetStateAction } from "react";
import { errorMessage } from "../lib/api";
import { formatSource, uniqueSources, type ChatMessage } from "../lib/chat";
import { api } from "../lib/client";

function Message({ message }: { message: ChatMessage }) {
  if (message.role === "user") {
    return <li className="ml-auto max-w-[80%] whitespace-pre-wrap rounded-xl bg-blue-600 px-4 py-2 text-white">{message.text}</li>;
  }
  if (message.role === "error") {
    return (
      <li role="alert" className="max-w-[80%] rounded-xl border border-red-200 bg-red-50 px-4 py-2 text-red-800">
        {message.text}
      </li>
    );
  }
  const { response } = message;
  return (
    <li className="max-w-[80%] rounded-xl border border-slate-200 bg-white px-4 py-2">
      <p className="whitespace-pre-wrap">{response.answer}</p>
      {response.sources.length > 0 && (
        <div className="mt-2 border-t border-slate-100 pt-2 text-xs text-slate-600">
          {uniqueSources(response.sources).map((source) => (
            <details key={`${source.documentId}-${source.chunkIndex}`} className="mt-1">
              <summary className="cursor-pointer">Manba: {formatSource(source)}</summary>
              <p className="mt-1 whitespace-pre-wrap text-slate-500">{source.snippet}</p>
            </details>
          ))}
        </div>
      )}
    </li>
  );
}

interface Props {
  document: DocumentDto | null;
  /** Suhbat Workspace'da turadi: hujjat almashtirilganda ham saqlanadi va kechikkan javob yo'qolmaydi. */
  messages: ChatMessage[];
  setMessages: Dispatch<SetStateAction<ChatMessage[]>>;
}

export function ChatPanel({ document, messages, setMessages }: Props) {
  const [question, setQuestion] = useState("");
  const [busy, setBusy] = useState(false);
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => {
    end.current?.scrollIntoView({ block: "end" });
  }, [messages, busy]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    const parsed = chatRequestSchema.safeParse({ question, documentIds: document ? [document.id] : undefined });
    if (!parsed.success) return setMessages((m) => [...m, { role: "error", text: parsed.error.issues[0]!.message }]);
    setMessages((m) => [...m, { role: "user", text: parsed.data.question }]);
    setQuestion("");
    setBusy(true);
    try {
      const response = await api.ask(parsed.data);
      setMessages((m) => [...m, { role: "assistant", response }]);
    } catch (err) {
      setMessages((m) => [...m, { role: "error", text: errorMessage(err) }]);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="flex min-w-0 flex-1 flex-col">
      <header className="truncate border-b border-slate-200 bg-white px-4 py-3 text-sm font-medium">{document?.name ?? "Barcha hujjatlar"}</header>
      <div className="flex-1 overflow-y-auto p-4">
        {messages.length === 0 && (
          <p className="text-sm text-slate-500">{document ? "Shu hujjat" : "Barcha hujjatlaringiz"} bo'yicha savol bering — lotin yoki kirill yozuvida.</p>
        )}
        <ul className="flex flex-col gap-3 text-sm">
          {messages.map((message, i) => (
            <Message key={i} message={message} />
          ))}
        </ul>
        {busy && <p className="mt-3 text-sm text-slate-500">Javob tayyorlanmoqda…</p>}
        <div ref={end} />
      </div>
      <form onSubmit={submit} className="flex gap-2 border-t border-slate-200 bg-white p-3">
        <input
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          aria-label="Savol"
          placeholder="Savolingizni yozing"
          maxLength={2000}
          className="min-w-0 flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
        />
        <button
          type="submit"
          disabled={busy || question.trim().length < 2}
          className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
        >
          Yuborish
        </button>
      </form>
    </main>
  );
}
