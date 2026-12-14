import type { Article } from "@/data/content";
import { formatTitleCase } from "@/lib/text-formatter";

interface StyledSpan {
  text: string;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  strike?: boolean;
}

type PdfBlock =
  | { kind: "heading"; level: 2 | 3; lines: StyledSpan[][] }
  | { kind: "paragraph"; lines: StyledSpan[][] }
  | { kind: "quote"; lines: StyledSpan[][] }
  | { kind: "list"; ordered: boolean; items: StyledSpan[][][] }
  | { kind: "table"; headers: StyledSpan[][][]; rows: StyledSpan[][][][] };

const A4_WIDTH_PT = 595.28;
const A4_HEIGHT_PT = 841.89;
const CANVAS_WIDTH = 1240;
const CANVAS_HEIGHT = 1754;
const MARGIN_X = 112;
const MARGIN_TOP = 112;
const MARGIN_BOTTOM = 116;
const CONTENT_WIDTH = CANVAS_WIDTH - MARGIN_X * 2;
const CONTENT_BOTTOM = CANVAS_HEIGHT - MARGIN_BOTTOM;

function cleanText(text: string): string {
  return text.replace(/\u200B/g, "").replace(/\u00A0/g, " ");
}

function splitRunsByBr(runs: StyledSpan[]): StyledSpan[][] {
  const lines: StyledSpan[][] = [[]];
  for (const run of runs) {
    const parts = run.text.split("\n");
    parts.forEach((part, idx) => {
      if (idx > 0) {
        lines.push([]);
      }
      if (part) {
        lines[lines.length - 1].push({ ...run, text: part });
      }
    });
  }
  return lines.filter((line, idx) => line.length > 0 || idx === 0);
}

function collectInlineRuns(
  node: Node,
  style: Omit<StyledSpan, "text"> = {},
): StyledSpan[] {
  if (node.nodeType === Node.TEXT_NODE) {
    const raw = cleanText(node.textContent ?? "").replace(/[ \t\r\n]+/g, " ");
    return raw ? [{ text: raw, ...style }] : [];
  }
  if (node.nodeType !== Node.ELEMENT_NODE) return [];

  const el = node as HTMLElement;
  const tag = el.tagName.toUpperCase();
  if (tag === "BR") return [{ text: "\n", ...style }];
  if (tag === "IMG" || tag === "SCRIPT" || tag === "STYLE") return [];

  const nextStyle: Omit<StyledSpan, "text"> = { ...style };
  if (tag === "STRONG" || tag === "B") nextStyle.bold = true;
  if (tag === "EM" || tag === "I") nextStyle.italic = true;
  if (tag === "U") nextStyle.underline = true;
  if (tag === "S" || tag === "DEL" || tag === "STRIKE") nextStyle.strike = true;

  const runs: StyledSpan[] = [];
  for (const child of Array.from(el.childNodes)) {
    runs.push(...collectInlineRuns(child, nextStyle));
  }
  return runs;
}

function trimLines(lines: StyledSpan[][]): StyledSpan[][] {
  return lines
    .map((line) => {
      const normalized = line.map((span, idx) => {
        let t = span.text;
        if (idx === 0) t = t.replace(/^\s+/, "");
        if (idx === line.length - 1) t = t.replace(/\s+$/, "");
        return { ...span, text: t };
      });
      return normalized.filter((span) => span.text.length > 0);
    })
    .filter((line) => line.length > 0);
}

