import Link from "next/link";

export function BrandLogo({
  inverted = false,
  compact = false,
}: {
  inverted?: boolean;
  compact?: boolean;
}) {
  return (
    <Link
      href="/"
      className="group inline-flex items-center gap-2.5 focus-visible:outline-2 focus-visible:outline-offset-2"
      aria-label="SASA Ayurveda — Home"
    >
      {/* Development-only botanical emblem placeholder awaiting final client corporate vector logo */}
      <svg
        width={compact ? 30 : 34}
        height={compact ? 30 : 34}
        viewBox="0 0 40 40"
        fill="none"
        aria-hidden="true"
        className="shrink-0 sm:h-[38px] sm:w-[38px]"
      >
        <rect
          x="1"
          y="1"
          width="38"
          height="38"
          rx="6"
          fill={inverted ? "#204A35" : "#F4EFDF"}
          stroke="#C4A05D"
          strokeWidth="1.25"
        />
        <path
          d="M20 30C20 22 25 15 31 12C29.5 19 26 25.5 20 30Z"
          fill={inverted ? "#83965F" : "#204A35"}
        />
        <path
          d="M20 30C20 22 15 15 9 12C10.5 19 14 25.5 20 30Z"
          fill={inverted ? "#C4A05D" : "#5F7441"}
        />
        <circle cx="20" cy="11.5" r="2.25" fill="#C4A05D" />
      </svg>

      <span className="flex flex-col leading-none">
        <span
          className={`font-serif text-base sm:text-xl font-semibold tracking-[-0.015em] whitespace-nowrap ${
            inverted ? "text-[#FBF9F4]" : "text-[#204A35]"
          }`}
        >
          SASA Ayurveda
        </span>
        {!compact && (
          <span
            className={`mt-1 hidden min-[400px]:block text-[0.625rem] font-medium uppercase tracking-[0.16em] whitespace-nowrap ${
              inverted ? "text-[#D2DCD6]" : "text-[#73571E]"
            }`}
          >
            Ayurvedic Wellness
          </span>
        )}
      </span>
    </Link>
  );
}
