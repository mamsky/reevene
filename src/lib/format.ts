const rupiahFormatter = new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: "IDR",
  maximumFractionDigits: 0,
});

export function formatRupiah(value: number): string {
  if (!Number.isFinite(value)) {
    throw new RangeError(`formatRupiah expects a finite number, received ${value}`);
  }
  if (value < 0) {
    throw new RangeError(`formatRupiah expects a non-negative amount, received ${value}`);
  }
  return rupiahFormatter.format(value).replace(/\u00a0/g, " ");
}

const dateFormatter = new Intl.DateTimeFormat("id-ID", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "Asia/Jakarta",
});

export function formatDateId(date: Date): string {
  if (Number.isNaN(date.getTime())) {
    throw new RangeError("formatDateId received an invalid Date");
  }
  return dateFormatter.format(date);
}

export function formatDateTimeId(date: Date): string {
  if (Number.isNaN(date.getTime())) {
    throw new RangeError("formatDateTimeId received an invalid Date");
  }
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Jakarta",
  })
    .format(date)
    .replace(/\./g, ":");
}
