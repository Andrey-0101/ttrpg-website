"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { unsubscribe } from "@/lib/news/actions";

export default function UnsubscribePage() {
  const t = useTranslations("News");
  const [state, setState] = useState<"saving" | "done" | "error" | null>(null);

  async function confirm() {
    setState("saving");
    // Fragments stay out of HTTP request URLs and access logs.
    const ok = await unsubscribe(window.location.hash.slice(1)).catch(() => false);
    setState(ok ? "done" : "error");
  }

  return (
    <main className="mx-auto min-h-screen max-w-xl p-8">
      <h1 className="text-3xl font-bold">{t("unsubscribeTitle")}</h1>
      {state !== "done" && (
        <button type="button" className="mt-6 rounded bg-black px-5 py-3 text-white"
          disabled={state === "saving"} onClick={confirm}>{t("unsubscribe")}</button>
      )}
      <p className="mt-4" role="status">{state && t(state)}</p>
    </main>
  );
}
