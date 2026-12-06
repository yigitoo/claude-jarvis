/** Every tunable number/limit in one place. Wire-level constants live in @superskill/protocol. */
const SECOND = 1000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;

export const DEFAULT_PORT = 7777;
export const LOOPBACK_HOST = "127.0.0.1";

export const PAIR_CODE_LENGTH = 8;
export const PAIR_CODE_TTL_MS = 5 * MINUTE;
export const PAIR_CODES_MAX_OUTSTANDING = 5;
/** Unambiguous alphabet (no 0/O/1/I/L) for hand-typed codes. */
export const PAIR_CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

export const TOKEN_BYTES = 32;
export const TOKEN_MIN_LENGTH = 32;
export const TOKEN_MAX_LENGTH = 256;
export const LAST_SEEN_PERSIST_INTERVAL_MS = MINUTE;

export const RATE_LIMIT_WINDOW_MS = MINUTE;
export const PAIR_RATE_LIMIT_PER_WINDOW = 5;
export const AUTH_FAILURE_LIMIT_PER_WINDOW = 10;

export const EVENT_RING_CAPACITY = 2000;
export const SSE_HEARTBEAT_MS = 15 * SECOND;
export const TASK_EVENT_LOG_MAX = 5000;
export const TASK_FLUSH_DEBOUNCE_MS = 500;

export const APPROVAL_TIMEOUT_MS = 10 * MINUTE;
export const APPROVALS_KEPT = 500;
export const IDEMPOTENCY_TTL_MS = 24 * HOUR;
export const IDEMPOTENCY_KEY_RE = /^[A-Za-z0-9_.:-]{1,128}$/;

export const TASK_PAGE_DEFAULT = 20;
export const TASK_PAGE_MAX = 100;
export const DEFAULT_MAX_TURNS = 200;

export const SUMMARY_MAX_CHARS = 200;
export const TOOL_RESULT_SUMMARY_MAX_CHARS = 300;
/** A step's full command and its output, as shown when you open it in the app. */
export const TOOL_DETAIL_MAX_CHARS = 4000;
export const TOOL_OUTPUT_MAX_CHARS = 6000;
export const TITLE_MAX_CHARS = 60;

/** JSON body limits. Task creation carries up to 4 base64 images. */
export const BODY_LIMIT_DEFAULT_BYTES = 256 * 1024;
export const BODY_LIMIT_TASK_BYTES = 30 * 1024 * 1024;

export const BRAIN_CONTEXT_CHARS = 4000;
export const BRAIN_CONTEXT_PAGES = 3;
export const BRAIN_EXCERPT_CHARS = 240;
export const BRAIN_SEARCH_DEFAULT_LIMIT = 10;
export const BRAIN_SEARCH_MAX_LIMIT = 50;
export const BRAIN_DIGEST_RESULT_CHARS = 1500;

export const ARTIFACT_MAX_BYTES = 2 * 1024 * 1024;

export const CHILD_KILL_GRACE_MS = 5 * SECOND;
export const STDERR_TAIL_LINES = 50;
/** stderr lines quoted in a failed run's error message. */
export const ERROR_TAIL_LINES = 3;
export const ADMIN_REQUEST_TIMEOUT_MS = 5 * SECOND;

export const AUDIT_FILE_MODE = 0o600;
export const PRIVATE_FILE_MODE = 0o600;
export const PRIVATE_DIR_MODE = 0o700;

/** Local speech-to-text (whisper-server child process). */
export const SPEECH_IDLE_MINUTES_DEFAULT = 10;
export const SPEECH_READY_TIMEOUT_MS = 2 * MINUTE;
export const SPEECH_READY_POLL_MS = 250;
export const SPEECH_INFERENCE_TIMEOUT_MS = 5 * MINUTE;
export const SPEECH_RESTART_BACKOFF_MIN_MS = 500;
export const SPEECH_RESTART_BACKOFF_MAX_MS = 30 * SECOND;
/** Whisper's prompt window is 224 tokens; keep the vocabulary prompt well under it. */
export const SPEECH_PROMPT_MAX_CHARS = 600;
/** Silero VAD settings, following anomalyco/hex: 0.4 still hears a whisper at -43 dBFS, 160 ms keeps a short "ok". */
export const SPEECH_VAD_THRESHOLD = 0.4;
export const SPEECH_VAD_MIN_SPEECH_MS = 160;
export const SPEECH_HEX_TIMEOUT_MS = 2 * MINUTE;
export const SPEECH_HEX_HEALTH_TIMEOUT_MS = 2 * SECOND;
/** Text-to-speech (mlx-audio server child): one request, including the first model load. */
export const TTS_REQUEST_TIMEOUT_MS = 2 * MINUTE;
/** How long a `python -c "import mlx_audio"` probe result is reused by the status route. */
export const TTS_PROBE_TTL_MS = MINUTE;
export const TTS_PROBE_TIMEOUT_MS = 20 * SECOND;
