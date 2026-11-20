"use client";

import { useActionState, useState } from "react";

import { updateSiteSettings, uploadLogo } from "@/app/actions/settings";
import {
  IDLE_LOGO_STATE,
  IDLE_SETTINGS_STATE,
  WA_PLACEHOLDERS,
  renderWaPreview,
  type SettingsActionState,
  type SettingsFieldKey,
} from "@/app/actions/settings-state";
import type { SiteSettings } from "@/lib/db/schema";

const inputClass =
  "mt-1 w-full rounded-md border border-neutral-300 px-3 py-2 text-sm focus:border-neutral-900 focus:outline-none";

const labelClass = "block text-sm font-medium text-neutral-700";

const hintClass = "mt-1 text-xs text-neutral-500";

function FieldError({ state, field }: { state: SettingsActionState; field: SettingsFieldKey }) {
  if (state.status !== "error") return null;
  const message = state.fieldErrors?.[field];
  if (!message) return null;
  return (
    <p role="alert" data-testid={`error-${field}`} className="mt-1 text-xs text-red-700">
      {message}
    </p>
  );
}

export function SettingsForm({ settings }: { settings: SiteSettings }) {
  const [state, action, pending] = useActionState(updateSiteSettings, IDLE_SETTINGS_STATE);
  const [brandName, setBrandName] = useState(settings.brandName);
  const [template, setTemplate] = useState(settings.waMessageTemplate);
  const [seoDescription, setSeoDescription] = useState(settings.seoDescription);

  return (
    <form action={action} className="space-y-6" data-testid="settings-form">
      <section className="rounded-lg border border-neutral-200 bg-white p-5">
        <h2 className="text-base font-semibold text-neutral-900">Identitas</h2>
        <div className="mt-4 space-y-4">
          <div>
            <label htmlFor="brandName" className={labelClass}>
              Nama brand
            </label>
            <input
              id="brandName"
              name="brandName"
              required
              maxLength={80}
              value={brandName}
              onChange={(event) => setBrandName(event.target.value)}
              placeholder="Contoh: Reevene"
              className={inputClass}
            />
            <FieldError state={state} field="brandName" />
          </div>
          <div>
            <label htmlFor="tagline" className={labelClass}>
              Tagline <span className="font-normal text-neutral-500">(opsional)</span>
            </label>
            <input
              id="tagline"
              name="tagline"
              maxLength={160}
              defaultValue={settings.tagline}
              placeholder="Contoh: Katalog produk pilihan"
              className={inputClass}
            />
            <FieldError state={state} field="tagline" />
          </div>
          <div>
            <label htmlFor="logoKey" className={labelClass}>
              Logo <span className="font-normal text-neutral-500">(opsional)</span>
            </label>
            <p
              id="logoKey"
              data-testid="logo-key"
              className="mt-1 w-full rounded-md border border-neutral-200 bg-neutral-50 px-3 py-2 font-mono text-xs text-neutral-700"
            >
              {settings.logoKey ?? "Belum ada logo"}
            </p>
            <p className={hintClass}>
              Logo diunggah lewat panel di atas. Nilai ini dikelola server dan tidak dapat diketik.
            </p>
          </div>
        </div>
      </section>

      <section className="rounded-lg border border-neutral-200 bg-white p-5">
        <h2 className="text-base font-semibold text-neutral-900">WhatsApp</h2>
        <div className="mt-4 space-y-4">
          <div>
            <label htmlFor="waNumber" className={labelClass}>
              Nomor WhatsApp
            </label>
            <input
              id="waNumber"
              name="waNumber"
              required
              maxLength={20}
              defaultValue={settings.waNumber}
              placeholder="6281234567890"
              inputMode="numeric"
              className={inputClass}
            />
            <p className={hintClass}>
              Format internasional tanpa tanda +, contoh 6281234567890
            </p>
            <FieldError state={state} field="waNumber" />
          </div>
          <div>
            <label htmlFor="waMessageTemplate" className={labelClass}>
              Template pesan
            </label>
            <textarea
              id="waMessageTemplate"
              name="waMessageTemplate"
              required
              rows={6}
              maxLength={1000}
              value={template}
              onChange={(event) => setTemplate(event.target.value)}
              placeholder="Halo {brand}, saya mau pesan *{product}*"
              className={`${inputClass} font-mono text-xs`}
            />
            <p className={hintClass}>
              Placeholder tersedia:{" "}
              {WA_PLACEHOLDERS.map((token) => (
                <code key={token} className="mr-1 rounded bg-neutral-100 px-1 py-0.5 font-mono">
                  {token}
                </code>
              ))}
            </p>
            <FieldError state={state} field="waMessageTemplate" />
            <div className="mt-3 rounded-md border border-neutral-200 bg-neutral-50 p-3">
              <p className="text-xs font-medium text-neutral-600">Pratinjau pesan</p>
              <pre
                data-testid="wa-preview"
                className="mt-1 whitespace-pre-wrap break-words font-mono text-xs text-neutral-800"
              >
                {renderWaPreview(template, brandName)}
              </pre>
            </div>
          </div>
        </div>
      </section>

      <section className="rounded-lg border border-neutral-200 bg-white p-5">
        <h2 className="text-base font-semibold text-neutral-900">Kontak</h2>
        <div className="mt-4 space-y-4">
          <div>
            <label htmlFor="addressLine" className={labelClass}>
              Alamat <span className="font-normal text-neutral-500">(opsional)</span>
            </label>
            <textarea
              id="addressLine"
              name="addressLine"
              rows={2}
              maxLength={300}
              defaultValue={settings.addressLine}
              placeholder="Jl. Contoh No. 1, Jakarta"
              className={inputClass}
            />
            <FieldError state={state} field="addressLine" />
          </div>
          <div>
            <label htmlFor="mapsEmbedUrl" className={labelClass}>
              URL peta Google Maps <span className="font-normal text-neutral-500">(opsional)</span>
            </label>
            <input
              id="mapsEmbedUrl"
              name="mapsEmbedUrl"
              maxLength={1000}
              defaultValue={settings.mapsEmbedUrl ?? ""}
              placeholder="https://www.google.com/maps/embed?pb=..."
              className={inputClass}
            />
            <p className={hintClass}>
              Buka Google Maps, pilih Bagikan → Sematkan peta, lalu salin hanya nilai{" "}
              <code className="font-mono">src</code> dari iframe ke kolom ini.
            </p>
            <FieldError state={state} field="mapsEmbedUrl" />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="email" className={labelClass}>
                Email <span className="font-normal text-neutral-500">(opsional)</span>
              </label>
              <input
                id="email"
                name="email"
                type="email"
                maxLength={255}
                defaultValue={settings.email ?? ""}
                placeholder="halo@tokoanda.com"
                className={inputClass}
              />
              <FieldError state={state} field="email" />
            </div>
            <div>
              <label htmlFor="phoneDisplay" className={labelClass}>
                Telepon tampil <span className="font-normal text-neutral-500">(opsional)</span>
              </label>
              <input
                id="phoneDisplay"
                name="phoneDisplay"
                maxLength={40}
                defaultValue={settings.phoneDisplay ?? ""}
                placeholder="+62 812 3456 7890"
                className={inputClass}
              />
              <FieldError state={state} field="phoneDisplay" />
            </div>
          </div>
        </div>
      </section>

      <section className="rounded-lg border border-neutral-200 bg-white p-5">
        <h2 className="text-base font-semibold text-neutral-900">SEO</h2>
        <div className="mt-4 space-y-4">
          <div>
            <label htmlFor="seoTitle" className={labelClass}>
              Judul SEO
            </label>
            <input
              id="seoTitle"
              name="seoTitle"
              maxLength={70}
              defaultValue={settings.seoTitle}
              placeholder="Reevene — Katalog Produk"
              className={inputClass}
            />
            <FieldError state={state} field="seoTitle" />
          </div>
          <div>
            <label htmlFor="seoDescription" className={labelClass}>
              Deskripsi SEO
            </label>
            <textarea
              id="seoDescription"
              name="seoDescription"
              rows={3}
              maxLength={160}
              value={seoDescription}
              onChange={(event) => setSeoDescription(event.target.value)}
              placeholder="Katalog produk Reevene. Pilih produk, lalu pesan langsung lewat WhatsApp."
              className={inputClass}
            />
            <p className={hintClass} data-testid="seo-description-counter">
              {seoDescription.length}/160 karakter
            </p>
            <FieldError state={state} field="seoDescription" />
          </div>
        </div>
      </section>

      <div className="flex items-center gap-3">
        <button
          type="submit"
          disabled={pending}
          className="rounded-md bg-neutral-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-neutral-800 disabled:opacity-60"
        >
          {pending ? "Menyimpan…" : "Simpan pengaturan"}
        </button>
        {state.status === "success" ? (
          <p role="status" data-testid="settings-success" className="text-sm text-emerald-700">
            {state.message}
          </p>
        ) : null}
        {state.status === "error" ? (
          <p role="alert" data-testid="settings-error" className="text-sm text-red-700">
            {state.message}
          </p>
        ) : null}
      </div>
    </form>
  );
}

