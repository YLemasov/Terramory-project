"use client";

import Link from "next/link";
import { useState } from "react";
import { useT } from "@/i18n/client";
import { api, ApiClientError } from "@/lib/api-client";
import { Alert, Button, Field, inputClass } from "@/components/ui/primitives";

/** Only allow same-site relative redirects after login (prevents open redirects). */
function safeNext(next: string | undefined) {
  return next && next.startsWith("/") && !next.startsWith("//") ? next : "/";
}

export function AuthForm({ mode, next }: { mode: "login" | "register"; next?: string }) {
  const t = useT();
  const [values, setValues] = useState({ email: "", password: "", username: "", displayName: "" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof values) => (e: React.ChangeEvent<HTMLInputElement>) => setValues((v) => ({ ...v, [k]: e.target.value }));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setErrors({});
    try {
      await api(mode === "login" ? "/api/auth/login" : "/api/auth/register", {
        method: "POST",
        json: mode === "login" ? { email: values.email, password: values.password } : values,
      });
      window.location.href = safeNext(next);
    } catch (err) {
      setBusy(false);
      if (err instanceof ApiClientError) {
        setErrors(Object.fromEntries(Object.entries(err.fields ?? {}).map(([k, v]) => [k, t.message(v)])));
        setError(t.message(err.message));
      } else setError(t("common.somethingWentWrong"));
    }
  }

  const aria = (k: string) => (errors[k] ? { "aria-invalid": true as const, "aria-describedby": `${k}-error` } : {});

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      {mode === "register" && (
        <>
          <Field label={t("auth.form.yourName")} htmlFor="displayName" error={errors.displayName} hint={t("auth.form.yourNameHint")}>
            <input id="displayName" autoComplete="name" value={values.displayName} onChange={set("displayName")} className={inputClass} required maxLength={50} {...aria("displayName")} />
          </Field>
          <Field label={t("validation.fields.username")} htmlFor="username" error={errors.username} hint={t("auth.form.usernameHint")}>
            <input id="username" autoComplete="username" value={values.username} onChange={set("username")} className={inputClass} required maxLength={24} pattern="[a-zA-Z0-9_]{3,24}" {...aria("username")} />
          </Field>
        </>
      )}
      <Field label={t("validation.fields.email")} htmlFor="email" error={errors.email}>
        <input id="email" type="email" autoComplete="email" value={values.email} onChange={set("email")} className={inputClass} required {...aria("email")} />
      </Field>
      <Field label={t("validation.fields.password")} htmlFor="password" error={errors.password} hint={mode === "register" ? t("auth.form.passwordHint") : undefined}>
        <input id="password" type="password" autoComplete={mode === "login" ? "current-password" : "new-password"} value={values.password} onChange={set("password")} className={inputClass} required minLength={mode === "register" ? 8 : 1} {...aria("password")} />
      </Field>
      {error && Object.keys(errors).length === 0 && <Alert>{error}</Alert>}
      <Button type="submit" size="lg" className="w-full" disabled={busy}>
        {busy ? t("common.pleaseWait") : mode === "login" ? t("nav.signIn") : t("auth.form.createAccount")}
      </Button>
      <p className="text-center text-sm text-muted">
        {mode === "login" ? (
          <>{t("auth.form.newHere")} <Link href={`/register${next ? `?next=${encodeURIComponent(next)}` : ""}`} className="font-medium text-accent hover:underline">{t("auth.form.createAnAccount")}</Link></>
        ) : (
          <>{t("auth.form.haveAccount")} <Link href={`/login${next ? `?next=${encodeURIComponent(next)}` : ""}`} className="font-medium text-accent hover:underline">{t("nav.signIn")}</Link></>
        )}
      </p>
    </form>
  );
}
