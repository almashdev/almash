// The view document: what the mobile API sends for every site page and portal screen (REQ-094). The app draws it with its
// own native components (rn/Blocks.tsx); there is no HTML and no WebView. This file is pure
// TypeScript, shared by the server (brand view files) and the app (build once, from TokenRocket REQ-094).

import type { Repeat } from './form-rows';
export type { Repeat } from './form-rows';

export type Tone = 'ok' | 'warn' | 'bad' | 'accent';
/** An in-app route such as /staff/leads/<id>, or an https link that opens outside the app (mail, wallet explorer). */
export type To = string;
export type Item = { id: string; title: string; detail?: string; trailing?: string; badge?: { text: string; tone?: Tone }; to?: To; image?: string };
export type Field =
  | { id: string; kind: 'text' | 'email' | 'number' | 'long' | 'password' | 'code'; label: string; value?: string; required?: boolean; hint?: string }
  | { id: string; kind: 'select'; label: string; value?: string; required?: boolean; options: { value: string; label: string }[] }
  | { id: string; kind: 'switch'; label: string; value?: boolean }
  | { id: string; kind: 'date'; label: string; value?: string; required?: boolean }
  /** A file from the phone (document picker). The form is then sent as multipart; the server reads the type from the bytes. */
  | { id: string; kind: 'file'; label: string; accept: string; maxBytes: number; required?: boolean; hint?: string };
/** A write the app may send: POST /v/<route>?act=<act>. `confirm` asks first. `params` is merged into the form values. */
export type Act = { act: string; label: string; confirm?: string; kind?: 'primary' | 'quiet' | 'danger'; params?: Record<string, string | number | boolean | null> };

/** Any block may carry an `id`: a `to` of "#id" (or "/this/path#id") scrolls to it in the same screen. */
export type Block = BlockShape & { id?: string };
type BlockShape =
  /** `eyebrow` is the small line above a heading. */
  | { t: 'h1' | 'h2' | 'h3' | 'p' | 'quiet'; text: string; eyebrow?: string }
  | { t: 'note'; tone: Tone; text: string }
  | { t: 'badges'; items: { text: string; tone?: Tone }[] }
  | { t: 'kv'; rows: [string, string][] }
  /** `action` is the next thing to do when the list is empty. Left out, an empty page offers its own New or Add action. */
  | { t: 'list'; title?: string; items: Item[]; empty?: string; action?: { label: string; to: To } }
  /** `fit: 'contain'` shows the whole picture (a screenshot), the default fills the frame. */
  | { t: 'image'; src: string; alt: string; ratio?: number; fit?: 'contain' }
  | { t: 'button'; label: string; to?: To; act?: Act; kind?: 'primary' | 'quiet' }
  /** `repeat` folds fields that come in rows: only the used ones show, and a button opens the next. */
  | { t: 'form'; id: string; fields: Field[]; submit: Act; repeat?: Repeat[] }
  /** `icon` is a short glyph or emoji, `number` a large step number or figure above the card's blocks. */
  | { t: 'card'; blocks: Block[]; to?: To; icon?: string; number?: string }
  | { t: 'chips'; items: { label: string; to: To; on?: boolean }[] }
  | { t: 'steps'; items: { title: string; text?: string }[] }
  /** `icon` is a name from rn/TabIcon.tsx; left out, one is picked from the label (look.ts). A tile with `to` opens it. */
  | { t: 'stats'; items: { label: string; value: string; unit?: string; tone?: Tone; icon?: string; to?: To }[] }
  | { t: 'faq'; items: { q: string; a: string }[] }
  | { t: 'code'; text: string; copy?: boolean }
  /** Content blocks (first built for the AdRunners app). */
  | { t: 'table'; head: string[]; rows: string[][]; /** a column index to right-align (numbers) */ right?: number[] }
  | { t: 'bars'; items: { label: string; value: number; text?: string; tone?: Tone }[]; max?: number }
  | { t: 'divider' }
  /** A short step track: `at` counts from 0 to the step now, `steps.length` when all are done. Apps before kit 0.138.0 draw nothing. */
  | { t: 'track'; steps: string[]; at: number }
  /** A paragraph with inline bold and links. A part with `to` is a link (in-app route or https). */
  | { t: 'rich'; parts: { text: string; bold?: boolean; to?: To }[]; quiet?: boolean }
  | { t: 'section'; title: string; lead?: string; eyebrow?: string; /** a short underline in the brand colour under the title */ accent?: boolean }
  | { t: 'panel'; title?: string; tone?: Tone; blocks: Block[] }
  | { t: 'bullets'; items: string[]; style?: 'bullets' | 'checks' }
  /** A screen part only the brand app can draw (a calculator, a request form). The brand registers `key` in the `custom` map. */
  | { t: 'custom'; key: string; props?: Record<string, unknown> }
  /** A QR code drawn from its rows of modules ('1' dark), made on the server (the pay page's wallet address). */
  | { t: 'qr'; rows: string[]; alt: string }
  /** A world map of visitors (rn/VisitorMap.tsx): one dot a country on a w by h latitude and longitude grid. Tap a dot for its numbers. */
  | { t: 'map'; w: number; h: number; alt: string; dots: MapDot[]; caption?: string;
      /** the real Live map (rn/LiveMap.tsx) for staff, where the app has MapLibre: the site's address, the area framed first and
       *  the answer of live-map/server.ts. `ask` is the app API's own path to the staff route (`/live-map`): the map then asks by itself,
       *  who is here every 5 seconds and everything every 30. An app without MapLibre draws the dots. */
      live?: { site: string; home?: [number, number, number, number]; area?: string; data: unknown; ask?: string; /** the brand's words for a lead and an order */ words?: { lead: string; order: string } } }
  /** Marketing blocks (first built in the AdRunners app): the page opener, a feature strip, a scrolling ticker, a map of
   *  places, a dated timeline and the site footer. `to` follows the same rules as Item.to. */
  | { t: 'hero'; eyebrow?: string; title: string; lead?: string; image?: string; alt?: string; ctas?: { label: string; to: To; kind?: 'primary' | 'quiet' }[] }
  /** `dark` draws it as a dark card with a pulsing dot and stats that fade up one after another; `logo` is an animated wordmark above the title. */
  | { t: 'showcase'; dark?: boolean; logo?: string; badge?: string; title: { before: string; accent: string; after: string }; lead: string; ctas: { label: string; to: To; kind?: 'primary' | 'quiet' }[]; stats: { value: string; label: string }[] }
  | { t: 'marquee'; items: string[]; speed?: 'slow' | 'normal' | 'fast'; tone?: 'quiet' | 'accent' }
  | { t: 'places'; title?: string; center: { lat: number; lng: number }; zoomKm: number; markers: { lat: number; lng: number; title: string; detail?: string; to?: To; main?: boolean }[]; credit?: string }
  | { t: 'timeline'; items: { when: string; title: string; sub?: string; to?: To }[] }
  /** `rows` are extra link rows under `links` (one row each). */
  | { t: 'footer'; links: { label: string; to: To }[]; rows?: { label: string; to: To }[][]; phone?: string; copy: string };
