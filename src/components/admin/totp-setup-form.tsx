"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import QRCode from "react-qr-code";
import { authClient } from "@/lib/auth-client";

const GENERIC_ERROR = "Gagal memulai pendaftaran. Periksa password Anda.";

type Stage = "password" | "enroll";

/**
 * Extracts the base32 secret from an otpauth:// URI so it can be shown as a
 * manual-entry fallback. The secret never leaves this component's state: it is
 * deliberately not written to localStorage, a cookie, or the audit log.
 */
function secretFromUri(uri: string): string | null {
  try {
    return new URL(uri).searchParams.get("secret");
  } catch {
    return null;
  }
}

export function TotpSetupForm() {
  const router = useRouter();
  const [stage, setStage] = useState<Stage>("password");
  const [password, setPassword] = useState("");
  const [totpUri, setTotpUri] = useState("");
  const [backupCodes, setBackupCodes] = useState<string[]>([]);
  const [code, setCode] = useState("");
  const [savedConfirmed, setSavedConfirmed] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const secret = secretFromUri(totpUri);

  async function handleEnable(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setPending(true);
    setError(null);

    const { data, error: enableError } = await authClient.twoFactor.enable({
      password,
    });

    if (enableError) {
      // An interrupted enrollment leaves a twoFactor row with verified=false,
      // which makes enable() throw TOTP_ALREADY_ENABLED forever. Without this
      // branch a reload would soft-lock the admin out of the dashboard, since
      // requireAdmin() refuses access until twoFactorEnabled becomes true.
      // getTotpUri() re-issues the same URI for the pending secret.
      if (enableError.code === "TOTP_ALREADY_ENABLED") {
        const { data: existing, error: uriError } =
          await authClient.twoFactor.getTotpUri({ password });
        if (uriError || !existing) {
          setError(GENERIC_ERROR);
          setPending(false);
          return;
        }
        setTotpUri(existing.totpURI);
        setBackupCodes([]);
        setPassword("");
        setStage("enroll");
        setPending(false);
        return;
      }
      setError(GENERIC_ERROR);
      setPending(false);
      return;
    }

    if (data.method !== "totp") {
      setError(GENERIC_ERROR);
      setPending(false);
      return;
    }

    setTotpUri(data.totpURI);
    setBackupCodes(data.backupCodes ?? []);
    setPassword("");
    setStage("enroll");
    setPending(false);
  }

  async function handleVerify(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setPending(true);
    setError(null);

    const { error: verifyError } = await authClient.twoFactor.verifyTotp({
      code,
    });

    if (verifyError) {
      setError("Kode tidak valid. Pastikan jam perangkat Anda benar.");
      setCode("");
      setPending(false);
      return;
    }

    router.push("/admin");
    router.refresh();
  }

  function downloadBackupCodes() {
    const content = [
      "Kode cadangan Reevene Admin",
      "Simpan di tempat aman. Setiap kode hanya dapat dipakai sekali.",
      "",
      ...backupCodes,
      "",
    ].join("\n");
    const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "reevene-backup-codes.txt";
    link.click();
    URL.revokeObjectURL(url);
  }

  if (stage === "password") {
    return (
      <form className="mt-6 space-y-4" method="post" onSubmit={handleEnable} noValidate>
        <p className="text-sm text-neutral-600">
          Masukkan password Anda untuk memulai pendaftaran authenticator.
        </p>
        <div>
          <label
            className="block text-sm font-medium text-neutral-800"
            htmlFor="password"
          >
            Password
          </label>
          <input
            autoComplete="current-password"
            className="mt-1 w-full rounded border border-neutral-300 px-3 py-2 text-sm"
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
          <p className="text-sm text-red-700" data-testid="setup-error" role="alert">
            {error}
          </p>
        ) : null}
        <button
          className="w-full rounded bg-neutral-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-60"
          disabled={pending}
          type="submit"
        >
          {pending ? "Memproses…" : "Lanjutkan"}
        </button>
      </form>
    );
  }

  return (
    <div className="mt-6 space-y-6">
      <p className="text-sm text-neutral-600">
        Pindai kode di bawah dengan aplikasi authenticator Anda. Pendaftaran
        belum selesai sampai Anda memasukkan kode 6 digit yang dihasilkan
        aplikasi tersebut.
      </p>

      <div className="flex justify-center rounded border border-neutral-200 bg-white p-4">
        <QRCode size={180} value={totpUri} />
      </div>

      <div>
        <p className="text-sm font-medium text-neutral-800">
          Tidak bisa memindai? Masukkan kode ini secara manual:
        </p>
        <code
          className="mt-1 block break-all rounded bg-neutral-100 px-3 py-2 font-mono text-sm text-neutral-900"
          data-testid="totp-secret"
        >
          {secret ?? "—"}
        </code>
      </div>

      <div>
        <p className="text-sm font-medium text-neutral-800">
          Kode cadangan (tampil sekali)
        </p>
        <p className="mt-1 text-xs text-neutral-600">
          Setiap kode hanya dapat dipakai sekali. Simpan sekarang, kode ini
          tidak akan ditampilkan lagi.
        </p>
        <ul className="mt-2 grid grid-cols-2 gap-1 rounded bg-neutral-100 p-3 font-mono text-sm">
          {backupCodes.map((backupCode) => (
            <li key={backupCode}>{backupCode}</li>
          ))}
        </ul>
        <button
          className="mt-2 rounded border border-neutral-300 px-3 py-1.5 text-sm font-medium text-neutral-800"
          onClick={downloadBackupCodes}
          type="button"
        >
          Unduh .txt
        </button>
        <label className="mt-3 flex items-start gap-2 text-sm text-neutral-800">
          <input
            checked={savedConfirmed}
            className="mt-0.5"
            onChange={(event) => setSavedConfirmed(event.target.checked)}
            type="checkbox"
          />
          Saya sudah menyimpan kode ini
        </label>
      </div>

      <form className="space-y-3" method="post" onSubmit={handleVerify} noValidate>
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
        {error ? (
          <p className="text-sm text-red-700" data-testid="setup-error" role="alert">
            {error}
          </p>
        ) : null}
        <button
          className="w-full rounded bg-neutral-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-60"
          disabled={pending || code.length !== 6 || !savedConfirmed}
          type="submit"
        >
          {pending ? "Memverifikasi…" : "Aktifkan"}
        </button>
      </form>
    </div>
  );
}
