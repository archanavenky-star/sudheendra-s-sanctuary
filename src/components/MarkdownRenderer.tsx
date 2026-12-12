import type { ReactNode } from "react";
import { formatTitleCase, parseMarkdownTable } from "@/lib/text-formatter";

const formatHeadingText = (heading: string): string => {
  const tokens: string[] = [];
  const placeholderText = heading.replace(
    /(!?\[)([^\]]+)(\]\([^\s)]+(?:\s+"[^"]*")?\))/g,
    (_full, prefix: string, label: string, suffix: string) => {
      const token = `MDTOKEN${tokens.length}END`;
      tokens.push(`${prefix}${prefix === "[" ? formatTitleCase(label) : label}${suffix}`);
      return token;
    },
  );
  const formatted = formatTitleCase(placeholderText);
  return tokens.reduce(
    (acc, replacement, idx) => acc.replace(`MDTOKEN${idx}END`, replacement),
    formatted,
  );
};

const INLINE_TOKEN_RE =
  /(!\[([^\]]*)\]\(([^\s)]+)(?:\s+"([^"]*)")?\)|\[([^\]]+)\]\(([^\s)]+)(?:\s+"([^"]*)")?\)|\*\*\*(\S(?:[\s\S]*?\S)?)\*\*\*|\*\*(\S(?:[\s\S]*?\S)?)\*\*|\*(\S(?:[^\n*]*?\S)?)\*|\+\+(\S(?:[\s\S]*?\S)?)\+\+|~~(\S(?:[\s\S]*?\S)?)~~)/;

const inline = (text: string, keyPrefix = ""): ReactNode[] => {
  const nodes: ReactNode[] = [];
  let remaining = text;
  let tokenIndex = 0;

  while (remaining) {
    const match = INLINE_TOKEN_RE.exec(remaining);
    if (!match || match.index === undefined) {
      nodes.push(remaining);
      break;
    }

    if (match.index > 0) {
      nodes.push(remaining.slice(0, match.index));
    }

    const key = `${keyPrefix}${tokenIndex}`;
    tokenIndex += 1;

    if (match[2] !== undefined && match[3] !== undefined) {
      nodes.push(
        <img
          key={`${key}-img`}
          src={match[3]}
          alt={match[2]}
          title={match[4]}
          className="my-8 max-h-[720px] w-full object-contain"
          loading="lazy"
        />,
      );
    } else if (match[5] !== undefined && match[6] !== undefined) {
      nodes.push(
        <a
          key={`${key}-link`}
          href={match[6]}
          title={match[7]}
          target="_blank"
          rel="noreferrer"
          className="underline decoration-primary/40 underline-offset-4 hover:text-primary"
        >
          {inline(match[5], `${key}-a-`)}
        </a>,
      );
    } else if (match[8] !== undefined) {
      nodes.push(
        <strong key={`${key}-bi`}>
          <em>{inline(match[8], `${key}-bi-`)}</em>
        </strong>,
      );
    } else if (match[9] !== undefined) {
      nodes.push(
        <strong key={`${key}-b`}>{inline(match[9], `${key}-b-`)}</strong>,
      );
    } else if (match[10] !== undefined) {
      nodes.push(<em key={`${key}-i`}>{inline(match[10], `${key}-i-`)}</em>);
    } else if (match[11] !== undefined) {
      nodes.push(<u key={`${key}-u`}>{inline(match[11], `${key}-u-`)}</u>);
    } else if (match[12] !== undefined) {
      nodes.push(<s key={`${key}-s`}>{inline(match[12], `${key}-s-`)}</s>);
    }

    remaining = remaining.slice(match.index + match[0].length);
  }

  return nodes;
};

export default function MarkdownRenderer({
  body,
  titleCaseHeadings = false,
}: {
  body: string;
  titleCaseHeadings?: boolean;
}) {
  const blocks = body.split(/\n\s*\n/).map((block) => block.trim()).filter(Boolean);
  const renderHeading = (raw: string) => inline(titleCaseHeadings ? formatHeadingText(raw) : raw);

  return <>
    {blocks.map((block, index) => {
      const lines = block.split("\n");
      const table = parseMarkdownTable(lines);
      if (table) {
        return (
          <div key={index} className="my-6 overflow-x-auto">
            <table className="w-full border-collapse border border-border text-left text-sm">
              <thead>
                <tr className="border-b border-border bg-muted/40">
                  {table.headers.map((cell, ci) => (
                    <th key={ci} className="border border-border px-3 py-2 font-medium">
                      {inline(cell, `th-${index}-${ci}-`)}
                    </th>
                  ))}
                </tr>
              </thead>
              {table.rows.length > 0 && (
                <tbody>
                  {table.rows.map((row, ri) => (
                    <tr key={ri} className="border-b border-border/70">
                      {table.headers.map((_, ci) => (
                        <td key={ci} className="border border-border px-3 py-2 align-top">
                          {inline(row[ci] ?? "", `td-${index}-${ri}-${ci}-`)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              )}
            </table>
          </div>
        );
      }
      if (lines.every((line) => line.startsWith("- ") || line.startsWith("* "))) {
        return <ul key={index} className="mb-6 list-disc space-y-2 pl-6">{lines.map((line, i) => <li key={i}>{inline(line.slice(2))}</li>)}</ul>;
      }
      if (lines.every((line) => /^\d+\.\s+/.test(line))) {
        return <ol key={index} className="mb-6 list-decimal space-y-2 pl-6">{lines.map((line, i) => <li key={i}>{inline(line.replace(/^\d+\.\s+/, ""))}</li>)}</ol>;
      }
      if (lines[0].startsWith("### ")) return <h3 key={index}>{renderHeading(lines[0].slice(4))}</h3>;
      if (lines[0].startsWith("## ")) return <h2 key={index}>{renderHeading(lines[0].slice(3))}</h2>;
      if (lines[0].startsWith("# ")) return <h2 key={index}>{renderHeading(lines[0].slice(2))}</h2>;
      if (lines.every((line) => line.startsWith("> "))) return <blockquote key={index}><p>{inline(lines.map((line) => line.slice(2)).join(" "))}</p></blockquote>;
      if (lines.length > 1 && (lines.some((line) => /[\u0900-\u097F]/.test(line)) || lines[0].startsWith("ॐ "))) {
        return <p key={index} className="prose-invocation">{lines.map((line, i) => <span key={i} className="block">{inline(line)}</span>)}</p>;
      }
      if (/^!\[[^\]]*\]\(/.test(block)) return <div key={index}>{inline(block)}</div>;
      return <p key={index}>{lines.map((line, i) => <span key={i}>{i > 0 && <br />}{inline(line)}</span>)}</p>;
    })}
  </>;
}
