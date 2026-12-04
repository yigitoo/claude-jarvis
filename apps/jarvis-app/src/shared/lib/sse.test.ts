import { describe, expect, it, vi } from "vitest";
import { SseParser, type SseMessage } from "./sse";

function parse(chunks: string[]) {
  const messages: SseMessage[] = [];
  const retries: number[] = [];
  const parser = new SseParser({ onMessage: (m) => messages.push(m), onRetry: (ms) => retries.push(ms) });
  for (const c of chunks) parser.push(c);
  return { messages, retries, parser };
}

describe("SseParser", () => {
  it("parses a complete frame with id and event", () => {
    const { messages, parser } = parse(['id: 7\nevent: jarvis\ndata: {"a":1}\n\n']);
    expect(messages).toEqual([{ id: "7", event: "jarvis", data: '{"a":1}' }]);
    expect(parser.lastId).toBe("7");
  });

  it("reassembles frames split at arbitrary points", () => {
    const frame = 'id: 1\ndata: {"x":"hello"}\n\nid: 2\ndata: second\n\n';
    const oneByOne = parse([...frame]);
    expect(oneByOne.messages.map((m) => m.data)).toEqual(['{"x":"hello"}', "second"]);
    expect(oneByOne.parser.lastId).toBe("2");
  });

  it("handles CRLF line endings, including a CR/LF pair split across chunks", () => {
    const { messages } = parse(["data: a\r", "\ndata: b\r\n\r", "\n"]);
    expect(messages).toEqual([{ id: null, event: "message", data: "a\nb" }]);
  });

  it("handles bare CR line endings", () => {
    expect(parse(["data: one\r\rdata: two\r\r"]).messages.map((m) => m.data)).toEqual(["one", "two"]);
  });

  it("joins multi-line data with newlines", () => {
    expect(parse(["data: line 1\ndata: line 2\ndata:\n\n"]).messages[0]?.data).toBe("line 1\nline 2\n");
  });

  it("ignores comments, heartbeats and unknown fields", () => {
    const { messages } = parse([": keep-alive\n\n", "foo: bar\ndata: x\n\n"]);
    expect(messages).toEqual([{ id: null, event: "message", data: "x" }]);
  });

  it("does not dispatch a frame without data, and resets the event type", () => {
    const { messages } = parse(["event: lonely\n\n", "data: y\n\n"]);
    expect(messages).toEqual([{ id: null, event: "message", data: "y" }]);
  });

  it("keeps only the first space after the colon", () => {
    expect(parse(["data:  two spaces\n\n"]).messages[0]?.data).toBe(" two spaces");
  });

  it("inherits the last event id and rejects ids containing NUL", () => {
    const { messages } = parse(["id: 5\ndata: a\n\n", "id: bad\0\ndata: b\n\n"]);
    expect(messages.map((m) => m.id)).toEqual(["5", "5"]);
  });

  it("reports numeric retry values only", () => {
    expect(parse(["retry: 2500\nretry: soon\n\n"]).retries).toEqual([2500]);
  });

  it("drops a partial frame on reset but keeps the last id", () => {
    const onMessage = vi.fn();
    const parser = new SseParser({ onMessage });
    parser.push("id: 9\ndata: whole\n\ndata: half");
    parser.reset();
    parser.push("\n\n");
    expect(onMessage).toHaveBeenCalledTimes(1);
    expect(parser.lastId).toBe("9");
  });
});
