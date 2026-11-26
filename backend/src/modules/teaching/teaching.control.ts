import { BLOOM_LEVELS, type BloomLevel } from "./teaching.dto";

/** A whole control line: `<<level: X>>`, or a stray `<<ready>>` from the old prompt, which is only stripped. */
const CONTROL = /<<level:([^<>\n]*)>>|<<ready\s*>>/g;
/** Prefixes a control line can start with. Text ending in one is held back until the next chunk. */
const OPENERS = ["<<level:", "<<ready"];
/** The longest held-back tail. Longer text is never a control line. */
const MAX_HOLD = 64;

function isBloomLevel(value: string): value is BloomLevel {
  return (BLOOM_LEVELS as readonly string[]).includes(value);
}

/** How many trailing characters could still become a control line. */
function heldLength(text: string): number {
  for (let k = Math.min(MAX_HOLD, text.length); k > 0; k--) {
    const tail = text.slice(text.length - k);
    if (!tail.startsWith("<")) continue;
    if (OPENERS.some((o) => o.startsWith(tail) || (tail.startsWith(o) && !tail.includes(">>")))) return k;
  }
  return 0;
}

/**
 * Strips control lines from a streamed reply, anywhere in the text, and records them.
 * `level` is the last `<<level: X>>` seen.
 * Text that could still become a control line is held back until it is known.
 */
export class ControlFilter {
  private pending = "";
  private found: BloomLevel | null = null;
  private finished = false;

  get level(): BloomLevel | null {
    return this.found;
  }

  /** Returns the visible text in this chunk. */
  push(chunk: string): string {
    if (this.finished) return "";
    this.pending += chunk;
    let visible = "";
    let last = 0;
    for (const m of this.pending.matchAll(CONTROL)) {
      const idx = m.index ?? 0;
      visible += this.pending.slice(last, idx);
      this.take(m);
      last = idx + m[0].length;
    }
    const rest = this.pending.slice(last);
    const hold = heldLength(rest);
    visible += rest.slice(0, rest.length - hold);
    this.pending = rest.slice(rest.length - hold);
    return visible;
  }

  /** Called once the stream ends. A control line that never closed is dropped, not shown. */
  flush(): string {
    if (this.finished) return "";
    this.finished = true;
    const rest = this.pending;
    this.pending = "";
    return rest.slice(0, rest.length - heldLength(rest));
  }

  private take(m: RegExpMatchArray): void {
    if (m[1] === undefined) return;
    const level = m[1].trim().toLowerCase();
    if (isBloomLevel(level)) this.found = level;
  }
}
