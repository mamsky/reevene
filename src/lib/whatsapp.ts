export type CartMessageItem = {
  name: string;
  size: string;
  price: string;
  qty: number;
};

export const DEFAULT_MESSAGE_TEMPLATE = `Halo {brand}, saya mau pesan:

{items}

Subtotal: {subtotal}

Apakah stoknya masih tersedia?
Terima kasih.`;

export type CartMessageInput = {
  brand: string;
  items: CartMessageItem[];
  subtotal: string;
  template: string;
};

/** Product names may contain newlines, which would forge extra order lines. */
function singleLine(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

/**
 * One template serves both flows: a product page sends a single item, the cart
 * sends the whole list. Unknown braces are dropped so nothing leaks into the
 * chat message.
 */
export function buildCartMessage(input: CartMessageInput): string {
  const items = input.items
    .map((item, index) => {
      const position = index + 1;
      const size = singleLine(item.size);

      return `${position}. ${singleLine(item.name)}\n   Ukuran: ${size}\n   ${item.qty} x ${item.price}`;
    })
    .join("\n");

  return input.template
    .replaceAll("{brand}", input.brand)
    .replaceAll("{items}", items)
    .replaceAll("{subtotal}", input.subtotal)
    .replace(/\{[a-zA-Z0-9_-]*\}/g, "");
}

export type CartLinkInput = CartMessageInput & { waNumber: string };

export function buildCartWhatsAppLink(input: CartLinkInput): string {
  return `https://wa.me/${input.waNumber}?text=${encodeURIComponent(buildCartMessage(input))}`;
}
