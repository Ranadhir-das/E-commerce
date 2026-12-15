import type { ReactNode } from "react";

export type BadgeTone =
  | "forest"
  | "herbal"
  | "gold"
  | "cream"
  | "neutral"
  | "warning"
  | "danger";

const TONE_CLASSES: Record<BadgeTone, string> = {
  forest: "bg-[#204A35] text-[#FBF9F4] border-[#204A35]",
  herbal: "bg-[#EDF2E5] text-[#3F4F28] border-[#C5D1B2]",
  gold: "bg-[#FBF4E4] text-[#6D511A] border-[#DFC793]",
  cream: "bg-[#F4EFDF] text-[#292D28] border-[#DFD5BC]",
  neutral: "bg-[#F2F3F1] text-[#3B403A] border-[#D7DBD6]",
  warning: "bg-[#FDF5E7] text-[#7A4107] border-[#DEC18E]",
  danger: "bg-[#FDF0F0] text-[#8F1919] border-[#E4AAAA]",
};

export function Badge({
  tone = "cream",
  children,
  className = "",
}: {
  tone?: BadgeTone;
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-[4px] border px-2.5 py-0.5 text-xs font-medium tracking-[0.02em] ${TONE_CLASSES[tone]} ${className}`.trim()}
    >
      {children}
    </span>
  );
}
