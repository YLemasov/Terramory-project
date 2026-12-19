"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useT } from "@/i18n/client";
import { api, ApiClientError } from "@/lib/api-client";
import { Button } from "@/components/ui/primitives";

export function ReportActions({ reportId, memoryStatus }: { reportId: string; memoryStatus: string }) {
  const t = useT();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function act(action: "dismiss" | "hide" | "restore") {
    setBusy(true);
    setError(null);
    try {
      await api(`/api/admin/reports/${reportId}`, { method: "PATCH", json: { action } });
      router.refresh();
    } catch (err) {
      setError(err instanceof ApiClientError ? t.message(err.message) : t("admin.actions.failed"));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="flex flex-wrap items-center gap-2">
      {memoryStatus === "HIDDEN" ? (
        <Button size="sm" variant="secondary" disabled={busy} onClick={() => act("restore")}>{t("admin.actions.restore")}</Button>
      ) : (
        <Button size="sm" variant="danger" disabled={busy} onClick={() => act("hide")}>{t("admin.actions.hide")}</Button>
      )}
      <Button size="sm" variant="ghost" disabled={busy} onClick={() => act("dismiss")}>{t("admin.actions.dismiss")}</Button>
      {error && <span role="alert" className="text-sm text-danger">{error}</span>}
    </div>
  );
}
