// REQ-081: the SEO pages' visual blocks (stat tiles, score dial, columns and bars, swatches, dated rows, spec tiles, chips),
// the board that lays a page's sections out as data cards, and the compact questions. Styles: @almash/kit/seo-viz/viz.css.
export { VizBoard, VizCard, VizFaq } from './Board';
export { VizChart, VizChips, VizGauge, VizSpecs, VizStats, VizSwatches, VizTimeline, namedColour } from './Viz';
export { Ico as VizIco, isVizIcon, type VizIcon } from './icons';
export type { VizChartData, VizLink, VizSection, VizStat, VizTable, VizWhen } from './types';
