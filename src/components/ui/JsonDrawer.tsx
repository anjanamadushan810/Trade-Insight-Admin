"use client";

import { useEffect, useState } from "react";
import { Check, Copy, X } from "lucide-react";

interface JsonDrawerProps {
  open: boolean;
  title: string;
  subtitle?: string;
  jsonString: string;
  onClose: () => void;
}

export function JsonDrawer({
  open,
  title,
  subtitle,
  jsonString,
  onClose,
}: JsonDrawerProps) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  let formatted = jsonString;
  try {
    formatted = JSON.stringify(JSON.parse(jsonString), null, 2);
  } catch {
    // keep raw string
  }

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(formatted);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/70 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="json-drawer-title"
    >
      <div className="flex-1" onClick={onClose} />
      <div
        className="flex h-full w-full max-w-lg flex-col border-l shadow-2xl"
        style={{
          backgroundColor: "var(--ti-bg-surface)",
          borderColor: "var(--ti-border-subtle)",
        }}
      >
        <div
          className="flex items-start justify-between gap-3 border-b p-5"
          style={{ borderColor: "var(--ti-border-subtle)" }}
        >
          <div>
            <h3 id="json-drawer-title" className="text-sm font-extrabold">
              {title}
            </h3>
            {subtitle && (
              <p className="mt-0.5 font-mono-num text-[11px] text-[var(--ti-text-muted)]">
                {subtitle}
              </p>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-[var(--ti-text-muted)] hover:bg-[var(--ti-bg-elevated)] hover:text-[var(--ti-text-primary)]"
            aria-label="Close payload drawer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5">
          <pre
            className="overflow-x-auto rounded-xl border p-4 font-mono-num text-xs leading-relaxed"
            style={{
              borderColor: "var(--ti-border-subtle)",
              backgroundColor: "var(--ti-bg-elevated)",
            }}
          >
            {formatted}
          </pre>
        </div>

        <div
          className="flex items-center justify-end gap-2 border-t p-4"
          style={{ borderColor: "var(--ti-border-subtle)" }}
        >
          <button
            type="button"
            onClick={() => void handleCopy()}
            className="inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-bold"
            style={{
              borderColor: "var(--ti-border-subtle)",
              backgroundColor: "var(--ti-bg-elevated)",
            }}
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 text-[var(--ti-profit)]" />
                <span>Copied</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                <span>Copy JSON</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onClose}
            className="rounded-xl bg-[#FF5416] px-4 py-2 text-xs font-extrabold text-white"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
