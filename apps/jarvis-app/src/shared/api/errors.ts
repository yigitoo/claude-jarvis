import { ProblemSchema, type Problem } from "@superskill/protocol";

export type ApiErrorKind = "network" | "http" | "invalid_response";

/** Every failure from the daemon surfaces as this one type (RFC 9457 problem when available). */
export class ApiError extends Error {
  constructor(
    readonly kind: ApiErrorKind,
    message: string,
    readonly status: number | null = null,
    readonly problem: Problem | null = null,
  ) {
    super(message);
    this.name = "ApiError";
  }

  get code(): string | undefined {
    return this.problem?.code;
  }

  get isNetwork(): boolean {
    return this.kind === "network";
  }
}

export const HTTP_UNAUTHORIZED = 401;
export const HTTP_TOO_MANY = 429;

export async function errorFromResponse(res: Response): Promise<ApiError> {
  let problem: Problem | null = null;
  try {
    const parsed = ProblemSchema.safeParse(await res.json());
    if (parsed.success) problem = parsed.data;
  } catch {
    // Body was not JSON; fall back to the status line.
  }
  const message = problem?.detail ?? problem?.title ?? `Request failed (${res.status})`;
  return new ApiError("http", message, res.status, problem);
}

export function networkError(): ApiError {
  return new ApiError("network", "Can't reach your computer.");
}

export function isAbort(e: unknown): boolean {
  return e instanceof DOMException && e.name === "AbortError";
}
