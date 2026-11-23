"use client";

import type { Route } from "next";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

import { authClient } from "@/lib/auth-client";

/**
 * Every failure renders this exact string. Better Auth distinguishes
 * INVALID_EMAIL_OR_PASSWORD, a 429 and transport errors, but surfacing any of
 * that turns the form into an account-enumeration oracle: "email tidak
 * ditemukan" versus "password salah" reveals which addresses exist. The plan
 * mandates one message, so `error.code` and `error.message` are never read.
 */
const GENERIC_ERROR = "Email atau password salah.";

export function LoginForm({ next }: { next: string }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;

    setPending(true);
    setError(null);

    const { data, error: signInError } = await authClient.signIn.email({
      email,
      password,
    });

    if (signInError) {
      setError(GENERIC_ERROR);
      setPending(false);
      return;
    }

    // With 2FA enrolled the plugin deletes the session and returns a redirect
    // marker instead of a session, so there is nowhere to go but the challenge.
    const requiresTwoFactor =
      data !== null &&
      typeof data === "object" &&
      "twoFactorRedirect" in data &&
      Boolean(data.twoFactorRedirect);

    if (requiresTwoFactor) {
      router.push("/admin/2fa");
      return;
    }

    if (!data) {
      setError(GENERIC_ERROR);
      setPending(false);
      return;
    }

    router.push(next as Route);
    router.refresh();
  }

  // `method="post"` is not redundant: the form is client-rendered, so a submit
  // that lands before hydration has no React handler to call `preventDefault`.
  // Without it the browser performs a native GET and appends `?password=...` to
  // the URL, which then leaks into history, server logs and Referer headers.
  return (
    <form className="mt-6 space-y-4" method="post" onSubmit={handleSubmit} noValidate>
      <div>
        <label
          className="block text-sm font-medium text-neutral-900"
          htmlFor="email"
        >
          Email
        </label>
        <input
          autoComplete="email"
          className="mt-1 block w-full rounded-md border border-neutral-300 bg-white px-3 py-2 text-sm text-neutral-900 shadow-sm outline-none transition focus:border-neutral-900 focus:ring-1 focus:ring-neutral-900 disabled:bg-neutral-100 disabled:text-neutral-500"
          disabled={pending}
          id="email"
          name="email"
          onChange={(event) => setEmail(event.target.value)}
          placeholder="admin@tokoanda.com"
          required
          type="email"
          value={email}
        />
      </div>

      <div>
        <label
          className="block text-sm font-medium text-neutral-900"
          htmlFor="password"
        >
          Password
        </label>
        <input
          autoComplete="current-password"
          className="mt-1 block w-full rounded-md border border-neutral-300 bg-white px-3 py-2 text-sm text-neutral-900 shadow-sm outline-none transition focus:border-neutral-900 focus:ring-1 focus:ring-neutral-900 disabled:bg-neutral-100 disabled:text-neutral-500"
          disabled={pending}
          id="password"
          name="password"
          onChange={(event) => setPassword(event.target.value)}
          placeholder="Masukkan kata sandi"
          required
          type="password"
          value={password}
        />
      </div>

      {error ? (
        <p
          className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700"
          data-testid="login-error"
          role="alert"
        >
          {error}
        </p>
      ) : null}

      <button
        className="flex w-full items-center justify-center gap-2 rounded-md bg-neutral-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-neutral-800 focus:outline-none focus:ring-2 focus:ring-neutral-900 focus:ring-offset-2 disabled:cursor-not-allowed disabled:bg-neutral-400"
        disabled={pending}
        type="submit"
      >
        {pending ? (
          <>
            <svg
              aria-hidden="true"
              className="h-4 w-4 animate-spin"
              fill="none"
              viewBox="0 0 24 24"
            >
              <circle
                className="opacity-25"
                cx="12"
                cy="12"
                r="10"
                stroke="currentColor"
                strokeWidth="4"
              />
              <path
                className="opacity-75"
                d="M4 12a8 8 0 0 1 8-8v4a4 4 0 0 0-4 4H4z"
                fill="currentColor"
              />
            </svg>
            Memeriksa…
          </>
        ) : (
          "Masuk"
        )}
      </button>
    </form>
  );
}
