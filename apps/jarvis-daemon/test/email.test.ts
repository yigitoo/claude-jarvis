import { EventEmitter } from "node:events";
import { existsSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { fillTemplate, templateFields } from "@superskill/protocol";
import { ConfigStore } from "../src/config/config.js";
import { EmailService, MAX_SCHEDULED } from "../src/email/email-service.js";
import { emailTools } from "../src/email/email-tools.js";
import { buildMessage, connectionError, encodeHeader, sendSmtp, SmtpError, verifySmtp } from "../src/email/smtp.js";
import { classify } from "../src/security/risk/index.js";
import { tmpDir } from "./helpers.js";

/** A scripted SMTP server: answers each command the client writes with the next reply. */
function fakeServer(replies: Record<string, string>) {
  const written: string[] = [];
  const open = (() => {
    const s = new EventEmitter() as EventEmitter & Record<string, unknown>;
    const say = (line: string) => queueMicrotask(() => s.emit("data", `${line}\r\n`));
    Object.assign(s, {
      setEncoding: () => s,
      setTimeout: () => s,
      end: () => undefined,
      destroy: () => undefined,
      write: (chunk: string) => {
        written.push(chunk);
        const verb = chunk.startsWith("\r\n") || chunk.includes("\r\n.\r\n") || !/^[A-Z]{4}/.test(chunk) ? "BODY" : chunk.slice(0, 4);
        say(replies[verb] ?? "250 OK");
      },
    });
    say(replies.GREET ?? "220 smtp.test ready");
    return s;
  }) as unknown as Parameters<typeof sendSmtp>[2];
  return { open, written };
}

const server = { host: "smtp.test", port: 465, user: "me@gmail.com", pass: "abcdabcdabcdabcd" };
const mail = { from: "me@gmail.com", fromName: "Yiğit", to: ["a@x.com"], cc: ["b@x.com"], subject: "Merhaba dünya", text: "Satır 1\n.leading dot" };

describe("smtp", () => {
  it("builds a UTF-8 message with encoded headers", () => {
    const raw = buildMessage(mail, new Date("2026-12-05T10:00:00Z"), "id1");
    expect(raw).toContain(`From: ${encodeHeader("Yiğit")} <me@gmail.com>`);
    expect(raw).toContain("Subject: =?UTF-8?B?");
    expect(raw).toContain("Cc: b@x.com");
    expect(raw).toContain("Message-ID: <id1@gmail.com>");
    const body = raw.split("\r\n\r\n")[1]!.replace(/\r\n/g, "");
    expect(Buffer.from(body, "base64").toString("utf8")).toBe("Satır 1\r\n.leading dot");
    expect(encodeHeader("a\r\nBcc: x@y.z")).toBe("a Bcc: x@y.z");
  });

  it("signs in, sends to every recipient and quits", async () => {
    const { open, written } = fakeServer({ AUTH: "235 ok", DATA: "354 go", BODY: "250 queued", QUIT: "221 bye" });
    await sendSmtp(server, mail, open);
    expect(written[1]).toBe(`AUTH PLAIN ${Buffer.from("\0me@gmail.com\0abcdabcdabcdabcd").toString("base64")}\r\n`);
    expect(written.filter((w) => w.startsWith("RCPT TO:"))).toEqual(["RCPT TO:<a@x.com>\r\n", "RCPT TO:<b@x.com>\r\n"]);
    expect(written.some((w) => w.endsWith("\r\n.\r\n"))).toBe(true);
  });

  it("reports a refused app password", async () => {
    const { open } = fakeServer({ AUTH: "535 5.7.8 Username and Password not accepted" });
    await expect(verifySmtp(server, open)).rejects.toMatchObject({ code: 535 });
    await expect(verifySmtp(server, fakeServer({ AUTH: "535 no" }).open)).rejects.toBeInstanceOf(SmtpError);
  });
});

/** A plain socket that answers STARTTLS, then hands over to a scripted "encrypted" one. */
function fakeStartTls(replies: Record<string, string>, ehlo = "250-smtp.test\r\n250-STARTTLS\r\n250 AUTH LOGIN") {
  const tls = fakeServer({ ...replies, GREET: "" });
  const plainWritten: string[] = [];
  const plain = () => {
    const s = new EventEmitter() as EventEmitter & Record<string, unknown>;
    const say = (line: string) => queueMicrotask(() => s.emit("data", `${line}\r\n`));
    Object.assign(s, {
      setEncoding: () => s,
      setTimeout: () => s,
      end: () => undefined,
      destroy: () => undefined,
      write: (chunk: string) => {
        plainWritten.push(chunk);
        say(chunk.startsWith("EHLO") ? ehlo : chunk.startsWith("STARTTLS") ? "220 go ahead" : "500 ?");
      },
    });
    say("220 smtp.test ready");
    return s;
  };
  // The upgraded socket is the scripted server minus its greeting (none is sent after STARTTLS).
  const upgrade = () => {
    const s = (tls.open as unknown as () => EventEmitter & Record<string, unknown>)();
    s.removeAllListeners("data");
    return s;
  };
  return { io: { tls: tls.open, plain, upgrade } as unknown as Parameters<typeof sendSmtp>[2], plainWritten, written: tls.written };
}

describe("connectionError", () => {
  it("names what to check for common socket failures and keeps the code", () => {
    const err = (code: string, message = code) => Object.assign(new Error(message), { code });
    expect(connectionError(err("ENOTFOUND"))).toMatch(/^Couldn't find the mail server.*\(ENOTFOUND\)$/);
    expect(connectionError(err("ETIMEDOUT"))).toMatch(/firewall/);
    expect(connectionError(err("DEPTH_ZERO_SELF_SIGNED_CERT", "self-signed certificate"))).toMatch(/certificate isn't trusted/);
    expect(connectionError(new Error("odd"))).toBe("Mail server connection failed: odd");
  });
});

describe("smtp over STARTTLS", () => {
  it("upgrades before signing in and uses AUTH LOGIN when that is all the server offers", async () => {
    const { io, plainWritten, written } = fakeStartTls({ EHLO: "250-smtp.test\r\n250 AUTH LOGIN", AUTH: "334 VXNlcm5hbWU6", BODY: "235 ok" });
    await verifySmtp({ host: "smtp.test", port: 587, security: "starttls", user: "me@x.com", pass: "düz şifre" }, io).catch(() => undefined);
    expect(plainWritten.map((w) => w.split(" ")[0]!.trim())).toEqual(["EHLO", "STARTTLS"]);
    // Nothing secret before the upgrade.
    expect(plainWritten.join("")).not.toContain(Buffer.from("düz şifre").toString("base64"));
    expect(written[0]).toMatch(/^EHLO /);
    expect(written[1]).toBe("AUTH LOGIN\r\n");
  });

  it("refuses a server that does not offer STARTTLS instead of sending the password in the clear", async () => {
    const { io, plainWritten } = fakeStartTls({}, "250 smtp.test");
    await expect(verifySmtp({ host: "smtp.test", port: 587, security: "starttls", user: "u", pass: "p" }, io)).rejects.toThrow(/STARTTLS/);
    expect(plainWritten.some((w) => w.startsWith("AUTH"))).toBe(false);
  });
});

describe("templates", () => {
  it("finds and fills placeholders", () => {
    expect(templateFields("Merhaba {{ ad }}, {{şirket}} için {{ad}}")).toEqual(["ad", "şirket"]);
    expect(fillTemplate("Merhaba {{ad}}, {{x}}", { ad: "Ali" })).toBe("Merhaba Ali, {{x}}");
  });
});

function setup(now = Date.parse("2026-12-05T10:00:00Z")) {
  const t = tmpDir();
  const config = new ConfigStore(join(t.dir, "home"));
  config.init();
  const clock = { now: () => now };
  const sent: string[] = [];
  let fail = false;
  let n = 0;
  const email = new EmailService({
    config,
    clock,
    newId: (p) => `${p}_${++n}`,
    verify: async (s) => {
      if (s.pass !== "goodgoodgoodgood") throw new SmtpError("no", 535);
    },
    send: async (_s, m) => {
      if (fail) throw new Error("network down");
      sent.push(m.subject);
      return "250 ok";
    },
  });
  return { t, config, email, sent, clock, setNow: (x: number) => (now = x), setFail: (x: boolean) => (fail = x) };
}

describe("EmailService", () => {
  it("saves only a working app password, owner-only, and never returns it", async () => {
    const { t, config, email } = setup();
    try {
      await expect(email.submit({ to: ["a@x.com"], subject: "s", body: "b" }, "app")).rejects.toMatchObject({ status: 409 });
      await expect(email.configure({ address: "me@gmail.com", appPassword: "wrongwrongwrong1" })).rejects.toMatchObject({ status: 422 });
      expect(email.status().configured).toBe(false);
      const st = await email.configure({ address: "me@gmail.com", appPassword: "good good good good", fromName: "Me" });
      expect(st).toMatchObject({ configured: true, address: "me@gmail.com", fromName: "Me" });
      expect(st.accounts).toEqual([expect.objectContaining({ address: "me@gmail.com", provider: "gmail", host: "smtp.gmail.com", port: 465, security: "tls", isDefault: true })]);
      expect(JSON.stringify(st)).not.toContain("goodgood");
      expect(statSync(config.paths.emailSecrets).mode & 0o077).toBe(0);
      expect(JSON.stringify(config.get())).not.toContain("goodgood");
      email.disconnect();
      expect(email.status().configured).toBe(false);
    } finally {
      t.cleanup();
    }
  });

  it("keeps several accounts, sends from the one named, and moves the default when it is removed", async () => {
    const { t, email, config } = setup();
    const from: string[] = [];
    try {
      await email.configure({ address: "me@gmail.com", appPassword: "goodgoodgoodgood" });
      const st = await email.configure({ address: "me@mydomain.com", password: "goodgoodgoodgood", provider: "custom", host: "mail.mydomain.com", port: 587 });
      expect(st.accounts.map((a) => [a.address, a.isDefault, a.security])).toEqual([
        ["me@gmail.com", true, "tls"],
        ["me@mydomain.com", false, "starttls"],
      ]);
      const sent = await email.submit({ to: ["a@x.com"], subject: "s", body: "b", from: "ME@mydomain.com" }, "app");
      expect(sent.from).toBe("me@mydomain.com");
      from.push(sent.from!);
      await expect(email.submit({ to: ["a@x.com"], subject: "s", body: "b", from: "stranger@x.com" }, "app")).rejects.toMatchObject({ status: 422 });
      const custom = st.accounts[1]!;
      expect(email.setDefault(custom.id).address).toBe("me@mydomain.com");
      expect(email.removeAccount(custom.id).accounts.map((a) => [a.address, a.isDefault])).toEqual([["me@gmail.com", true]]);
      expect(JSON.stringify(config.get())).not.toContain("goodgood");
    } finally {
      t.cleanup();
    }
  });

  it("keeps each user's accounts, mail and templates apart on a shared hub", async () => {
    const { t, email } = setup();
    try {
      await email.configure({ address: "yigit@gmail.com", appPassword: "goodgoodgoodgood" }, "yigit");
      // efe has no account yet: yigit's is not his to send from.
      await expect(email.submit({ to: ["a@x.com"], subject: "s", body: "b" }, "app", null, "efe")).rejects.toMatchObject({ status: 409 });
      await expect(email.submit({ to: ["a@x.com"], subject: "s", body: "b", from: "yigit@gmail.com" }, "app", null, "efe")).rejects.toMatchObject({ status: 409 });
      const st = await email.configure({ address: "efe@gmail.com", appPassword: "goodgoodgoodgood" }, "efe");
      expect(st.accounts.map((a) => [a.address, a.isDefault])).toEqual([["efe@gmail.com", true]]);
      expect(email.status("yigit").accounts.map((a) => [a.address, a.isDefault])).toEqual([["yigit@gmail.com", true]]);
      const mail = await email.submit({ to: ["a@x.com"], subject: "from efe", body: "b", sendAt: "2026-12-06T10:00:00.000Z" }, "app", null, "efe");
      expect(mail.from).toBe("efe@gmail.com");
      expect(email.outbox("yigit")).toEqual([]);
      expect(email.outbox("efe").map((m) => m.id)).toEqual([mail.id]);
      expect(() => email.cancel(mail.id, "yigit")).toThrow(/not found/i);
      const tpl = email.saveTemplate({ name: "Hi", body: "Hello" }, undefined, "efe");
      expect(email.templates("yigit")).toEqual([]);
      expect(() => email.deleteTemplate(tpl.id, "yigit")).toThrow(/not found/i);
      expect(() => email.removeAccount(st.accounts[0]!.id, "yigit")).toThrow(/not found/i);
      // Disconnecting removes only your own accounts.
      email.disconnect("efe");
      expect(email.status("efe").configured).toBe(false);
      expect(email.status("yigit").configured).toBe(true);
    } finally {
      t.cleanup();
    }
  });

  it("keeps the spaces of a normal password and explains when a service wants an app password", async () => {
    const { t, email } = setup();
    try {
      // A custom server takes the password as typed (spaces and all).
      await expect(email.configure({ address: "me@mydomain.com", password: "good good good good", provider: "custom", host: "mail.mydomain.com", port: 465 })).rejects.toMatchObject({ status: 422 });
      // Gmail: groups of an app password are joined; a refusal says why.
      await expect(email.configure({ address: "me@gmail.com", password: "my normal password" })).rejects.toThrow(/only accepts an app password/);
      expect((await email.configure({ address: "me@gmail.com", password: "good good good good" })).configured).toBe(true);
    } finally {
      t.cleanup();
    }
  });

  it("moves the first version's single Gmail account into the account list", async () => {
    const { t, email, config } = setup();
    try {
      writeFileSync(config.paths.emailSecret, "goodgoodgoodgood\n");
      config.update((c) => {
        c.email = { address: "old@gmail.com", fromName: "Old" };
      });
      const st = email.status();
      expect(st).toMatchObject({ configured: true, address: "old@gmail.com", fromName: "Old" });
      expect(existsSync(config.paths.emailSecret)).toBe(false);
      expect(config.get().email).toBeNull();
      expect((await email.submit({ to: ["a@x.com"], subject: "s", body: "b" }, "app")).status).toBe("sent");
    } finally {
      t.cleanup();
    }
  });

  it("sends now, holds scheduled mail until its time, and cancels", async () => {
    const { t, email, sent, setNow } = setup();
    try {
      await email.configure({ address: "me@gmail.com", appPassword: "goodgoodgoodgood" });
      expect((await email.submit({ to: ["a@x.com"], subject: "now", body: "b" }, "app")).status).toBe("sent");
      const later = await email.submit({ to: ["a@x.com"], subject: "later", body: "b", sendAt: "2026-12-05T12:00:00.000Z" }, "app");
      const cancelled = await email.submit({ to: ["a@x.com"], subject: "never", body: "b", sendAt: "2026-12-05T12:00:00.000Z" }, "app");
      expect(later.status).toBe("scheduled");
      email.cancel(cancelled.id);
      expect(() => email.cancel(cancelled.id)).toThrow();
      await email.tick();
      expect(sent).toEqual(["now"]);
      setNow(Date.parse("2026-12-05T12:00:30Z"));
      await email.tick();
      expect(sent).toEqual(["now", "later"]);
      expect(email.outbox().find((x) => x.id === later.id)?.status).toBe("sent");
    } finally {
      t.cleanup();
    }
  });

  it("refuses new mail once the outbox holds MAX_SCHEDULED waiting, and cancelling frees room", async () => {
    const { t, email } = setup();
    try {
      await email.configure({ address: "me@gmail.com", appPassword: "goodgoodgoodgood" });
      const at = "2026-12-05T12:00:00.000Z";
      const first = await email.submit({ to: ["a@x.com"], subject: "0", body: "b", sendAt: at }, "app");
      for (let i = 1; i < MAX_SCHEDULED; i++) await email.submit({ to: ["a@x.com"], subject: String(i), body: "b", sendAt: at }, "app");
      await expect(email.submit({ to: ["a@x.com"], subject: "over", body: "b", sendAt: at }, "app")).rejects.toMatchObject({ status: 409 });
      email.cancel(first.id);
      expect((await email.submit({ to: ["a@x.com"], subject: "fits", body: "b", sendAt: at }, "app")).status).toBe("scheduled");
    } finally {
      t.cleanup();
    }
  });

  it("records a failed send instead of losing it", async () => {
    const { t, email, setFail } = setup();
    try {
      await email.configure({ address: "me@gmail.com", appPassword: "goodgoodgoodgood" });
      setFail(true);
      const r = await email.submit({ to: ["a@x.com"], subject: "s", body: "b" }, "app");
      expect(r).toMatchObject({ status: "failed", error: "network down" });
      // Sent again once the network is back; only failed mail can be.
      setFail(false);
      expect(await email.retry(r.id)).toMatchObject({ id: r.id, status: "sent", error: null });
      await expect(email.retry(r.id)).rejects.toMatchObject({ status: 409 });
    } finally {
      t.cleanup();
    }
  });

  it("keeps templates", () => {
    const { t, email } = setup();
    try {
      const a = email.saveTemplate({ name: "Follow-up", subject: "Re: {{konu}}", body: "Merhaba {{ad}}" });
      email.saveTemplate({ name: "Follow-up", subject: "x", body: "Selam {{ad}}" }, a.id);
      expect(email.templates()).toMatchObject([{ id: a.id, body: "Selam {{ad}}" }]);
      email.deleteTemplate(a.id);
      expect(email.templates()).toEqual([]);
    } finally {
      t.cleanup();
    }
  });

  it("gives tasks a send tool that reports scheduling", async () => {
    const { t, email } = setup();
    try {
      await email.configure({ address: "me@gmail.com", appPassword: "goodgoodgoodgood" });
      const send = emailTools(email).find((x) => x.name === "send_email")!;
      const out = await send.run({ to: ["a@x.com"], subject: "s", body: "b", send_at: "2026-12-06T09:00:00+03:00" }, { taskId: "t1", workspaceId: null });
      expect(out.text).toMatch(/Scheduled for 2026-12-06T06:00:00/);
      expect(email.outbox()[0]).toMatchObject({ source: "agent", taskId: "t1" });
    } finally {
      t.cleanup();
    }
  });
});

describe("send_email approval", () => {
  it("is always high risk, never auto-approved, and remembered only for the exact same mail", () => {
    const a = classify("mcp__jarvis__send_email", { to: ["a@x.com"], subject: "Hi", body: "one" }, "/w");
    const b = classify("mcp__jarvis__send_email", { to: ["a@x.com"], subject: "Hi", body: "two" }, "/w");
    expect(a).toMatchObject({ risk: "high", autoApprovable: false, summary: "Email to a@x.com: Hi" });
    expect(a.rememberKey).not.toBe(b.rememberKey);
    expect(classify("mcp__jarvis__email_templates", {}, "/w").risk).toBe("low");
  });
});

describe("outbox safety", () => {
  it("does not send a mail cancelled while an earlier one was going out", async () => {
    const t = tmpDir();
    try {
      const config = new ConfigStore(join(t.dir, "home"));
      config.init();
      let now = Date.parse("2026-12-05T10:00:00Z");
      const sent: string[] = [];
      let n = 0;
      let onSend: () => void = () => {};
      const email = new EmailService({
        config,
        clock: { now: () => now },
        newId: (p) => `${p}_${++n}`,
        verify: async () => {},
        send: async (_s, m) => {
          onSend();
          sent.push(m.subject);
          return "250 ok";
        },
      });
      await email.configure({ address: "me@gmail.com", appPassword: "goodgoodgoodgood" });
      const at = "2026-12-05T11:00:00.000Z";
      await email.submit({ to: ["a@x.com"], subject: "first", body: "b", sendAt: at }, "app");
      const second = await email.submit({ to: ["a@x.com"], subject: "second", body: "b", sendAt: at }, "app");
      onSend = () => {
        onSend = () => {};
        email.cancel(second.id);
      };
      now = Date.parse("2026-12-05T11:00:30Z");
      await email.tick();
      expect(sent).toEqual(["first"]);
      expect(email.outbox().find((x) => x.id === second.id)?.status).toBe("cancelled");
    } finally {
      t.cleanup();
    }
  });

  it("keeps an outbox that no longer parses instead of overwriting it", async () => {
    const t = tmpDir();
    try {
      const config = new ConfigStore(join(t.dir, "home"));
      config.init();
      writeFileSync(config.paths.emailStore, JSON.stringify({ outbox: [{ id: 1 }], templates: [] }));
      const logs: string[] = [];
      const email = new EmailService({ config, verify: async () => {}, send: async () => "250 ok", log: (l) => logs.push(l) });
      expect(email.outbox()).toEqual([]);
      const { readdirSync } = await import("node:fs");
      const dir = join(config.paths.emailStore, "..");
      expect(readdirSync(dir).some((f) => f.includes(".corrupt-"))).toBe(true);
      expect(logs.join("\n")).toMatch(/kept it as/);
    } finally {
      t.cleanup();
    }
  });
});
