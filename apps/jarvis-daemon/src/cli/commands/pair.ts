import qrcode from "qrcode-terminal";
import { AdminClient } from "../../admin/client.js";
import { adminRoutes, PairCodeResponseSchema } from "../../admin/contract.js";
import type { CommandHandler } from "../io.js";

/** One-click hand-off to the Jarvis desktop app (registered URL scheme). */
export const DESKTOP_PAIR_SCHEME = "jarvis://pair/";
export const desktopPairLink = (code: string): string => `${DESKTOP_PAIR_SCHEME}${encodeURIComponent(code)}`;

/** Asks the running daemon for a one-time code and prints it as a terminal QR. */
export const pairCommand: CommandHandler = async (args, { io, config }) => {
  const admin = new AdminClient(config.paths);
  // `--user efe`: the new device signs in as that user (default: the hub's first user).
  const at = args.indexOf("--user");
  const user = at >= 0 ? args[at + 1] : undefined;
  if (at >= 0 && !user) throw new Error("usage: jarvis pair [--user <id>] [--json]");
  const path = user ? `${adminRoutes.pairCode}?user=${encodeURIComponent(user)}` : adminRoutes.pairCode;
  const res = await admin.request("POST", path, PairCodeResponseSchema);
  if (args.includes("--json")) {
    // For `jarvis connect` on another computer: it pairs through its own SSH tunnel.
    io.out(JSON.stringify({ ...res, port: admin.info()?.port ?? null }));
    return 0;
  }
  const qr = await new Promise<string>((resolve) => qrcode.generate(res.url, { small: true }, resolve));
  io.out(qr);
  io.out(`Scan with your phone, or open: ${res.url}`);
  io.out(`Desktop app: ${desktopPairLink(res.code)}`);
  if (user) io.out(`Pairs a device for user: ${user}`);
  io.out(`Code: ${res.code}  (single use, expires ${new Date(res.expiresAt).toLocaleTimeString()})`);
  if (res.url.startsWith("http://")) {
    io.out("");
    io.out("Note: this URL is plain HTTP. For phone install + microphone, expose Jarvis with");
    io.out("  tailscale serve --bg <port>   and set it with: jarvis config set publicUrl https://<machine>.<tailnet>.ts.net");
  }
  return 0;
};
