import Link from "next/link";
import {
  parseSafeMarkdown,
  type InlineToken,
  type MarkdownBlock,
} from "@/lib/safe-markdown";

interface SafeMarkdownRendererProps {
  markdown: string;
  lang?: "en" | "hi";
  className?: string;
}

function renderInlineTokens(tokens: InlineToken[], keyPrefix: string) {
  return tokens.map((token, idx) => {
    const key = `${keyPrefix}-${idx}`;
    switch (token.type) {
      case "strong":
        return (
          <strong key={key} className="font-semibold text-[#202820]">
            {token.text}
          </strong>
        );
      case "em":
        return (
          <em key={key} className="italic">
            {token.text}
          </em>
        );
      case "code":
        return (
          <code
            key={key}
            className="rounded bg-[#F4EFDF] px-1.5 py-0.5 font-mono text-[0.9em] text-[#12372A]"
          >
            {token.text}
          </code>
        );
      case "link":
        if (token.href.startsWith("/")) {
          return (
            <Link
              key={key}
              href={token.href}
              className="font-medium text-[#12372A] underline decoration-[#C6A15B] underline-offset-4 transition-colors hover:text-[#426B45]"
            >
              {token.label}
            </Link>
          );
        }
        return (
          <a
            key={key}
            href={token.href}
            target={token.isExternal ? "_blank" : undefined}
            rel={token.isExternal ? "noopener noreferrer nofollow" : undefined}
            className="font-medium text-[#12372A] underline decoration-[#C6A15B] underline-offset-4 transition-colors hover:text-[#426B45]"
          >
            {token.label}
          </a>
        );
      case "text":
      default:
        return <span key={key}>{token.text}</span>;
    }
  });
}

function renderBlock(block: MarkdownBlock, index: number) {
  const key = `block-${index}`;
  switch (block.type) {
    case "heading":
      if (block.level === 2) {
        return (
          <h2
            key={key}
            className="mt-8 font-serif text-2xl font-semibold tracking-tight text-[#12372A] first:mt-0 sm:text-[1.75rem]"
          >
            {renderInlineTokens(block.tokens, key)}
          </h2>
        );
      }
      if (block.level === 3) {
        return (
          <h3
            key={key}
            className="mt-6 font-serif text-xl font-semibold text-[#12372A] first:mt-0"
          >
            {renderInlineTokens(block.tokens, key)}
          </h3>
        );
      }
      return (
        <h4
          key={key}
          className="mt-5 font-sans text-base font-semibold text-[#202820] first:mt-0"
        >
          {renderInlineTokens(block.tokens, key)}
        </h4>
      );

    case "paragraph":
      return (
        <p key={key} className="leading-relaxed text-[#2F372F]">
          {renderInlineTokens(block.tokens, key)}
        </p>
      );

    case "unordered_list":
      return (
        <ul
          key={key}
          className="list-disc space-y-2 pl-6 text-[#2F372F] marker:text-[#8A6A28]"
        >
          {block.items.map((itemTokens, itemIdx) => (
            <li key={`${key}-li-${itemIdx}`} className="leading-relaxed">
              {renderInlineTokens(itemTokens, `${key}-li-${itemIdx}`)}
            </li>
          ))}
        </ul>
      );

    case "ordered_list":
      return (
        <ol
          key={key}
          className="list-decimal space-y-2 pl-6 text-[#2F372F] marker:font-semibold marker:text-[#12372A]"
        >
          {block.items.map((itemTokens, itemIdx) => (
            <li key={`${key}-ol-${itemIdx}`} className="leading-relaxed">
              {renderInlineTokens(itemTokens, `${key}-ol-${itemIdx}`)}
            </li>
          ))}
        </ol>
      );

    case "blockquote":
      return (
        <blockquote
          key={key}
          className="rounded-r-[6px] border-l-3 border-[#C6A15B] bg-[#F4EFDF]/75 px-5 py-3.5 text-[#12372A] italic"
        >
          {renderInlineTokens(block.tokens, key)}
        </blockquote>
      );

    case "divider":
      return (
        <hr
          key={key}
          className="my-6 border-0 border-t border-[#E4DCC8]"
        />
      );
  }
}

export function SafeMarkdownRenderer({
  markdown,
  lang = "en",
  className = "",
}: SafeMarkdownRendererProps) {
  const blocks = parseSafeMarkdown(markdown);
  if (blocks.length === 0) {
    return null;
  }

  return (
    <div
      lang={lang === "hi" ? "hi" : undefined}
      className={`space-y-4 text-[15px] sm:text-base ${className}`.trim()}
    >
      {blocks.map((block, index) => renderBlock(block, index))}
    </div>
  );
}
