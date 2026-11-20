export const EDITABLE_PAGE_SLUGS = ["tentang", "cara-pesan", "kontak"] as const;

export type EditablePageSlug = (typeof EDITABLE_PAGE_SLUGS)[number];

export function isEditablePageSlug(slug: string): slug is EditablePageSlug {
  return (EDITABLE_PAGE_SLUGS as readonly string[]).includes(slug);
}

export type PageActionState =
  | { status: "idle" }
  | { status: "success"; message: string }
  | { status: "error"; message: string; fieldErrors?: { title?: string; bodyMarkdown?: string } };

export const IDLE_PAGE_STATE: PageActionState = { status: "idle" };

export const PAGE_TITLES: Record<EditablePageSlug, string> = {
  tentang: "Tentang",
  "cara-pesan": "Cara Pesan",
  kontak: "Kontak",
};
