"use client";

import {
  useEffect,
  useState,
  type FormEvent,
} from "react";
import {
  useLocale,
  useTranslations,
} from "next-intl";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { getAuthErrorKey } from "@/lib/auth/get-auth-error-key";
import { createRegistrationCallbackUrl } from "@/lib/site-url";
import { createClient } from "@/utils/supabase/client";

export default function RegisterPage() {
  const translations = useTranslations("Register");
  const authErrors = useTranslations("AuthErrors");
  const locale = useLocale() as Locale;

  const news = useTranslations("News");
  const [subscribe, setSubscribe] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const [checkingSession, setCheckingSession] =
    useState(true);
  const [isSignedIn, setIsSignedIn] =
    useState(false);
  const [signedInEmail, setSignedInEmail] =
    useState("");

  useEffect(() => {
    let isMounted = true;

    async function checkSession() {
      try {
        const supabase = createClient();

        const { data, error } =
          await supabase.auth.getUser();

        if (!isMounted) {
          return;
        }

        if (!error && data.user) {
          setIsSignedIn(true);
          setSignedInEmail(
            data.user.email ?? ""
          );
        }
      } catch (error) {
        console.error(
          "Failed to check the user session:",
          error
        );
      } finally {
        if (isMounted) {
          setCheckingSession(false);
        }
      }
    }

    checkSession();

    return () => {
      isMounted = false;
    };
  }, []);

  async function handleSubmit(
    event: FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    setLoading(true);
    setMessage("");

    try {
      const supabase = createClient();
      const emailRedirectUrl = createRegistrationCallbackUrl(
        locale,
        window.location.origin,
      );

      if (!emailRedirectUrl) {
        throw new Error("Unable to resolve the registration callback URL.");
      }

      const { error } =
        await supabase.auth.signUp({
          email,
          password,
          options: {
            data: { project_news: subscribe, news_locale: locale },
            emailRedirectTo: emailRedirectUrl.toString(),
          },
        });

      if (!error) {
        setMessage(translations("success"));
        return;
      }

      const errorKey = getAuthErrorKey(error);

      if (
        errorKey === "userAlreadyRegistered"
      ) {
        setMessage(translations("success"));
        return;
      }

      setMessage(authErrors(errorKey));
    } catch (error) {
      console.error("Registration failed:", error);
      setMessage(authErrors("generic"));
    } finally {
      setLoading(false);
    }
  }

  if (checkingSession) {
    return (
      <main className="mx-auto min-h-screen max-w-md p-8">
        <p>
          {translations("checkingSession")}
        </p>
      </main>
    );
  }

  if (isSignedIn) {
    return (
      <main className="mx-auto min-h-screen max-w-md p-8">
        <h1 className="text-4xl font-bold">
          {translations("title")}
        </h1>

        <p className="mt-6">
          {translations("alreadySignedIn")}
        </p>

        {signedInEmail && (
          <p className="mt-2 font-mono font-semibold">
            {signedInEmail}
          </p>
        )}

        <div className="mt-8 flex flex-wrap gap-4">
          <Link
            href="/profile"
            className="rounded bg-black px-5 py-3 text-white"
          >
            {translations("myProfile")}
          </Link>

          <Link
            href="/account"
            className="rounded border px-5 py-3"
          >
            {translations("accountSettings")}
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="mx-auto min-h-screen max-w-md p-8">
      <h1 className="text-4xl font-bold">
        {translations("title")}
      </h1>

      <form
        onSubmit={handleSubmit}
        className="mt-8 flex flex-col gap-4"
      >
        <label>
          {translations("email")}

          <input
            type="email"
            value={email}
            onChange={(event) =>
              setEmail(event.target.value)
            }
            autoComplete="email"
            className="mt-1 w-full rounded border p-3"
            required
          />
        </label>

        <label>
          {translations("password")}

          <input
            type="password"
            value={password}
            onChange={(event) =>
              setPassword(event.target.value)
            }
            autoComplete="new-password"
            className="mt-1 w-full rounded border p-3"
            minLength={6}
            required
          />
        </label>

        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={subscribe} disabled={loading}
            onChange={(event) => setSubscribe(event.target.checked)} />
          {news("register")}
        </label>

        <button
          type="submit"
          disabled={loading}
          className="rounded bg-black px-6 py-3 text-white disabled:cursor-not-allowed disabled:opacity-50"
        >
          {loading
            ? translations("submitting")
            : translations("submit")}
        </button>
      </form>

      {message && (
        <p
          className="mt-4"
          role="status"
          aria-live="polite"
        >
          {message}
        </p>
      )}
    </main>
  );
}
