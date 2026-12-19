"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useT } from "@/i18n/client";
import { api, ApiClientError } from "@/lib/api-client";
import type { ClientUser } from "@/lib/types";
import { Alert, Button, Field, inputClass } from "@/components/ui/primitives";

type Errors = Record<string, string>;

/** Account settings on the profile page: change the username, change the password. */
export function AccountSettings({ user }: { user: ClientUser }) {
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <UsernameForm current={user.username} />
      <PasswordForm />
    </div>
  );
}

function useSubmit() {
  const t = useT();
  const [errors, setErrors] = useState<Errors>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function run(action: () => Promise<void>) {
    setBusy(true);
    setErrors({});
    setError(null);
    try {
      await action();
      return true;
    } catch (err) {
      if (err instanceof ApiClientError) {
        const fields = Object.fromEntries(Object.entries(err.fields ?? {}).map(([k, v]) => [k, t.message(v)]));
        setErrors(fields);
        if (Object.keys(fields).length === 0) setError(t.message(err.message));
      } else setError(t("common.somethingWentWrong"));
      return false;
    } finally {
      setBusy(false);
    }
  }
  const aria = (k: string) => (errors[k] ? { "aria-invalid": true as const, "aria-describedby": `${k}-error` } : {});
  return { errors, error, busy, run, aria };
}

function UsernameForm({ current }: { current: string }) {
  const t = useT();
  const router = useRouter();
  const [username, setUsername] = useState(current);
  const [done, setDone] = useState<string | null>(null);
  const { errors, error, busy, run, aria } = useSubmit();

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setDone(null);
    let saved = "";
    const ok = await run(async () => {
      const res = await api<{ user: ClientUser }>("/api/me", { method: "PATCH", json: { username } });
      saved = res.user.username;
    });
    if (ok) {
      setUsername(saved);
      setDone(t("account.settings.usernameSaved", { username: saved }));
      router.refresh();
    }
  }

  const unchanged = username.trim().toLowerCase() === current;
  return (
    <form onSubmit={submit} noValidate className="space-y-4 rounded-2xl border border-line bg-surface p-5">
      <h2 className="text-base font-semibold text-ink">{t("account.settings.usernameTitle")}</h2>
      <Field label={t("validation.fields.username")} htmlFor="settings-username" error={errors.username} hint={t("account.settings.usernameHint")}>
        <div className="flex items-center gap-2">
          <span aria-hidden className="text-muted">@</span>
          <input
            id="settings-username"
            autoComplete="username"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            maxLength={24}
            className={inputClass}
            {...aria("username")}
          />
        </div>
      </Field>
      {error && <Alert>{error}</Alert>}
      {done && <Alert tone="success">{done}</Alert>}
      <Button type="submit" disabled={busy || unchanged}>
        {busy ? t("common.saving") : t("account.settings.usernameSave")}
      </Button>
    </form>
  );
}

function PasswordForm() {
  const t = useT();
  const empty = { currentPassword: "", newPassword: "", confirmPassword: "" };
  const [values, setValues] = useState(empty);
  const [done, setDone] = useState(false);
  const { errors, error, busy, run, aria } = useSubmit();
  const set = (k: keyof typeof values) => (e: React.ChangeEvent<HTMLInputElement>) => setValues((v) => ({ ...v, [k]: e.target.value }));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setDone(false);
    const ok = await run(async () => {
      await api("/api/me/password", { method: "POST", json: values });
    });
    if (ok) {
      setValues(empty);
      setDone(true);
    }
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-4 rounded-2xl border border-line bg-surface p-5">
      <h2 className="text-base font-semibold text-ink">{t("account.settings.passwordTitle")}</h2>
      {/* Lets password managers know which account this is. */}
      <input type="text" autoComplete="username" className="sr-only" tabIndex={-1} aria-hidden readOnly value="" />
      <Field label={t("validation.fields.currentPassword")} htmlFor="currentPassword" error={errors.currentPassword}>
        <input id="currentPassword" type="password" autoComplete="current-password" value={values.currentPassword} onChange={set("currentPassword")} className={inputClass} required {...aria("currentPassword")} />
      </Field>
      <Field label={t("validation.fields.newPassword")} htmlFor="newPassword" error={errors.newPassword} hint={t("account.settings.passwordHint")}>
        <input id="newPassword" type="password" autoComplete="new-password" value={values.newPassword} onChange={set("newPassword")} className={inputClass} required minLength={8} {...aria("newPassword")} />
      </Field>
      <Field label={t("validation.fields.confirmPassword")} htmlFor="confirmPassword" error={errors.confirmPassword}>
        <input id="confirmPassword" type="password" autoComplete="new-password" value={values.confirmPassword} onChange={set("confirmPassword")} className={inputClass} required minLength={8} {...aria("confirmPassword")} />
      </Field>
      {error && <Alert>{error}</Alert>}
      {done && <Alert tone="success">{t("account.settings.passwordSaved")}</Alert>}
      <Button type="submit" disabled={busy || !values.currentPassword || !values.newPassword || !values.confirmPassword}>
        {busy ? t("common.saving") : t("account.settings.passwordSave")}
      </Button>
    </form>
  );
}
