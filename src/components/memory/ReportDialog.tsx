"use client";

import { useEffect, useRef, useState } from "react";
import { useT } from "@/i18n/client";
import { api, ApiClientError } from "@/lib/api-client";
import { REPORT_REASONS, type ReportReason } from "@/lib/constants";
import { Alert, Button, inputClass } from "@/components/ui/primitives";

export function ReportDialog({ memoryId, open, onClose }: { memoryId: string; open: boolean; onClose: () => void }) {
  const t = useT();
  const ref = useRef<HTMLDialogElement>(null);
  const [reason, setReason] = useState<ReportReason>("SPAM");
  const [details, setDetails] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "done">("idle");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setState("sending");
    setError(null);
    try {
      await api(`/api/memories/${memoryId}/report`, { method: "POST", json: { reason, details } });
      setState("done");
    } catch (err) {
      setError(err instanceof ApiClientError ? t.message(err.message) : t("memory.report.failed"));
      setState("idle");
    }
  }

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      aria-labelledby={`report-title-${memoryId}`}
      className="m-auto w-[min(92vw,440px)] rounded-2xl border border-line bg-surface p-0 text-ink shadow-float backdrop:bg-black/40"
    >
      <form onSubmit={submit} className="space-y-4 p-5">
        <h2 id={`report-title-${memoryId}`} className="font-display text-xl font-semibold">{t("memory.report.title")}</h2>
        {state === "done" ? (
          <>
            <Alert tone="success">{t("memory.report.thanks")}</Alert>
            <div className="flex justify-end"><Button onClick={onClose}>{t("common.close")}</Button></div>
          </>
        ) : (
          <>
            <fieldset className="space-y-2">
              <legend className="mb-1 text-sm text-ink-soft">{t("memory.report.question")}</legend>
              {REPORT_REASONS.map((r) => (
                <label key={r.id} className="flex cursor-pointer items-center gap-2.5 rounded-lg px-2 py-1.5 hover:bg-surface-2">
                  <input type="radio" name="reason" value={r.id} checked={reason === r.id} onChange={() => setReason(r.id)} className="accent-[var(--accent)]" />
                  <span className="text-sm">{t(`catalog.reportReasons.${r.id}`)}</span>
                </label>
              ))}
            </fieldset>
            <div className="space-y-1.5">
              <label htmlFor={`report-details-${memoryId}`} className="text-sm text-ink-soft">{t("memory.report.details")}</label>
              <textarea id={`report-details-${memoryId}`} value={details} onChange={(e) => setDetails(e.target.value)} maxLength={1000} rows={3} className={inputClass} />
            </div>
            {error && <Alert>{error}</Alert>}
            <div className="flex justify-end gap-2">
              <Button variant="ghost" onClick={onClose}>{t("common.cancel")}</Button>
              <Button type="submit" disabled={state === "sending"}>{state === "sending" ? t("memory.report.sending") : t("memory.report.send")}</Button>
            </div>
          </>
        )}
      </form>
    </dialog>
  );
}
