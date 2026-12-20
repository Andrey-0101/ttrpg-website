"use server";

import { getLocale } from "next-intl/server";
import { createAdminClient } from "@/utils/supabase/admin";
import { createClient } from "@/utils/supabase/server";

export async function setNewsPreference(choice: boolean) {
  if (typeof choice !== "boolean") return false;
  const client = await createClient();
  const { data, error } = await client.auth.getUser();
  if (error || !data.user) return false;
  const result = await createAdminClient().rpc("news_preference", {
    account: data.user.id, choice, lang: await getLocale(),
  });
  return !result.error && result.data === choice;
}

export async function unsubscribe(secret: string) {
  if (typeof secret !== "string" ||
      !/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(secret)) return false;
  const { error } = await createAdminClient().rpc("news_unsubscribe", { secret });
  return !error;
}
