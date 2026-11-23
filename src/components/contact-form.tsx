"use client";

import { useState } from "react";

import {
  CONTACT_MESSAGE_MAX,
  CONTACT_NAME_MAX,
  buildContactMailtoLink,
  buildContactMessage,
  buildContactWhatsAppLink,
  isContactFormReady,
} from "@/lib/contact";

export type ContactFormProps = {
  waNumber: string;
  brandName: string;
  email: string | null;
};

const FIELD_CLASS =
  "mt-1 w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm text-neutral-900 outline-none focus:border-neutral-900 focus:ring-1 focus:ring-neutral-900";

const ACTION_CLASS =
  "rounded-full px-5 py-2.5 text-sm font-semibold disabled:cursor-not-allowed disabled:bg-neutral-300 disabled:text-neutral-500";

/**
 * Nothing is submitted anywhere: both actions build a `wa.me` or `mailto:` URL
 * from the field values in the browser, so the message never touches the server.
 */
export function ContactForm({ waNumber, brandName, email }: ContactFormProps) {
  const [name, setName] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const ready = isContactFormReady(name, message);
  const waHref = ready
    ? buildContactWhatsAppLink({ waNumber, brand: brandName, name, message })
    : null;
  const mailHref = ready ? buildContactMailtoLink({ email, brand: brandName, name, message }) : null;

  function guard(): boolean {
    if (!ready) {
      setError("Isi nama dan pesan terlebih dahulu.");
      return false;
    }
    setError("");
    return true;
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!guard()) return;

    if (!waHref) {
      setError("Nomor WhatsApp toko belum diatur.");
      return;
    }

    window.open(waHref, "_blank", "noopener,noreferrer");
  }

  function handleEmail() {
    if (!guard()) return;

    if (!mailHref) {
      setError("Alamat email toko belum diatur.");
      return;
    }

    window.location.href = mailHref;
  }

  return (
    <form data-testid="contact-form" onSubmit={handleSubmit} noValidate className="mt-4">
      <div>
        <label htmlFor="contact-name" className="text-sm font-medium text-neutral-900">
          Nama
        </label>
        <input
          id="contact-name"
          name="name"
          type="text"
          value={name}
          maxLength={CONTACT_NAME_MAX}
          onChange={(event) => setName(event.target.value)}
          autoComplete="name"
          className={FIELD_CLASS}
        />
      </div>

      <div className="mt-4">
        <label htmlFor="contact-message" className="text-sm font-medium text-neutral-900">
          Pesan
        </label>
        <textarea
          id="contact-message"
          name="message"
          rows={5}
          value={message}
          maxLength={CONTACT_MESSAGE_MAX}
          onChange={(event) => setMessage(event.target.value)}
          className={FIELD_CLASS}
        />
      </div>

      {error ? (
        <p data-testid="contact-error" role="alert" className="mt-3 text-sm text-red-700">
          {error}
        </p>
      ) : null}

      <div className="mt-5 flex flex-wrap items-center gap-3">
        <button
          type="submit"
          data-testid="contact-submit-wa"
          disabled={!ready}
          className={`${ACTION_CLASS} bg-emerald-600 text-white hover:bg-emerald-700`}
        >
          Kirim via WhatsApp
        </button>

        <button
          type="button"
          data-testid="contact-submit-email"
          onClick={handleEmail}
          disabled={!ready || !mailHref}
          className={`${ACTION_CLASS} border border-neutral-300 text-neutral-800 hover:border-neutral-400 hover:bg-neutral-50`}
        >
          Kirim via Email
        </button>
      </div>

      <p data-testid="contact-form-note" className="mt-3 text-xs text-neutral-500">
        Pesan akan dibuka di aplikasi WhatsApp/email Anda.
      </p>

      {waHref ? (
        <div className="mt-5 rounded-lg border border-neutral-200 bg-neutral-50 p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-neutral-500">
            Pratinjau pesan
          </p>
          <p
            data-testid="contact-preview"
            className="mt-2 whitespace-pre-line text-sm leading-relaxed text-neutral-700"
          >
            {buildContactMessage({ brand: brandName, name, message })}
          </p>
          <a
            data-testid="contact-wa-link"
            href={waHref}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-3 inline-block text-sm font-semibold text-emerald-700 underline underline-offset-2"
          >
            Buka WhatsApp
          </a>
        </div>
      ) : null}
    </form>
  );
}
