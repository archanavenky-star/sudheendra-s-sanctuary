import mammoth from "mammoth";
import type { BlogType } from "@/lib/blog";

const SAFE_DOCX_URL_RE = /^(https?:|mailto:|\/)/i;
const WORD_BOOKMARK_HASH_RE = /^#(?:_Toc|_Ref|_Hlk|_Mail|OLE_LINK)/i;
const CONTROL_CHARS_RE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u200B\uFEFF]/g;

const DOCX_STYLE_MAP = [
  "u => u",
  "strike => s",
];

export function isDocxFile(file: Pick<File, "name" | "type">): boolean {
  return (
    file.name.toLowerCase().endsWith(".docx") ||
    file.type ===
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
  );
}

function cleanTextFragment(value: string): string {
  return value
    .replace(/\r\n?/g, "\n")
    .replace(/\u00A0/g, " ")
    .replace(CONTROL_CHARS_RE, "");
}

function normalizeInlineWhitespace(value: string): string {
  return value
    .split("\n")
    .map((line) => line.replace(/[ \t]+/g, " ").trim())
    .filter((line, idx, arr) => line !== "" || (idx > 0 && idx < arr.length - 1))
    .join("\n")
    .trim();
}

function isSafeDocxHref(href: string): boolean {
  const trimmed = href.trim();
  if (!trimmed) return false;
  if (SAFE_DOCX_URL_RE.test(trimmed)) return true;
  if (trimmed.startsWith("#") && trimmed.length > 1 && !WORD_BOOKMARK_HASH_RE.test(trimmed)) {
    return true;
  }
  return false;
}

function wrapInlineMarker(inner: string, marker: string): string {
  if (!inner) return "";
  const leadingMatch = inner.match(/^(\s*)/);
  const trailingMatch = inner.match(/(\s*)$/);
  const leading = leadingMatch ? leadingMatch[1] : "";
  const trailing = trailingMatch ? trailingMatch[1] : "";
  const core = inner.slice(leading.length, inner.length - trailing.length);
  if (!core) return inner;
  return `${leading}${marker}${core}${marker}${trailing}`;
}

function stripOuterBoldMarker(text: string): string {
  return text
    .split("\n")
    .map((line) => {
      const trimmed = line.trim();
      const match = trimmed.match(/^\*\*(.+)\*\*$/);
      return match ? match[1].trim() : trimmed;
    })
    .filter(Boolean)
    .join("\n");
}

function serializeInline(node: Node): string {
  if (node.nodeType === Node.TEXT_NODE) {
    return cleanTextFragment(node.textContent ?? "");
  }
  if (node.nodeType !== Node.ELEMENT_NODE) {
    return "";
  }

  const el = node as HTMLElement;
  const tag = el.tagName.toUpperCase();

  if (tag === "SCRIPT" || tag === "STYLE" || tag === "NOSCRIPT" || tag === "TEMPLATE") {
    return "";
  }

  if (tag === "BR") {
    return "\n";
  }

  if (tag === "IMG") {
    const src = (el.getAttribute("src") ?? "").trim();
    if (!/^(https?:|\/)/i.test(src)) return "";
    const alt = normalizeInlineWhitespace(cleanTextFragment(el.getAttribute("alt") ?? ""));
    return `![${alt}](${src})`;
  }

  const inner = Array.from(el.childNodes).map(serializeInline).join("");

  if (tag === "STRONG" || tag === "B") {
    return wrapInlineMarker(inner, "**");
  }

  if (tag === "EM" || tag === "I") {
    return wrapInlineMarker(inner, "*");
  }

  if (tag === "U") {
    return wrapInlineMarker(inner, "++");
  }

  if (tag === "S" || tag === "DEL" || tag === "STRIKE") {
    return wrapInlineMarker(inner, "~~");
  }

  if (tag === "A") {
    const label = normalizeInlineWhitespace(inner);
    if (!label) return "";
    const href = (el.getAttribute("href") ?? "").trim();
    if (isSafeDocxHref(href)) {
      return `[${label}](${href})`;
    }
    return label;
  }

  return inner;
}

function serializeList(listEl: HTMLElement, ordered: boolean, depth = 0): string[] {
  const lines: string[] = [];
  const indent = "  ".repeat(depth);
  let itemNumber = 1;

  for (const child of Array.from(listEl.children)) {
    if (child.tagName.toUpperCase() !== "LI") continue;
    const inlineParts: string[] = [];
    const nestedLines: string[] = [];

    for (const liChild of Array.from(child.childNodes)) {
      if (liChild.nodeType === Node.ELEMENT_NODE) {
        const subTag = (liChild as HTMLElement).tagName.toUpperCase();
        if (subTag === "UL" || subTag === "OL") {
          nestedLines.push(...serializeList(liChild as HTMLElement, subTag === "OL", depth + 1));
          continue;
        }
      }
      inlineParts.push(serializeInline(liChild));
    }

    const text = normalizeInlineWhitespace(inlineParts.join("")).replace(/\n+/g, " ");
    if (text) {
      const marker = ordered ? `${itemNumber}. ` : "- ";
      lines.push(`${indent}${marker}${text}`);
      itemNumber += 1;
    }
    lines.push(...nestedLines);
  }

  return lines;
}

