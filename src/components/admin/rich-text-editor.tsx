"use client";

import { CKEditor } from "@ckeditor/ckeditor5-react";
import {
  BlockQuote,
  Bold,
  ClassicEditor,
  Essentials,
  Heading,
  Italic,
  Link,
  List,
  Paragraph,
  type EventInfo,
} from "ckeditor5";
import type { EditorConfig } from "ckeditor5";
import "ckeditor5/ckeditor5.css";

/**
 * CKEditor reaches for `document` while its modules are evaluated, so it cannot
 * be imported into anything the server renders. This file exists to be loaded
 * through `next/dynamic` with `ssr: false`; importing it directly from a server
 * component crashes the render with `domDocument.createElement is not a function`.
 *
 * The heading list starts at `h2` because `sanitizePageHtml` strips `h1`: every
 * public page renders its own top-level heading from the page title, so an
 * admin who picked "Heading 1" here would watch it disappear after saving.
 */
const EDITOR_CONFIG: EditorConfig = {
  licenseKey: "GPL",
  plugins: [Essentials, Paragraph, Heading, Bold, Italic, Link, List, BlockQuote],
  toolbar: [
    "heading",
    "|",
    "bold",
    "italic",
    "link",
    "|",
    "bulletedList",
    "numberedList",
    "blockQuote",
    "|",
    "undo",
    "redo",
  ],
  heading: {
    options: [
      { model: "paragraph", title: "Paragraf", class: "ck-heading_paragraph" },
      { model: "heading2", view: "h2", title: "Judul 2", class: "ck-heading_heading2" },
      { model: "heading3", view: "h3", title: "Judul 3", class: "ck-heading_heading3" },
    ],
  },
};

type Props = {
  data: string;
  onChange: (html: string) => void;
};

export default function RichTextEditor({ data, onChange }: Props) {
  return (
    <CKEditor
      editor={ClassicEditor}
      data={data}
      config={EDITOR_CONFIG}
      onChange={(_event: EventInfo, editor) => onChange(editor.getData())}
    />
  );
}