function collectBlocksFromContainer(container: HTMLElement): PdfBlock[] {
  const blocks: PdfBlock[] = [];
  let pendingInline: StyledSpan[] = [];

  const flushInline = () => {
    const lines = trimLines(splitRunsByBr(pendingInline));
    if (lines.length > 0) {
      blocks.push({ kind: "paragraph", lines });
    }
    pendingInline = [];
  };

  for (const child of Array.from(container.childNodes)) {
    if (child.nodeType === Node.TEXT_NODE) {
      const text = cleanText(child.textContent ?? "");
      if (text.trim()) {
        pendingInline.push({ text: text.replace(/\s+/g, " ") });
      }
      continue;
    }
    if (child.nodeType !== Node.ELEMENT_NODE) continue;

    const el = child as HTMLElement;
    const tag = el.tagName.toUpperCase();

    if (tag === "H1" || tag === "H2" || tag === "H3") {
      flushInline();
      const lines = trimLines(
        splitRunsByBr(collectInlineRuns(el, { bold: true })),
      );
      if (lines.length > 0) {
        blocks.push({ kind: "heading", level: tag === "H3" ? 3 : 2, lines });
      }
      continue;
    }

    if (tag === "BLOCKQUOTE") {
      flushInline();
      const runs = collectInlineRuns(el, { italic: true });
      const lines = trimLines(splitRunsByBr(runs));
      if (lines.length > 0) {
        blocks.push({ kind: "quote", lines });
      }
      continue;
    }

    if (tag === "UL" || tag === "OL") {
      flushInline();
      const items = Array.from(el.children)
        .filter((li) => li.tagName.toUpperCase() === "LI")
        .map((li) => trimLines(splitRunsByBr(collectInlineRuns(li))))
        .filter((lines) => lines.length > 0);
      if (items.length > 0) {
        blocks.push({ kind: "list", ordered: tag === "OL", items });
      }
      continue;
    }

    if (
      tag === "TABLE" ||
      (tag === "DIV" && el.querySelector(":scope > table"))
    ) {
      flushInline();
      const tableEl =
        tag === "TABLE" ? el : el.querySelector(":scope > table")!;
      const headerRows = Array.from(tableEl.querySelectorAll("thead tr")).map(
        (tr) =>
          Array.from(tr.children).map((cell) =>
            trimLines(splitRunsByBr(collectInlineRuns(cell, { bold: true }))),
          ),
      );
      const bodyTrs = Array.from(tableEl.querySelectorAll("tbody tr"));
      const fallbackTrs =
        headerRows.length === 0 && bodyTrs.length === 0
          ? Array.from(tableEl.querySelectorAll("tr"))
          : bodyTrs;

      const parsedBody = fallbackTrs.map((tr) =>
        Array.from(tr.children).map((cell) =>
          trimLines(splitRunsByBr(collectInlineRuns(cell))),
        ),
      );

      const headers =
        headerRows.length > 0
          ? headerRows[0]
          : parsedBody.length > 0
            ? parsedBody.shift()!
            : [];
      if (headers.length > 0 || parsedBody.length > 0) {
        blocks.push({ kind: "table", headers, rows: parsedBody });
      }
      continue;
    }

    if (tag === "P" || tag === "DIV" || tag === "PRE") {
      flushInline();
      const lines = trimLines(splitRunsByBr(collectInlineRuns(el)));
      if (lines.length > 0) {
        blocks.push({ kind: "paragraph", lines });
      }
      continue;
    }

    pendingInline.push(...collectInlineRuns(el));
  }

  flushInline();
  return blocks;
}

function buildInlineRunsFromMarkdown(text: string): StyledSpan[] {
  const tokenRe =
    /(!\[([^\]]*)\]\([^)]+\)|\[([^\]]+)\]\([^)]+\)|\*\*\*(\S(?:[\s\S]*?\S)?)\*\*\*|\*\*(\S(?:[\s\S]*?\S)?)\*\*|\*(\S(?:[^\n*]*?\S)?)\*|\+\+(\S(?:[\s\S]*?\S)?)\+\+|~~(\S(?:[\s\S]*?\S)?)~~)/;
  const runs: StyledSpan[] = [];
  let remaining = text;

  while (remaining) {
    const match = tokenRe.exec(remaining);
    if (!match || match.index === undefined) {
      runs.push({ text: remaining });
      break;
    }
    if (match.index > 0) {
      runs.push({ text: remaining.slice(0, match.index) });
    }
    if (match[3] !== undefined) {
      runs.push({ text: match[3], underline: true });
    } else if (match[4] !== undefined) {
      runs.push({ text: match[4], bold: true, italic: true });
    } else if (match[5] !== undefined) {
      runs.push({ text: match[5], bold: true });
    } else if (match[6] !== undefined) {
      runs.push({ text: match[6], italic: true });
    } else if (match[7] !== undefined) {
      runs.push({ text: match[7], underline: true });
    } else if (match[8] !== undefined) {
      runs.push({ text: match[8], strike: true });
    }
    remaining = remaining.slice(match.index + match[0].length);
  }

  return runs;
}

