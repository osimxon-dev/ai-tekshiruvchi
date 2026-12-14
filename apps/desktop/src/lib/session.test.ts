import { describe, expect, it, vi } from "vitest";
import { createTokenStore } from "./session";

describe("createTokenStore", () => {
  it("Rust buyruqlarini chaqiradi", async () => {
    const invoke = vi.fn(async (command: string) => (command === "load_token" ? "tok" : null));
    const store = createTokenStore(invoke);
    await expect(store.load()).resolves.toBe("tok");
    await store.save("yangi");
    await store.clear();
    expect(invoke.mock.calls).toEqual([["load_token"], ["save_token", { token: "yangi" }], ["clear_token"]]);
  });
});
