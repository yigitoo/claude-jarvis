import { randomBytes } from "node:crypto";
import { hostname } from "node:os";
import { connect as netConnect, type Socket } from "node:net";
import { connect, type TLSSocket } from "node:tls";

/** One SMTP reply line is short; anything this long is not a mail server talking. */
const MAX_REPLY_BYTES = 64 * 1024;

export interface SmtpServer {
  host: string;
  port: number;
  /** tls (default) = implicit TLS, usually 465; starttls = upgrade a plain connection, usually 587. */
  security?: "tls" | "starttls";
  user: string;
  pass: string;
}

/** How a session reaches the server (tests replace it). A bare function = the implicit-TLS opener. */
export interface SmtpIo {
  tls: typeof connect;
  plain: (o: { host: string; port: number }) => Socket;
  upgrade: (socket: Socket, host: string) => TLSSocket;
}
const defaultIo: SmtpIo = {
  tls: connect,
  plain: (o) => netConnect(o),
  upgrade: (socket, host) => connect({ socket, servername: host }),
};

export interface OutgoingMail {
  from: string;
  fromName?: string | null;
  to: readonly string[];
  cc?: readonly string[];
  subject: string;
  text: string;
  /** Message-ID being answered, for threading (In-Reply-To / References). */
  inReplyTo?: string | null;
}

export class SmtpError extends Error {
  constructor(
    message: string,
    /** The server's reply code (535 = bad credentials), 0 for network errors. */
    readonly code: number,
  ) {
    super(message);
    this.name = "SmtpError";
  }
}

/** Gmail's submission server with implicit TLS. */
export const GMAIL_SMTP = { host: "smtp.gmail.com", port: 465, security: "tls" } as const;

const TIMEOUT_MS = 30_000;
const LINE_MAX = 76;

/** RFC 2047 encoded-word when the text is not plain ASCII; header-safe either way. */
export function encodeHeader(text: string): string {
  const clean = text.replace(/[\r\n]+/g, " ");
  if (/^[\x20-\x7e]*$/.test(clean)) return clean;
  return `=?UTF-8?B?${Buffer.from(clean, "utf8").toString("base64")}?=`;
}

const wrap = (b64: string): string => (b64.match(new RegExp(`.{1,${LINE_MAX}}`, "g")) ?? [""]).join("\r\n");

