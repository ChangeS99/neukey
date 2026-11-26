import { describe, expect, test } from "bun:test";
import { secretBox } from "./secret-box";

const secret = "x".repeat(32);

describe("secretBox", () => {
  test("round-trips a plain value", async () => {
    const box = secretBox(secret);
    const sealed = await box.seal("sk-live-example-1234");
    expect(sealed.startsWith("v1:")).toBe(true);
    expect(sealed).not.toContain("sk-live-example");
    expect(await box.open(sealed)).toBe("sk-live-example-1234");
  });

  test("uses a fresh iv for every seal", async () => {
    const box = secretBox(secret);
    expect(await box.seal("same")).not.toBe(await box.seal("same"));
  });

  test("rejects a tampered ciphertext", async () => {
    const box = secretBox(secret);
    const [version, iv, data] = (await box.seal("value")).split(":");
    const bytes = Buffer.from(data!, "base64");
    bytes[0] = bytes[0]! ^ 0xff;
    await expect(box.open([version, iv, bytes.toString("base64")].join(":"))).rejects.toThrow();
  });

  test("rejects a value sealed under another secret", async () => {
    const sealed = await secretBox(secret).seal("value");
    await expect(secretBox("y".repeat(32)).open(sealed)).rejects.toThrow();
  });

  test("rejects malformed input", async () => {
    await expect(secretBox(secret).open("not-sealed")).rejects.toThrow("Unsupported sealed value");
  });
});
