import { useEffect, useState } from "react";
import { ConnectScreen } from "./components/ConnectScreen";
import { errorMessage } from "./lib/api";
import { api, setOnSessionExpired, setToken, tokenStore } from "./lib/client";

type State = { status: "loading" } | { status: "signedOut"; notice: string | null } | { status: "signedIn" };

export function App() {
  const [state, setState] = useState<State>({ status: "loading" });

  async function signOut(notice: string | null) {
    setToken(null);
    await tokenStore.clear().catch(() => {});
    setState({ status: "signedOut", notice });
  }

  async function disconnect() {
    // Server javob bermasa ham lokal token o'chadi
    await api.disconnect().catch(() => {});
    await signOut(null);
  }

  async function connected(token: string) {
    await tokenStore.save(token).catch((err: unknown) => {
      throw new Error(`Tokenni kalit saqlagichiga yozib bo'lmadi: ${errorMessage(err)}`);
    });
    setToken(token);
    setState({ status: "signedIn" });
  }

  useEffect(() => {
    setOnSessionExpired(() => void signOut("Ulanish muddati tugagan. Qayta ulaning."));
    tokenStore.load().then(
      (token) => {
        setToken(token);
        setState(token ? { status: "signedIn" } : { status: "signedOut", notice: null });
      },
      (err: unknown) => setState({ status: "signedOut", notice: `Kalit saqlagichi ochilmadi: ${errorMessage(err)}` }),
    );
  }, []);

  if (state.status === "loading") return <p className="p-6 text-sm text-slate-500">Yuklanmoqda…</p>;
  if (state.status === "signedOut") return <ConnectScreen notice={state.notice} onConnected={connected} />;
  return (
    <main className="p-6">
      <button onClick={() => void disconnect()} className="text-sm text-slate-600 underline">
        Chiqish
      </button>
    </main>
  );
}
