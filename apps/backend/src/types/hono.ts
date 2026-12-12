import type { User } from "./domain";

/** Hono context o'zgaruvchilari. */
export interface AppEnv {
  Variables: {
    requestId: string;
    user: User;
  };
}
