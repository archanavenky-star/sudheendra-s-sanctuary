/**
 * Text formatting helper functions for creating clean Markdown output.
 *
 * Provides callable TypeScript helpers used by the bulk upload pipeline
 * without requiring an external server or API calls.
 */

export type FormatStyle = "auto" | "h2" | "h3" | "paragraph" | "quote";

const LIST_ITEM_RE = /^\s*(?:\d+[.)]\s+|[-*+\u2022\u2610\u2611\u2612]\s+)/;
const ORDERED_LIST_ITEM_RE = /^\s*\d+[.)]\s+/;
const SUBSECTION_RE = /^\d+\.\d+(?:\.\d+)*\b/;
const SENTENCE_END_RE = /[.!?,;]["'\u201d\u2019)\]*~+]*$/;
const HORIZONTAL_RULE_RE = /^\s{0,3}([-*_])(?:\s*\1){2,}\s*$/;
const SETEXT_UNDERLINE_RE = /^\s{0,3}(=+|-+)\s*$/;
const FENCE_OPEN_RE = /^\s{0,3}(`{3,}|~{3,})(.*)$/;
const HTML_TAG_LINE_RE = /^<\/?[a-zA-Z!][^>]*>/;
const HTML_BLOCK_OPEN_RE =
  /^<(pre|script|style|table|ul|ol|dl|div|section|article|aside|header|footer|figure|figcaption|blockquote|form|details|summary|svg|iframe|video|audio)\b[^>]*>/i;
const TABLE_SEPARATOR_RE =
  /^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)+\|?\s*$/;
const IMAGE_LINE_RE = /^!\[[^\]]*\]\([^)]+\)|^!\[[^\]]*\]\[[^\]]*\]/;
const STANDALONE_LINK_RE = /^\[[^\]]+\]\([^)]+\)\s*$/;
const REF_LINK_DEF_RE = /^\[[^\]]+\]:\s*\S+/;
const FOOTNOTE_DEF_RE = /^\[\^[^\]]+\]:/;
const URL_LINE_RE = /^(?:https?:\/\/|mailto:|ftp:\/\/|<https?:\/\/|<mailto:|www\.)/i;
const DEVANAGARI_OR_OM_RE = /\u0950|[\u0900-\u097F]/;
const ALPHA_RE = /\p{L}/u;

const QUOTE_PAIRS: Record<string, string> = {
  '"': '"',
  "'": "'",
  "\u201c": "\u201d",
  "\u2018": "\u2019",
};

function isLowercaseChar(ch: string | undefined): boolean {
  if (!ch) return false;
  return ch === ch.toLowerCase() && ch !== ch.toUpperCase();
}

function normalizeNewlines(text: string): string {
  return text.replace(/\r\n?/g, "\n");
}

/**
 * Validate that the input is a non-empty string and trim outer spaces.
 */
export function validateText(text: unknown): string {
  if (typeof text !== "string") {
    throw new TypeError(
      `Expected text to be a string, but got ${text === null ? "null" : typeof text}.`,
    );
  }

  const cleaned = normalizeNewlines(text).trim();
  if (!cleaned) {
    throw new Error("Text cannot be empty or contain only spaces.");
  }

  return cleaned;
}

/**
 * Format text as a Markdown level-2 heading (`## Heading`).
 */
export function formatH2(text: string): string {
  const cleaned = validateText(text);
  const singleLine = cleaned
    .split("\n")
    .map((part) => part.trim())
    .filter(Boolean)
    .join(" ");
  return `## ${singleLine}`;
}

/**
 * Format text as a Markdown level-3 heading (`### Subheading`).
 */
export function formatH3(text: string): string {
  const cleaned = validateText(text);
  const singleLine = cleaned
    .split("\n")
    .map((part) => part.trim())
    .filter(Boolean)
    .join(" ");
  return `### ${singleLine}`;
}

/**
 * Format text as a clean Markdown paragraph.
 */
export function formatParagraph(text: string): string {
  const cleaned = validateText(text);
  return cleaned
    .split("\n")
    .map((line) => line.trim())
    .join("\n");
}

/**
 * Format text as a Markdown blockquote (`> Quotation`).
 */
export function formatQuote(text: string): string {
  const cleaned = validateText(text);
  return cleaned
    .split("\n")
    .map((line) => {
      const trimmed = line.trim();
      return trimmed ? `> ${trimmed}` : ">";
    })
    .join("\n");
}

function isQuoteLine(line: string): boolean {
  if (!line) return false;

  const closeQuote = QUOTE_PAIRS[line[0]];
  if (!closeQuote) return false;

  if (line.length >= 2 && line.endsWith(closeQuote)) {
    return true;
  }

  const closeIdx = line.indexOf(closeQuote, 1);
  if (closeIdx !== -1) {
    const trailing = line.slice(closeIdx + 1).trim();
    if (
      trailing.startsWith("-") ||
      trailing.startsWith("\u2014") ||
      trailing.startsWith("\u2013")
    ) {
      return true;
    }
  }

  return false;
}

function findMultiLineQuoteEnd(lines: string[], startIdx: number): number {
  const first = lines[startIdx].trim();
  if (!first) return -1;

  const closeQuote = QUOTE_PAIRS[first[0]];
  if (!closeQuote) return -1;

  // Only treat as a multi-line quote if the opening quote is still unclosed on the first line.
  if (first.indexOf(closeQuote, 1) !== -1) {
    return -1;
  }

  for (let i = startIdx + 1; i < lines.length; i += 1) {
    const raw = lines[i];
    const cand = raw.trim();
    if (!cand) return -1;
    if (
      isPreservedInlineLine(raw, cand) ||
      cand.startsWith("## ") ||
      cand.startsWith("### ") ||
      cand.startsWith(">")
    ) {
      return -1;
    }

    if (cand.endsWith(closeQuote)) {
      return i;
    }

    const closeIdx = cand.indexOf(closeQuote);
    if (closeIdx !== -1) {
      const trailing = cand.slice(closeIdx + 1).trim();
      if (
        trailing.startsWith("-") ||
        trailing.startsWith("\u2014") ||
        trailing.startsWith("\u2013")
      ) {
        return i;
      }
      return -1;
    }
  }

  return -1;
}

function isPreservedInlineLine(rawLine: string, stripped: string): boolean {
  if (!stripped) return false;
  if (/^(?:\t| {4})\S/.test(rawLine)) return true;
  if (HORIZONTAL_RULE_RE.test(rawLine)) return true;
  if (LIST_ITEM_RE.test(rawLine)) return true;
  if (/^#{1,6}(?:\s|$)/.test(stripped)) {
    // ## and ### with content are handled separately as headings
    const isH2 = stripped.startsWith("## ") && stripped.slice(3).trim().length > 0;
    const isH3 = stripped.startsWith("### ") && stripped.slice(4).trim().length > 0;
    if (!isH2 && !isH3) return true;
  }
  if (HTML_TAG_LINE_RE.test(stripped)) return true;
  if (IMAGE_LINE_RE.test(stripped)) return true;
  if (STANDALONE_LINK_RE.test(stripped)) return true;
  if (REF_LINK_DEF_RE.test(stripped)) return true;
  if (FOOTNOTE_DEF_RE.test(stripped)) return true;
  if (URL_LINE_RE.test(stripped)) return true;
  if (stripped.startsWith("`")) return true;
  return false;
}

function isHeadingCandidate(line: string, nextLine: string | null): boolean {
  if (!line || !ALPHA_RE.test(line)) return false;

  if (
    line.startsWith("#") ||
    line.startsWith(">") ||
    line.startsWith("`") ||
    line.startsWith("- ") ||
    line.startsWith("* ") ||
    line.startsWith("+ ") ||
    line.startsWith("\u2022 ")
  ) {
    return false;
  }

  if (ORDERED_LIST_ITEM_RE.test(line)) return false;
  if (line.includes("://")) return false;
  if (isPreservedInlineLine(line, line)) return false;
  if (DEVANAGARI_OR_OM_RE.test(line)) return false;
  if (line.includes("|")) return false;

  const strippedMarkers = line.replace(/^(?:\*{1,3}|~~|\+\+)/, "");
  if (isLowercaseChar(Array.from(strippedMarkers)[0])) return false;

  if (line.length > 70 || line.split(/\s+/).length > 8) return false;

  if (SENTENCE_END_RE.test(line)) {
    return false;
  }

  if (nextLine) {
    const firstChar = Array.from(nextLine)[0];
    if (isLowercaseChar(firstChar)) return false;
  }

  return true;
}

function findClosingFrontmatter(lines: string[], delimiter: string): number {
  for (let i = 1; i < lines.length; i += 1) {
    if (lines[i].trim() === delimiter) return i;
  }
  return -1;
}

function findClosingHtmlTag(
  lines: string[],
  startIdx: number,
  tagName: string,
): number {
  const openRe = new RegExp(`<${tagName}\\b[^>]*>`, "gi");
  const closeRe = new RegExp(`</${tagName}\\s*>`, "gi");
  let depth = 0;

  for (let i = startIdx; i < lines.length; i += 1) {
    const line = lines[i];
    const opens = line.match(openRe);
    const closes = line.match(closeRe);
    if (opens) {
      for (const tag of opens) {
        if (!tag.endsWith("/>")) depth += 1;
      }
    }
    if (closes) {
      depth -= closes.length;
    }
    if (depth <= 0 && i >= startIdx) {
      return i;
    }
  }

  return lines.length - 1;
}

type LineKind = "blank" | "h2" | "h3" | "quote" | "paragraph" | "list" | "table" | "preserved";

/**
 * Automatically select and apply Markdown formatting for headings (`##`, `###`),
 * quotes (`>`), and paragraphs, while preserving all other content types verbatim
 * (fenced/indented code, lists, images, links, tables, HTML, frontmatter,
 * horizontal rules, math blocks, footnotes, H1/H4-H6 headings, and Sanskrit/Devanagari verses).
 */
export function autoFormat(text: string): string {
  const cleaned = validateText(text);
  const rawLines = cleaned.split("\n");

  const formattedLines: string[] = [];
  let seenH2 = false;
  let prevKind: LineKind | null = null;
  let lastNonblankKind: LineKind | null = null;

  for (let idx = 0; idx < rawLines.length; idx += 1) {
    const rawLine = rawLines[idx];
    const stripped = rawLine.trim();

    // 1. Frontmatter at the start of the document (--- or +++)
    if (idx === 0 && (stripped === "---" || stripped === "+++")) {
      const closeIdx = findClosingFrontmatter(rawLines, stripped);
      if (closeIdx !== -1) {
        for (let j = idx; j <= closeIdx; j += 1) {
          formattedLines.push(rawLines[j]);
        }
        idx = closeIdx;
        prevKind = lastNonblankKind = "preserved";
        continue;
      }
    }

    // 2. Blank lines outside multi-line preserved blocks
    if (!stripped) {
      if (formattedLines.length > 0 && prevKind !== "blank") {
        formattedLines.push("");
        prevKind = "blank";
      }
      continue;
    }

    // 3. Fenced code blocks (``` or ~~~)
    const fenceMatch = rawLine.match(FENCE_OPEN_RE);
    if (fenceMatch) {
      const fence = fenceMatch[1];
      const fenceChar = fence[0];
      const fenceLen = fence.length;
      const info = fenceMatch[2] ?? "";

      // Backtick info strings cannot contain backticks; otherwise it's inline code
      if (fenceChar === "`" && info.includes("`")) {
        formattedLines.push(rawLine);
        prevKind = lastNonblankKind = "preserved";
        continue;
      }

      const closeFenceRe = new RegExp(`^\\s{0,3}${fenceChar}{${fenceLen},}\\s*$`);
      let endIdx = rawLines.length - 1;
      for (let j = idx + 1; j < rawLines.length; j += 1) {
        if (closeFenceRe.test(rawLines[j])) {
          endIdx = j;
          break;
        }
      }
      for (let j = idx; j <= endIdx; j += 1) {
        formattedLines.push(rawLines[j]);
      }
      idx = endIdx;
      prevKind = lastNonblankKind = "preserved";
      continue;
    }

    // 4. Math blocks ($$ ... $$)
    if (stripped.startsWith("$$")) {
      if (stripped.length > 2 && stripped.endsWith("$$")) {
        formattedLines.push(rawLine);
      } else {
        let endIdx = rawLines.length - 1;
        for (let j = idx + 1; j < rawLines.length; j += 1) {
          if (rawLines[j].trim().endsWith("$$")) {
            endIdx = j;
            break;
          }
        }
        for (let j = idx; j <= endIdx; j += 1) {
          formattedLines.push(rawLines[j]);
        }
        idx = endIdx;
      }
      prevKind = lastNonblankKind = "preserved";
      continue;
    }

    // 5. HTML comments (<!-- ... -->)
    if (stripped.startsWith("<!--")) {
      let endIdx = rawLines.length - 1;
      for (let j = idx; j < rawLines.length; j += 1) {
        if (rawLines[j].includes("-->")) {
          endIdx = j;
          break;
        }
      }
      for (let j = idx; j <= endIdx; j += 1) {
        formattedLines.push(rawLines[j]);
      }
      idx = endIdx;
      prevKind = lastNonblankKind = "preserved";
      continue;
    }

    // 6. Multi-line HTML block elements (<pre>, <table>, <ul>, <div>, etc.)
    const htmlOpenMatch = stripped.match(HTML_BLOCK_OPEN_RE);
    if (htmlOpenMatch && !htmlOpenMatch[0].endsWith("/>")) {
      const tagName = htmlOpenMatch[1];
      const closeTagRe = new RegExp(`</${tagName}\\s*>`, "i");
      if (!closeTagRe.test(stripped)) {
        const endIdx = findClosingHtmlTag(rawLines, idx, tagName);
        for (let j = idx; j <= endIdx; j += 1) {
          formattedLines.push(rawLines[j]);
        }
        idx = endIdx;
        prevKind = lastNonblankKind = "preserved";
        continue;
      }
    }

    const nextRaw = idx + 1 < rawLines.length ? rawLines[idx + 1] : null;
    const nextStripped = nextRaw ? nextRaw.trim() || null : null;

    // 7. Setext headings (Heading\n=== or Heading\n---)
    if (
      nextRaw &&
      SETEXT_UNDERLINE_RE.test(nextRaw) &&
      !isPreservedInlineLine(rawLine, stripped) &&
      !stripped.startsWith(">") &&
      !isQuoteLine(stripped)
    ) {
      formattedLines.push(rawLine, nextRaw);
      idx += 1;
      prevKind = lastNonblankKind = "preserved";
      continue;
    }

    // 8. Markdown tables
    const isTableLine =
      stripped.startsWith("|") ||
      TABLE_SEPARATOR_RE.test(stripped) ||
      (stripped.includes("|") &&
        (prevKind === "table" || (nextStripped !== null && TABLE_SEPARATOR_RE.test(nextStripped))));
    if (isTableLine) {
      formattedLines.push(rawLine);
      prevKind = "table";
      lastNonblankKind = "preserved";
      continue;
    }

    // 9. Lists and indented list continuation lines
    if (LIST_ITEM_RE.test(rawLine)) {
      formattedLines.push(rawLine);
      prevKind = "list";
      lastNonblankKind = "preserved";
      continue;
    }
    if (prevKind === "list" && /^(?:\t| {2,})\S/.test(rawLine)) {
      formattedLines.push(rawLine);
      prevKind = "list";
      lastNonblankKind = "preserved";
      continue;
    }

    // 10. Other preserved non-heading/quote/paragraph constructs
    if (isPreservedInlineLine(rawLine, stripped)) {
      formattedLines.push(rawLine);
      prevKind = lastNonblankKind = "preserved";
      continue;
    }

    // 11. Headings (##, ###), Quotes (> / quoted lines), Sanskrit invocations, and Paragraphs
    if (stripped.startsWith("### ") && stripped.slice(4).trim()) {
      formattedLines.push(formatH3(stripped.slice(4)));
      prevKind = lastNonblankKind = "h3";
    } else if (stripped.startsWith("## ") && stripped.slice(3).trim()) {
      formattedLines.push(formatH2(stripped.slice(3)));
      seenH2 = true;
      prevKind = lastNonblankKind = "h2";
    } else if (stripped === ">") {
      formattedLines.push(">");
      prevKind = lastNonblankKind = "quote";
    } else if (stripped.startsWith(">") && stripped.slice(1).trim()) {
      formattedLines.push(formatQuote(stripped.slice(1)));
      prevKind = lastNonblankKind = "quote";
    } else if (isQuoteLine(stripped)) {
      formattedLines.push(formatQuote(stripped));
      prevKind = lastNonblankKind = "quote";
    } else {
      const multiLineQuoteEnd = findMultiLineQuoteEnd(rawLines, idx);
      if (multiLineQuoteEnd !== -1) {
        const quoteText = rawLines
          .slice(idx, multiLineQuoteEnd + 1)
          .map((line) => line.trim())
          .join("\n");
        formattedLines.push(formatQuote(quoteText));
        idx = multiLineQuoteEnd;
        prevKind = lastNonblankKind = "quote";
      } else if (DEVANAGARI_OR_OM_RE.test(stripped)) {
        // Preserve Devanagari / Sanskrit verses & invocations verbatim
        formattedLines.push(rawLine);
        prevKind = lastNonblankKind = "preserved";
      } else if (isHeadingCandidate(stripped, nextStripped)) {
        const isH3 =
          seenH2 &&
          (SUBSECTION_RE.test(stripped) ||
            stripped.endsWith(":") ||
            lastNonblankKind === "h2" ||
            prevKind === "paragraph" ||
            prevKind === "quote");
        if (isH3) {
          formattedLines.push(formatH3(stripped));
          prevKind = lastNonblankKind = "h3";
        } else {
          formattedLines.push(formatH2(stripped));
          seenH2 = true;
          prevKind = lastNonblankKind = "h2";
        }
      } else {
        formattedLines.push(formatParagraph(stripped));
        prevKind = lastNonblankKind = "paragraph";
      }
    }
  }

  return formattedLines.join("\n");
}

export const FORMATTERS: Record<FormatStyle, (text: string) => string> = {
  auto: autoFormat,
  h2: formatH2,
  h3: formatH3,
  paragraph: formatParagraph,
  quote: formatQuote,
};

const TITLE_CASE_MINOR_WORDS = new Set([
  "a",
  "an",
  "and",
  "as",
  "at",
  "but",
  "by",
  "en",
  "for",
  "from",
  "if",
  "in",
  "into",
  "near",
  "nor",
  "of",
  "on",
  "onto",
  "or",
  "over",
  "per",
  "so",
  "the",
  "to",
  "up",
  "upon",
  "v",
  "via",
  "vs",
  "with",
  "yet",
]);

const ROMAN_NUMERAL_RE =
  /^(?=[IVXLCDM]+$)M{0,4}(?:CM|CD|D?C{0,3})(?:XC|XL|L?X{0,3})(?:IX|IV|V?I{0,3})$/i;
const MULTI_CHAR_ROMAN_RE =
  /^(?=[IVXLCDM]{2,}$)(?:CM|CD|D?C{0,3})(?:XC|XL|L?X{0,3})(?:IX|IV|V?I{0,3})$/i;
const NUMBER_PREFIX_RE = /^\d+(?:\.\d+)*[.)]?$/;

function capitalizeWordPart(part: string, isAllCapsHeading: boolean): string {
  if (!part) return part;
  if (!/[a-zA-Z]/.test(part)) return part;

  if (MULTI_CHAR_ROMAN_RE.test(part)) {
    return part.toUpperCase();
  }
  if (ROMAN_NUMERAL_RE.test(part) && part === part.toUpperCase() && !isAllCapsHeading) {
    return part.toUpperCase();
  }
  if (!isAllCapsHeading && part.length <= 4 && part === part.toUpperCase() && /^[A-Z]+$/.test(part)) {
    return part;
  }

  return part.charAt(0).toUpperCase() + part.slice(1).toLowerCase();
}

/**
 * Format a heading or title in Title Case while preserving minor words,
 * Roman numerals, short acronyms, hyphenated compounds, and non-Latin scripts.
 */
export function formatTitleCase(text: string): string {
  if (!text || !text.trim()) return text;

  const hasLatinUpper = /[A-Z]/.test(text);
  const hasLatinLower = /[a-z]/.test(text);
  const isAllCapsHeading = hasLatinUpper && !hasLatinLower;

  const tokens = text.split(/(\s+)/);
  const wordIndices: number[] = [];
  for (let i = 0; i < tokens.length; i += 1) {
    if (tokens[i] && !/^\s+$/.test(tokens[i])) {
      wordIndices.push(i);
    }
  }
  if (wordIndices.length === 0) return text;

  const firstWordIdx = wordIndices[0];
  const lastWordIdx = wordIndices[wordIndices.length - 1];
  let forceCapitalizeNext = true;

  for (const idx of wordIndices) {
    const token = tokens[idx];
    if (/^[-–—:]+$/.test(token) || NUMBER_PREFIX_RE.test(token)) {
      forceCapitalizeNext = true;
      continue;
    }

    const match = token.match(/^([^\p{L}\p{N}]*)(.*?)([^\p{L}\p{N}]*)$/u);
    if (!match) {
      forceCapitalizeNext = /[:—–?!.]$/.test(token);
      continue;
    }

    const [, leading, core, trailing] = match;
    if (!core) {
      forceCapitalizeNext = /[:—–?!.]$/.test(token);
      continue;
    }

    const isBoundaryWord = idx === firstWordIdx || idx === lastWordIdx;
    const subParts = core.split("-");
    const formattedSubParts = subParts.map((part, subIdx) => {
      const lower = part.toLowerCase();
      const isEdgeSubPart =
        subParts.length === 1
          ? isBoundaryWord
          : (idx === firstWordIdx && subIdx === 0) ||
            (idx === lastWordIdx && subIdx === subParts.length - 1) ||
            subIdx === 0 ||
            subIdx === subParts.length - 1;

      if (!forceCapitalizeNext && !isEdgeSubPart && TITLE_CASE_MINOR_WORDS.has(lower)) {
        return lower;
      }
      return capitalizeWordPart(part, isAllCapsHeading);
    });

    tokens[idx] = `${leading}${formattedSubParts.join("-")}${trailing}`;
    forceCapitalizeNext = /[:—–?!.]$/.test(token);
  }

  return tokens.join("");
}

/**
 * Format text into Markdown using a chosen style or automatic per-line detection.
 *
 * Supported styles: `auto`, `h2`, `h3`, `paragraph`, `quote`.
 */
export function formatText(text: string, style: string = "auto"): string {
  if (typeof style !== "string") {
    throw new TypeError(
      `Expected style to be a string, but got ${style === null ? "null" : typeof style}.`,
    );
  }

  const normalizedStyle = style.trim().toLowerCase() as FormatStyle;
  if (!(normalizedStyle in FORMATTERS)) {
    const supported = Object.keys(FORMATTERS).join(", ");
    throw new Error(
      `Invalid style '${style}'. Please choose one of: ${supported}.`,
    );
  }

  return FORMATTERS[normalizedStyle](text);
}

const PIPE_TABLE_SEPARATOR_RE =
  /^\s*\|?\s*:?-{3,}:?\s*(?:\|\s*:?-{3,}:?\s*)*\|?\s*$/;

function splitMarkdownTableRow(line: string): string[] {
  const trimmed = line.trim().replace(/^\|/, "").replace(/\|$/, "");
  const cells: string[] = [];
  let current = "";
  for (let i = 0; i < trimmed.length; i += 1) {
    if (trimmed[i] === "\\" && trimmed[i + 1] === "|") {
      current += "|";
      i += 1;
      continue;
    }
    if (trimmed[i] === "|") {
      cells.push(current.trim());
      current = "";
      continue;
    }
    current += trimmed[i];
  }
  cells.push(current.trim());
  return cells;
}

/**
 * Parses a Markdown pipe-table block into header and body cell rows, or null if not a table.
 */
export function parseMarkdownTable(
  lines: string[],
): { headers: string[]; rows: string[][] } | null {
  if (lines.length < 2) return null;
  if (!lines[0].includes("|") || !PIPE_TABLE_SEPARATOR_RE.test(lines[1])) {
    return null;
  }
  const headers = splitMarkdownTableRow(lines[0]);
  if (headers.length === 0) return null;

  const rows = lines
    .slice(2)
    .filter((line) => line.includes("|"))
    .map(splitMarkdownTableRow);

  return { headers, rows };
}
