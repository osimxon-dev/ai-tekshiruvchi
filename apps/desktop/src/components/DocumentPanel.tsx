import type { DocumentDto } from "@hujjat/shared";
import { useRef, type ChangeEvent } from "react";
import { ACCEPTED_FILES, describeDocument } from "../lib/documents";

interface Props {
  documents: DocumentDto[] | null;
  selectedId: string | null;
  uploading: string | null;
  error: string | null;
  onSelect: (id: string) => void;
  onUpload: (file: File) => void;
  onRefresh: () => void;
  onDisconnect: () => void;
}

export function DocumentPanel(props: Props) {
  const input = useRef<HTMLInputElement>(null);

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
        {props.documents?.map((doc) => (
          <li key={doc.id}>
            <button
              onClick={() => props.onSelect(doc.id)}
              disabled={doc.status !== "ready"}
              aria-pressed={doc.id === props.selectedId}
              className="mb-1 w-full rounded-lg px-3 py-2 text-left hover:bg-slate-100 disabled:opacity-50 aria-pressed:bg-blue-50 aria-pressed:text-blue-900"
            >
              <span className="block truncate text-sm font-medium">{doc.name}</span>
              <span className="block text-xs text-slate-500">{describeDocument(doc)}</span>
            </button>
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
