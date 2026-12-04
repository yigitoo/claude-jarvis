import { credentials } from "../auth/credentials";
import { createApiClient } from "./client";

export { ApiError } from "./errors";
export { newIdempotencyKey } from "./idempotency";
export type { ApiClient } from "./client";

/** The app-wide client: same-origin, bearer token from the paired device credential. */
export const api = createApiClient({
  getToken: () => credentials.get()?.token ?? null,
  onUnauthorized: (token) => credentials.rejected(token),
});
