import { LOOPBACK_HOST } from "../constants.js";

/** Plain-http URL of the daemon on this computer (the CLI and local fallbacks use it). */
export const loopbackUrl = (port: number): string => `http://${LOOPBACK_HOST}:${port}`;
