"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { createClient } from "@/utils/supabase/client";
import { isCampaignGalleryCategory, type CampaignGalleryCategory } from "@/lib/campaign-handouts/contracts";
import CampaignHandoutGallery, { type CampaignHandoutGalleryItem } from "./campaign-handout-gallery";

export default function GameRoomPlayerGallery({
  campaignId, category, suspended,
}: {
  campaignId: string;
  category: CampaignGalleryCategory;
  suspended: boolean;
}) {
  const gallery = useTranslations("CampaignHandouts");
  const room = useTranslations("CampaignGameRoom");
  const actions = useTranslations("CampaignGalleryOrganization");
  const [items, setItems] = useState<CampaignHandoutGalleryItem[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const client = createClient();
    let disposed = false;
    let loading = false;

    async function refresh() {
      if (loading || document.hidden) return;
      loading = true;
      try {
        // The viewer's session and campaign_images RLS determine the entire list.
        // A received presentation never becomes a gallery entry.
        const { data, error } = await client.from("campaign_images")
          .select("id, display_name, category")
          .eq("campaign_id", campaignId)
          .order("created_at", { ascending: false });
        if (disposed) return;
        if (error) throw error;
        setItems((data ?? []).flatMap((row) => isCampaignGalleryCategory(row.category)
          ? [{ key: row.id, displayName: row.display_name, category: row.category }]
          : []));
        setFailed(false);
      } catch {
        if (!disposed) setFailed(true);
      } finally {
        loading = false;
      }
    }

    void refresh();
    window.addEventListener("focus", refresh);
    const timer = window.setInterval(refresh, 30000);
    return () => {
      disposed = true;
      window.clearInterval(timer);
      window.removeEventListener("focus", refresh);
    };
  }, [campaignId, attempt]);

  const visible = items?.filter((item) => item.category === category);
  return (
    <div className="min-h-0 w-full overflow-y-auto p-3 text-white" data-player-gallery>
      {failed ? (
        <div role="alert">
          {gallery("loadError")}
          <button type="button" className="m-2 rounded border px-3 py-2"
            onClick={() => { setFailed(false); setItems(null); setAttempt((n) => n + 1); }}>
            {actions("retry")}
          </button>
        </div>
      ) : !visible ? (
        <p role="status">{gallery("loading")}</p>
      ) : visible.length ? (
        <CampaignHandoutGallery key={category} campaignId={campaignId} items={visible} suspended={suspended} />
      ) : (
        <p>{room("gallery.emptyCategory")}</p>
      )}
    </div>
  );
}
