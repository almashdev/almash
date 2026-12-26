// REQ-081/082: the shared neighbourhood data layer. Every block is built from a cited dataset or computed from a rule
// (astronomy, distance), and every value carries its source. A block with no data is not shown. Never a guess.
import type { VizSection } from '../seo-viz/types.ts';

export interface Source { name: string; url: string; licence?: string; vintage?: string }
/** A dataset file: data/place-data/<id>.json. rows are keyed by place slug; a place without its own row may fall back to its parent's (the block says "city figure"). */
export interface Dataset { id: string; source: Source; rows: Record<string, Record<string, unknown>> }
export interface PlaceRef { slug: string; name: string; lat: number | null; lng: number | null; kind: string; parent?: string | null }

/** What a block returns: its card and the sources behind every figure. Empty sources is a bug and fails the check. */
export interface BlockOut { section: VizSection; sources: Source[]; fallback?: boolean }
export interface Ctx { place: PlaceRef; data: (id: string) => Dataset | null; nearby?: PlaceRef[] }
export interface Block { id: string; heading: string; datasets: string[]; build(c: Ctx): BlockOut | null }
