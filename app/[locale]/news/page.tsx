import { getLocale, getTranslations } from "next-intl/server";
import { connection } from "next/server";
import { createAdminClient } from "@/utils/supabase/admin";

export async function generateMetadata() {
  return { title: (await getTranslations("Navigation"))("news") };
}

export default async function NewsPage() {
  await connection();
  const locale = await getLocale();
  const t = await getTranslations("News");
  const navigation = await getTranslations("Navigation");
  const { data, error } = await createAdminClient().rpc("news_feed");
  return (
    <main className="mx-auto min-h-screen max-w-3xl p-8">
      <h1 className="text-4xl font-bold">{navigation("news")}</h1>
      {error ? <p role="alert" className="mt-8">{t("error")}</p> :
        data.length === 0 ? <p className="mt-8">{t("empty")}</p> :
        data.map((post) => (
          <article key={post.published_at} className="mt-8 border-t pt-6 [overflow-wrap:anywhere]">
            <time dateTime={post.published_at} className="text-sm text-gray-600">
              {new Date(post.published_at).toLocaleDateString(locale, { dateStyle: "long", timeZone: "UTC" })}
            </time>
            <h2 className="mt-2 text-2xl font-bold">{locale === "ru" ? post.title_ru : post.title_en}</h2>
            <p className="mt-4 whitespace-pre-wrap leading-7">{locale === "ru" ? post.body_ru : post.body_en}</p>
          </article>
        ))}
    </main>
  );
}
