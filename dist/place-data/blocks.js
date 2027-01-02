import { rowOf } from "./data.js";
import { OBSERVANCES, ontarioHolidays } from "./holidays.js";
import { hhmm, onTorontoTime, ontarioOffset, sunTimes } from "./sun.js";
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const n = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const fmt = (v) => v.toLocaleString('en-CA');
const pct = (v) => `${Math.round(v * 10) / 10}%`;
const label = (fallback, place) => (fallback ? ` (figure for the wider area of ${place})` : '');
const CENSUS = { name: 'Statistics Canada, Census of Population 2021', url: 'https://www12.statcan.gc.ca/census-recensement/2021/dp-pd/prof/index.cfm', licence: 'Statistics Canada Open Licence', vintage: '2021' };
const ECCC = { name: 'Environment and Climate Change Canada, Canadian Climate Normals 1991 to 2020', url: 'https://climate.weather.gc.ca/climate_normals/', licence: 'Open Government Licence Canada', vintage: '1991-2020' };
/** One census figure set as a card. Each census block reads fields of data/place-data/census.json. */
function census(id, heading, icon, build) {
    return { id, heading, datasets: ['census'], build(c) {
            const r = rowOf(c, 'census');
            if (!r)
                return null;
            const s = build(r.row, c.place.name, r.fallback);
            if (!s)
                return null;
            return { section: { id, heading, icon, ...s }, sources: [r.source.name ? r.source : CENSUS], fallback: r.fallback };
        } };
}
const bars = (r, key) => {
    const o = r[key];
    if (!o || typeof o !== 'object')
        return null;
    const b = Object.entries(o).flatMap(([label, v]) => { const x = n(v); return x === null ? [] : [{ label, value: x, text: pct(x) }]; });
    return b.length ? b : null;
};
export const BLOCKS = [
    census('people', 'People and growth', 'people', (r, p, fb) => {
        const pop = n(r.population);
        if (pop === null)
            return null;
        const stats = [{ value: fmt(pop), label: 'Residents (2021)', key: true }, ...(n(r.density) !== null ? [{ value: fmt(n(r.density)), unit: 'per km2', label: 'Population density' }] : []), ...(n(r.growth) !== null ? [{ value: pct(n(r.growth)), label: 'Growth since 2016', key: true }] : []), ...(n(r.medianAge) !== null ? [{ value: String(n(r.medianAge)), label: 'Median age' }] : [])];
        return { paras: [`${p} had ${fmt(pop)} residents in the 2021 census${label(fb, p)}.`], stats };
    }),
    census('age', 'Age mix', 'people', (r, p, fb) => { const b = bars(r, 'ageShare'); return b ? { paras: [`How the residents of ${p} are spread across age groups${label(fb, p)}.`], chart: { caption: 'Share of residents by age group', bars: b, max: 100 } } : null; }),
    census('dwellings', 'Types of homes', 'home', (r, p, fb) => { const b = bars(r, 'dwellingShare'); return b ? { paras: [`The kinds of homes people live in around ${p}${label(fb, p)}.`], chart: { caption: 'Share of homes by type', bars: b, max: 100 } } : null; }),
    census('tenure', 'Own or rent', 'home', (r, p, fb) => {
        const own = n(r.ownerShare);
        if (own === null)
            return null;
        return { paras: [`In ${p}, ${pct(own)} of households own their home and ${pct(100 - own)} rent${label(fb, p)}.`], stats: [{ value: pct(own), label: 'Own', meter: own / 100 }, { value: pct(100 - own), label: 'Rent', meter: (100 - own) / 100 }] };
    }),
    census('built', 'When the homes were built', 'home', (r, p, fb) => { const b = bars(r, 'builtShare'); return b ? { paras: [`The age of the homes around ${p}${label(fb, p)}, by period of construction.`], chart: { caption: 'Share of homes by period built', bars: b, max: 100 } } : null; }),
    census('income', 'Household income', 'money', (r, p, fb) => {
        const m = n(r.medianIncome);
        if (m === null)
            return null;
        return { paras: [`The median household income in ${p} was $${fmt(m)} before tax in 2020${label(fb, p)}.`], stats: [{ value: `$${fmt(m)}`, label: 'Median household income (2020)', key: true }, ...(n(r.lowIncome) !== null ? [{ value: pct(n(r.lowIncome)), label: 'In low income' }] : [])] };
    }),
    census('languages', 'Languages at home', 'people', (r, p, fb) => { const b = bars(r, 'languageShare'); return b ? { paras: [`The languages spoken most at home around ${p}${label(fb, p)}.`], chart: { caption: 'Share of residents by home language', bars: b, max: 100 } } : null; }),
    census('commute', 'How people get to work', 'route', (r, p, fb) => { const b = bars(r, 'commuteShare'); return b ? { paras: [`How people around ${p} travel to work${label(fb, p)}.`], chart: { caption: 'Share of commuters by mode', bars: b, max: 100 } } : null; }),
    { id: 'climate', heading: 'Weather through the year', datasets: ['climate'], build(c) {
            const r = rowOf(c, 'climate');
            if (!r)
                return null;
            const t = r.row.tempC;
            const rain = n(r.row.precipMm);
            if (!Array.isArray(t) || t.length !== 12)
                return null;
            const bars12 = t.map((v, i) => ({ label: MONTHS[i], value: Math.round(Number(v) + 40), text: `${Number(v).toFixed(1)} C` }));
            return { section: { id: 'climate', heading: 'Weather through the year', icon: 'sun', paras: [`Average monthly temperature near ${c.place.name}${label(r.fallback, c.place.name)}.`], chart: { caption: 'Average temperature by month', bars: bars12, max: 80 }, stats: [...(rain !== null ? [{ value: fmt(rain), unit: 'mm', label: 'Rain and snow in a year' }] : []), ...(n(r.row.snowCm) !== null ? [{ value: fmt(n(r.row.snowCm)), unit: 'cm', label: 'Snowfall in a year' }] : [])] }, sources: [r.source.name ? r.source : ECCC], fallback: r.fallback };
        } },
    { id: 'daylight', heading: 'Daylight through the year', datasets: [], build(c) {
            const { lat, lng } = c.place;
            if (lat === null || lng === null)
                return null;
            const clock = onTorontoTime(c.place.slug, lng);
            const rows = MONTHS.map((m, i) => { const d = new Date(Date.UTC(2026, i, 15)); const s = sunTimes(lat, lng, d, ontarioOffset(d)); if (!s)
                return null; const len = Math.round(s.set - s.rise); return [m, ...(clock ? [hhmm(s.rise), hhmm(s.set)] : []), `${Math.floor(len / 60)} h ${len % 60} min`]; }).filter((x) => !!x);
            if (rows.length !== 12)
                return null;
            return { section: { id: 'daylight', heading: 'Daylight through the year', icon: 'sun', paras: [clock ? `Sunrise and sunset in ${c.place.name} on the 15th of each month, worked out from the place's latitude and longitude (local clock time).` : `How long the sun is up in ${c.place.name} on the 15th of each month, worked out from the place's latitude.`], table: { head: clock ? ['Month', 'Sunrise', 'Sunset', 'Daylight'] : ['Month', 'Daylight'], rows } }, sources: [{ name: 'NOAA solar position method, calculated from the place coordinates', url: 'https://gml.noaa.gov/grad/solcalc/calcdetails.html' }] };
        } },
    { id: 'holidays', heading: 'Public holidays', datasets: [], build(c) {
            if (!c.place.slug.startsWith('canada-ontario-'))
                return null;
            const y = new Date().getFullYear();
            const rows = ontarioHolidays(y).map((h) => [h.name, `${MONTHS[h.month]} ${h.day}`, ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][h.date.getUTCDay()]]);
            return { section: { id: 'holidays', heading: 'Public holidays', icon: 'calendar', paras: [`Ontario public holidays in ${y}, the days most businesses in ${c.place.name} close or run on holiday terms.`], table: { head: ['Holiday', 'Date', 'Day'], rows } }, sources: [{ name: 'Ontario Employment Standards Act, 2000, public holidays', url: 'https://www.ontario.ca/document/your-guide-employment-standards-act-0/public-holidays', licence: 'Open Government Licence Ontario' }] };
        } },
    { id: 'bylaws', heading: 'Local by-laws', datasets: ['bylaws'], build(c) {
            const r = rowOf(c, 'bylaws');
            if (!r || typeof r.row.url !== 'string')
                return null;
            return { section: { id: 'bylaws', heading: 'Local by-laws', icon: 'shield', paras: [`Noise, parking, signs, property standards and licensing rules are set by the municipality. The official by-law page${r.fallback ? ` for the city that includes ${c.place.name}` : ''} has the current text.`], links: [{ href: r.row.url, label: 'Official by-law page' }] }, sources: [r.source], fallback: r.fallback };
        } },
    { id: 'observances', heading: 'Heritage months and cultural days', datasets: [], build(c) {
            if (!c.place.slug.startsWith('canada-'))
                return null;
            return { section: { id: 'observances', heading: 'Heritage months and cultural days', icon: 'calendar', paras: [`Heritage months and cultural days the Government of Canada recognises, useful for timing local events and campaigns in ${c.place.name}.`], table: { head: ['When', 'Observance'], rows: OBSERVANCES.map(([when, name]) => [when, name]) } }, sources: [{ name: 'Government of Canada, Canadian Heritage: important commemorative days', url: 'https://www.canada.ca/en/canadian-heritage/services/important-commemorative-days.html', licence: 'Open Government Licence Canada' }] };
        } },
    { id: 'nearby', heading: 'Places around', datasets: [], build(c) {
            const near = (c.nearby ?? []).slice(0, 12);
            if (!near.length)
                return null;
            return { section: { id: 'nearby', heading: 'Places around', icon: 'map', paras: [`Places close to ${c.place.name}.`], links: near.map((p) => ({ href: `/in/${p.slug}`, label: p.name })) }, sources: [{ name: 'GeoNames gazetteer', url: 'https://www.geonames.org/', licence: 'CC BY 4.0' }] };
        } }
];
export const blockById = (id) => BLOCKS.find((b) => b.id === id);
