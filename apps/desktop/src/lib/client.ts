/** Haqiqiy bog'liqliklar: Tauri buyruqlari va HTTP plagini (so'rov Rust'dan ketadi, CORS kerak emas). */
import { invoke } from "@tauri-apps/api/core";
import { fetch as tauriFetch } from "@tauri-apps/plugin-http";
import { createApiClient } from "./api";
import { createTokenStore } from "./session";

export const tokenStore = createTokenStore(invoke);

let token: string | null = null;
let onExpired: () => void = () => {};

export function setToken(value: string | null) {
  token = value;
}

export function setOnSessionExpired(handler: () => void) {
  onExpired = handler;
}

export const api = createApiClient({
  baseUrl: import.meta.env.VITE_API_URL,
  fetch: tauriFetch,
  getToken: () => token,
  onUnauthorized: () => onExpired(),
});
