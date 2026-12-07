import { describe, expect, it } from "vitest";
import type { EmailAccount } from "@superskill/protocol";
import { sentFrom } from "./AccountSwitcher";

const acc = (address: string, isDefault: boolean) => ({ address, isDefault }) as EmailAccount;

describe("sentFrom", () => {
  const accounts = [acc("a@x.com", false), acc("b@x.com", true)];
  it("uses the mail's own sender", () => {
    expect(sentFrom({ from: "a@x.com" }, accounts)).toBe("a@x.com");
  });
  it("gives mail from before accounts to the default account", () => {
    expect(sentFrom({ from: null }, accounts)).toBe("b@x.com");
    expect(sentFrom({ from: null }, [])).toBeNull();
  });
});