function serializeTable(tableEl: HTMLElement): string[] {
  const rawRows: string[][] = [];
  for (const tr of Array.from(tableEl.querySelectorAll("tr"))) {
    const cells = Array.from(tr.children)
      .filter((cell) => {
        const t = cell.tagName.toUpperCase();
        return t === "TH" || t === "TD";
      })
      .map((cell) =>
        normalizeInlineWhitespace(serializeInline(cell))
          .replace(/\n+/g, " ")
          .replace(/\|/g, "\\|"),
      );
    if (cells.some(Boolean)) {
      rawRows.push(cells);
    }
  }

  if (rawRows.length === 0) return [];

  const colCount = Math.max(...rawRows.map((row) => row.length), 1);
  const formatRow = (cells: string[]) => {
    const padded = Array.from({ length: colCount }, (_, idx) => cells[idx] ?? "");
    return `| ${padded.join(" | ")} |`;
  };
  const separator = `| ${Array.from({ length: colCount }, () => "---").join(" | ")} |`;

  const lines = [formatRow(rawRows[0]), separator];
  for (let i = 1; i < rawRows.length; i += 1) {
    lines.push(formatRow(rawRows[i]));
  }
  return [lines.join("\n")];
}

function collectBlocks(container: HTMLElement): string[] {
  const blocks: string[] = [];

  for (const child of Array.from(container.childNodes)) {
    if (child.nodeType === Node.TEXT_NODE) {
      const text = normalizeInlineWhitespace(cleanTextFragment(child.textContent ?? ""));
      if (text) blocks.push(text);
      continue;
    }
    if (child.nodeType !== Node.ELEMENT_NODE) continue;

    const el = child as HTMLElement;
    const tag = el.tagName.toUpperCase();

    if (tag === "SCRIPT" || tag === "STYLE" || tag === "NOSCRIPT" || tag === "TEMPLATE") {
      continue;
    }

    if (
      tag === "H1" ||
      tag === "H2" ||
      tag === "H3" ||
      tag === "H4" ||
      tag === "H5" ||
      tag === "H6"
    ) {
      const text = stripOuterBoldMarker(normalizeInlineWhitespace(serializeInline(el)));
      if (text) blocks.push(text);
      continue;
    }

    if (tag === "HR") {
      blocks.push("---");
      continue;
    }

    if (tag === "BLOCKQUOTE" || tag === "DIV" || tag === "SECTION" || tag === "ARTICLE") {
      blocks.push(...collectBlocks(el));
      continue;
    }

    if (tag === "UL" || tag === "OL") {
      const listLines = serializeList(el, tag === "OL");
      if (listLines.length > 0) blocks.push(listLines.join("\n"));
      continue;
    }

    if (tag === "TABLE") {
      blocks.push(...serializeTable(el));
      continue;
    }

    if (tag === "PRE") {
      const code = cleanTextFragment(el.textContent ?? "").trim();
      if (code) blocks.push(code);
      continue;
    }

    const paragraph = normalizeInlineWhitespace(serializeInline(el));
    if (paragraph) blocks.push(paragraph);
  }

  return blocks;
}

/**
 * Convert raw HTML (for example from a Word `.docx`) into sanitized project Markdown blocks.
 */
export function convertWordHtmlToSanitizedText(
  html: string,
  _type: BlogType = "article",
): string {
  if (typeof window === "undefined") {
    throw new Error("Document parsing requires a browser DOM environment.");
  }

  const doc = new DOMParser().parseFromString(html, "text/html");
  const blocks = collectBlocks(doc.body);
  return blocks
    .join("\n\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export async function extractDocxText(
  arrayBuffer: ArrayBuffer,
  type: BlogType = "article",
): Promise<string> {
  const globalWithBuffer = globalThis as typeof globalThis & {
    Buffer?: { from: (data: ArrayBuffer) => Uint8Array };
  };
  const input =
    typeof globalWithBuffer.Buffer?.from === "function"
      ? ({
          arrayBuffer,
          buffer: globalWithBuffer.Buffer.from(arrayBuffer),
        } as unknown as Parameters<typeof mammoth.convertToHtml>[0])
      : { arrayBuffer };

  const result = await mammoth.convertToHtml(input, {
    styleMap: DOCX_STYLE_MAP,
    ignoreEmptyParagraphs: true,
    convertImage: mammoth.images.imgElement(async () => ({ src: "" })),
  });

  return convertWordHtmlToSanitizedText(result.value, type);
}
