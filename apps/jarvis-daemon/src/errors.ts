/** Machine-readable problem codes (Problem.code in the protocol). Defined once, used by services and HTTP. */
export const ProblemCode = {
  badRequest: "bad_request",
  validation: "validation_failed",
  unauthorized: "unauthorized",
  forbidden: "forbidden",
  notFound: "not_found",
  conflict: "conflict",
  rateLimited: "rate_limited",
  payloadTooLarge: "payload_too_large",
  workspaceNotAllowed: "workspace_not_allowed",
  agentUnavailable: "agent_unavailable",
  idempotencyConflict: "idempotency_key_reused",
  invalidPairCode: "invalid_pair_code",
  actionFailed: "action_failed",
  unsupportedMediaType: "unsupported_media_type",
  speechUnavailable: "speech_unavailable",
  speechModelMissing: "speech_model_missing",
  speechFailed: "speech_failed",
  ttsUnavailable: "tts_unavailable",
  ttsLanguageUnsupported: "tts_language_unsupported",
  ttsFailed: "tts_failed",
  configInvalid: "config_invalid",
  weatherUnavailable: "weather_unavailable",
  /** The database (or its driver) refused or failed a request. */
  databaseError: "database_error",
  /** A write on a read-only connection, or with writes off. */
  readOnly: "read_only",
  internal: "internal_error",
} as const;
export type ProblemCodeValue = (typeof ProblemCode)[keyof typeof ProblemCode];

/** A domain error that maps 1:1 onto an RFC 9457 problem response. */
export class ServiceError extends Error {
  constructor(
    readonly status: number,
    readonly code: ProblemCodeValue,
    readonly title: string,
    detail?: string,
  ) {
    super(detail ?? title);
    this.name = "ServiceError";
  }
}

export const notFound = (what: string): ServiceError => new ServiceError(404, ProblemCode.notFound, "Not found", `${what} not found`);
export const conflict = (detail: string): ServiceError => new ServiceError(409, ProblemCode.conflict, "Conflict", detail);
export const badRequest = (detail: string): ServiceError => new ServiceError(400, ProblemCode.badRequest, "Bad request", detail);

/** Message of anything thrown (non-Error throws are stringified instead of reading `.message` off them). */
export const errorMessage = (err: unknown): string => (err instanceof Error ? err.message : String(err));
