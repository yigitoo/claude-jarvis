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
    app.on(r.method, r.path, h);
  };
  on("emailStatus", (c) => c.json(d.email.status()));
  on("configureEmail", async (c) => c.json(await d.email.configure(await jsonBody(c, ConfigureEmailRequestSchema))));
  on("removeEmail", (c) => {
    d.email.disconnect();
    return c.body(null, 204);
  });
  on("removeEmailAccount", (c) => c.json(d.email.removeAccount(param(c, "id", IdSchema))));
  on("setDefaultEmailAccount", (c) => c.json(d.email.setDefault(param(c, "id", IdSchema))));
  on("sendEmail", async (c) => c.json(await d.email.submit(await jsonBody(c, EmailDraftSchema), "app"), 201));
  on("emailOutbox", (c) => c.json(d.email.outbox()));
  on("cancelEmail", (c) => c.json(d.email.cancel(param(c, "id", IdSchema))));
  on("retryEmail", async (c) => c.json(await d.email.retry(param(c, "id", IdSchema))));
  on("emailTemplates", (c) => c.json(d.email.templates()));
  on("createEmailTemplate", async (c) => c.json(d.email.saveTemplate(await jsonBody(c, SaveEmailTemplateRequestSchema)), 201));
  on("updateEmailTemplate", async (c) => c.json(d.email.saveTemplate(await jsonBody(c, SaveEmailTemplateRequestSchema), param(c, "id", IdSchema))));
  on("deleteEmailTemplate", (c) => {
    d.email.deleteTemplate(param(c, "id", IdSchema));
    return c.body(null, 204);
  });
}