function extractBlocksFromArticle(
  article: Article,
  renderedElement?: HTMLElement | null,
): PdfBlock[] {
  if (renderedElement) {
    const fromDom = collectBlocksFromContainer(renderedElement);
    if (fromDom.length > 0) return fromDom;
  }

  if (typeof window !== "undefined") {
    const looksLikeHtml =
      /<\/?(p|h2|h3|strong|b|em|i|u|s|del|strike|blockquote|ul|ol|li|table|a|br)(\s|>)/i.test(
        article.body,
      );
    if (looksLikeHtml) {
      const doc = new DOMParser().parseFromString(article.body, "text/html");
      return collectBlocksFromContainer(doc.body);
    }
  }

  return article.body
    .split(/\n\s*\n/)
    .map((block) => block.trim())
    .filter(Boolean)
    .map((block): PdfBlock => {
      const lines = block
        .split("\n")
        .map((l) => l.trim())
        .filter(Boolean);
      if (lines[0]?.startsWith("### ")) {
        return {
          kind: "heading",
          level: 3,
          lines: [[{ text: formatTitleCase(lines[0].slice(4)), bold: true }]],
        };
      }
      if (lines[0]?.startsWith("## ") || lines[0]?.startsWith("# ")) {
        const headingText = lines[0].replace(/^#{1,2}\s+/, "");
        return {
          kind: "heading",
          level: 2,
          lines: [[{ text: formatTitleCase(headingText), bold: true }]],
        };
      }
      if (lines.every((line) => line.startsWith("> "))) {
        return {
          kind: "quote",
          lines: [
            buildInlineRunsFromMarkdown(
              lines.map((line) => line.slice(2)).join(" "),
            ).map((r) => ({ ...r, italic: true })),
          ],
        };
      }
      return {
        kind: "paragraph",
        lines: lines.map(buildInlineRunsFromMarkdown),
      };
    });
}

function buildFontString(
  span: Omit<StyledSpan, "text">,
  sizePx: number,
  family: "heading" | "body",
): string {
  const weight = span.bold ? "600" : "400";
  const style = span.italic ? "italic" : "normal";
  const fontFamily =
    family === "heading"
      ? '"Playfair Display", "Noto Serif Devanagari", Georgia, serif'
      : '"Lora", "Noto Serif Devanagari", Georgia, serif';
  return `${style} ${weight} ${sizePx}px ${fontFamily}`;
}

interface PositionedPiece {
  text: string;
  x: number;
  width: number;
  span: StyledSpan;
}

function layoutRunsToLines(
  ctx: CanvasRenderingContext2D,
  inputLines: StyledSpan[][],
  maxWidth: number,
  fontSize: number,
  family: "heading" | "body",
): PositionedPiece[][] {
  const outputLines: PositionedPiece[][] = [];

  for (const line of inputLines) {
    let currentLine: PositionedPiece[] = [];
    let cursorX = 0;

    for (const span of line) {
      ctx.font = buildFontString(span, fontSize, family);
      const tokens = span.text.split(/(\s+)/).filter(Boolean);

      for (const token of tokens) {
        const isSpace = /^\s+$/.test(token);
        const tokenWidth = ctx.measureText(token).width;

        if (isSpace && currentLine.length === 0) {
          continue;
        }

        if (
          !isSpace &&
          currentLine.length > 0 &&
          cursorX + tokenWidth > maxWidth
        ) {
          outputLines.push(currentLine);
          currentLine = [];
          cursorX = 0;
        }

        currentLine.push({
          text: token,
          x: cursorX,
          width: tokenWidth,
          span,
        });
        cursorX += tokenWidth;
      }
    }

    if (currentLine.length > 0) {
      outputLines.push(currentLine);
    }
  }

  return outputLines;
}

function drawStyledLine(
  ctx: CanvasRenderingContext2D,
  pieces: PositionedPiece[],
  startX: number,
  baselineY: number,
  fontSize: number,
  family: "heading" | "body",
  color: string,
) {
  ctx.fillStyle = color;
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(1.2, fontSize * 0.055);

  for (const piece of pieces) {
    ctx.font = buildFontString(piece.span, fontSize, family);
    const drawX = startX + piece.x;
    ctx.fillText(piece.text, drawX, baselineY);

    if (piece.span.underline) {
      const y = baselineY + fontSize * 0.14;
      ctx.beginPath();
      ctx.moveTo(drawX, y);
      ctx.lineTo(drawX + piece.width, y);
      ctx.stroke();
    }
    if (piece.span.strike) {
      const y = baselineY - fontSize * 0.28;
      ctx.beginPath();
      ctx.moveTo(drawX, y);
      ctx.lineTo(drawX + piece.width, y);
      ctx.stroke();
    }
  }
}

function dataUrlToUint8Array(dataUrl: string): Uint8Array {
  const base64 = dataUrl.split(",")[1] ?? "";
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function concatUint8Arrays(chunks: Uint8Array[]): Uint8Array {
  const total = chunks.reduce((sum, chunk) => sum + chunk.length, 0);
  const result = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    result.set(chunk, offset);
    offset += chunk.length;
  }
  return result;
}

function buildPdfBlobFromJpegPages(pages: Uint8Array[]): Blob {
  const encoder = new TextEncoder();
  const chunks: Uint8Array[] = [];
  const offsets: number[] = [0];
  let cursor = 0;

  const pushBytes = (bytes: Uint8Array) => {
    chunks.push(bytes);
    cursor += bytes.length;
  };
  const pushText = (text: string) => pushBytes(encoder.encode(text));

  pushText("%PDF-1.4\n%\xFF\xFF\xFF\xFF\n");

  const pageObjectIds: number[] = [];
  const objectCount = 2 + pages.length * 3;

  const pageEntries = pages.map((jpegBytes, idx) => {
    const pageObjId = 3 + idx * 3;
    const contentObjId = pageObjId + 1;
    const imgObjId = pageObjId + 2;
    pageObjectIds.push(pageObjId);
    return { pageObjId, contentObjId, imgObjId, jpegBytes };
  });

  // Obj 1: Catalog
  offsets[1] = cursor;
  pushText("1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n");

  // Obj 2: Pages
  offsets[2] = cursor;
  pushText(
    `2 0 obj\n<< /Type /Pages /Kids [${pageObjectIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${pages.length} >>\nendobj\n`,
  );

  for (const { pageObjId, contentObjId, imgObjId, jpegBytes } of pageEntries) {
    offsets[pageObjId] = cursor;
    pushText(
      `${pageObjId} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${A4_WIDTH_PT} ${A4_HEIGHT_PT}] /Resources << /XObject << /Im0 ${imgObjId} 0 R >> >> /Contents ${contentObjId} 0 R >>\nendobj\n`,
    );

    const streamBody = `q\n${A4_WIDTH_PT} 0 0 ${A4_HEIGHT_PT} 0 0 cm\n/Im0 Do\nQ\n`;
    offsets[contentObjId] = cursor;
    pushText(
      `${contentObjId} 0 obj\n<< /Length ${streamBody.length} >>\nstream\n${streamBody}endstream\nendobj\n`,
    );

    offsets[imgObjId] = cursor;
    pushText(
      `${imgObjId} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${CANVAS_WIDTH} /Height ${CANVAS_HEIGHT} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpegBytes.length} >>\nstream\n`,
    );
    pushBytes(jpegBytes);
    pushText("\nendstream\nendobj\n");
  }

  const xrefOffset = cursor;
  pushText(`xref\n0 ${objectCount + 1}\n`);
  pushText("0000000000 65535 f \n");
  for (let id = 1; id <= objectCount; id += 1) {
    const off = String(offsets[id] ?? 0).padStart(10, "0");
    pushText(`${off} 00000 n \n`);
  }
  pushText(
    `trailer\n<< /Size ${objectCount + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`,
  );

  const pdfBytes = concatUint8Arrays(chunks);
  const pdfBuffer = new ArrayBuffer(pdfBytes.byteLength);
  new Uint8Array(pdfBuffer).set(pdfBytes);
  return new Blob([pdfBuffer], { type: "application/pdf" });
}

function escapePdfText(text: string): string {
  const safeAscii = text
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/\u00B7/g, "-")
    .replace(/[^\x20-\x7E]/g, " ");
  return safeAscii
    .replace(/\\/g, "\\\\")
    .replace(/\(/g, "\\(")
    .replace(/\)/g, "\\)");
}

