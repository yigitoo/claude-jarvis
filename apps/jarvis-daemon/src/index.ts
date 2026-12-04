/** Library entry: embed the daemon or reuse its pieces. */
export { startDaemon, type RunningDaemon, type StartOptions } from "./daemon/server.js";
export { createContainer, type Container, type ContainerOptions } from "./daemon/container.js";
export { createApp } from "./http/app.js";
export type { AgentAdapter, AgentEvent, AgentRunInput } from "./agents/types.js";
export { VERSION } from "./version.js";
