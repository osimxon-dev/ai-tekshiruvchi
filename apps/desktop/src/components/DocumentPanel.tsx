import type { DocumentDto } from "@hujjat/shared";
import { useRef, useState, type ChangeEvent } from "react";
import { ACCEPTED_FILES, describeDocument } from "../lib/documents";

interface Props {
  documents: DocumentDto[] | null;
  selectedId: string | null;
  uploading: string | null;
  error: string | null;
  /** null — barcha hujjatlar bo'yicha. */
  onSelect: (id: string | null) => void;
  onUpload: (file: File) => void;
  onDelete: (id: string) => void;
  onRefresh: () => void;
  onDisconnect: () => void;
}

export function DocumentPanel(props: Props) {
  const input = useRef<HTMLInputElement>(null);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);

  function pick(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = ""; // shu faylni qayta tanlash mumkin bo'lsin
    if (file) props.onUpload(file);
  }

  return (
    <aside className="flex w-72 shrink-0 flex-col border-r border-slate-200 bg-white">
      <div className="p-3">
        <input ref={input} type="file" accept={ACCEPTED_FILES} onChange={pick} className="hidden" />
        <button
          onClick={() => input.current?.click()}
          disabled={props.uploading !== null}
          className="w-full rounded-lg bg-blue-600 px-3 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
        >
          {props.uploading ? "Yuklanmoqda…" : "Fayl yuklash"}
        </button>
        <p className="mt-2 truncate text-xs text-slate-500">{props.uploading ?? "PDF, DOCX, TXT, MD yoki CSV"}</p>
        {props.error && (
          <p role="alert" className="mt-2 text-xs text-red-700">
            {props.error}
          </p>
        )}
      </div>
      <ul className="flex-1 overflow-y-auto px-2">
        {props.documents?.some((d) => d.status === "ready") && (
          <li className="mb-1">
            <button
              onClick={() => props.onSelect(null)}
              aria-pressed={props.selectedId === null}
              className="w-full rounded-lg px-3 py-2 text-left text-sm font-medium hover:bg-slate-100 aria-pressed:bg-blue-50 aria-pressed:text-blue-900"
            >
              Barcha hujjatlar
            </button>
          </li>
        )}
        {props.documents?.map((doc) => (
          <li key={doc.id} className="mb-1">
            <div className="flex items-center gap-1">
              <button
                onClick={() => props.onSelect(doc.id)}
                disabled={doc.status !== "ready"}
                aria-pressed={doc.id === props.selectedId}
                className="min-w-0 flex-1 rounded-lg px-3 py-2 text-left hover:bg-slate-100 disabled:opacity-50 aria-pressed:bg-blue-50 aria-pressed:text-blue-900"
              >
                <span className="block truncate text-sm font-medium">{doc.name}</span>
                <span className="block text-xs text-slate-500">{describeDocument(doc)}</span>
              </button>
              <button
                onClick={() => setConfirmingId(doc.id)}
                aria-label={`${doc.name} hujjatini o'chirish`}
                title="O'chirish"
                className="rounded-lg px-2 py-2 text-slate-500 hover:bg-red-50 hover:text-red-700"
              >
                ✕
              </button>
            </div>
            {confirmingId === doc.id && (
              <div role="alert" className="mt-1 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-800">
                Hujjat butunlay o'chadi, uni tiklab bo'lmaydi.
                <div className="mt-2 flex gap-3 font-medium">
                  <button
                    onClick={() => {
                      setConfirmingId(null);
                      props.onDelete(doc.id);
                    }}
                    className="underline"
                  >
                    O'chirish
                  </button>
                  <button onClick={() => setConfirmingId(null)} className="text-slate-700 underline">
                    Bekor qilish
                  </button>
                </div>
              </div>
            )}
          </li>
        ))}
        {props.documents?.length === 0 && <li className="px-3 text-sm text-slate-500">Hali hujjat yo'q.</li>}
        {props.documents === null && !props.error && <li className="px-3 text-sm text-slate-500">Yuklanmoqda…</li>}
      </ul>
      <div className="flex justify-between border-t border-slate-200 p-3 text-sm text-slate-600">
        <button onClick={props.onRefresh} className="underline">
          Yangilash
        </button>
        <button onClick={props.onDisconnect} className="underline">
          Chiqish
        </button>
      </div>
    </aside>
  );
}
