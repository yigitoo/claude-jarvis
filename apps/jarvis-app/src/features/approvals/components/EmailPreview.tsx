import type { Approval } from "@superskill/protocol";

const list = (v: unknown): string => (Array.isArray(v) ? v.filter((x) => typeof x === "string").join(", ") : "");
const str = (v: unknown): string => (typeof v === "string" ? v : "");

/** The whole email a task wants to send, shown before you decide: no hidden fields. */
export function EmailPreview({ input }: { input: Approval["input"] }) {
  const sendAt = str(input.send_at);
  const rows: [string, string][] = [
    ["From", str(input.from) || "Your default account"],
    ["To", list(input.to)],
    ["Cc", list(input.cc)],
    ["Subject", str(input.subject)],
    ["When", sendAt ? new Date(sendAt).toLocaleString(undefined, { weekday: "short", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" }) : "Right away"],
  ];
  return (
    <div className="mt-3 overflow-hidden rounded-md bg-surface-2 ring-1 ring-line">
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 border-b border-line px-3 py-2.5 text-xs">
        {rows
          .filter(([, v]) => v)
          .map(([k, v]) => (
            <div key={k} className="contents">
              <dt className="text-subtle">{k}</dt>
              <dd className="min-w-0 break-words text-fg">{v}</dd>
            </div>
          ))}
      </dl>
      <p className="max-h-64 overflow-auto px-3 py-2.5 text-sm leading-relaxed whitespace-pre-wrap">{str(input.body)}</p>
    </div>
  );
}