/** A bare address (no display name, no CR/LF, one @). */
export function isAddress(s: string): boolean {
  return /^[^\s@<>()",;:\\[\]]+@[^\s@<>()",;:\\[\]]+\.[^\s@<>()",;:\\[\]]+$/.test(s) && s.length <= 254;
}

/** RFC 5322 message: UTF-8 plain text, base64 body so any language and line length is safe. */
export function buildMessage(m: OutgoingMail, now = new Date(), id = randomBytes(12).toString("hex")): string {
  const domain = m.from.split("@")[1] ?? "localhost";
  const from = m.fromName ? `${encodeHeader(m.fromName.replace(/["\\]/g, ""))} <${m.from}>` : m.from;
  const headers = [
    `From: ${from}`,
    `To: ${m.to.join(", ")}`,
    ...(m.cc?.length ? [`Cc: ${m.cc.join(", ")}`] : []),
    `Subject: ${encodeHeader(m.subject)}`,
    `Date: ${now.toUTCString().replace("GMT", "+0000")}`,
    `Message-ID: <${id}@${domain}>`,
    ...(m.inReplyTo ? [`In-Reply-To: ${m.inReplyTo}`, `References: ${m.inReplyTo}`] : []),
    "MIME-Version: 1.0",
    "Content-Type: text/plain; charset=utf-8",
    "Content-Transfer-Encoding: base64",
    "X-Mailer: Jarvis",
  ];
  return `${headers.join("\r\n")}\r\n\r\n${wrap(Buffer.from(m.text.replace(/\r?\n/g, "\r\n"), "utf8").toString("base64"))}\r\n`;
}

/** Reads multi-line SMTP replies ("250-..." continues, "250 ..." ends). */

/** A socket error in words a person can act on; the system code stays at the end for support. */
export function connectionError(e: Error & { code?: string }): string {
  const why: Record<string, string> = {
    ENOTFOUND: "Couldn't find the mail server. Check the server name and your internet connection.",
    EAI_AGAIN: "Couldn't look up the mail server. Check your internet connection.",
    ECONNREFUSED: "The mail server refused the connection. Check the server name and port.",
    ETIMEDOUT: "The mail server didn't answer in time. Check the port, or whether a firewall blocks it.",
    ECONNRESET: "The mail server dropped the connection. Try again in a moment.",
    EHOSTUNREACH: "Couldn't reach the mail server. Check your internet connection.",
    ENETUNREACH: "No network. Check your internet connection.",
  };
  const known = e.code ? why[e.code] : undefined;
  if (known) return `${known} (${e.code})`;
  if (/certificate|self[- ]signed|CERT_/i.test(`${e.code ?? ""} ${e.message}`)) return `The mail server's certificate isn't trusted (${e.code ?? e.message}).`;
  return `Mail server connection failed: ${e.message}`;
}

class Replies {
  private buf = "";
  private lines: string[] = [];
  private waiting: ((r: { code: number; text: string }) => void) | null = null;
  private failed: Error | null = null;
  private failWaiter: ((e: Error) => void) | null = null;

  constructor(socket: Socket) {
    socket.setEncoding("utf8");
    socket.on("data", (d: string) => {
      this.buf += d;
      // A server that streams without line breaks must not grow this forever.
      if (this.buf.length > MAX_REPLY_BYTES) {
        socket.destroy(new Error("reply too long"));
        return;
      }
      let i;
      while ((i = this.buf.indexOf("\r\n")) >= 0) {
        const line = this.buf.slice(0, i);
        this.buf = this.buf.slice(i + 2);
        this.lines.push(line);
        if (/^\d{3} /.test(line) || /^\d{3}$/.test(line)) this.flush();
      }
    });
    const fail = (e: Error): void => {
      this.failed = e;
      this.failWaiter?.(e);
    };
    socket.on("error", (e) => fail(new SmtpError(connectionError(e), 0)));
    socket.on("close", () => fail(new SmtpError("The mail server closed the connection.", 0)));
  }

  private pending: { code: number; text: string }[] = [];
  private flush(): void {
    const last = this.lines[this.lines.length - 1] ?? "";
    const r = { code: Number(last.slice(0, 3)), text: this.lines.map((l) => l.slice(4)).join("\n") };
    this.lines = [];
    if (this.waiting) {
      const w = this.waiting;
      this.waiting = null;
      this.failWaiter = null;
      w(r);
    } else this.pending.push(r);
  }

  next(): Promise<{ code: number; text: string }> {
    const ready = this.pending.shift();
    if (ready) return Promise.resolve(ready);
    if (this.failed) return Promise.reject(this.failed);
    return new Promise((resolve, reject) => {
      this.waiting = resolve;
      this.failWaiter = reject;
    });
  }
}

type Dialog = (cmd: string | null, expect: number) => Promise<string>;

const refused = (code: number) => code === 535 || code === 534;

/** The mechanisms the EHLO reply offers ("AUTH PLAIN LOGIN XOAUTH2"), upper-cased. */
export function authMechanisms(ehlo: string): string[] {
  const line = ehlo.split("\n").find((l) => /^AUTH[ =]/i.test(l));
  return line ? line.slice(5).trim().toUpperCase().split(/\s+/) : [];
}

async function session<T>(server: SmtpServer, body: (talk: Dialog) => Promise<T>, ioOrOpen: SmtpIo | typeof connect = defaultIo): Promise<T> {
  const io: SmtpIo = typeof ioOrOpen === "function" ? { ...defaultIo, tls: ioOrOpen } : ioOrOpen;
  const starttls = server.security === "starttls";
  let socket: Socket = starttls ? io.plain({ host: server.host, port: server.port }) : io.tls({ host: server.host, port: server.port, servername: server.host });
  socket.setTimeout(TIMEOUT_MS, () => socket.destroy(new Error("timed out")));
  let replies = new Replies(socket);
  const talk: Dialog = async (cmd, expect) => {
    if (cmd !== null) socket.write(`${cmd}\r\n`);
    const r = await replies.next();
    if (Math.floor(r.code / 100) !== Math.floor(expect / 100)) {
      const what = cmd === null ? "greeting" : cmd.split(" ")[0];
      throw new SmtpError(refused(r.code) ? "The mail server refused the address or password." : `Mail server said ${r.code} to ${what}: ${r.text.split("\n")[0]}`, r.code);
    }
    return r.text;
  };
  const ehlo = () => talk(`EHLO ${hostname().replace(/[^A-Za-z0-9.-]/g, "") || "localhost"}`, 250);
  try {
    await talk(null, 220);
    let offered = await ehlo();
    if (starttls) {
      if (!/^STARTTLS\b/im.test(offered)) throw new SmtpError("The mail server does not offer STARTTLS; it would send the password unencrypted.", 0);
      await talk("STARTTLS", 220);
      // From here on only the encrypted socket speaks.
      socket.removeAllListeners("data");
      socket.removeAllListeners("close");
      socket.removeAllListeners("error");
      socket = io.upgrade(socket, server.host);
      socket.setTimeout(TIMEOUT_MS, () => socket.destroy(new Error("timed out")));
      replies = new Replies(socket);
      offered = await ehlo();
    }
    const mechs = authMechanisms(offered);
    if (mechs.length && !mechs.includes("PLAIN") && mechs.includes("LOGIN")) {
      await talk("AUTH LOGIN", 334);
      await talk(Buffer.from(server.user, "utf8").toString("base64"), 334);
      await talk(Buffer.from(server.pass, "utf8").toString("base64"), 235);
    } else {
      await talk(`AUTH PLAIN ${Buffer.from(`\0${server.user}\0${server.pass}`, "utf8").toString("base64")}`, 235);
    }
    const out = await body(talk);
    await talk("QUIT", 221).catch(() => "");
    return out;
  } finally {
    socket.end();
    socket.destroy();
  }
}

/** Signs in and leaves: checks the address and password without sending anything. */
export function verifySmtp(server: SmtpServer, open: SmtpIo | typeof connect = defaultIo): Promise<void> {
  return session(server, async () => undefined, open);
}

/** Sends one message; resolves with the server's acceptance line. */
export function sendSmtp(server: SmtpServer, mail: OutgoingMail, open: SmtpIo | typeof connect = defaultIo): Promise<string> {
  const raw = buildMessage(mail);
  return session(
    server,
    async (talk) => {
      await talk(`MAIL FROM:<${mail.from}>`, 250);
      for (const rcpt of [...mail.to, ...(mail.cc ?? [])]) await talk(`RCPT TO:<${rcpt}>`, 250);
      await talk("DATA", 354);
      // Dot-stuffing: a line starting with "." gets one more.
      return talk(`${raw.replace(/\r\n\./g, "\r\n..")}\r\n.`, 250);
    },
    open,
  );
}