function blocksToPlainLines(
  title: string,
  eyebrow: string,
  metaLine: string,
  blocks: PdfBlock[],
): string[] {
  const lines: string[] = [];

  const wrapPlain = (text: string, maxChars = 84) => {
    const words = text.trim().split(/\s+/).filter(Boolean);
    const out: string[] = [];
    let current = "";
    for (const word of words) {
      if (!current) {
        current = word;
      } else if (current.length + 1 + word.length <= maxChars) {
        current += ` ${word}`;
      } else {
        out.push(current);
        current = word;
      }
    }
    if (current) out.push(current);
    return out;
  };

  if (eyebrow) lines.push(...wrapPlain(eyebrow));
  lines.push(...wrapPlain(title));
  if (metaLine) lines.push(...wrapPlain(metaLine));
  lines.push("");

  for (const block of blocks) {
    if (
      block.kind === "heading" ||
      block.kind === "paragraph" ||
      block.kind === "quote"
    ) {
      for (const line of block.lines) {
        const text = line.map((s) => s.text).join("");
        const prefix = block.kind === "quote" ? "> " : "";
        lines.push(...wrapPlain(`${prefix}${text}`));
      }
      lines.push("");
    } else if (block.kind === "list") {
      block.items.forEach((itemLines, idx) => {
        const prefix = block.ordered ? `${idx + 1}. ` : "- ";
        const text = itemLines
          .map((l) => l.map((s) => s.text).join(""))
          .join(" ");
        lines.push(...wrapPlain(`${prefix}${text}`));
      });
      lines.push("");
    } else if (block.kind === "table") {
      const formatRow = (row: StyledSpan[][][]) =>
        row
          .map((cell) =>
            cell.map((l) => l.map((s) => s.text).join("")).join(" "),
          )
          .join(" | ");
      if (block.headers.length > 0)
        lines.push(...wrapPlain(formatRow(block.headers)));
      for (const row of block.rows) {
        lines.push(...wrapPlain(formatRow(row)));
      }
      lines.push("");
    }
  }

  return lines;
}

