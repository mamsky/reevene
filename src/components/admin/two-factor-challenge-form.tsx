"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { authClient } from "@/lib/auth-client";

const RATE_LIMIT_ERROR = "Terlalu banyak percobaan. Coba lagi nanti.";
const EXPIRED_ERROR =
  "Sesi verifikasi sudah berakhir. Silakan masuk kembali untuk memulai lagi.";
const INVALID_CODE_ERROR = "Kode tidak valid.";
const INVALID_BACKUP_CODE_ERROR = "Kode cadangan tidak valid atau sudah dipakai.";

type Mode = "totp" | "backup";

/**
 * Maps a failed verification onto user-facing copy.
 *
 * Three distinct server conditions are collapsed into one message on purpose:
 * the database rate limit (429), the per-challenge attempt budget
 * (`TOO_MANY_ATTEMPTS_REQUEST_NEW_CODE`) and the account-level lockout
 * (`ACCOUNT_TEMPORARILY_LOCKED`). Showing them apart — or showing a remaining
 * attempt counter — would tell an attacker how much budget is left, which is
 * exactly the signal the limits exist to withhold.
 */
function messageFor(error: { status?: number; code?: string }, mode: Mode) {
  if (error.status === 429) return RATE_LIMIT_ERROR;

  switch (error.code) {
    case "TOO_MANY_ATTEMPTS_REQUEST_NEW_CODE":
    case "ACCOUNT_TEMPORARILY_LOCKED":
      return RATE_LIMIT_ERROR;
    case "INVALID_TWO_FACTOR_COOKIE":
      return EXPIRED_ERROR;
    case "INVALID_BACKUP_CODE":
      return INVALID_BACKUP_CODE_ERROR;
    case "INVALID_CODE":
      return INVALID_CODE_ERROR;
    default:
      return mode === "backup" ? INVALID_BACKUP_CODE_ERROR : INVALID_CODE_ERROR;
  }
}

export function TwoFactorChallengeForm() {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>("totp");
  const [code, setCode] = useState("");
  const [backupCode, setBackupCode] = useState("");
  const [trustDevice, setTrustDevice] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const canSubmit =
    !pending && (mode === "totp" ? code.length === 6 : backupCode.trim().length > 0);

  function switchMode(next: Mode) {
    setMode(next);
    setError(null);
    setCode("");
    setBackupCode("");
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;

    setPending(true);
    setError(null);

    const { error: verifyError } =
      mode === "totp"
        ? await authClient.twoFactor.verifyTotp({ code, trustDevice })
        : await authClient.twoFactor.verifyBackupCode({
            code: backupCode.trim(),
            trustDevice,
          });

    if (verifyError) {
      setError(messageFor(verifyError, mode));
      setCode("");
      setBackupCode("");
      setPending(false);
      return;
    }

    router.push("/admin");
    router.refresh();
  }

  return (
    <div className="mt-6">
      <div className="flex gap-2" role="tablist" aria-label="Metode verifikasi">
        <button
          aria-selected={mode === "totp"}
          className={`rounded px-3 py-1.5 text-sm font-medium ${
            mode === "totp"
              ? "bg-neutral-900 text-white"
              : "border border-neutral-300 text-neutral-800"
          }`}
          onClick={() => switchMode("totp")}
          role="tab"
          type="button"
        >
          Kode authenticator
        </button>
        <button
          aria-selected={mode === "backup"}
          className={`rounded px-3 py-1.5 text-sm font-medium ${
            mode === "backup"
              ? "bg-neutral-900 text-white"
              : "border border-neutral-300 text-neutral-800"
          }`}
          onClick={() => switchMode("backup")}
          role="tab"
          type="button"
        >
          Kode cadangan
        </button>
      </div>

      <form className="mt-5 space-y-4" onSubmit={handleSubmit} noValidate>
        {mode === "totp" ? (
          <div>
            <label
              className="block text-sm font-medium text-neutral-800"
              htmlFor="code"
            >
              Kode 6 digit
            </label>
            <input
              autoComplete="one-time-code"
              className="mt-1 w-full rounded border border-neutral-300 px-3 py-2 font-mono text-lg tracking-widest"
              data-testid="totp-challenge-code"
              disabled={pending}
              id="code"
              inputMode="numeric"
              maxLength={6}
              name="code"
              onChange={(event) =>
                setCode(event.target.value.replace(/\D/g, "").slice(0, 6))
              }
              pattern="\d{6}"
              placeholder="123456"
              required
              type="text"
              value={code}
            />
          </div>
        ) : (
          <div>
            <label
              className="block text-sm font-medium text-neutral-800"
              htmlFor="backup-code"
            >
              Kode cadangan
            </label>
            <input
              autoComplete="off"
              autoCapitalize="none"
              className="mt-1 w-full rounded border border-neutral-300 px-3 py-2 font-mono text-sm"
              data-testid="backup-code-input"
              disabled={pending}
              id="backup-code"
              name="backup-code"
              onChange={(event) => setBackupCode(event.target.value)}
              placeholder="xxxxx-xxxxx"
              required
              spellCheck={false}
              type="text"
              value={backupCode}
            />
            <p className="mt-1 text-xs text-neutral-600">
              Gunakan salah satu kode yang Anda simpan saat mendaftar.
            </p>
          </div>
        )}

        <label className="flex items-start gap-2 text-sm text-neutral-800">
          <input
            checked={trustDevice}
            className="mt-0.5"
            disabled={pending}
            onChange={(event) => setTrustDevice(event.target.checked)}
            type="checkbox"
          />
          Percayai perangkat ini selama 30 hari
        </label>

        {error ? (
          <p
            className="text-sm text-red-700"
            data-testid="challenge-error"
            role="alert"
          >
            {error}
          </p>
        ) : null}

        <button
          className="w-full rounded bg-neutral-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-60"
          disabled={!canSubmit}
          type="submit"
        >
          {pending ? "Memverifikasi…" : "Verifikasi"}
        </button>
      </form>

      <p className="mt-6 text-sm text-neutral-600">
        Kehilangan akses ke authenticator?{" "}
        <Link className="underline" href="/admin/login">
          Masuk kembali
        </Link>{" "}
        lalu hubungi developer untuk mengatur ulang.
      </p>
    </div>
  );
}
