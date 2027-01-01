"use client";

import Link from "next/link";
import { ArrowLeft, Layers } from "lucide-react";
import { AdminShell } from "@/components/layout/AdminShell";

interface PlannedPhaseViewProps {
  phase: string;
  title: string;
  summary: string;
  endpoints: string[];
}

export function PlannedPhaseView({
  phase,
  title,
  summary,
  endpoints,
}: PlannedPhaseViewProps) {
  return (
    <AdminShell>
      {() => (
        <div
          className="rounded-2xl border p-6 space-y-4"
          style={{
            backgroundColor: "var(--ti-bg-surface)",
            borderColor: "var(--ti-border-subtle)",
            boxShadow: "var(--ti-shadow-card)",
          }}
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#FF5416]/14 text-[#FF5416]">
                <Layers className="h-5 w-5" />
              </span>
              <div>
                <span className="rounded-full bg-[#FF5416]/15 px-2.5 py-0.5 font-mono-num text-[10px] font-bold uppercase text-[#FF5416]">
                  {phase}
                </span>
                <h1 className="mt-1 text-xl font-extrabold tracking-tight">{title}</h1>
              </div>
            </div>

            <Link
              href="/"
              className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold transition hover:border-[var(--ti-border-strong)]"
              style={{
                borderColor: "var(--ti-border-subtle)",
                backgroundColor: "var(--ti-bg-elevated)",
              }}
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Command Center</span>
            </Link>
          </div>

          <p className="max-w-2xl text-xs leading-relaxed text-[var(--ti-text-secondary)]">
            {summary}
          </p>

          <div
            className="rounded-xl border p-4 space-y-2"
            style={{
              borderColor: "var(--ti-border-subtle)",
              backgroundColor: "var(--ti-bg-elevated)",
            }}
          >
            <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--ti-text-muted)]">
              Target Backend / Adapter Contracts
            </p>
            <ul className="space-y-1 font-mono-num text-xs text-[var(--ti-text-secondary)]">
              {endpoints.map((ep) => (
                <li key={ep}>&bull; {ep}</li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </AdminShell>
  );
}