function buildFallbackTextPdfBlob(
  title: string,
  eyebrow: string,
  metaLine: string,
  blocks: PdfBlock[],
): Blob {
  const lines = blocksToPlainLines(title, eyebrow, metaLine, blocks);
  const linesPerPage = 44;
  const pages: string[][] = [];
  for (let i = 0; i < lines.length; i += linesPerPage) {
    pages.push(lines.slice(i, i + linesPerPage));
  }
  if (pages.length === 0) pages.push([title]);

  const encoder = new TextEncoder();
  const chunks: string[] = [];
  const offsets: number[] = [0];
  let cursor = 0;
  const push = (text: string) => {
    chunks.push(text);
    cursor += encoder.encode(text).length;
  };

  push("%PDF-1.4\n");
  const fontObjId = 3;
  const firstPageObjId = 4;
  const pageIds = pages.map((_, idx) => firstPageObjId + idx * 2);

  offsets[1] = cursor;
  push("1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n");
  offsets[2] = cursor;
  push(
    `2 0 obj\n<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${pages.length} >>\nendobj\n`,
  );
  offsets[fontObjId] = cursor;
  push(
    `${fontObjId} 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Times-Roman >>\nendobj\n`,
  );

  pages.forEach((pageLines, idx) => {
    const pageObjId = firstPageObjId + idx * 2;
    const contentObjId = pageObjId + 1;
    offsets[pageObjId] = cursor;
    push(
      `${pageObjId} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${A4_WIDTH_PT} ${A4_HEIGHT_PT}] /Resources << /Font << /F1 ${fontObjId} 0 R >> >> /Contents ${contentObjId} 0 R >>\nendobj\n`,
    );

    const commands = [
      // Website --background (#FBF6EA) page fill + --foreground (#2E2724) ink
      `0.984 0.965 0.918 rg 0 0 ${A4_WIDTH_PT} ${A4_HEIGHT_PT} re f`,
      "0.180 0.153 0.141 rg",
      "BT",
      "/F1 12 Tf",
      "54 780 Td",
      "16 TL",
    ];
    pageLines.forEach((line, li) => {
      if (li > 0) commands.push("T*");
      commands.push(`(${escapePdfText(line)}) Tj`);
    });
    commands.push("ET");
    const streamBody = `${commands.join("\n")}\n`;
    offsets[contentObjId] = cursor;
    push(
      `${contentObjId} 0 obj\n<< /Length ${encoder.encode(streamBody).length} >>\nstream\n${streamBody}endstream\nendobj\n`,
    );
  });

  const totalObjs = firstPageObjId + pages.length * 2 - 1;
  const xrefOffset = cursor;
  push(`xref\n0 ${totalObjs + 1}\n`);
  push("0000000000 65535 f \n");
  for (let id = 1; id <= totalObjs; id += 1) {
    push(`${String(offsets[id] ?? 0).padStart(10, "0")} 00000 n \n`);
  }
  push(
    `trailer\n<< /Size ${totalObjs + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`,
  );

  return new Blob(chunks, { type: "application/pdf" });
}

const WEBSITE_THEME = {
  background: "#FBF6EA",
  backgroundAlpha70: "rgba(251, 246, 234, 0.7)",
  backgroundAlpha0: "rgba(251, 246, 234, 0)",
  primary: "#5B1F29",
  foreground: "#2E2724",
  mutedForeground: "#766960",
  border: "#E2DBCB",
} as const;

function getArticleCoverImageUrl(article: Article): string | undefined {
  const url =
    article.coverImageUrl ||
    (article as Article & { cover_image_url?: string | null }).cover_image_url ||
    undefined;
  const trimmed = url?.trim();
  return trimmed || undefined;
}

function loadCoverImageForCanvas(url: string): Promise<HTMLImageElement | null> {
  if (
    typeof Image === "undefined" ||
    (typeof navigator !== "undefined" && /jsdom/i.test(navigator.userAgent))
  ) {
    return Promise.resolve(null);
  }

  return new Promise((resolve) => {
    let settled = false;
    const img = new Image();
    img.crossOrigin = "anonymous";

    const finish = (result: HTMLImageElement | null) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timeoutId);
      resolve(result);
    };

    const timeoutId = window.setTimeout(() => finish(null), 4000);
    img.onload = () => {
      if (img.naturalWidth > 0 && img.naturalHeight > 0) {
        finish(img);
      } else {
        finish(null);
      }
    };
    img.onerror = () => finish(null);
    img.src = url;
  });
}

