import type { BotServices } from "@hujjat/bot";
import {
  toDocumentDto,
  type AssistantService,
  type ConnectService,
  type DocumentService,
  type HistoryService,
  type IndexingService,
  type SelectionService,
  type UserService,
} from "../services";

export interface BotServiceDeps {
  users: UserService;
  indexing: IndexingService;
  documents: DocumentService;
  assistant: AssistantService;
  selection: SelectionService;
  history: HistoryService;
  connect: ConnectService;
}

/** Bot interfeysini backend servislariga ulaydi (bitta jarayon, HTTP siz). */
export function createBotServices(d: BotServiceDeps): BotServices {
  return {
    ensureUser: async (telegramId) => {
      const { id, unlimited } = await d.users.ensureTelegramUser(telegramId);
      return { id, unlimited };
    },
    indexDocument: async (userId, file) => toDocumentDto(await d.indexing.indexDocument(userId, file)),
    listDocuments: (userId) => d.documents.list(userId),
    deleteDocument: (userId, id) => d.documents.remove(userId, id),
    getSelectedDocument: (userId) => d.selection.getSelected(userId),
    selectDocument: (userId, id) => d.selection.select(userId, id),
    ask: (userId, question, documentIds) => d.assistant.ask({ userId, question, documentIds }),
    askAboutImage: (userId, question, image) => d.assistant.askAboutImage(userId, question, image),
    summarize: (userId, id) => d.assistant.summarize(userId, id),
    transcribe: (audio) => d.assistant.transcribe(audio),
    recordExchange: (userId, q, res) => d.history.recordExchange(userId, q, res),
    clearHistory: (userId) => d.history.clear(userId),
    createConnectCode: (userId) => d.connect.createCode(userId),
  };
}
