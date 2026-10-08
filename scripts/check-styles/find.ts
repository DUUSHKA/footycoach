export type StyleFile = { path: string; text: string };
export type StyleViolation = {
  path: string;
  line: number;
  rule: "inline-style" | "hex-colour";
};

const HEX_COLOUR =
  /(?<![\w&])#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{4}|[0-9a-fA-F]{3})(?![\w-])/g;
const STYLE_OPEN = /\bstyle\s*=\s*\{/g;

function lineOf(text: string, index: number): number {
  let line = 1;
  for (let i = 0; i < index; i++) if (text[i] === "\n") line++;
  return line;
}

/** Reads the object literal body starting just after `{{`. Returns the top-level entries. */
function readEntries(text: string, start: number): string[] {
  const entries: string[] = [];
  let depth = 1;
  let current = "";
  let quote: string | null = null;
  for (let i = start; i < text.length; i++) {
    const ch = text[i];
    if (quote) {
      current += ch;
      if (ch === "\\") current += text[++i] ?? "";
      else if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === "`") {
      quote = ch;
      current += ch;
    } else if (ch === "{" || ch === "[" || ch === "(") {
      depth++;
      current += ch;
    } else if (ch === "}" || ch === "]" || ch === ")") {
      depth--;
      if (depth === 0) break;
      current += ch;
    } else if (ch === "," && depth === 1) {
      entries.push(current);
      current = "";
    } else {
      current += ch;
    }
  }
  entries.push(current);
  return entries.map((e) => e.trim()).filter(Boolean);
}

function isCustomPropertyEntry(entry: string): boolean {
  return /^(["'])--[\w-]+\1\s*:/.test(entry);
}

export function findStyleViolations(files: StyleFile[]): StyleViolation[] {
  const violations: StyleViolation[] = [];
  for (const { path, text } of files) {
    if (path.endsWith(".tsx")) {
      for (const m of text.matchAll(STYLE_OPEN)) {
        // Only a literal object whose entries are all quoted custom properties is allowed.
        const afterBrace = m.index + m[0].length;
        const inner = text.slice(afterBrace).match(/^\s*\{/);
        const entries = inner ? readEntries(text, afterBrace + inner[0].length) : null;
        if (!entries || !entries.every(isCustomPropertyEntry)) {
          violations.push({ path, line: lineOf(text, m.index), rule: "inline-style" });
        }
      }
    }
    if (path.endsWith(".tsx") || path.endsWith(".css")) {
      for (const m of text.matchAll(HEX_COLOUR)) {
        violations.push({ path, line: lineOf(text, m.index), rule: "hex-colour" });
      }
    }
  }
  return violations.sort((a, b) => a.path.localeCompare(b.path) || a.line - b.line);
}