function drawFadedCoverHeader(
  ctx: CanvasRenderingContext2D,
  coverImage: HTMLImageElement,
  headerHeight: number,
) {
  const targetWidth = CANVAS_WIDTH;
  const targetHeight = Math.max(1, headerHeight);
  const srcWidth = coverImage.naturalWidth || coverImage.width;
  const srcHeight = coverImage.naturalHeight || coverImage.height;
  if (!srcWidth || !srcHeight) return;

  // Emulate CSS object-cover object-center opacity-[0.4] inside the header band
  const targetRatio = targetWidth / targetHeight;
  const srcRatio = srcWidth / srcHeight;
  let sx = 0;
  let sy = 0;
  let sw = srcWidth;
  let sh = srcHeight;

  if (srcRatio > targetRatio) {
    sw = srcHeight * targetRatio;
    sx = (srcWidth - sw) / 2;
  } else {
    sh = srcWidth / targetRatio;
    sy = (srcHeight - sh) / 2;
  }

  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, targetWidth, targetHeight);
  ctx.clip();

  ctx.globalAlpha = 0.4;
  ctx.drawImage(coverImage, sx, sy, sw, sh, 0, 0, targetWidth, targetHeight);
  ctx.globalAlpha = 1;

  // Horizontal gradient matching FadedCoverBackground: from-background via-background/70 to-background
  const horizontalFade = ctx.createLinearGradient(0, 0, targetWidth, 0);
  horizontalFade.addColorStop(0, WEBSITE_THEME.background);
  horizontalFade.addColorStop(0.5, WEBSITE_THEME.backgroundAlpha70);
  horizontalFade.addColorStop(1, WEBSITE_THEME.background);
  ctx.fillStyle = horizontalFade;
  ctx.fillRect(0, 0, targetWidth, targetHeight);

  // Soft vertical edge blend into the cream page at the bottom border
  const verticalFade = ctx.createLinearGradient(0, targetHeight - 36, 0, targetHeight);
  verticalFade.addColorStop(0, WEBSITE_THEME.backgroundAlpha0);
  verticalFade.addColorStop(1, WEBSITE_THEME.background);
  ctx.fillStyle = verticalFade;
  ctx.fillRect(0, targetHeight - 36, targetWidth, 36);

  ctx.restore();
}

