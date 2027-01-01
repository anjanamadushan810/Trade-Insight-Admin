"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, X } from "lucide-react";

interface ConfirmDangerModalProps {
  open: boolean;
  title: string;
  description: string;
  confirmPhrase?: string;
  confirmButtonLabel?: string;
  requireReason?: boolean;
  reasonPlaceholder?: string;
  tone?: "danger" | "warning";
  onCancel: () => void;
  onConfirm: (reason: string) => void;
}

export function ConfirmDangerModal({
  open,
  title,
  description,
  confirmPhrase,
  confirmButtonLabel = "Confirm Action",
  requireReason = false,
  reasonPlaceholder = "Reason recorded for audit trail...",
  tone = "danger",
  onCancel,
  onConfirm,
}: ConfirmDangerModalProps) {
  const [typed, setTyped] = useState("");
  const [reason, setReason] = useState("");

  useEffect(() => {
    if (!open) {
      setTyped("");
      setReason("");
      return;
    }
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onCancel();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, onCancel]);

  if (!open) return null;

  const phraseMatched =
    !confirmPhrase || typed.trim().toUpperCase() === confirmPhrase.toUpperCase();
  const reasonValid = !requireReason || reason.trim().length >= 4;
  const canConfirm = phraseMatched && reasonValid;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-danger-title"
    >
      <div
        className="w-full max-w-md rounded-2xl border p-5 space-y-4 shadow-2xl"
        style={{
          backgroundColor: "var(--ti-bg-surface)",
          borderColor:
            tone === "danger" ? "rgba(220, 38, 38, 0.4)" : "rgba(245, 158, 11, 0.4)",
        }}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                tone === "danger"
                  ? "bg-[#DC2626]/15 text-[var(--ti-danger)]"
                  : "bg-[#F59E0B]/15 text-[var(--ti-warning)]"
              }`}
            >
              <AlertTriangle className="h-5 w-5" />
            </span>
            <div>
              <h3 id="confirm-danger-title" className="text-sm font-extrabold tracking-tight">
                {title}
              </h3>
              <p className="text-[11px] text-[var(--ti-text-muted)]">
                High-impact administrative action
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onCancel}
            className="rounded-lg p-1 text-[var(--ti-text-muted)] hover:bg-[var(--ti-bg-elevated)] hover:text-[var(--ti-text-primary)]"
            aria-label="Close confirmation dialog"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="text-xs leading-relaxed text-[var(--ti-text-secondary)]">
          {description}
        </p>

        {requireReason && (
          <div className="space-y-1">
            <label
              htmlFor="confirm-danger-reason"
              className="block text-[11px] font-bold text-[var(--ti-text-secondary)]"
            >
              Audit Reason (min 4 characters)
            </label>
            <input
              id="confirm-danger-reason"
              type="text"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={reasonPlaceholder}
              className="w-full rounded-xl border px-3 py-2 text-xs outline-none focus:border-[#FF5416]"
              style={{
                borderColor: "var(--ti-border-subtle)",
                backgroundColor: "var(--ti-bg-elevated)",
              }}
            />
          </div>
        )}

        {confirmPhrase && (
          <div className="space-y-1">
            <label
              htmlFor="confirm-danger-phrase"
              className="block text-[11px] font-bold text-[var(--ti-text-secondary)]"
            >
              Type <code className="text-[#FF5416]">{confirmPhrase}</code> to confirm
            </label>
            <input
              id="confirm-danger-phrase"
              type="text"
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              placeholder={confirmPhrase}
              className="w-full rounded-xl border px-3 py-2 font-mono-num text-xs outline-none focus:border-[#FF5416]"
              style={{
                borderColor: "var(--ti-border-subtle)",
                backgroundColor: "var(--ti-bg-elevated)",
              }}
            />
          </div>
        )}

        <div className="flex items-center justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-xl border px-3.5 py-2 text-xs font-bold text-[var(--ti-text-secondary)] hover:text-[var(--ti-text-primary)]"
            style={{
              borderColor: "var(--ti-border-subtle)",
              backgroundColor: "var(--ti-bg-elevated)",
            }}
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={!canConfirm}
            onClick={() => onConfirm(reason.trim())}
            className={`rounded-xl px-4 py-2 text-xs font-extrabold text-white transition disabled:opacity-45 ${
              tone === "danger"
                ? "bg-[#DC2626] hover:bg-[#B91C1C]"
                : "bg-[#D97706] hover:bg-[#B45309]"
            }`}
          >
            {confirmButtonLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
