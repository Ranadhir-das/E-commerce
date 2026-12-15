"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";
import { X } from "lucide-react";

export interface AccessibleDialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: ReactNode;
}

/**
 * Native <dialog> modal implementation following Modern Web Guidance:
 * - Uses showModal() for native top-layer, inert background, Esc handling, and focus restoration.
 * - Omits redundant role="dialog" / aria-modal.
 * - Handles outside-click light dismiss via bounding rect pointer check for full Safari compatibility.
 */
export function AccessibleDialog({
  open,
  onClose,
  title,
  description,
  children,
}: AccessibleDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const handleClose = () => {
      dialog.returnValue = "";
      onClose();
    };

    let pressedOutside = false;
    const isOutside = (e: PointerEvent) => {
      const rect = dialog.getBoundingClientRect();
      return (
        e.clientX < rect.left ||
        e.clientX > rect.right ||
        e.clientY < rect.top ||
        e.clientY > rect.bottom
      );
    };

    const handlePointerDown = (e: PointerEvent) => {
      pressedOutside = isOutside(e);
    };

    const handlePointerUp = (e: PointerEvent) => {
      if (pressedOutside && isOutside(e)) {
        dialog.close();
      }
      pressedOutside = false;
    };

    dialog.addEventListener("close", handleClose);
    dialog.addEventListener("pointerdown", handlePointerDown);
    dialog.addEventListener("pointerup", handlePointerUp);

    return () => {
      dialog.removeEventListener("close", handleClose);
      dialog.removeEventListener("pointerdown", handlePointerDown);
      dialog.removeEventListener("pointerup", handlePointerUp);
    };
  }, [onClose]);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      aria-describedby={description ? descId : undefined}
      className="m-auto w-[min(92vw,34rem)] max-h-[85dvh] rounded-[8px] border border-[#C8BEA4] bg-[#FBF9F4] p-0 text-[#292D28] shadow-[0_16px_36px_-14px_rgba(23,56,39,0.28)]"
    >
      <div className="flex items-start justify-between gap-4 border-b border-[#E4DCC8] bg-white px-5 py-4">
        <div>
          <h2 id={titleId} className="text-lg font-semibold text-[#292D28]">
            {title}
          </h2>
          {description && (
            <p id={descId} className="mt-1 text-sm text-[#525951]">
              {description}
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={() => dialogRef.current?.close()}
          aria-label="Close dialog"
          className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[6px] text-[#292D28] hover:bg-[#F4EFDF] cursor-pointer"
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>
      <div className="overflow-y-auto px-5 py-5">{children}</div>
    </dialog>
  );
}
