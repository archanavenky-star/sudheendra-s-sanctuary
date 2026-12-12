import MarkdownRenderer from "@/components/MarkdownRenderer";
import { sanitizeHtml } from "@/lib/sanitize";
import { formatTitleCase } from "@/lib/text-formatter";

function formatHtmlHeadings(html: string): string {
  if (typeof window === "undefined") return html;
  const doc = new DOMParser().parseFromString(html, "text/html");
  doc.querySelectorAll("h1, h2, h3").forEach((heading) => {
    const walker = doc.createTreeWalker(heading, NodeFilter.SHOW_TEXT);
    const textNodes: Text[] = [];
    let current = walker.nextNode();
    while (current) {
      textNodes.push(current as Text);
      current = walker.nextNode();
    }

    if (textNodes.length === 1) {
      textNodes[0].textContent = formatTitleCase(textNodes[0].textContent ?? "");
      return;
    }

    for (const node of textNodes) {
      if (node.textContent) {
        node.textContent = formatTitleCase(node.textContent);
      }
    }
  });
  return doc.body.innerHTML;
}

export default function BlogBody({
  body,
  titleCaseHeadings = false,
}: {
  body: string;
  titleCaseHeadings?: boolean;
}) {
  const looksLikeHtml = /<\/?(p|h2|h3|strong|b|em|i|u|s|del|strike|blockquote|ul|ol|li|table|thead|tbody|tr|th|td|a|img|br|pre|code)(\s|>)/i.test(body);
  if (!looksLikeHtml) {
    return <MarkdownRenderer body={body} titleCaseHeadings={titleCaseHeadings} />;
  }
  const sanitized = sanitizeHtml(body);
  const formatted = titleCaseHeadings ? formatHtmlHeadings(sanitized) : sanitized;
  return <div dangerouslySetInnerHTML={{ __html: formatted }} />;
}
