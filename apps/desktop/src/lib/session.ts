/** Tokenni saqlash (Rust tomonda OS kalit saqlagichi) va xotiradagi nusxasi. */
export interface TokenStore {
  load(): Promise<string | null>;
  save(token: string): Promise<void>;
  clear(): Promise<void>;
}

type Invoke = (command: string, args?: Record<string, unknown>) => Promise<unknown>;

export function createTokenStore(invoke: Invoke): TokenStore {
  return {
    async load() {
      return ((await invoke("load_token")) as string | null) ?? null;
    },
    async save(token) {
      await invoke("save_token", { token });
    },
    async clear() {
      await invoke("clear_token");
    },
  };
}
