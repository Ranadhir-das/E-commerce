import type { ReactNode } from "react";

export function PageContainer({
  size = "default",
  className = "",
  children,
}: {
  size?: "default" | "narrow" | "wide";
  className?: string;
  children: ReactNode;
}) {
  const maxWidth =
    size === "narrow"
      ? "max-w-[920px]"
      : size === "wide"
        ? "max-w-[1400px]"
        : "max-w-[1280px]";

  return (
    <div className={`mx-auto w-full px-4 sm:px-6 lg:px-8 ${maxWidth} ${className}`.trim()}>
      {children}
    </div>
  );
}

export type BandTone = "ivory" | "cream" | "white" | "forest";

const BAND_CLASSES: Record<BandTone, string> = {
  ivory: "bg-[#FBF9F4] text-[#292D28]",
  cream: "bg-[#F4EFDF] text-[#292D28] border-y border-[#E4DCC8]",
  white: "bg-white text-[#292D28] border-y border-[#E4DCC8]",
  forest: "bg-[#204A35] text-[#FBF9F4]",
};

export function SectionBand({
  id,
  tone = "ivory",
  className = "",
  children,
}: {
  id?: string;
  tone?: BandTone;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section
      id={id}
      className={`py-14 sm:py-18 lg:py-22 ${BAND_CLASSES[tone]} ${className}`.trim()}
    >
      {children}
    </section>
  );
}

export function SectionHeading({
  eyebrow,
  title,
  titleHi,
  description,
  align = "left",
  inverted = false,
  as = "h2",
}: {
  eyebrow?: string;
  title: string;
  titleHi?: string;
  description?: string;
  align?: "left" | "center";
  inverted?: boolean;
  as?: "h1" | "h2";
}) {
  const alignment = align === "center" ? "text-center mx-auto max-w-2xl" : "max-w-2xl";
  const HeadingTag = as;
  return (
    <div className={alignment}>
      {eyebrow && (
        <p
          className={`text-xs font-semibold uppercase tracking-[0.16em] mb-2.5 ${
            inverted ? "text-[#E6CB8E]" : "text-[#73571E]"
          }`}
        >
          {eyebrow}
        </p>
      )}
      <HeadingTag
        className={`text-2xl sm:text-3xl lg:text-[2.125rem] font-semibold leading-tight ${
          inverted ? "text-[#FBF9F4]" : "text-[#292D28]"
        }`}
      >
        {title}
      </HeadingTag>
      {titleHi && (
        <p
          lang="hi"
          className={`mt-1.5 text-sm sm:text-base font-medium ${
            inverted ? "text-[#D2DCD6]" : "text-[#485A30]"
          }`}
        >
          {titleHi}
        </p>
      )}
      {description && (
        <p
          className={`mt-3 text-sm sm:text-base leading-relaxed ${
            inverted ? "text-[#D2DCD6]" : "text-[#525951]"
          }`}
        >
          {description}
        </p>
      )}
    </div>
  );
}
