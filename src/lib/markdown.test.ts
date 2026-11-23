import { describe, expect, it } from "vitest";

import { renderMarkdown, sanitizePageHtml } from "./markdown";

describe("renderMarkdown", () => {
  it("renders basic markdown constructs", () => {
    expect(renderMarkdown("**bold**")).toContain("<strong>bold</strong>");
    expect(renderMarkdown("- satu\n- dua")).toContain("<li>satu</li>");
  });

  it("demotes h1 to h2 so the page keeps a single top-level heading", () => {
    expect(renderMarkdown("# Judul")).toContain("<h2>Judul</h2>");
    expect(renderMarkdown("### Sub")).toContain("<h3>Sub</h3>");
    expect(renderMarkdown("##### Dalam")).toContain("<h4>Dalam</h4>");
  });

  it("strips a script tag", () => {
    const html = renderMarkdown("<script>alert(1)</script>");

    expect(html).not.toContain("<script");
    expect(html).toContain("&lt;script&gt;");
  });

  it("strips an img onerror payload", () => {
    const html = renderMarkdown('<img src=x onerror="alert(1)">');

    expect(html).not.toContain("<img");
    expect(html).toContain("&lt;img");
  });

  it("drops a javascript: link but keeps its text", () => {
    const html = renderMarkdown("[x](javascript:alert(1))");

    expect(html).not.toContain("javascript:");
    expect(html).not.toContain("<a ");
    expect(html).toContain("x");
  });

  it("drops a data: link", () => {
    const html = renderMarkdown("[x](data:text/html;base64,PHNjcmlwdD4=)");

    expect(html).not.toContain("data:");
    expect(html).not.toContain("<a ");
  });

  it("drops an iframe and a form", () => {
    const html = renderMarkdown('<iframe src="https://evil.example"></iframe><form action="/x"><input name="a"></form>');

    expect(html).not.toContain("<iframe");
    expect(html).not.toContain("<form");
    expect(html).not.toContain("<input");
  });

  it("keeps an external link with a hardened rel and target", () => {
    const html = renderMarkdown("[klik](https://example.com)");

    expect(html).toContain('href="https://example.com"');
    expect(html).toContain('target="_blank"');
    expect(html).toContain('rel="noopener noreferrer nofollow"');
  });

  it("keeps a relative link without target or rel", () => {
    const html = renderMarkdown("[halo](/produk)");

    expect(html).toContain('href="/produk"');
    expect(html).not.toContain("target=");
    expect(html).not.toContain("rel=");
  });

  it("keeps a mailto link", () => {
    const html = renderMarkdown("[mail](mailto:a@b.c)");

    expect(html).toContain('href="mailto:a@b.c"');
    expect(html).not.toContain("target=");
  });

  it("escapes raw html so it renders as text", () => {
    const html = renderMarkdown("<div onclick='x()'>halo</div>");

    expect(html).not.toContain("<div");
    expect(html).toContain("&lt;div");
  });

  it("returns an empty string for blank input", () => {
    expect(renderMarkdown("")).toBe("");
    expect(renderMarkdown("   \n  ")).toBe("");
  });

  it("keeps a gfm table", () => {
    const html = renderMarkdown("| a | b |\n| - | - |\n| 1 | 2 |");

    expect(html).toContain("<table>");
    expect(html).toContain("<th>a</th>");
    expect(html).toContain("<td>1</td>");
  });
});

describe("sanitizePageHtml", () => {
  it("keeps the constructs a rich text editor produces", () => {
    const html = sanitizePageHtml(
      "<h2>Judul</h2><p>Halo <strong>dunia</strong> dan <em>kawan</em>.</p><ul><li>satu</li></ul>",
    );

    expect(html).toContain("<h2>Judul</h2>");
    expect(html).toContain("<strong>dunia</strong>");
    expect(html).toContain("<em>kawan</em>");
    expect(html).toContain("<li>satu</li>");
  });

  it("strips a script tag", () => {
    expect(sanitizePageHtml("<p>aman</p><script>alert(1)</script>")).not.toContain("<script");
  });

  it("strips an event handler attribute", () => {
    const html = sanitizePageHtml('<p><img src="x" onerror="alert(1)">teks</p>');

    expect(html).not.toContain("onerror");
  });

  it("drops a javascript: link but keeps its text", () => {
    const html = sanitizePageHtml('<p><a href="javascript:alert(1)">klik</a></p>');

    expect(html).not.toContain("javascript:");
    expect(html).toContain("klik");
  });

  it("strips an iframe and a form", () => {
    const html = sanitizePageHtml('<iframe src="https://evil.test"></iframe><form action="/x"><input></form>');

    expect(html).not.toContain("<iframe");
    expect(html).not.toContain("<form");
    expect(html).not.toContain("<input");
  });

  it("strips an inline style attribute so the page keeps one visual language", () => {
    const html = sanitizePageHtml('<p style="color:red">teks</p>');

    expect(html).not.toContain("style=");
    expect(html).toContain("teks");
  });

  it("drops the editor's internal data attributes", () => {
    const html = sanitizePageHtml('<ul><li data-list-item-id="abc123">satu</li></ul>');

    expect(html).not.toContain("data-list-item-id");
    expect(html).toContain("satu");
  });

  it("strips an h1 because the page template already renders one", () => {
    const html = sanitizePageHtml("<h1>Judul ganda</h1><p>isi</p>");

    expect(html).not.toContain("<h1");
    expect(html).toContain("Judul ganda");
  });

  it("returns an empty string for blank input", () => {
    expect(sanitizePageHtml("")).toBe("");
    expect(sanitizePageHtml("   \n  ")).toBe("");
  });
});
