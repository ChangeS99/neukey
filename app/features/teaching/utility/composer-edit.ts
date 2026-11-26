/** A text edit: the new value, and the selection to restore once it is shown. */
export type Edit = { value: string; selStart: number; selEnd: number };

/** Index where the line holding `pos` starts. */
const lineStart = (value: string, pos: number) => (pos === 0 ? 0 : value.lastIndexOf("\n", pos - 1) + 1);

/** Index of the newline that ends the line holding `pos`, or the end of the text. */
const lineEnd = (value: string, pos: number) => {
  const i = value.indexOf("\n", pos);
  return i === -1 ? value.length : i;
};

/**
 * Rewrites every line the selection touches. A selection that ends just after a newline does not
 * touch the line below it. Positions stay on their own line and never move before its start.
 */
function editLines(value: string, s: number, e: number, change: (line: string) => string): Edit {
  const end = e > s && value[e - 1] === "\n" ? e - 1 : e;
  const first = lineStart(value, s);
  const last = lineEnd(value, end);

  const starts: number[] = [];
  const newStarts: number[] = [];
  const deltas: number[] = [];
  let at = first;
  let shift = 0;
  const texts = value
    .slice(first, last)
    .split("\n")
    .map((line) => {
      const text = change(line);
      starts.push(at);
      newStarts.push(at + shift);
      deltas.push(text.length - line.length);
      at += line.length + 1;
      shift += text.length - line.length;
      return text;
    });

  const map = (p: number) => {
    let i = 0;
    while (i + 1 < starts.length && starts[i + 1] <= p) i++;
    return Math.max(newStarts[i], p + newStarts[i] - starts[i] + deltas[i]);
  };

  return {
    value: value.slice(0, first) + texts.join("\n") + value.slice(last),
    selStart: map(s),
    selEnd: map(end),
  };
}

/** Tab: inserts two spaces at a cursor, or prefixes every touched line with two spaces. */
export function indent(value: string, s: number, e: number): Edit {
  if (s === e) return { value: value.slice(0, s) + "  " + value.slice(e), selStart: s + 2, selEnd: s + 2 };
  return editLines(value, s, e, (line) => `  ${line}`);
}

/** Shift+Tab: removes up to two leading spaces from every touched line. */
export function outdent(value: string, s: number, e: number): Edit {
  return editLines(value, s, e, (line) => line.replace(/^ {1,2}/, ""));
}

/** Wraps the selection in `before` and `after`. With nothing selected, inserts the placeholder and selects it. */
export function wrap(value: string, s: number, e: number, before: string, after: string, placeholder: string): Edit {
  const selected = s === e ? placeholder : value.slice(s, e);
  const start = s + before.length;
  return {
    value: value.slice(0, s) + before + selected + after + value.slice(e),
    selStart: start,
    selEnd: start + selected.length,
  };
}

/** True when `pos` falls between an opening and a closing code fence (an odd number of fence lines come before it). */
export function insideCodeFence(value: string, pos: number): boolean {
  const fences = value
    .slice(0, pos)
    .split("\n")
    .filter((line) => /^ {0,3}```/.test(line)).length;
  return fences % 2 === 1;
}
