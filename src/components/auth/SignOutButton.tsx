"use client";

import { useRouter } from "next/navigation";
import { useT } from "@/i18n/client";

export function SignOutButton({ className = "" }: { className?: string }) {
  const t = useT();
  const router = useRouter();
  async function signOut() {
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => {});
    router.push("/");
    router.refresh();
  }
  return (
    <button type="button" onClick={signOut} className={`rounded-full px-3 py-1.5 text-sm text-ink-soft hover:bg-surface-2 hover:text-ink ${className}`}>
      {t("nav.signOut")}
    </button>
  );
}