function renderArticleToCanvasJpegs(
  title: string,
  eyebrow: string,
  metaLine: string,
  blocks: PdfBlock[],
  coverImage: HTMLImageElement | null = null,
): Uint8Array[] | null {
  if (typeof document === "undefined") return null;
  if (typeof navigator !== "undefined" && /jsdom/i.test(navigator.userAgent)) {
    return null;
  }
  const testCanvas = document.createElement("canvas");
  testCanvas.width = CANVAS_WIDTH;
  testCanvas.height = CANVAS_HEIGHT;
  const probeCtx = testCanvas.getContext("2d");
  if (!probeCtx) return null;

  const pages: { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D }[] =
    [];

  const createPage = () => {
    const canvas = document.createElement("canvas");
    canvas.width = CANVAS_WIDTH;
    canvas.height = CANVAS_HEIGHT;
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = WEBSITE_THEME.background;
    ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
    pages.push({ canvas, ctx });
    return { canvas, ctx };
  };

  let currentPage = createPage();
  let cursorY = MARGIN_TOP;

  const ensureSpace = (neededHeight: number) => {
    if (cursorY + neededHeight > CONTENT_BOTTOM) {
      currentPage = createPage();
      cursorY = MARGIN_TOP;
    }
  };

  const inkPrimary = WEBSITE_THEME.primary;
  const inkText = WEBSITE_THEME.foreground;
  const inkMuted = WEBSITE_THEME.mutedForeground;
  const borderLight = WEBSITE_THEME.border;

  // Measure page-1 header first so a faded cover image can sit cleanly behind it
  const eyebrowLines = eyebrow
    ? layoutRunsToLines(
        currentPage.ctx,
        [[{ text: eyebrow.toUpperCase(), bold: true }]],
        CONTENT_WIDTH,
        18,
        "body",
      )
    : [];
  const titleLines = layoutRunsToLines(
    currentPage.ctx,
    [[{ text: title, bold: true }]],
    CONTENT_WIDTH,
    54,
    "heading",
  );
  let headerHeight = MARGIN_TOP;
  if (eyebrowLines.length > 0) headerHeight += eyebrowLines.length * 28 + 10;
  headerHeight += titleLines.length * 68;
  if (metaLine) headerHeight += 44;
  headerHeight += 16;

  if (coverImage) {
    drawFadedCoverHeader(
      currentPage.ctx,
      coverImage,
      Math.min(CONTENT_BOTTOM, headerHeight),
    );
  }

  // Header on page 1
  if (eyebrowLines.length > 0) {
    for (const line of eyebrowLines) {
      drawStyledLine(
        currentPage.ctx,
        line,
        MARGIN_X,
        cursorY + 18,
        18,
        "body",
        inkMuted,
      );
      cursorY += 28;
    }
    cursorY += 10;
  }

  for (const line of titleLines) {
    ensureSpace(68);
    drawStyledLine(
      currentPage.ctx,
      line,
      MARGIN_X,
      cursorY + 52,
      54,
      "heading",
      inkPrimary,
    );
    cursorY += 68;
  }

  if (metaLine) {
    cursorY += 8;
    currentPage.ctx.font =
      'italic 400 22px "Lora", "Noto Serif Devanagari", Georgia, serif';
    currentPage.ctx.fillStyle = inkMuted;
    currentPage.ctx.fillText(metaLine, MARGIN_X, cursorY + 22);
    cursorY += 36;
  }

  cursorY += 16;
  currentPage.ctx.strokeStyle = borderLight;
  currentPage.ctx.lineWidth = 2;
  currentPage.ctx.beginPath();
  currentPage.ctx.moveTo(MARGIN_X, cursorY);
  currentPage.ctx.lineTo(CANVAS_WIDTH - MARGIN_X, cursorY);
  currentPage.ctx.stroke();
  cursorY += 44;

  // Body blocks
  for (const block of blocks) {
    if (block.kind === "heading") {
      const fontSize = block.level === 2 ? 38 : 30;
      const lineHeight = block.level === 2 ? 50 : 42;
      cursorY += block.level === 2 ? 18 : 10;
      const lines = layoutRunsToLines(
        currentPage.ctx,
        block.lines,
        CONTENT_WIDTH,
        fontSize,
        "heading",
      );
      ensureSpace(Math.min(lines.length, 2) * lineHeight);
      for (const line of lines) {
        ensureSpace(lineHeight);
        drawStyledLine(
          currentPage.ctx,
          line,
          MARGIN_X,
          cursorY + fontSize,
          fontSize,
          "heading",
          inkPrimary,
        );
        cursorY += lineHeight;
      }
      cursorY += 14;
      continue;
    }

    if (block.kind === "quote") {
      const fontSize = 25;
      const lineHeight = 40;
      const quoteIndent = 32;
      const lines = layoutRunsToLines(
        currentPage.ctx,
        block.lines,
        CONTENT_WIDTH - quoteIndent,
        fontSize,
        "body",
      );
      cursorY += 8;
      for (const line of lines) {
        ensureSpace(lineHeight);
        currentPage.ctx.fillStyle = inkPrimary;
        currentPage.ctx.fillRect(MARGIN_X, cursorY + 4, 4, lineHeight - 6);
        drawStyledLine(
          currentPage.ctx,
          line,
          MARGIN_X + quoteIndent,
          cursorY + fontSize,
          fontSize,
          "body",
          inkMuted,
        );
        cursorY += lineHeight;
      }
      cursorY += 22;
      continue;
    }

    if (block.kind === "list") {
      const fontSize = 24;
      const lineHeight = 38;
      const indent = 38;
      block.items.forEach((itemLines, idx) => {
        const marker = block.ordered ? `${idx + 1}.` : "•";
        const lines = layoutRunsToLines(
          currentPage.ctx,
          itemLines,
          CONTENT_WIDTH - indent,
          fontSize,
          "body",
        );
        lines.forEach((line, lineIdx) => {
          ensureSpace(lineHeight);
          if (lineIdx === 0) {
            currentPage.ctx.font = buildFontString({}, fontSize, "body");
            currentPage.ctx.fillStyle = inkPrimary;
            currentPage.ctx.fillText(marker, MARGIN_X + 6, cursorY + fontSize);
          }
          drawStyledLine(
            currentPage.ctx,
            line,
            MARGIN_X + indent,
            cursorY + fontSize,
            fontSize,
            "body",
            inkText,
          );
          cursorY += lineHeight;
        });
        cursorY += 8;
      });
      cursorY += 16;
      continue;
    }

    if (block.kind === "table") {
      const fontSize = 20;
      const lineHeight = 30;
      const pad = 12;
      const allRows = [
        ...(block.headers.length > 0
          ? [{ cells: block.headers, isHead: true }]
          : []),
        ...block.rows.map((cells) => ({ cells, isHead: false })),
      ];
      const colCount = Math.max(...allRows.map((r) => r.cells.length), 1);
      const colWidth = CONTENT_WIDTH / colCount;

      for (const row of allRows) {
        const wrappedCells = Array.from({ length: colCount }, (_, ci) =>
          layoutRunsToLines(
            currentPage.ctx,
            row.cells[ci] ?? [],
            colWidth - pad * 2,
            fontSize,
            "body",
          ),
        );
        const maxLines = Math.max(...wrappedCells.map((c) => c.length), 1);
        const rowHeight = maxLines * lineHeight + pad * 2;
        ensureSpace(rowHeight);

        if (row.isHead) {
          currentPage.ctx.fillStyle = "#F5EFE4";
          currentPage.ctx.fillRect(MARGIN_X, cursorY, CONTENT_WIDTH, rowHeight);
        }

        currentPage.ctx.strokeStyle = borderLight;
        currentPage.ctx.lineWidth = 1.5;
        for (let ci = 0; ci < colCount; ci += 1) {
          const cellX = MARGIN_X + ci * colWidth;
          currentPage.ctx.strokeRect(cellX, cursorY, colWidth, rowHeight);
          wrappedCells[ci].forEach((line, li) => {
            drawStyledLine(
              currentPage.ctx,
              line,
              cellX + pad,
              cursorY + pad + fontSize + li * lineHeight,
              fontSize,
              "body",
              inkText,
            );
          });
        }
        cursorY += rowHeight;
      }
      cursorY += 24;
      continue;
    }

    // Paragraph
    const fontSize = 24;
    const lineHeight = 40;
    const lines = layoutRunsToLines(
      currentPage.ctx,
      block.lines,
      CONTENT_WIDTH,
      fontSize,
      "body",
    );
    for (const line of lines) {
      ensureSpace(lineHeight);
      drawStyledLine(
        currentPage.ctx,
        line,
        MARGIN_X,
        cursorY + fontSize,
        fontSize,
        "body",
        inkText,
      );
      cursorY += lineHeight;
    }
    cursorY += 22;
  }

  // Page footers
  pages.forEach(({ ctx }, idx) => {
    const footerY = CANVAS_HEIGHT - 54;
    ctx.strokeStyle = borderLight;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(MARGIN_X, footerY - 24);
    ctx.lineTo(CANVAS_WIDTH - MARGIN_X, footerY - 24);
    ctx.stroke();

    ctx.font = 'italic 400 18px "Lora", Georgia, serif';
    ctx.fillStyle = inkMuted;
    ctx.fillText("I Am The World", MARGIN_X, footerY);
    const label = `Page ${idx + 1} of ${pages.length}`;
    const labelWidth = ctx.measureText(label).width;
    ctx.fillText(label, CANVAS_WIDTH - MARGIN_X - labelWidth, footerY);
  });

  return pages.map(({ canvas }) =>
    dataUrlToUint8Array(canvas.toDataURL("image/jpeg", 0.9)),
  );
}

