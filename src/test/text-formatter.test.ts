import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  autoFormat,
  formatH2,
  formatH3,
  formatParagraph,
  formatQuote,
  formatText,
  formatTitleCase,
} from "@/lib/text-formatter";
import * as supabaseLib from "@/lib/supabase";
import { createBlog, updateBlog } from "@/lib/blog";

describe("text-formatter", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("validates text and style inputs", () => {
    expect(() => formatText(123 as unknown as string)).toThrow(TypeError);
    expect(() => formatText("   \n\t  ")).toThrow(
      "Text cannot be empty or contain only spaces.",
    );
    expect(() => formatText("Hello", 42 as unknown as string)).toThrow(TypeError);
    expect(() => formatText("Hello", "unknown")).toThrow(/Invalid style/);
  });

  it("formats individual styles cleanly", () => {
    expect(formatH2("  First\n  Heading  ")).toBe("## First Heading");
    expect(formatH3("  Sub\n  Heading  ")).toBe("### Sub Heading");
    expect(formatParagraph("  Line one  \n  Line two  ")).toBe(
      "Line one\nLine two",
    );
    expect(formatQuote("Line one\n\nLine two")).toBe("> Line one\n>\n> Line two");
    expect(formatText("  Quoted line  ", "QUOTE")).toBe("> Quoted line");
  });

  it("auto-formats headings, quotes, and paragraphs", () => {
    const input = [
      "Opening Title",
      "",
      "",
      "This is an introductory paragraph.",
      "",
      "1.1 Deeper Inquiry",
      "Another paragraph follows here,",
      "continuing onto a second line.",
      "",
      '"Stillness is clarity." — Sage',
      "\u201cLook within.\u201d",
      "> Already quoted",
      ">",
      "### Existing Subheading",
    ].join("\n");

    const expected = [
      "## Opening Title",
      "",
      "This is an introductory paragraph.",
      "",
      "### 1.1 Deeper Inquiry",
      "Another paragraph follows here,",
      "continuing onto a second line.",
      "",
      '> "Stillness is clarity." — Sage',
      "> \u201cLook within.\u201d",
      "> Already quoted",
      ">",
      "### Existing Subheading",
    ].join("\n");

    expect(autoFormat(input)).toBe(expected);
  });

  it("formats multi-line quotes and does not misclassify wrapped lines or checklists", () => {
    const input = [
      "Closing thought",
      "A Practical Introduction to Renewable Energy is best approached with",
      "curiosity, care, and a willingness to learn.",
      "",
      "A short checklist",
      "☐ Define the goal",
      "☑ Verify the result",
      "",
      "“Clarity comes from paying attention to what matters, then making the",
      "next step understandable.”",
      "",
      '"First line of quote',
      'final line." — Author',
      "",
      "------------------------------------------------------------------------",
      "",
      "End of sample 05.",
    ].join("\n");

    const expected = [
      "## Closing thought",
      "A Practical Introduction to Renewable Energy is best approached with",
      "curiosity, care, and a willingness to learn.",
      "",
      "## A short checklist",
      "☐ Define the goal",
      "☑ Verify the result",
      "",
      "> “Clarity comes from paying attention to what matters, then making the",
      "> next step understandable.”",
      "",
      '> "First line of quote',
      '> final line." — Author',
      "",
      "------------------------------------------------------------------------",
      "",
      "End of sample 05.",
    ].join("\n");

    expect(autoFormat(input)).toBe(expected);
  });

  it("preserves all non-heading/quote/paragraph content verbatim", () => {
    const input = [
      "---",
      "title: Sanctuary Essay",
      "date: 2026-12-07",
      "---",
      "",
      "# Document H1 Title",
      "",
      "Section One",
      "",
      "Prose before preserved blocks.",
      "",
      "- Bullet one",
      "  - Nested bullet",
      "    continuation line",
      "1. Ordered item",
      "2) Paren ordered item",
      "- [x] Completed task",
      "",
      "```ts",
      "const x = 1",
      "",
      "function greet() {",
      '  return "hi"',
      "}",
      "```",
      "",
      "~~~",
      "tilde code",
      "~~~",
      "",
      "    indented code",
      "\ttab indented code",
      "",
      "![Kailash](/images/kailash.jpg)",
      "[Internal Link](/read/test)",
      "https://example.com/article",
      "[ref]: https://example.com",
      "[^1]: Footnote explanation",
      "",
      "| Name | Role |",
      "| --- | --- |",
      "| Advaita | Inquiry |",
      "",
      "$$",
      "a + b = c",
      "$$",
      "",
      "---",
      "",
      "#### Level Four Heading",
      "",
      "Setext Heading",
      "===",
      "",
      "<div>",
      "  <span>Raw HTML block</span>",
      "</div>",
      "",
      "<!-- HTML comment -->",
      "",
      "नताशुभाशु नाशकं",
      "नमामि तं विनायकम्",
      "",
      "ॐ गं गणपतये नमः ।।",
      "",
      "## संस्कृतम्",
      "",
      "> ॐ शान्तिः",
    ].join("\n");

    const expected = [
      "---",
      "title: Sanctuary Essay",
      "date: 2026-12-07",
      "---",
      "",
      "# Document H1 Title",
      "",
      "## Section One",
      "",
      "Prose before preserved blocks.",
      "",
      "- Bullet one",
      "  - Nested bullet",
      "    continuation line",
      "1. Ordered item",
      "2) Paren ordered item",
      "- [x] Completed task",
      "",
      "```ts",
      "const x = 1",
      "",
      "function greet() {",
      '  return "hi"',
      "}",
      "```",
      "",
      "~~~",
      "tilde code",
      "~~~",
      "",
      "    indented code",
      "\ttab indented code",
      "",
      "![Kailash](/images/kailash.jpg)",
      "[Internal Link](/read/test)",
      "https://example.com/article",
      "[ref]: https://example.com",
      "[^1]: Footnote explanation",
      "",
      "| Name | Role |",
      "| --- | --- |",
      "| Advaita | Inquiry |",
      "",
      "$$",
      "a + b = c",
      "$$",
      "",
      "---",
      "",
      "#### Level Four Heading",
      "",
      "Setext Heading",
      "===",
      "",
      "<div>",
      "  <span>Raw HTML block</span>",
      "</div>",
      "",
      "<!-- HTML comment -->",
      "",
      "नताशुभाशु नाशकं",
      "नमामि तं विनायकम्",
      "",
      "ॐ गं गणपतये नमः ।।",
      "",
      "## संस्कृतम्",
      "",
      "> ॐ शान्तिः",
    ].join("\n");

    expect(autoFormat(input)).toBe(expected);
  });

  it("only auto-formats in createBlog when autoFormat option is enabled and never in updateBlog", async () => {
    const fetchSpy = vi
      .spyOn(supabaseLib, "supabaseFetch")
      .mockImplementation(async (_path, init) => {
        const parsed = JSON.parse(String(init?.body ?? "{}"));
        return [{ id: "blog-1", status: parsed.status, ...parsed }];
      });

    await createBlog(
      {
        slug: "bulk-post",
        title: "Bulk Post",
        excerpt: "Excerpt",
        body: "Section Title\n\nBody paragraph.\n\n- Keep list",
        type: "article",
        status: "draft",
      },
      { autoFormat: true },
    );

    const bulkPayload = JSON.parse(String(fetchSpy.mock.calls[0][1]?.body));
    expect(bulkPayload.body).toBe(
      "## Section Title\n\nBody paragraph.\n\n- Keep list",
    );

    await createBlog({
      slug: "manual-post",
      title: "Manual Post",
      excerpt: "Excerpt",
      body: "Unchanged Title\n\nManual body.",
      type: "article",
      status: "draft",
    });

    const manualPayload = JSON.parse(String(fetchSpy.mock.calls[1][1]?.body));
    expect(manualPayload.body).toBe("Unchanged Title\n\nManual body.");

    await updateBlog("blog-1", {
      slug: "updated-post",
      title: "Updated Post",
      excerpt: "Excerpt",
      body: "Still Unchanged\n\nUpdated body.",
      type: "article",
      status: "draft",
    });

    const updatePayload = JSON.parse(String(fetchSpy.mock.calls[2][1]?.body));
    expect(updatePayload.body).toBe("Still Unchanged\n\nUpdated body.");
  });

  it("formats headings into Title Case with minor words, Roman numerals, hyphens, and Devanagari preserved", () => {
    expect(formatTitleCase("the misunderstanding of surrender")).toBe(
      "The Misunderstanding of Surrender",
    );
    expect(formatTitleCase("saving water at home and in the community")).toBe(
      "Saving Water at Home and in the Community",
    );
    expect(formatTitleCase("the nature of awareness — part ii: the mirror")).toBe(
      "The Nature of Awareness — Part II: The Mirror",
    );
    expect(formatTitleCase("WATER FINDS ITS LEVEL")).toBe("Water Finds Its Level");
    expect(formatTitleCase("self-preservation and non-resistance")).toBe(
      "Self-Preservation and Non-Resistance",
    );
    expect(formatTitleCase("1.1 the deeper inquiry")).toBe("1.1 The Deeper Inquiry");
    expect(formatTitleCase("नमामि तं विनायकम्")).toBe("नमामि तं विनायकम्");
  });
});
