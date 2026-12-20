"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { setNewsPreference } from "@/lib/news/actions";

export default function NewsPreference({ initial }: { initial: boolean | null }) {
  const t = useTranslations("News");
  const [enabled, setEnabled] = useState(initial);
  const [status, setStatus] = useState<"saving" | "saved" | "error" | null>(null);

  async function change(choice: boolean) {
    setStatus("saving");
    if (await setNewsPreference(choice).catch(() => false)) {
      setEnabled(choice);
      setStatus("saved");
    } else {
      setStatus("error");
    }
  }

  if (enabled === null) return <p role="alert">{t("error")}</p>;
  return (
    <div className="mt-5">
      <label className="flex items-center gap-2">
        <input type="checkbox" checked={enabled} disabled={status === "saving"}
          onChange={(event) => void change(event.target.checked)} />
        {t("subscribe")}
      </label>
      <p role="status" className="mt-1 text-sm">{status && t(status)}</p>
    </div>
  );
}
