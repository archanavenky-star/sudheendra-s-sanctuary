import { describe, it, expect, vi, beforeEach } from "vitest";
import React from "react";
import { render, screen } from "@testing-library/react";
import JSZip from "jszip";
import BlogBody from "@/components/BlogBody";
import * as blogLib from "@/lib/blog";
import { sanitizeHtml } from "@/lib/sanitize";
import {
  bulkCreateDrafts,
  isDocxFile,
  isSupportedBulkFile,
  parseDocxToBlogInputs,
  titleFromFilename,
} from "@/lib/bulk-upload";
import { convertWordHtmlToSanitizedText } from "@/lib/docx";

async function buildDocxArrayBuffer(documentBodyXml: string): Promise<ArrayBuffer> {
  const zip = new JSZip();

  zip.file(
    "[Content_Types].xml",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
  <Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>
</Types>`,
  );

  zip.file(
    "_rels/.rels",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`,
  );

  zip.file(
    "word/_rels/document.xml.rels",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rIdStyles" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`,
  );

  zip.file(
    "word/styles.xml",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/></w:style>
  <w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/></w:style>
  <w:style w:type="paragraph" w:styleId="Heading3"><w:name w:val="heading 3"/></w:style>
  <w:style w:type="paragraph" w:styleId="Quote"><w:name w:val="Quote"/></w:style>
</w:styles>`,
  );

  zip.file(
    "word/document.xml",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    ${documentBodyXml}
    <w:sectPr/>
  </w:body>
</w:document>`,
  );

  return zip.generateAsync({ type: "arraybuffer" });
}

