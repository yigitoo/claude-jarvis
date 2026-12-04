import type { AgentId, AgentInfo } from "@superskill/protocol";
import type { AgentAdapter } from "./types.js";

export class UnknownAgentError extends Error {
  override name = "UnknownAgentError";
}

/** Adapter registry: core code depends on this, never on concrete adapters (DIP/OCP). */
export class AgentRegistry {
  private adapters = new Map<AgentId, AgentAdapter>();

  constructor(adapters: Iterable<AgentAdapter>, private readonly defaultId: () => AgentId) {
    for (const a of adapters) this.adapters.set(a.id, a);
  }

  get(id: AgentId): AgentAdapter {
    const a = this.adapters.get(id);
    if (!a) throw new UnknownAgentError(`Agent "${id}" is not available in this daemon`);
    return a;
  }

  has(id: AgentId): boolean {
    return this.adapters.has(id);
  }

  /** The requested agent, else the configured default. */
  select(requested: AgentId | undefined): AgentAdapter {
    return this.get(requested ?? this.defaultId());
  }

  /** Display names of every registered agent (speech vocabulary). */
  names(): string[] {
    return [...this.adapters.values()].map((a) => a.name);
  }

  async detectAll(): Promise<AgentInfo[]> {
    const def = this.defaultId();
    return Promise.all([...this.adapters.values()].map(async (a) => ({ ...(await a.detect()), isDefault: a.id === def })));
  }
}
