import qrcode from "qrcode-terminal";
import { AdminClient } from "../../admin/client.js";
import { adminRoutes, PairCodeResponseSchema } from "../../admin/contract.js";
import type { CommandHandler } from "../io.js";

/** Asks the running daemon for a one-time code and prints it as a terminal QR. */
export const pairCommand: CommandHandler = async (_args, { io, config }) => {
  const admin = new AdminClient(config.paths);
  const res = await admin.request("POST", adminRoutes.pairCode, PairCodeResponseSchema);
  const qr = await new Promise<string>((resolve) => qrcode.generate(res.url, { small: true }, resolve));
  io.out(qr);
  io.out(`Scan with your phone, or open: ${res.url}`);
  io.out(`Code: ${res.code}  (single use, expires ${new Date(res.expiresAt).toLocaleTimeString()})`);
  if (res.url.startsWith("http://")) {
    io.out("");
    io.out("Note: this URL is plain HTTP. For phone install + microphone, expose Jarvis with");
    io.out("  tailscale serve --bg <port>   and set it with: jarvis config set publicUrl https://<machine>.<tailnet>.ts.net");
  }
  return 0;
};
