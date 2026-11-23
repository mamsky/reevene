export type WhatsAppVars = {
  brand: string;
  product: string;
  price: string;
  url: string;
  stock: string;
};

const PLACEHOLDER = /\{(brand|product|price|url|stock)\}/g;

/**
 * Replaces the known placeholders and drops any other `{word}` the admin may
 * have typed, so an unknown placeholder can never leak into the chat message.
 */
export function renderTemplate(template: string, vars: WhatsAppVars): string {
  return template
    .replace(PLACEHOLDER, (_match, key: keyof WhatsAppVars) => vars[key])
    .replace(/\{[a-zA-Z0-9_-]*\}/g, "");
}

export type WhatsAppLinkInput = {
  waNumber: string;
  template: string;
  brand: string;
  product: string;
  price: string;
  url: string;
  stock: string;
};

/**
 * Builds a click-to-chat link. The number comes from the settings row, never
 * from an environment variable, so changing it in the CMS changes every link.
 */
export function buildWhatsAppLink(input: WhatsAppLinkInput): string {
  const message = renderTemplate(input.template, {
    brand: input.brand,
    product: input.product,
    price: input.price,
    url: input.url,
    stock: input.stock,
  });

  return `https://wa.me/${input.waNumber}?text=${encodeURIComponent(message)}`;
}

export type CartMessageItem = {
  name: string;
  price: string;
  qty: number;
  url: string;
};

export type CartMessageInput = {
  brand: string;
  items: CartMessageItem[];
  subtotal: string;
};

/** Product names may contain newlines, which would forge extra order lines. */
function singleLine(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

/** The admin template describes one product, so a multi-product order needs its own layout. */
export function buildCartMessage(input: CartMessageInput): string {
  const lines = input.items.map((item, index) => {
    const position = index + 1;

    return `${position}. ${singleLine(item.name)}\n   ${item.qty} x ${item.price}\n   ${item.url}`;
  });

  return [
    `Halo ${input.brand}, saya mau pesan:`,
    "",
    ...lines,
    "",
    `Subtotal: ${input.subtotal}`,
  ].join("\n");
}

export type CartLinkInput = CartMessageInput & { waNumber: string };

export function buildCartWhatsAppLink(input: CartLinkInput): string {
  return `https://wa.me/${input.waNumber}?text=${encodeURIComponent(buildCartMessage(input))}`;
}
