import type { ReactNode } from "react";
import { AlertCircle, AlertTriangle, CheckCircle2, Info } from "lucide-react";

export type AlertVariant = "info" | "success" | "warning" | "error";

const STYLES: Record<
  AlertVariant,
  { container: string; title: string; icon: typeof Info; role: "status" | "alert" }
> = {
  info: {
    container: "bg-[#EEF6F9] border-[#A9CAD6] text-[#1F4E5F]",
    title: "text-[#163B48]",
    icon: Info,
    role: "status",
  },
  success: {
    container: "bg-[#EDF7F1] border-[#9EC9AF] text-[#1D643D]",
    title: "text-[#144A2C]",
    icon: CheckCircle2,
    role: "status",
  },
  warning: {
    container: "bg-[#FDF5E7] border-[#DEC18E] text-[#7A4107]",
    title: "text-[#633405]",
    icon: AlertTriangle,
    role: "status",
  },
  error: {
    container: "bg-[#FDF0F0] border-[#E4AAAA] text-[#8F1919]",
    title: "text-[#751313]",
    icon: AlertCircle,
    role: "alert",
  },
};

export function Alert({
  variant = "info",
  title,
  children,
  className = "",
}: {
  variant?: AlertVariant;
  title?: string;
  children: ReactNode;
  className?: string;
}) {
  const cfg = STYLES[variant];
  const Icon = cfg.icon;

  return (
    <div
      role={cfg.role}
      className={`flex items-start gap-3 rounded-[6px] border px-4 py-3 text-sm ${cfg.container} ${className}`.trim()}
    >
      <Icon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
      <div className="min-w-0 flex-1">
        {title && <p className={`font-semibold mb-0.5 ${cfg.title}`}>{title}</p>}
        <div>{children}</div>
      </div>
    </div>
  );
}
