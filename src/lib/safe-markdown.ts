/**
 * Pure, XSS-safe Markdown AST parser for CMS pages and wellness blog articles.
 *
 * Security model:
 * - Treats all CMS content as untrusted input.
 * - Produces structured AST nodes rendered exclusively as React elements
 *   (ZERO dangerouslySetInnerHTML, ZERO raw HTML passthrough, ZERO iframe/script/svg execution).
 * - Link URLs are validated strictly against a restrictive allowlist:
 *   root-relative paths ("/..."), https://, mailto:, and tel:.
 *   All javascript:, data:, vbscript:, file:, and protocol-relative ("//...") links are neutralized.
 */

export type InlineToken =
  | { type: "text"; text: string }
  | { type: "strong"; text: string }
  | { type: "em"; text: string }
  | { type: "code"; text: string }
  | { type: "link"; label: string; href: string; isExternal: boolean };

export type MarkdownBlock =
  | { type: "heading"; level: 2 | 3 | 4; tokens: InlineToken[] }
  | { type: "paragraph"; tokens: InlineToken[] }
  | { type: "unordered_list"; items: InlineToken[][] }
  | { type: "ordered_list"; items: InlineToken[][] }
  | { type: "blockquote"; tokens: InlineToken[] }
  | { type: "divider" };

export function isSafeLinkHref(rawHref: string): boolean {
  const trimmed = rawHref.trim();
  if (!trimmed || trimmed.length > 1024) {
    return false;
  }

  // Strip ASCII control characters & whitespace obfuscation checks
  if (/[\u0000-\u001F\u007F]/.test(trimmed)) {
    return false;
  }

  // Root-relative internal links only (never protocol-relative // or backslashes)
  if (trimmed.startsWith("/")) {
    return !trimmed.startsWith("//") && !trimmed.includes("\\");
  }

  try {
    const parsed = new URL(trimmed);
    return (
      parsed.protocol === "https:" ||
      parsed.protocol === "mailto:" ||
      parsed.protocol === "tel:"
    );
  } catch {
    return false;
  }
}

/**
 * Strips raw HTML tags/angle-bracket script payloads into harmless plain text
 * (React text nodes auto-escape `<` and `>` as well, and stripping dangerous
 * HTML comments/script blocks prevents noisy markup leaks).
 */
function stripDangerousRawBlocks(source: string): string {
  return source
    .replaceAll("\r\n", "\n")
    .replaceAll("\r", "\n")
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<(script|style|iframe|object|embed|svg)[^>]*>[\s\S]*?<\/\1>/gi, "")
    .replace(/<(script|style|iframe|object|embed|svg)[^>]*\/?>/gi, "");
}

const INLINE_PATTERN =
  /(\[([^\]]{1,200})\]\(([^)\s]{1,1024})\)|\*\*([^*\n]{1,300})\*\*|\*([^*\n]{1,300})\*|`([^`\n]{1,200})`)/g;

export function parseInlineTokens(line: string): InlineToken[] {
  const tokens: InlineToken[] = [];
  let cursor = 0;

  INLINE_PATTERN.lastIndex = 0;
  let match: RegExpExecArray | null = INLINE_PATTERN.exec(line);

  while (match !== null) {
    if (match.index > cursor) {
      tokens.push({ type: "text", text: line.slice(cursor, match.index) });
    }

    if (match[2] !== undefined && match[3] !== undefined) {
      const label = match[2];
      const href = match[3].trim();
      if (isSafeLinkHref(href)) {
        tokens.push({
          type: "link",
          label,
          href,
          isExternal: href.startsWith("https://"),
        });
      } else {
        // Neutralize unsafe link protocols (javascript:, data:, vbscript:, //) to plain text
        tokens.push({ type: "text", text: label });
      }
    } else if (match[4] !== undefined) {
      tokens.push({ type: "strong", text: match[4] });
    } else if (match[5] !== undefined) {
      tokens.push({ type: "em", text: match[5] });
    } else if (match[6] !== undefined) {
      tokens.push({ type: "code", text: match[6] });
    }

    cursor = match.index + match[0].length;
    match = INLINE_PATTERN.exec(line);
  }

  if (cursor < line.length) {
    tokens.push({ type: "text", text: line.slice(cursor) });
  }

  return tokens.length > 0 ? tokens : [{ type: "text", text: line }];
}

export function parseSafeMarkdown(markdown: string): MarkdownBlock[] {
  if (!markdown || typeof markdown !== "string") {
    return [];
  }

  const cleaned = stripDangerousRawBlocks(markdown);
  const lines = cleaned.split("\n");
  const blocks: MarkdownBlock[] = [];
  let i = 0;

  while (i < lines.length) {
    const rawLine = lines[i] ?? "";
    const trimmed = rawLine.trim();

    if (!trimmed) {
      i += 1;
      continue;
    }

    // Horizontal divider
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      blocks.push({ type: "divider" });
      i += 1;
      continue;
    }

    // Headings (# .. #### normalized to h2..h4 so page h1 stays unique)
    const headingMatch = /^(#{1,4})\s+(.+)$/.exec(trimmed);
    if (headingMatch) {
      const rawHashes = headingMatch[1]?.length ?? 2;
      const level: 2 | 3 | 4 = rawHashes <= 2 ? 2 : rawHashes === 3 ? 3 : 4;
      blocks.push({
        type: "heading",
        level,
        tokens: parseInlineTokens(headingMatch[2]?.trim() ?? ""),
      });
      i += 1;
      continue;
    }

    // Blockquote
    if (trimmed.startsWith(">")) {
      const quoteLines: string[] = [];
      while (i < lines.length && (lines[i] ?? "").trim().startsWith(">")) {
        quoteLines.push((lines[i] ?? "").trim().replace(/^>\s?/, ""));
        i += 1;
      }
      blocks.push({
        type: "blockquote",
        tokens: parseInlineTokens(quoteLines.join(" ")),
      });
      continue;
    }

    // Unordered list
    if (/^[-*+]\s+/.test(trimmed)) {
      const items: InlineToken[][] = [];
      while (i < lines.length && /^[-*+]\s+/.test((lines[i] ?? "").trim())) {
        const text = (lines[i] ?? "").trim().replace(/^[-*+]\s+/, "");
        items.push(parseInlineTokens(text));
        i += 1;
      }
      blocks.push({ type: "unordered_list", items });
      continue;
    }

    // Ordered list
    if (/^\d+\.\s+/.test(trimmed)) {
      const items: InlineToken[][] = [];
      while (i < lines.length && /^\d+\.\s+/.test((lines[i] ?? "").trim())) {
        const text = (lines[i] ?? "").trim().replace(/^\d+\.\s+/, "");
        items.push(parseInlineTokens(text));
        i += 1;
      }
      blocks.push({ type: "ordered_list", items });
      continue;
    }

    // Paragraph (gather contiguous text lines)
    const paraLines: string[] = [];
    while (i < lines.length) {
      const candidate = (lines[i] ?? "").trim();
      if (
        !candidate ||
        /^(#{1,4})\s+/.test(candidate) ||
        /^[-*+]\s+/.test(candidate) ||
        /^\d+\.\s+/.test(candidate) ||
        candidate.startsWith(">") ||
        /^(-{3,}|\*{3,}|_{3,})$/.test(candidate)
      ) {
        break;
      }
      paraLines.push(candidate);
      i += 1;
    }

    if (paraLines.length > 0) {
      blocks.push({
        type: "paragraph",
        tokens: parseInlineTokens(paraLines.join(" ")),
      });
    }
  }

  return blocks;
}
