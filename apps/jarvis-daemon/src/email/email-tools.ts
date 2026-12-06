import { z } from "zod";
import { EmailAddressSchema, templateFields } from "@superskill/protocol";
import { defineTool, type JarvisTool } from "../mcp/tool-def.js";
import type { EmailService } from "./email-service.js";

/** Contract with the risk classifier: a send_email call is always a high-risk, one-off approval. */
export const EMAIL_TOOL_NAMES = { send: "send_email", templates: "email_templates", accounts: "email_accounts" } as const;

/**
 * Mail tools for tasks run by the daemon only. They are never served by `jarvis mcp`, where no
 * phone approval stands between an agent and the send.
 */
export function emailTools(email: EmailService, ownerOfTask: (taskId: string) => string | null = () => null): JarvisTool[] {
  // A task acts as the user who started it: their accounts, their templates.
  const as = (taskId: string | null): string | undefined => (taskId ? (ownerOfTask(taskId) ?? undefined) : undefined);
  return [
    defineTool({
      name: EMAIL_TOOL_NAMES.send,
      description:
        "Send a plain-text email from one of the user's own email accounts (set up in Jarvis Settings › Email). Every call shows the user the sender, recipients, subject and body and waits for their approval; write the final text, not a draft. Use send_at (ISO 8601 with timezone) to schedule it for later, and from (one of the addresses email_accounts lists) to pick the sender; without it the default account sends.",
      shape: {
        to: z.array(EmailAddressSchema).min(1).max(20),
        cc: z.array(EmailAddressSchema).max(20).optional(),
        subject: z.string().min(1).max(300),
        body: z.string().min(1).max(50_000),
        send_at: z.string().datetime({ offset: true }).optional(),
        from: EmailAddressSchema.optional(),
      },
      handler: async (a, ctx) => {
        const sendAt = a.send_at ? new Date(a.send_at).toISOString() : undefined;
        const r = await email.submit({ to: a.to, cc: a.cc ?? [], subject: a.subject, body: a.body, ...(sendAt ? { sendAt } : {}), ...(a.from ? { from: a.from } : {}) }, "agent", ctx.taskId, as(ctx.taskId));
        if (r.status === "failed") return { text: `Not sent: ${r.error}`, isError: true };
        return { text: r.status === "scheduled" ? `Scheduled for ${r.sendAt} (outbox id ${r.id}).` : `Sent to ${[...r.to, ...r.cc].join(", ")}.` };
      },
    }),
    defineTool({
      name: EMAIL_TOOL_NAMES.accounts,
      description: "List the addresses the user can send email from (the default first). Pass one as send_email's from.",
      shape: {},
      handler: (_a, ctx) => {
        const list = email.status(as(ctx.taskId)).accounts.map((a) => ({ address: a.address, name: a.fromName, default: a.isDefault }));
        return { text: list.length ? JSON.stringify(list, null, 2) : "No email account is set up." };
      },
    }),
    defineTool({
      name: EMAIL_TOOL_NAMES.templates,
      description: "List the user's saved email templates (name, subject, body, {{placeholders}}). Fill the placeholders yourself before send_email.",
      shape: {},
      handler: (_a, ctx) => {
        const list = email.templates(as(ctx.taskId)).map((t) => ({ name: t.name, subject: t.subject, body: t.body, fields: templateFields(`${t.subject}\n${t.body}`) }));
        return { text: list.length ? JSON.stringify(list, null, 2) : "No saved templates." };
      },
    }),
  ];
}

