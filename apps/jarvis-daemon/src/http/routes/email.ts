import type { Hono } from "hono";
import { ConfigureEmailRequestSchema, EmailDraftSchema, IdSchema, SaveEmailTemplateRequestSchema } from "@superskill/protocol";
import type { HttpDeps } from "../deps.js";
import { routeOf } from "../route-table.js";
import type { AppEnv } from "../types.js";
import { jsonBody, param } from "../validate.js";

/** Mail from the app: accounts, Send (now or scheduled), the outbox and saved templates. */
export function registerEmail(app: Hono<AppEnv>, d: HttpDeps): void {
  const on = (key: Parameters<typeof routeOf>[0], h: Parameters<Hono<AppEnv>["on"]>[2]) => {
    const r = routeOf(key);
    // Anything but a read changes this user's mail state: their other devices refresh it.
    if (r.method !== "GET") {
      app.on(r.method, r.path, async (c, next) => {
        await next();
        if (c.res.ok) d.changed(c.get("device").userId, "email", null);
      });
    }
    app.on(r.method, r.path, h);
  };
  // Every account, mail and template belongs to the signed-in device's user.
  const me = (c: { get: (k: "device") => { userId: string } }): string => c.get("device").userId;
  on("emailStatus", (c) => c.json(d.email.status(me(c))));
  on("configureEmail", async (c) => c.json(await d.email.configure(await jsonBody(c, ConfigureEmailRequestSchema), me(c))));
  on("removeEmail", (c) => {
    d.email.disconnect(me(c));
    return c.body(null, 204);
  });
  on("removeEmailAccount", (c) => c.json(d.email.removeAccount(param(c, "id", IdSchema), me(c))));
  on("setDefaultEmailAccount", (c) => c.json(d.email.setDefault(param(c, "id", IdSchema), me(c))));
  on("sendEmail", async (c) => c.json(await d.email.submit(await jsonBody(c, EmailDraftSchema), "app", null, me(c)), 201));
  on("emailOutbox", (c) => c.json(d.email.outbox(me(c))));
  on("cancelEmail", (c) => c.json(d.email.cancel(param(c, "id", IdSchema), me(c))));
  on("retryEmail", async (c) => c.json(await d.email.retry(param(c, "id", IdSchema), me(c))));
  on("emailTemplates", (c) => c.json(d.email.templates(me(c))));
  on("createEmailTemplate", async (c) => c.json(d.email.saveTemplate(await jsonBody(c, SaveEmailTemplateRequestSchema), undefined, me(c)), 201));
  on("updateEmailTemplate", async (c) => c.json(d.email.saveTemplate(await jsonBody(c, SaveEmailTemplateRequestSchema), param(c, "id", IdSchema), me(c))));
  on("deleteEmailTemplate", (c) => {
    d.email.deleteTemplate(param(c, "id", IdSchema), me(c));
    return c.body(null, 204);
  });
}
