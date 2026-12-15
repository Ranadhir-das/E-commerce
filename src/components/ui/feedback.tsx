import type { ReactNode } from "react";
import { Loader2, PackageOpen } from "lucide-react";

export function LoadingIndicator({
  label = "Loading content",
  compact = false,
}: {
  label?: string;
  compact?: boolean;
}) {
  if (compact) {
    return (
      <span className="inline-flex items-center gap-2 text-sm text-[#525951]" role="status">
        <Loader2 className="h-4 w-4 animate-spin text-[#204A35]" aria-hidden="true" />
        <span>{label}</span>
      </span>
    );
  }

  return (
    <div
      className="flex flex-col items-center justify-center gap-3 rounded-[6px] border border-[#E4DCC8] bg-white px-6 py-10 text-center"
      role="status"
    >
      <Loader2 className="h-6 w-6 animate-spin text-[#204A35]" aria-hidden="true" />
      <p className="text-sm font-medium text-[#292D28]">{label}</p>
      <progress className="sr-only" aria-label={label} />
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
  icon,
}: {
  title: string;
  description: string;
  action?: ReactNode;
  icon?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-[6px] border border-[#E4DCC8] bg-[#FBF9F4] px-6 py-12 text-center">
      <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full border border-[#DFD5BC] bg-[#F4EFDF] text-[#204A35]">
        {icon ?? <PackageOpen className="h-5 w-5" aria-hidden="true" />}
      </div>
      <h3 className="text-lg font-semibold text-[#292D28]">{title}</h3>
      <p className="mt-1.5 max-w-md text-sm text-[#525951]">{description}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
