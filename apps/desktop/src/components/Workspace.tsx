import type { DocumentDto } from "@hujjat/shared";
import { useEffect, useState, type SetStateAction } from "react";
import { errorMessage } from "../lib/api";
import type { ChatMessage } from "../lib/chat";
import { api } from "../lib/client";
import { isSupportedFile, keepSelection } from "../lib/documents";
import { ChatPanel } from "./ChatPanel";
import { DocumentPanel } from "./DocumentPanel";

export function Workspace({ onDisconnect }: { onDisconnect: () => void }) {
  const [documents, setDocuments] = useState<DocumentDto[] | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [uploading, setUploading] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [chats, setChats] = useState<Record<string, ChatMessage[]>>({});

  async function refresh() {
    setError(null);
    try {
      const list = await api.listDocuments();
      setDocuments(list);
      setSelectedId((id) => keepSelection(id, list));
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  async function upload(file: File) {
    if (!isSupportedFile(file.name)) return setError("Faqat PDF, DOCX, TXT, MD yoki CSV fayl yuklash mumkin.");
    setUploading(file.name);
    setError(null);
    try {
      const doc = await api.uploadDocument(file);
      setDocuments((list) => [doc, ...(list ?? []).filter((d) => d.id !== doc.id)]);
      setSelectedId(doc.id);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setUploading(null);
    }
  }

  async function remove(id: string) {
    setError(null);
    try {
      await api.deleteDocument(id);
      setDocuments((list) => (list ?? []).filter((d) => d.id !== id));
      setSelectedId((selected) => (selected === id ? null : selected));
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  const selected = documents?.find((d) => d.id === selectedId);
  const chatKey = selected?.id ?? "all";

  function setMessages(update: SetStateAction<ChatMessage[]>) {
    setChats((all) => ({ ...all, [chatKey]: typeof update === "function" ? update(all[chatKey] ?? []) : update }));
  }

  useEffect(() => {
    void refresh();
  }, []);

  return (
    <div className="flex h-full">
      <DocumentPanel
        documents={documents}
        selectedId={selectedId}
        uploading={uploading}
        error={error}
        onSelect={setSelectedId}
        onUpload={(file) => void upload(file)}
        onDelete={(id) => void remove(id)}
        onRefresh={() => void refresh()}
        onDisconnect={onDisconnect}
      />
      {documents?.some((d) => d.status === "ready") ? (
        <ChatPanel key={chatKey} document={selected ?? null} messages={chats[chatKey] ?? []} setMessages={setMessages} />
      ) : (
        <main className="flex min-w-0 flex-1 items-center justify-center text-sm text-slate-500">{documents === null ? "Yuklanmoqda…" : "Boshlash uchun chapdan hujjat yuklang."}</main>
      )}
    </div>
  );
}
