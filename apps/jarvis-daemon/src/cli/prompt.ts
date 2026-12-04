import { createInterface, type Interface } from "node:readline/promises";
import { columns, glyphs, paint, type Style } from "./ui.js";

/** Raised when the user presses Ctrl-C (or closes stdin) during a question. */
export class PromptInterrupted extends Error {
  override name = "PromptInterrupted";
  constructor() {
    super("interrupted");
  }
}

export interface Choice<T extends string = string> {
  value: T;
  label: string;
  hint?: string;
}

/** The three question shapes `jarvis setup` needs. Injected so tests can script answers. */
export interface Prompter {
  /** Free text; an empty answer returns `def`. */
  text(question: string, def?: string): Promise<string>;
  /** Yes/no; an empty answer returns `def`. */
  confirm(question: string, def: boolean): Promise<boolean>;
  /** One of `choices` by number or value; an empty answer returns `def`. */
  select<T extends string>(question: string, choices: readonly Choice<T>[], def: T): Promise<T>;
  close(): void;
}

const YES = /^(y|yes|e|evet)$/i;
const NO = /^(n|no|h|hayir|hayır)$/i;

/** Pure answer parsing, shared by the readline prompter and tests. */
export const parseAnswer = {
  confirm(raw: string, def: boolean): boolean | null {
    const a = raw.trim();
    if (a === "") return def;
    if (YES.test(a)) return true;
    if (NO.test(a)) return false;
    return null;
  },
  select<T extends string>(raw: string, choices: readonly Choice<T>[], def: T): T | null {
    const a = raw.trim();
    if (a === "") return def;
    const n = Number(a);
    if (Number.isInteger(n) && n >= 1 && n <= choices.length) return choices[n - 1]!.value;
    return choices.find((c) => c.value.toLowerCase() === a.toLowerCase())?.value ?? null;
  },
};

const PLAIN: Style = { color: false, unicode: false };

/** The numbered, aligned choice list a select question shows (pure, for tests). */
export function formatChoices<T extends string>(choices: readonly Choice<T>[], def: T, style: Style = PLAIN): string[] {
  const rows = choices.map((c, i) => {
    const isDef = c.value === def;
    const label = `${paint(style, "dim", `${i + 1}`)}  ${isDef ? paint(style, "bold", c.label) : c.label}`;
    const hint = [c.hint, isDef ? "default" : ""].filter(Boolean).join(", ");
    return [label, hint ? paint(style, "dim", hint) : ""] as const;
  });
  return columns(rows).map((l, i) => `    ${choices[i]!.value === def ? paint(style, "cyan", glyphs(style).arrow.slice(-1)) : " "} ${l}`.trimEnd());
}

export interface PromptStreams {
  input: NodeJS.ReadableStream;
  output: NodeJS.WritableStream;
}

/**
 * Line-based prompter on node:readline/promises. A fresh interface per question, so the
 * terminal is back in normal mode while setup runs other commands. Ctrl-C rejects with
 * PromptInterrupted.
 */
export class ReadlinePrompter implements Prompter {
  constructor(
    private readonly streams: PromptStreams = { input: process.stdin, output: process.stdout },
    private readonly style: Style = PLAIN,
  ) {}

  private q(question: string): string {
    return `  ${paint(this.style, "cyan", "?")} ${paint(this.style, "bold", question)}`;
  }
  private dim(s: string): string {
    return paint(this.style, "dim", s);
  }

  private async ask(q: string): Promise<string> {
    const rl: Interface = createInterface({ input: this.streams.input, output: this.streams.output, terminal: (this.streams.input as { isTTY?: boolean }).isTTY === true });
    const ac = new AbortController();
    let answered = false;
    rl.once("SIGINT", () => ac.abort());
    rl.once("close", () => {
      if (!answered) ac.abort();
    });
    try {
      const a = await rl.question(q, { signal: ac.signal });
      answered = true;
      return a;
    } catch {
      this.streams.output.write("\n");
      throw new PromptInterrupted();
    } finally {
      answered = true;
      rl.close();
    }
  }

  async text(question: string, def?: string): Promise<string> {
    const a = (await this.ask(`${this.q(question)}${def ? ` ${this.dim(`(${def})`)}` : ""} `)).trim();
    return a === "" ? (def ?? "") : a;
  }

  async confirm(question: string, def: boolean): Promise<boolean> {
    for (;;) {
      const v = parseAnswer.confirm(await this.ask(`${this.q(question)} ${this.dim(def ? "[Y/n]" : "[y/N]")} `), def);
      if (v !== null) return v;
      this.streams.output.write(`    ${this.dim("Answer y or n.")}\n`);
    }
  }

  async select<T extends string>(question: string, choices: readonly Choice<T>[], def: T): Promise<T> {
    this.streams.output.write(`${this.q(question)}\n`);
    for (const line of formatChoices(choices, def, this.style)) this.streams.output.write(`${line}\n`);
    const n = choices.findIndex((c) => c.value === def) + 1;
    for (;;) {
      const v = parseAnswer.select(await this.ask(`    ${this.dim(`Choose 1-${choices.length}${n ? ` [${n}]` : ""}:`)} `), choices, def);
      if (v !== null) return v;
      this.streams.output.write(`    ${this.dim(`Type a number from 1 to ${choices.length}.`)}\n`);
    }
  }

  close(): void {}
}

/** Never asks: every question takes its default (`--yes`, or no terminal). */
export class DefaultsPrompter implements Prompter {
  async text(_q: string, def?: string): Promise<string> {
    return def ?? "";
  }
  async confirm(_q: string, def: boolean): Promise<boolean> {
    return def;
  }
  async select<T extends string>(_q: string, _c: readonly Choice<T>[], def: T): Promise<T> {
    return def;
  }
  close(): void {}
}
