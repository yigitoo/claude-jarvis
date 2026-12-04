/**
 * Incremental Server-Sent Events parser (WHATWG HTML "event stream interpretation").
 * Feed it decoded text chunks of any size; it emits complete messages.
 * We need our own because EventSource cannot send an Authorization header.
 */
export interface SseMessage {
  /** Last event ID in effect for this message (may be inherited from an earlier frame). */
  id: string | null;
  event: string;
  data: string;
}

export interface SseParserOptions {
  onMessage: (msg: SseMessage) => void;
  /** Server-requested reconnection delay in ms (`retry:` field). */
  onRetry?: (ms: number) => void;
}

export class SseParser {
  private buffer = "";
  private data: string[] = [];
  private eventType = "";
  private lastEventId: string | null = null;
  private sawCR = false;

  constructor(private readonly opts: SseParserOptions) {}

  /** The last event ID seen, for the Last-Event-ID header on reconnect. */
  get lastId(): string | null {
    return this.lastEventId;
  }

  push(chunk: string): void {
    let text = chunk;
    // A "\r\n" pair can be split across chunks: drop the "\n" if the previous chunk ended in "\r".
    if (this.sawCR && text.startsWith("\n")) text = text.slice(1);
    this.sawCR = false;
    this.buffer += text;

    let start = 0;
    for (let i = 0; i < this.buffer.length; i++) {
      const ch = this.buffer[i];
      if (ch === "\r" || ch === "\n") {
        this.line(this.buffer.slice(start, i));
        if (ch === "\r") {
          if (i + 1 < this.buffer.length) {
            if (this.buffer[i + 1] === "\n") i++;
          } else {
            this.sawCR = true;
          }
        }
        start = i + 1;
      }
    }
    this.buffer = this.buffer.slice(start);
  }

  /** Discard a partial frame (call when the connection drops). */
  reset(): void {
    this.buffer = "";
    this.data = [];
    this.eventType = "";
    this.sawCR = false;
  }

  private line(line: string): void {
    if (line === "") {
      this.dispatch();
      return;
    }
    if (line.startsWith(":")) return; // comment / keep-alive
    const colon = line.indexOf(":");
    let field = line;
    let value = "";
    if (colon !== -1) {
      field = line.slice(0, colon);
      value = line.slice(colon + 1);
      if (value.startsWith(" ")) value = value.slice(1);
    }
    switch (field) {
      case "data":
        this.data.push(value);
        break;
      case "event":
        this.eventType = value;
        break;
      case "id":
        if (!value.includes("\0")) this.lastEventId = value;
        break;
      case "retry":
        if (/^\d+$/.test(value)) this.opts.onRetry?.(Number(value));
        break;
      default:
        break; // unknown fields are ignored
    }
  }

  private dispatch(): void {
    if (this.data.length === 0) {
      this.eventType = "";
      return;
    }
    const msg: SseMessage = {
      id: this.lastEventId,
      event: this.eventType || "message",
      data: this.data.join("\n"),
    };
    this.data = [];
    this.eventType = "";
    this.opts.onMessage(msg);
  }
}

/** Exponential backoff with full jitter, capped. attempt starts at 0. */
export function backoffDelay(attempt: number, baseMs = 1000, capMs = 30_000, random = Math.random): number {
  const ceiling = Math.min(capMs, baseMs * 2 ** attempt);
  return Math.round(ceiling / 2 + random() * (ceiling / 2));
}
