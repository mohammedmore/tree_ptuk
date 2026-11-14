import React, { useEffect, useId, useRef } from "react";
import { X } from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { cn } from "../../utils";

interface BaseModalProps {
  isOpen: boolean;
  onClose: () => void;
  title?: React.ReactNode;
  children: React.ReactNode;
  maxWidth?: string;
  className?: string;
  bodyClassName?: string;
  overlayClassName?: string;
  ariaLabel?: string;
  ariaLabelledBy?: string;
  variant?: "center" | "top" | "drawer";
  hideCloseButton?: boolean;
  initialFocusRef?: React.RefObject<HTMLElement | null>;
  dir?: "rtl" | "ltr";
}

let openModalCount = 0;
let bodyOverflowBeforeModal = "";

const ModalContent: React.FC<Omit<BaseModalProps, "isOpen">> = ({
  onClose,
  title,
  children,
  maxWidth = "max-w-2xl",
  className,
  bodyClassName,
  overlayClassName,
  ariaLabel,
  ariaLabelledBy,
  variant = "center",
  hideCloseButton = false,
  initialFocusRef,
  dir,
}) => {
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();

  useEffect(() => {
    const previouslyFocused = document.activeElement;
    if (openModalCount === 0)
      bodyOverflowBeforeModal = document.body.style.overflow;
    openModalCount += 1;
    document.body.style.overflow = "hidden";
    (
      initialFocusRef?.current ??
      closeButtonRef.current ??
      dialogRef.current
    )?.focus();

    return () => {
      openModalCount -= 1;
      if (openModalCount === 0)
        document.body.style.overflow = bodyOverflowBeforeModal;
      if (
        previouslyFocused instanceof HTMLElement &&
        previouslyFocused.isConnected
      ) {
        previouslyFocused.focus();
      }
    };
  }, [initialFocusRef]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const dialog = dialogRef.current;
      const dialogs =
        document.querySelectorAll<HTMLElement>("[data-base-modal]");
      if (!dialog || dialogs[dialogs.length - 1] !== dialog) return;

      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
        return;
      }

      if (event.key !== "Tab") return;
      const focusableElements = Array.from(
        dialog.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ),
      ).filter((element) => element.getClientRects().length > 0);

      if (focusableElements.length === 0) {
        event.preventDefault();
        dialog.focus();
        return;
      }

      const firstElement = focusableElements[0];
      const lastElement = focusableElements[focusableElements.length - 1];
      if (!firstElement || !lastElement) {
        event.preventDefault();
        dialog.focus();
        return;
      }
      if (
        event.shiftKey &&
        (document.activeElement === firstElement ||
          !dialog.contains(document.activeElement))
      ) {
        event.preventDefault();
        lastElement.focus();
      } else if (
        !event.shiftKey &&
        (document.activeElement === lastElement ||
          !dialog.contains(document.activeElement))
      ) {
        event.preventDefault();
        firstElement.focus();
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  const isDrawer = variant === "drawer";
  const isTop = variant === "top";
  const resolvedLabelledBy = ariaLabelledBy ?? (title ? titleId : undefined);

  return (
    <div
      role="presentation"
      className={cn(
        "fixed inset-0 bg-[var(--scrim)] backdrop-blur-xs z-[110] flex no-print",
        isDrawer
          ? "justify-end p-0"
          : isTop
            ? "items-start justify-center pt-14 sm:pt-20 px-3 sm:px-4"
            : "items-center justify-center p-2 sm:p-4",
        overlayClassName,
      )}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <motion.div
        ref={dialogRef}
        data-base-modal
        role="dialog"
        aria-modal="true"
        aria-labelledby={resolvedLabelledBy}
        aria-label={
          resolvedLabelledBy ? undefined : (ariaLabel ?? "نافذة حوارية")
        }
        dir={dir}
        tabIndex={-1}
        initial={
          isDrawer ? { opacity: 0, x: 40 } : { opacity: 0, scale: 0.95, y: 20 }
        }
        animate={
          isDrawer ? { opacity: 1, x: 0 } : { opacity: 1, scale: 1, y: 0 }
        }
        exit={
          isDrawer ? { opacity: 0, x: 40 } : { opacity: 0, scale: 0.95, y: 20 }
        }
        transition={{ duration: 0.25, ease: "easeOut" }}
        onClick={(event) => event.stopPropagation()}
        className={cn(
          "bg-[var(--surface)] text-[var(--text)] shadow-2xl relative overflow-hidden border border-[var(--line)] flex flex-col w-full",
          isDrawer
            ? "h-full max-h-full rounded-none border-r"
            : "rounded-xl sm:rounded-2xl max-h-[calc(100dvh-1rem)] sm:max-h-[90vh]",
          maxWidth,
          className,
        )}
      >
        {title ? (
          <div className="p-3 sm:p-5 border-b border-[var(--line)] flex justify-between items-center bg-[var(--sunken)] shrink-0">
            <h2
              id={titleId}
              className="text-base sm:text-xl font-bold text-[var(--text)] font-['Noto_Naskh_Arabic',serif]"
            >
              {title}
            </h2>
            <button
              ref={closeButtonRef}
              type="button"
              onClick={onClose}
              aria-label="إغلاق النافذة"
              className="min-h-11 min-w-11 flex items-center justify-center p-2 text-[var(--text-2)] hover:text-[var(--text)] hover:bg-[var(--line-control)]/20 rounded-xl transition-colors cursor-pointer"
            >
              <X size={20} aria-hidden="true" />
            </button>
          </div>
        ) : !hideCloseButton ? (
          <button
            ref={closeButtonRef}
            type="button"
            onClick={onClose}
            aria-label="إغلاق النافذة"
            className="absolute top-3 left-3 z-20 min-h-11 min-w-11 flex items-center justify-center p-2 text-[var(--text-2)] hover:text-[var(--text)] bg-[var(--surface)] rounded-xl border border-[var(--line)] shadow-sm transition-colors cursor-pointer"
          >
            <X size={20} aria-hidden="true" />
          </button>
        ) : null}
        <div
          className={bodyClassName ?? "overflow-y-auto flex-1 custom-scrollbar"}
        >
          {children}
        </div>
      </motion.div>
    </div>
  );
};

export const BaseModal: React.FC<BaseModalProps> = ({ isOpen, ...props }) => (
  <AnimatePresence>{isOpen && <ModalContent {...props} />}</AnimatePresence>
);
