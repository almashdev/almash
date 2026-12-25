// REQ-081: the data of the SEO visual blocks. A brand's page builder fills these from the same figures its text uses.

/** One figure as a tile: the value as shown, its unit, what it is; key: it also goes in the "At a glance" band;
 *  meter: how full its thin bar is (0 to 1), for a figure with a natural scale. */
export interface VizStat { value: string; unit?: string; label: string; icon?: string; key?: boolean; meter?: number }
/** A chart: each bar a figure with its text as printed; max is the scale's top (else the largest bar). Labels that are
 *  all years draw as columns, anything else as ranked bars. */
export interface VizChartData { caption: string; bars: Array<{ label: string; value: number; text: string }>; max?: number }
export interface VizWhen { when: string; title: string; sub?: string; href?: string }
export interface VizLink { href: string; label: string }
export interface VizTable { head: string[]; rows: string[][] }
/** One card of the board: its icon and heading, its picture, its text (the first paragraph shows, the rest is under
 *  "Read more", in the page either way), its links as chips. */
export interface VizSection {
  id: string; heading: string; icon?: string; paras: string[];
  stats?: VizStat[]; gauge?: { value: number; max: number; label: string }; chart?: VizChartData;
  swatches?: Array<{ name: string; code?: string; colour?: string }>; timeline?: VizWhen[]; table?: VizTable; links?: VizLink[];
}
