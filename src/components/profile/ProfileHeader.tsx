"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { useT } from "@/i18n/client";
import { api, ApiClientError } from "@/lib/api-client";
import { ACCEPTED_IMAGE_TYPES } from "@/lib/constants";
import type { ClientUser } from "@/lib/types";
import { Avatar, Button, inputClass } from "@/components/ui/primitives";
import { IconCamera } from "@/components/ui/icons";

export function ProfileHeader({ user, joined }: { user: ClientUser; joined: string }) {
  const t = useT();
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(user.displayName);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  async function saveName(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api("/api/me", { method: "PATCH", json: { displayName: name } });
      setEditing(false);
      router.refresh();
    } catch (err) {
      setError(err instanceof ApiClientError ? t.message(err.message) : t("account.couldNotSave"));
    } finally {
      setBusy(false);
    }
  }

  async function uploadAvatar(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    setError(null);
    const fd = new FormData();
    fd.append("avatar", file);
    try {
      await api("/api/me/avatar", { method: "POST", body: fd });
      router.refresh();
    } catch (err) {
      setError(err instanceof ApiClientError ? t.message(err.message) : t("account.uploadFailed"));
    } finally {
      setBusy(false);
    }
  }

  async function removeAvatar() {
    setBusy(true);
    await api("/api/me/avatar", { method: "DELETE" }).catch(() => {});
    setBusy(false);
    router.refresh();
  }

  return (
    <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
      <div className="relative w-fit">
        <Avatar name={user.displayName} url={user.avatarUrl} size={88} />
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          disabled={busy}
          aria-label={t("account.changePhoto")}
          className="absolute -bottom-1 -right-1 grid size-9 place-items-center rounded-full border-2 border-bg bg-accent text-accent-ink"
        >
          <IconCamera className="size-4" />
        </button>
        <input ref={fileRef} type="file" accept={ACCEPTED_IMAGE_TYPES.join(",")} className="sr-only" tabIndex={-1} aria-hidden onChange={(e) => uploadAvatar(e.target.files?.[0])} />
      </div>
      <div className="min-w-0 flex-1">
        {editing ? (
          <form onSubmit={saveName} className="flex max-w-md gap-2">
            <label htmlFor="displayName" className="sr-only">{t("account.displayName")}</label>
            <input id="displayName" value={name} onChange={(e) => setName(e.target.value)} maxLength={50} className={inputClass} autoFocus />
            <Button type="submit" disabled={busy}>{t("common.save")}</Button>
            <Button variant="ghost" onClick={() => { setEditing(false); setName(user.displayName); }}>{t("common.cancel")}</Button>
          </form>
        ) : (
          <h1 className="font-display text-3xl font-semibold text-ink sm:text-4xl">{user.displayName}</h1>
        )}
        <p className="mt-1 text-sm text-muted">@{user.username} · {t("account.joined", { date: t.shortDate(joined) })} · {user.email}</p>
        {error && <p role="alert" className="mt-2 text-sm text-danger">{error}</p>}
      </div>
      <div className="flex flex-wrap gap-1">
        {!editing && <Button variant="secondary" size="sm" onClick={() => setEditing(true)}>{t("account.editName")}</Button>}
        {user.avatarUrl && <Button variant="ghost" size="sm" onClick={removeAvatar} disabled={busy}>{t("account.removePhoto")}</Button>}
      </div>
    </div>
  );
}
