// The view document: what the mobile API sends for every site page and portal screen (REQ-094). The app draws it with its
// own native components (rn/Blocks.tsx); there is no HTML and no WebView. This file is pure
// TypeScript, shared by the server (brand view files) and the app (build once, from TokenRocket REQ-094).

export type Tone = 'ok' | 'warn' | 'bad' | 'accent';
/** An in-app route such as /staff/leads/<id>, or an https link that opens outside the app (mail, wallet explorer). */
export type To = string;
export type Item = { id: string; title: string; detail?: string; trailing?: string; badge?: { text: string; tone?: Tone }; to?: To; image?: string };
export type Field =
  | { id: string; kind: 'text' | 'email' | 'number' | 'long' | 'password' | 'code'; label: string; value?: string; required?: boolean; hint?: string }
  | { id: string; kind: 'select'; label: string; value?: string; required?: boolean; options: { value: string; label: string }[] }
  | { id: string; kind: 'switch'; label: string; value?: boolean }
  | { id: string; kind: 'date'; label: string; value?: string; required?: boolean };
/** A write the app may send: POST /v/<route>?act=<act>. `confirm` asks first. `params` is merged into the form values. */
export type Act = { act: string; label: string; confirm?: string; kind?: 'primary' | 'quiet' | 'danger'; params?: Record<string, string | number | boolean | null> };

export type Block =
  | { t: 'h1' | 'h2' | 'h3' | 'p' | 'quiet'; text: string }
  | { t: 'note'; tone: Tone; text: string }
  | { t: 'badges'; items: { text: string; tone?: Tone }[] }
  | { t: 'kv'; rows: [string, string][] }
  | { t: 'list'; title?: string; items: Item[]; empty?: string }
  | { t: 'image'; src: string; alt: string; ratio?: number }
  | { t: 'button'; label: string; to?: To; act?: Act; kind?: 'primary' | 'quiet' }
  | { t: 'form'; id: string; fields: Field[]; submit: Act }
  | { t: 'card'; blocks: Block[]; to?: To }
  | { t: 'chips'; items: { label: string; to: To; on?: boolean }[] }
  | { t: 'steps'; items: { title: string; text: string }[] }
  | { t: 'stats'; items: { label: string; value: string; tone?: Tone }[] }
  | { t: 'faq'; items: { q: string; a: string }[] }
  | { t: 'code'; text: string; copy?: boolean }
  /** A QR code drawn from its rows of modules ('1' dark), made on the server (the pay page's wallet address). */
  | { t: 'qr'; rows: string[]; alt: string };

export type PullAct = { id: string; label: string; to?: To; act?: Act };
export type ViewDoc = {
  title: string;
  blocks: Block[];
  /** Pull-down tray (PullActionsList): New, Filter, and so on. Search shows on a short pull when `search` is set. */
  pull?: PullAct[];
  search?: boolean;
  /** Reload every n seconds while the screen is open (live lists). */
  live?: number;
  /** Where the share sheet and deep links point (the matching website path). */
  path?: string;
};
export type ActResult = { message?: string; to?: To; reload?: boolean };