/** What happens next with a booking or an order. */
export type NextStep = {
  /** the status now, in a few words */
  status: string;
  tone?: Tone;
  /** the one next step, in plain words */
  step: string;
  /** who it waits on, as a whole line: "Waiting on you" */
  waitsOn?: string;
  action?: { label: string; to?: To; act?: Act };
  track?: { steps: string[]; at: number };
};
/** The "what happens next" card, for the top of a booking or order. It is a plain card, so an app built before kit 0.138.0
 *  shows all of it except the track: a server sends it to every build. */
export function nextStepCard({ status, tone, step, waitsOn, action, track }: NextStep, id?: string): Block {
  const blocks: Block[] = [{ t: 'badges', items: [{ text: status, tone }] }, { t: 'h3', text: step }];
  if (waitsOn) blocks.push({ t: 'quiet', text: waitsOn });
  if (track) blocks.push({ t: 'track', ...track });
  if (action) blocks.push({ t: 'button', ...action });
  return { t: 'card', id, blocks };
}
/** The words under a step track. */
export function trackLine({ steps, at }: { steps: string[]; at: number }): string {
  return at >= steps.length ? `All ${steps.length} steps done` : `Step ${at + 1} of ${steps.length}: ${steps[at]}`;
}
export type MapDot = { code: string; name: string; x: number; y: number; r: number; live: number; day: number; hot: number };

/** A button of this page in the app's bar (rn/bar.tsx), where the brand has the bar on. `key` is its name in the brand's map (bar-map.ts):
 *  `primary` the page's main one, `page` one for the menu. `to` may be a tel: link (keys `call` and `callthem`, only in an app with a phone line) or `share:https://...`, which opens the phone's share sheet. */
export type BarButton = { key: string; label: string; to?: To; act?: Act; badge?: number };
export type PullAct = { id: string; label: string; to?: To; act?: Act };
export type ViewDoc = {
  title: string;
  blocks: Block[];
  /** Pull-down tray (PullActionsList): New, Filter, and so on. Search shows on a short pull when `search` is set. */
  pull?: PullAct[];
  search?: boolean;
  /** This page's own buttons in the app's bar. An app without the bar does not show them: put nothing here that is nowhere else on the page. Left out, the pull actions stand in the bar's menu. */
  bar?: BarButton[];
  /** Mainly a grid of pictures: it uses the width of a tablet. Text and forms leave this out and keep a readable width. */
  wide?: boolean;
  /** Reload every n seconds while the screen is open (live lists). */
  live?: number;
  /** Where the share sheet and deep links point (the matching website path). */
  path?: string;
};
/** A file to save and share: a short-lived signed https link the app downloads to its cache, then opens the share sheet. */
export type FileOut = { url: string; name: string; mime: string };
/** A hand-off through the phone's browser (an outside sign-in): the app keeps `keep` (never in a URL) under `state`, opens `url`,
 *  and when the universal link comes back with the same state it sends the act `finish` on `path` with the code and what it kept. */
export type Handoff = { url: string; state: string; keep: Record<string, string>; path: string; finish: string };
export type ActResult = { message?: string; to?: To; reload?: boolean; file?: FileOut; handoff?: Handoff };
