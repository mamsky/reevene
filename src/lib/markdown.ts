import "server-only";

import DOMPurify from "isomorphic-dompurify";
import { Marked, type Tokens } from "marked";

/**
 * Layered sanitiser: marked is configured to escape raw HTML at the parser
 * layer, then DOMPurify strips anything that survives. Both layers are
 * required — marked alone would pass unknown constructs through, DOMPurify
 * alone would still let `target`/`rel` be lost when a custom URI regexp is set.
 */
const SAFE_HREF = /^(?:https?:\/\/|mailto:|\/)/i;
const EXTERNAL_HREF = /^https?:\/\//i;

const ALLOWED_TAGS = [
  "p",
  "br",
  "strong",
  "em",
  "del",
  "ul",
  "ol",
  "li",
  "h2",
  "h3",
  "h4",
  "blockquote",
  "a",
  "code",
  "pre",
  "hr",
  "table",
  "thead",
  "tbody",
  "tr",
  "th",
  "td",
];

const ALLOWED_ATTR = ["href", "title", "rel", "target"];

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

type InlineParser = { parseInline: (tokens: Tokens.Generic[]) => string };

const renderer = {
  html(token: Tokens.HTML | Tokens.Tag): string {
    return escapeHtml(token.text);
  },
  heading(this: { parser: InlineParser }, token: Tokens.Heading): string {
    const depth = Math.min(Math.max(token.depth, 2), 4);
    return `<h${depth}>${this.parser.parseInline(token.tokens)}</h${depth}>`;
  },
  link(this: { parser: InlineParser }, token: Tokens.Link): string {
    const label = this.parser.parseInline(token.tokens);
    const href = token.href ?? "";

    if (!SAFE_HREF.test(href)) {
      return label;
    }

    const title = token.title ? ` title="${escapeHtml(token.title)}"` : "";
    const external = EXTERNAL_HREF.test(href);

    if (external) {
      return `<a href="${escapeHtml(href)}"${title} target="_blank" rel="noopener noreferrer nofollow">${label}</a>`;
    }

    return `<a href="${escapeHtml(href)}"${title}>${label}</a>`;
  },
};

const parser = new Marked({ gfm: true, breaks: true });
parser.use({ renderer });

/**
 * Renders untrusted Markdown to HTML that is safe to inject with
 * `dangerouslySetInnerHTML`. Never call this on the client: it is marked
 * `server-only` so the sanitiser cannot be tree-shaken out of a bundle.
 */
export function renderMarkdown(markdown: string): string {
  if (!markdown.trim()) {
    return "";
  }

  const raw = parser.parse(markdown, { async: false });

  return DOMPurify.sanitize(raw, {
    ALLOWED_TAGS,
    ALLOWED_ATTR,
    FORBID_TAGS: ["script", "style", "iframe", "object", "embed", "form", "input"],
    FORBID_ATTR: ["style"],
  });
}
