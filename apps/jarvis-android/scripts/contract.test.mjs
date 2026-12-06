// The Android shell hard-codes a few daemon routes and web app screens (android/.../Routes.java).
// These tests fail when packages/protocol or apps/jarvis-app change them without the shell.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const read = (p) => readFileSync(join(root, p), "utf8");

const java = read("apps/jarvis-android/android/app/src/main/java/com/superskill/jarvis/Routes.java");
const protocol = read("packages/protocol/src/index.ts");
const appRoutes = read("apps/jarvis-app/src/app/Routes.tsx");
const credentials = read("apps/jarvis-app/src/shared/auth/credentials.ts");
const manifest = read("apps/jarvis-android/android/app/src/main/AndroidManifest.xml");

/** Value of `static final String NAME = "...";` (or a concatenation of a constant and a literal). */
function constant(name) {
  const m = new RegExp(`static final String ${name} = ([^;]+);`).exec(java);
  assert.ok(m, `Routes.java has no ${name}`);
  return m[1]
    .split("+")
    .map((part) => part.trim())
    .map((part) => (part.startsWith('"') ? JSON.parse(part) : constant(part)))
    .join("");
}

test("daemon routes match packages/protocol", () => {
  assert.match(protocol, new RegExp(`events: "GET ${constant("EVENTS")}"`));
  assert.match(protocol, new RegExp(`listApprovals: "GET ${constant("APPROVALS")}"`));
  assert.match(protocol, new RegExp(`resolveApproval: "POST ${constant("APPROVALS")}/:id"`));
  assert.match(protocol, new RegExp(`LAST_EVENT_ID_HEADER = "${constant("LAST_EVENT_ID_HEADER")}"`));
  assert.equal(constant("PENDING_APPROVALS"), "/v1/approvals?status=pending");
  assert.match(protocol, /status: z\.enum\(\["pending", "allowed", "denied", "expired"\]\)/);
  assert.match(protocol, /decision: z\.enum\(\["allow", "deny"\]\)/);
});

test("event types the service reacts to exist in the protocol", () => {
  for (const type of ["task.updated", "approval.requested", "approval.resolved", "heartbeat"]) {
    assert.match(protocol, new RegExp(`type: z\\.literal\\("${type.replace(".", "\\.")}"\\)`), type);
  }
  assert.match(protocol, /TERMINAL_TASK_STATUSES[^\n]*\["succeeded", "failed", "cancelled"\]/);
});

test("screens a notification opens exist in the web app", () => {
  assert.equal(constant("SCREEN_TASK_PREFIX"), "/t/");
  assert.match(appRoutes, /<Route path="\/t\/:id">/);
  assert.match(appRoutes, new RegExp(`<Route path="${constant("SCREEN_APPROVALS")}" component={OpenApprovalsRoute} />`));
});

test("the credential is read from the key the web app writes", () => {
  assert.match(credentials, new RegExp(`STORAGE_KEY = "${constant("CREDENTIAL_STORAGE_KEY")}"`));
  assert.match(credentials, /token: string|"token"/);
});

test("the manifest declares what the background stream needs", () => {
  for (const p of ["POST_NOTIFICATIONS", "FOREGROUND_SERVICE_SPECIAL_USE", "RECEIVE_BOOT_COMPLETED", "INTERNET"]) {
    assert.match(manifest, new RegExp(`android.permission.${p}"`), p);
  }
  assert.match(manifest, /android:foregroundServiceType="specialUse"/);
  assert.match(manifest, /ApprovalActionReceiver"\s+android:exported="false"/);
});