/**
 * Generates a PDF Blob for the given article and triggers a browser file download.
 */
export async function generateArticlePdfBlob(
  article: Article,
  renderedElement?: HTMLElement | null,
): Promise<Blob> {
  if (typeof document !== "undefined" && "fonts" in document) {
    try {
      await document.fonts.ready;
    } catch {
      // Proceed even if document.fonts.ready is unavailable.
    }
  }

  const displayTitle = formatTitleCase(article.title);
  const seriesName =
    article.type === "series" && article.seriesTitle?.trim()
      ? formatTitleCase(article.seriesTitle)
      : "";
  const seriesParts: string[] = [];
  if (seriesName) seriesParts.push(seriesName);
  if (article.seriesPart) {
    seriesParts.push(
      `Part ${article.seriesPart}${article.seriesTotalParts ? ` of ${article.seriesTotalParts}` : ""}`,
    );
  }
  const typeLabel =
    article.type === "series"
      ? ["Series", ...seriesParts].join(" · ")
      : article.type === "note"
        ? "Insight"
        : "Article";
  const eyebrow =
    article.status === "archived" ? `${typeLabel} · Archived` : typeLabel;
  const metaParts = [
    article.authorName?.trim(),
    article.date && article.date !== "Draft preview" ? article.date : "",
  ].filter(Boolean);
  const metaLine = metaParts.join(" · ");

  const blocks = extractBlocksFromArticle(article, renderedElement);
  const coverUrl = getArticleCoverImageUrl(article);
  const coverImage = coverUrl ? await loadCoverImageForCanvas(coverUrl) : null;

  let jpegPages: Uint8Array[] | null = null;
  try {
    jpegPages = renderArticleToCanvasJpegs(
      displayTitle,
      eyebrow,
      metaLine,
      blocks,
      coverImage,
    );
  } catch {
    // Retry without external cover image if CORS taints canvas.toDataURL
    if (coverImage) {
      try {
        jpegPages = renderArticleToCanvasJpegs(
          displayTitle,
          eyebrow,
          metaLine,
          blocks,
          null,
        );
      } catch {
        jpegPages = null;
      }
    }
  }

  if (jpegPages && jpegPages.length > 0) {
    return buildPdfBlobFromJpegPages(jpegPages);
  }

  return buildFallbackTextPdfBlob(displayTitle, eyebrow, metaLine, blocks);
}

function toFilenameSlug(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function buildPdfFilename(article: Article): string {
  const baseSlug =
    article.slug?.trim() || toFilenameSlug(article.title) || "article";
  if (article.type === "series" && article.seriesTitle?.trim()) {
    const seriesSlug = toFilenameSlug(article.seriesTitle);
    if (seriesSlug) {
      if (baseSlug === seriesSlug || baseSlug.startsWith(`${seriesSlug}-`)) {
        return `${baseSlug}.pdf`;
      }
      return `${seriesSlug}-${baseSlug}.pdf`;
    }
  }
  return `${baseSlug}.pdf`;
}

export async function downloadArticleAsPdf(
  article: Article,
  renderedElement?: HTMLElement | null,
): Promise<string> {
  const blob = await generateArticlePdfBlob(article, renderedElement);
  const filename = buildPdfFilename(article);
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  return filename;
}