describe("docx bulk upload and formatting sanitization", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("recognizes .docx files alongside .txt files and strips .docx extensions", () => {
    expect(isDocxFile({ name: "essay.docx", type: "" })).toBe(true);
    expect(
      isDocxFile({
        name: "document",
        type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      }),
    ).toBe(true);
    expect(isDocxFile({ name: "essay.doc", type: "application/msword" })).toBe(false);

    expect(isSupportedBulkFile({ name: "notes.txt", type: "" })).toBe(true);
    expect(isSupportedBulkFile({ name: "notes.docx", type: "" })).toBe(true);
    expect(isSupportedBulkFile({ name: "notes.pdf", type: "application/pdf" })).toBe(false);

    expect(titleFromFilename("stillness_in-motion.docx")).toBe("stillness in motion");
  });

  it("strips h1/h2/h3/p/formatting from Word HTML while preserving line breaks, b/i/u/s, li, table, and safe links", () => {
    const html = `
      <script>alert('xss')</script>
      <style>body { color: red; }</style>
      <h1><span style="font-family:Calibri"><strong>Main\u00A0Title</strong></span></h1>
      <p><strong>Excerpt:</strong> Short overview with <u>underlined</u>, <s>struck</s>, and <a href="#_Toc12345">toc</a> and <a href="javascript:alert(1)">bad link</a> and <a href="https://example.com">safe link</a>.</p>
      <h2>Second Top Heading</h2>
      <h3>Deep Subsection</h3>
      <h4>Level Four Normalizes</h4>
      <p>Line one.<br/>Line two.</p>
      <blockquote><p><em>Silence precedes clarity.</em></p></blockquote>
      <ul><li><strong>First</strong> bullet</li><li>Second bullet</li></ul>
      <ol><li>Step one</li><li>Step two</li></ol>
      <table><tr><th>Aspect</th><th>Detail</th></tr><tr><td>Breath</td><td>Quiet</td></tr></table>
    `;

    const converted = convertWordHtmlToSanitizedText(html, "article");
    expect(converted).not.toContain("alert");
    expect(converted).not.toContain("_Toc");
    expect(converted).not.toContain("javascript:");
    expect(converted).not.toContain("## ");
    expect(converted).not.toContain("### ");
    expect(converted).not.toContain("<p>");
    expect(converted).not.toContain("<h1>");
    expect(converted).toContain("Main Title");
    expect(converted).toContain(
      "**Excerpt:** Short overview with ++underlined++, ~~struck~~, and toc and bad link and [safe link](https://example.com).",
    );
    expect(converted).toContain("Second Top Heading");
    expect(converted).toContain("Deep Subsection");
    expect(converted).toContain("Level Four Normalizes");
    expect(converted).toContain("Line one.\nLine two.");
    expect(converted).toContain("*Silence precedes clarity.*");
    expect(converted).toContain("- **First** bullet\n- Second bullet");
    expect(converted).toContain("1. Step one\n2. Step two");
    expect(converted).toContain("| Aspect | Detail |\n| --- | --- |\n| Breath | Quiet |");
  });

  it("strips Word tags, preserves line breaks, formatting, lists, and tables, then runs autoFormat and renders in BlogBody", async () => {
    const buffer = await buildDocxArrayBuffer(`
      <w:p><w:r><w:rPr><w:b/></w:rPr><w:t>Excerpt:</w:t></w:r><w:r><w:t> Practical reflections on yielding and quiet attention.</w:t></w:r></w:p>
      <w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>Water Finds Its Level</w:t></w:r></w:p>
      <w:p>
        <w:r><w:t>Notice </w:t></w:r>
        <w:r><w:rPr><w:b/></w:rPr><w:t>bold</w:t></w:r>
        <w:r><w:t>, </w:t></w:r>
        <w:r><w:rPr><w:i/></w:rPr><w:t>italic</w:t></w:r>
        <w:r><w:t>, </w:t></w:r>
        <w:r><w:rPr><w:u w:val="single"/></w:rPr><w:t>underline</w:t></w:r>
        <w:r><w:t>, </w:t></w:r>
        <w:r><w:rPr><w:strike/></w:rPr><w:t>strikethrough</w:t></w:r>
        <w:r><w:t>, and </w:t></w:r>
        <w:r><w:rPr><w:b/><w:i/></w:rPr><w:t>both</w:t></w:r>
        <w:r><w:t>.</w:t></w:r>
      </w:p>
      <w:p><w:r><w:t>First line.</w:t><w:br/><w:t>Second line.</w:t></w:r></w:p>
      <w:p><w:r><w:rPr><w:b/></w:rPr><w:t>Short bold sentence.</w:t></w:r></w:p>
      <w:p><w:pPr><w:pStyle w:val="Heading2"/></w:pPr><w:r><w:t>The Practice</w:t></w:r></w:p>
      <w:p><w:r><w:t>Unstyled Short Line</w:t></w:r></w:p>
      <w:p><w:r><w:t>"Clarity arrives when hurry drops away."</w:t></w:r></w:p>
      <w:tbl>
        <w:tr>
          <w:tc><w:p><w:r><w:t>Aspect</w:t></w:r></w:p></w:tc>
          <w:tc><w:p><w:r><w:t>Observation</w:t></w:r></w:p></w:tc>
        </w:tr>
        <w:tr>
          <w:tc><w:p><w:r><w:rPr><w:b/></w:rPr><w:t>Breath</w:t></w:r></w:p></w:tc>
          <w:tc><w:p><w:r><w:t>Steady and quiet</w:t></w:r></w:p></w:tc>
        </w:tr>
      </w:tbl>
      <w:p><w:r><w:t>ॐ शान्तिः शान्तिः शान्तिः</w:t></w:r></w:p>
    `);

    const { inputs } = await parseDocxToBlogInputs("water-finds-its-level.docx", buffer, {
      type: "article",
      usedSlugs: new Set(),
    });

    expect(inputs).toHaveLength(1);
    const article = inputs[0];
    expect(article.title).toBe("water finds its level");
    expect(article.slug).toBe("water-finds-its-level");
    expect(article.excerpt).toBe(
      "Practical reflections on yielding and quiet attention.",
    );
    expect(article.body).not.toContain("Excerpt:");
    expect(article.body).toContain("## Water Finds Its Level");
    expect(article.body).toContain(
      "Notice **bold**, *italic*, ++underline++, ~~strikethrough~~, and ***both***.",
    );
    expect(article.body).toContain("First line.\nSecond line.");
    expect(article.body).toContain("**Short bold sentence.**");
    expect(article.body).toContain("## The Practice");
    expect(article.body).toContain("### Unstyled Short Line");
    expect(article.body).toContain('> "Clarity arrives when hurry drops away."');
    expect(article.body).toContain(
      "| Aspect | Observation |\n| --- | --- |\n| **Breath** | Steady and quiet |",
    );
    expect(article.body).toContain("ॐ शान्तिः शान्तिः शान्तिः");

    const { container } = render(
      React.createElement(BlogBody, { body: article.body, titleCaseHeadings: true }),
    );
    expect(container.querySelector("strong")?.textContent).toBe("bold");
    expect(container.querySelector("em")?.textContent).toBe("italic");
    expect(container.querySelector("u")?.textContent).toBe("underline");
    expect(container.querySelector("s")?.textContent).toBe("strikethrough");
    expect(container.querySelector("br")).toBeInTheDocument();
    expect(container.querySelector("table")).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 2, name: "The Practice" })).toBeInTheDocument();

    const sanitizedHtml = sanitizeHtml(
      "<p><strong>Bold</strong> <em>Italic</em> <u>Underline</u> <s>Strike</s> <del>Deleted</del></p><table><thead><tr><th>A</th></tr></thead><tbody><tr><td>B</td></tr></tbody></table>",
    );
    expect(sanitizedHtml).toContain("<s>Strike</s>");
    expect(sanitizedHtml).toContain("<del>Deleted</del>");
    expect(sanitizedHtml).toContain("<table><thead><tr><th>A</th></tr></thead><tbody><tr><td>B</td></tr></tbody></table>");

    const createSpy = vi.spyOn(blogLib, "createBlog").mockResolvedValue({
      id: "saved-1",
      slug: article.slug,
      title: article.title,
      excerpt: article.excerpt,
      body: article.body,
      type: "article",
      date: "Draft",
      status: "draft",
    });

    await bulkCreateDrafts([
      { id: "1", filename: "water-finds-its-level.docx", input: article, autoFormat: true },
      { id: "2", filename: "plain.txt", input: { ...article, slug: "plain" }, autoFormat: true },
    ]);

    expect(createSpy).toHaveBeenNthCalledWith(1, expect.any(Object), { autoFormat: true });
    expect(createSpy).toHaveBeenNthCalledWith(2, expect.any(Object), { autoFormat: true });
  });

  it("parses .docx insight and series files using filename as title", async () => {
    const buffer = await buildDocxArrayBuffer(`
      <w:p><w:r><w:t>Excerpt: Presence needs no effort.</w:t></w:r></w:p>
      <w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>First Insight</w:t></w:r></w:p>
      <w:p><w:r><w:t>Presence needs no effort.</w:t></w:r></w:p>
      <w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>Silent Listening</w:t></w:r></w:p>
      <w:p><w:r><w:t>Silence listens before thought.</w:t></w:r></w:p>
    `);

    const { inputs } = await parseDocxToBlogInputs("first-insight.docx", buffer, {
      type: "note",
      usedSlugs: new Set(),
    });

    expect(inputs).toHaveLength(1);
    expect(inputs[0]).toMatchObject({
      title: "first insight",
      slug: "first-insight",
      excerpt: "Presence needs no effort.",
      type: "note",
    });
    expect(inputs[0].body).toContain("## First Insight");
    expect(inputs[0].body).toContain("## Silent Listening");
    expect(inputs[0].body).toContain("Silence listens before thought.");

    const { inputs: seriesInputs } = await parseDocxToBlogInputs("part-one.docx", buffer, {
      type: "series",
      seriesTitle: "Mountain Rivers",
      usedSlugs: new Set(),
    });
    expect(seriesInputs[0]).toMatchObject({
      title: "part one",
      slug: "part-one",
      excerpt: "",
      type: "series",
      seriesTitle: "Mountain Rivers",
    });
  });
});
