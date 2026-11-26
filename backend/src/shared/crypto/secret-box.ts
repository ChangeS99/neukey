const VERSION = "v1";
const encoder = new TextEncoder();
const decoder = new TextDecoder();

function toBase64(bytes: Uint8Array): string {
  return Buffer.from(bytes).toString("base64");
}

function fromBase64(text: string): Uint8Array<ArrayBuffer> {
  return new Uint8Array(Buffer.from(text, "base64")) as Uint8Array<ArrayBuffer>;
}

/**
 * AES-256-GCM over a key derived from `secret` (SHA-256). `seal` returns `v1:<iv>:<ciphertext>`, both parts base64.
 * `open` throws when the value was tampered with or sealed under another secret.
 */
export function secretBox(secret: string) {
  const key = crypto.subtle
    .digest("SHA-256", encoder.encode(secret))
    .then((digest) => crypto.subtle.importKey("raw", digest, "AES-GCM", false, ["encrypt", "decrypt"]));

  return {
    async seal(plain: string): Promise<string> {
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const cipher = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await key, encoder.encode(plain));
      return `${VERSION}:${toBase64(iv)}:${toBase64(new Uint8Array(cipher))}`;
    },
    async open(sealed: string): Promise<string> {
      const [version, iv, data, ...rest] = sealed.split(":");
      if (version !== VERSION || !iv || !data || rest.length > 0) throw new Error("Unsupported sealed value");
      const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: fromBase64(iv) }, await key, fromBase64(data));
      return decoder.decode(plain);
    },
  };
}

export type SecretBox = ReturnType<typeof secretBox>;