export function LogoUploadForm({ currentKey }: { currentKey: string | null }) {
  const [state, action, pending] = useActionState(uploadLogo, IDLE_LOGO_STATE);

  return (
    <form action={action} className="mt-3 space-y-2" data-testid="logo-form">
      <input
        type="file"
        name="logo"
        accept="image/jpeg,image/png,image/webp"
        data-testid="logo-input"
        className="block w-full text-sm text-neutral-700 file:mr-3 file:rounded-md file:border-0 file:bg-neutral-900 file:px-3 file:py-2 file:text-sm file:font-medium file:text-white"
      />
      <button
        type="submit"
        disabled={pending}
        className="rounded-md border border-neutral-300 px-3 py-1.5 text-sm font-medium text-neutral-800 transition hover:bg-neutral-100 disabled:opacity-60"
      >
        {pending ? "Mengunggah…" : "Unggah logo"}
      </button>
      {state.status === "success" ? (
        <p role="status" data-testid="logo-success" className="text-sm text-emerald-700">
          {state.message}
        </p>
      ) : null}
      {state.status === "error" ? (
        <p role="alert" data-testid="logo-error" className="text-sm text-red-700">
          {state.message}
        </p>
      ) : null}
      {currentKey ? (
        <p className="text-xs text-neutral-500">
          Logo aktif: <code className="font-mono">{currentKey}</code>
        </p>
      ) : null}
    </form>
  );
}
