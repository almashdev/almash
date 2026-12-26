// Which places on the open map are small stays, boat and jet ski companies or chauffeurs, and what each one offers. The answer
// is a plain row for the brand's own importer. A place that is clearly something else (a hotel chain, an apartment tower, a
// drafting office filed under "boats") is left out. A doubtful one comes back with listed false: staff see it, visitors do not.
// Rental companies for cars are never picked: the cars on Boook and Ajar are the CarmaCars ones (fleet-source).
// declared here, not in overture.ts: a web site that reads the feed must never need the parquet reader, not even for its types
export interface OverturePlace {
  id: string; confidence: number | null; operating_status?: string | null;
  names: { primary?: string | null } | null; taxonomy: { primary?: string | null; hierarchy?: string[] | null } | null;
  websites?: string[] | null; phones?: string[] | null; emails?: string[] | null;
  addresses?: Array<{ freeform?: string | null; locality?: string | null; region?: string | null; postcode?: string | null; country?: string | null }> | null;
  lat: number; lng: number;
}

export type SupplyKind = 'stay' | 'boat' | 'jet_ski' | 'chauffeur' | 'car';
export interface LocalBusiness {
  id: string; name: string; kinds: SupplyKind[]; style: string; listed: boolean; confidence: number;
  /** Not listed yet, but its own website may prove it (site-read.ts `confirms`). */
  ask: boolean;
  street: string | null; town: string | null; region: string; country: string; postcode: string | null; lat: number; lng: number;
  website: string | null; phone: string | null; email: string | null;
}

const STAY_STYLE: Record<string, string> = { hotel: 'hotel', motel: 'motel', inn: 'inn', bed_and_breakfast: 'bed_and_breakfast', lodge: 'lodge', resort: 'resort', cottage: 'cottage', cabin: 'cabin', holiday_rental_home: 'vacation_rental', hostel: 'hostel', lodging: 'stay' };
const BOAT_STYLE: Record<string, string> = { boat_rental_and_training: 'boat_rental', boat_charter: 'boat_charter', boat_tour: 'boat_tour', fishing_charter: 'fishing_charter', jet_skis_rental: 'jet_ski_rental', canoe_and_kayak_hire_service: 'paddle_rental' };
const CAR_STYLE: Record<string, string> = { limo_service: 'limousine', town_car_service: 'chauffeur', airport_shuttle: 'airport_transfer' };

// brands with their own booking systems, and firms that run them by the hundred: not small, not local
const CHAIN = /\b(marriott|courtyard|fairfield|residence inn|towneplace|springhill|sheraton|westin|delta hotels?|four points|aloft|le germain|ritz|w hotel|moxy|autograph|hilton|hampton (inn|suites?)|double ?tree|homewood|home2|embassy suites|tru by|curio|holiday inn|crowne plaza|staybridge|candlewood|intercontinental|hotel indigo|ihg|voco|best western|surestay|comfort (inn|suites?|hotel)|quality (inn|suites?|hotel)|clarion|sleep inn|econo ?lodge|rodeway|cambria|mainstay|ascend|choice hotels?|wyndham|ramada|day'?s inn|super ?8|travelodge|howard johnson|microtel|la quinta|baymont|hawthorn|knights inn|hyatt|andaz|novotel|ibis|sofitel|fairmont|pullman|accor|mercure|radisson|country inn (&|and) suites|park inn|sandman|signature sandman|coast hotels?|red roof|motel ?6|studio ?6|extended stay|four seasons|shangri|st\.? regis|canad inns|super 8|monte carlo inns?|sonder|vacasa|great wolf|club med|trump|hotel x|chelsea hotel|premiere? executive|oakwood|canalta|pomeroy|best value inn|embarc|premiere suites|executive suites by|civeo|canadas best|sonesta|thriftlodge|parks? inn)\b/i;
const CHAIN_SITE = /(^|\.)(marriott|hilton|ihg|wyndhamhotels|choicehotels|bestwestern|hyatt|accor|radissonhotels|fairmont|sandmanhotels|coasthotels|canadinns|motel6|redroof|extendedstayamerica|fourseasons|sonder|vacasa|motel-6|super8|daysinn|ramada|travelodge|staybridge|holidayinn|marriotthotels|novotel|ibis)\.[a-z.]+$/i;
// addresses that are somebody else's page about the business: never its own website
const NOT_OWN_SITE = /(^|\.)(airbnb|abnb|vrbo|homeaway|booking|expedia|hotels|tripadvisor|kijiji|facebook|instagram|google|goo|yelp|linktr|tiktok|youtube|twitter|x|linkedin|agoda|kayak|trivago|hostelworld|yellowpages|canpages|foursquare|wikipedia|flipkey|houfy|cottagesincanada|cottagerental|ontariocottagerentals|business\.site|glampinghub|hipcamp|gowithguide|getmyboat|boatsetter|fishingbooker|viator|getyourguide|groupon|eventective|weddingwire|theknot|bnbfinder|bbcanada|bedandbreakfast|reservationcounter|hotelplanner|guestreservations|roomkey|priceline|hotelscombined|apartments|rentals|zumper|padmapper|wa|bit|calendly|square|eventbrite)\.(com|ca|gl|ee|me|org|net|co|app|site|ly|fr|be|page)(\.[a-z]+)?$/i;

const NOT_STAY = /#\d+|\b(apartments?|appartements?|condos?|condominiums?|towers?|co-?op(erative)?s?|residences? (universitaires?|halls?)|student|dorm\w*|university|universit[eé]|college|coll[eè]ge|housing|habitation|retirement|retraite|seniors?|a[iî]n[eé]s|nursing|long[- ]term care|shelter|refuge (pour|des)|rehab|recovery|hospice|homes? for|group home|realt(y|or|ors)|real estate|immobilier|immobili[eè]re|property management|properties|developments?|construction|builders?|homes? (inc|ltd)|contracting|campgrounds?|camping|rv park|trailer park|parc de maisons|provincial park|national park|parks? canada|scouts?|bible camp|summer camp|camp de jour|church|ministr(y|ies)|monast\w+|legion|masonic|freemason|odd ?fellows|elks|moose lodge|lions club|kinsmen|kennels?|pets?|dogs?|cats?|canine|animal|pension canine|salon|catering|agricultur\w*|estates?|communities|sant[eé]|salvation army|hydro|foffano|storage|entreposage|parking|for sale|[aà] vendre|sales|supply|supplies|furniture|cleaning|maintenance|consult\w*|insurance|mortgage|travel agency|voyages|laundry|office|warehouse|tiny homes?|modular|cabinets?|cabinetry|windows|doors|log homes|rent to own|landlord|hospital|clinic|health|medical|dental|school|[eé]cole|academy|museum|mus[eé]e|library|gym|fitness|foundation|fondation|society|association|christian (family|camp|retreat)|intervarsity|day camp|union (local|club)|patients|cancer|lodge no|nunavik|performing arts|city of|village of|(first|cree) nation|entertainment|corp|mfg|equipment|parties|reservations|scrap|y[wm]ca|athletic)\b/i;
// a pub or a spa with rooms says so in its name; without a stay word it is only a pub or a spa
const STAY_SAYS = /\b(inns?|motels?|h[oô]tels?|auberges?|g[iî]tes?|lodges?|lodging|resorts?|b ?(&|and|n) ?b|bnb|bed (&|and|n) breakfast|guest ?(house|home|room)s?|cottages?|chalets?|cabins?|cabanes?|cabines?|villas?|retreats?|get ?aways?|escapes?|vacations?|vacances|hostels?|suites?|stays?|houseboats?|glamping|yurts?|yourtes?|d[oô]mes?|domaine|manoir|manor|h[eé]bergements?|pourvoirie|outfitters?|accommodations?|beach house|tree ?house|farm|ranch|rentals?|locations?|maison|camps?|homestay|hideaway|haven|shores?|bunkies?)\b/i;
const SOFT_NOT_STAY = /\b(spa|restaurant|pub|tavern|bar|grill|pizz\w+|cafe|caf[eé]|banquet|liquor|casino|golf|yoga|bakery|market|grocery|saloon|village|hall|residences?)\b/i;
const NEEDS_STAY_WORD = new Set(['stay', 'vacation_rental', 'cottage', 'cabin', 'resort']);
const DOUBT_STAY = /\b((centre de )?ski (hill|et|mont)|centre de ski|holdings|concrete|ballroom|owners group|management inc|nordic cent(re|er)|fishing charters|airport|convention|conference|downtown inn|corporate|furnished|long[- ]term|monthly|weekly|rooms? for rent|private room|basement|studio|unit \d+|suite \d+|\d+ ?bed(room)?s?|sleeps \d+|bdrm|near |steps to|minutes? (to|from))\b|[!|]|https?:|\d{4,}/i;
// Small stays only (the owner's rule for Boook). The map gives no room count, so these come back with listed false: groups and
// known big resorts everywhere, and in a city or a big resort town every hotel that does not call itself something small.
const LARGE = /\b(alt hotel|h[oô]tels? alt|germain h[oô]tels|grand times|sutton place|omni|kimpton|pan pacific|pinnacle hotel|prestige|rodd|stonebridge hotel|nobu|hard rock|bw signature|tribute portfolio|worldhotels|executive (plaza|hotel)|home inn|magnuson|vantage inns?|canvas moncton|clique hotels?|h[oô]tels? universel|imp[eé]ria h[oô]tel|(h[oô]tel|suites) le dauphin|welcominns|capital suites|grand hotel times|legacy (hotel|collection)|sunset resorts|trendwest|casino|deerhurst|blue mountain resort|est[eé]rel resort|harrison hot springs resort|digby pines|hecla|predator ridge|crown isle|big white ski|temple gardens|nottawasaga (inn )?resort|nottawasaga inn|hockley valley|horseshoe (valley )?resort|white oaks|kingbridge|delawana|manoir des sables|cobble beach|naturally pacific|falls avenue)\b/i;
const BIG_TOWN = new Set(('toronto,north york,scarborough,etobicoke,york,east york,mississauga,brampton,markham,vaughan,richmond hill,oakville,burlington,newmarket,oshawa,ottawa,gatineau,hamilton,london,kitchener,waterloo,cambridge,guelph,windsor,'
  + 'niagara falls,st catharines,barrie,kingston,sudbury,greater sudbury,thunder bay,montreal,laval,longueuil,brossard,boucherville,terrebonne,quebec,quebec city,lancienne-lorette,levis,saguenay,sherbrooke,trois-rivieres,mont-tremblant,'
  + 'vancouver,north vancouver,west vancouver,burnaby,richmond,surrey,coquitlam,langley,abbotsford,victoria,nanaimo,kelowna,kamloops,whistler,calgary,edmonton,red deer,lethbridge,banff,canmore,jasper,wood buffalo,winnipeg,regina,saskatoon,halifax,moncton,saint john,fredericton,charlottetown,st johns').split(','));
const SAYS_SMALL = /\b(inns?|motels?|auberges?|g[iî]tes?|lodges?|b ?(&|and|n) ?b|bnb|bed (&|and|n) breakfast|guest ?(house|home|room)s?|cottages?|chalets?|cabins?|cabanes?|villas?|houses?|maison|hostels?|manor|boutique|petit|camps?|farm|ranch|homestay|retreat|glamping|yurts?|d[oô]mes?|houseboats?)\b/i;
const flat = (x: string) => x.toLowerCase().normalize('NFKD').replace(/[^a-z -]/g, '');
const large = (name: string, style: string, town: string | null) => LARGE.test(name) || (['hotel', 'resort', 'stay'].includes(style) && BIG_TOWN.has(flat(town ?? '')) && !SAYS_SMALL.test(name));
// "105 West Lodge Ave" and "48 King West" are where something is, not what it is called
const STREET = '(street|st|avenue|ave|road|rd|boulevard|blvd|drive|dr|crescent|cres)', SIDE = '( (e|w|n|s|east|west|north|south|est|ouest|nord|sud))?';
const ADDRESS = new RegExp(`^\\d+[a-z]? ([\\w'.-]+ ){1,4}${STREET}\\b|^\\d+ (rue|av\\.?|avenue|boul\\.?|chemin)\\b|^\\d+ [\\w'.-]+ (east|west|north|south|est|ouest|nord|sud)$|^([\\w'.-]+ ){1,3}${STREET}\\.?${SIDE}$`, 'i');
const NAMED = /\b(inns?|motels?|hotels?|b ?(&|and|n) ?b|bed (&|and|n) breakfast|guest ?house|suites?|cottages?|cabins?)\b| on /i;
const isAddress = (name: string) => ADDRESS.test(name) && !NAMED.test(name);
const NOT_BOAT = /\b(draft\w*|drawing|design\w*|blueprint|architect\w*|engineering|cad|dessin\w*|museum|historic\w*|canals?|sales|dealer\w*|repairs?|mechanic\w*|upholstery|storage|entreposage|transport|haul\w*|detailing|surveyors?|insurance|lifts?|docks?( |$)|trailers?|parts|supply|supplies|yacht club|rowing|dragon ?boat|sailing club|canoe club|paddling club|club nautique|club de cano\w*|coast guard|ferry|ferries|traversier|cruise lines?|school|[eé]cole|restaurant|bar|church|association|society|league|squadron|manufactur\w*|builders?|boat works|boatworks|covers?|tops|shrink ?wrap|licen[cs]\w*|cannabis|dispensary|navy league|sea cadets?|condos?|real estate|brokers?|brokerage|factory|training|kits?|kayak club|centre de p[eê]che|ice (fishing|huts?))\b/i;
const BOAT_SAYS = /\b(boats?|bateaux?|yachts?|charters?|cruises?|croisi[eè]res?|sail\w*|voile|pontoons?|ponton|houseboats?|jet ?skis?|sea-?doos?|motomarines?|waverunners?|watercraft|watersports?|water ?sports|kayaks?|canoes?|canots?|paddle\w*|sup|rafts?|rafting|fishing|p[eê]che|marine|marina|nautique|whale|baleines?|tubing|wake\w*|surf\w*|adventures?|aventures?|excursions?|tours?|outfitters?|rentals?|location|lake|lac|river|rivi[eè]re|ocean|sea|bay|harbou?r|island)\b/i;
const JET_SAYS = /\b(jet[- ]?skis?|sea-?doos?|motomarines?|waverunners?|wave runners?|personal watercraft|pwc)\b/i;
const CAR_SAYS = /\b(limo\w*|limousines?|chauffeur\w*|black car|town ?cars?|executive (car|cars|transportation|sedan|travel)|car service|private (driver|transport\w*|car)|airport (transfers?|limo\w*|taxi|shuttle|car|service|transportation|sedan|flat rate)|livery|coach|navette|party bus|luxury (transport\w*|car service|ride|rides)|suv service|sedan service|transfers?|vip)\b/i;
const NOT_CHAUFFEUR = /\b(parking|park ?'?n|valet|car rental|rent[- ]a[- ]car|auto rental|school|driving (school|lessons)|repair|sales|dealer\w*|detailing|wash|tow\w*|movers?|moving|truck\w*|freight|cargo|courier|logistics|warehouse|ambulance|medical|funeral|greyhound|via rail|go transit|transit|terminal|airline|airport$|museum|insurance|software|hotel|inn|suites?|tint\w*|limousine manufactur\w*|photo ?booth|dj|flowers?|bakery)\b/i;
// businesses the map files elsewhere: the name must say what they rent, and their own website must prove it
const BOAT_ELSEWHERE = new Set(['paddleboarding_center', 'rafting_kayaking_area', 'sport_equipment_rental', 'rental_service', 'tour_operator', 'travel_service', 'travel_agent', 'boat_service', 'water_sport', 'sports_and_recreation', 'travel_and_transportation', 'fishing_club', 'sightseeing_tour', 'surfing', 'sailing', 'outdoor_store', 'sport_or_fitness_facility', 'hunting_and_fishing_store', 'arts_and_entertainment', 'professional_service']);
const BOAT_CLEAR = /\b((boats?|yachts?|pontoons?|kayaks?|canoes?|paddle ?boards?|sup|jet[- ]?skis?|sea-?doos?|houseboats?|sail(ing|boats?)|whale|fishing|rafting|water ?sports?|charters?|marine) (\w+ )?(rentals?|tours?|charters?|cruises?|adventures?|excursions?|outfitters?|guid(es?|ing|ed)|co|company|watching)|jet[- ]?skis?|sea-?doos?|(yacht|boat|sailing) charters?|houseboats?|rafting|croisi[e\u00e8]res?|excursions? de p[e\u00ea]che|location (de )?(bateaux?|pontons?|kayaks?|canots?|motomarines?))\b/i;
const NOT_ON_WATER = /\b(voyages?|travel|vacations?|expedia|floor\w*|tickets?|bus|coach|air|aviation|helicopter|jet charter|flights?|airlines?|church|tackle|bait|taxidermy|hunting|academy|lessons?|charter (bus|coach|school)|accountants?)\b/i;
const CAR_ELSEWHERE = new Set(['travel_and_transportation', 'taxi_service', 'travel_service', 'travel_agent', 'professional_service', 'wedding_planning', 'party_and_event_planning', 'wine_tour', 'tour_operator', 'airport_terminal', 'airport', 'public_transit_facility_or_service', 'transportation_service', 'rental_service', 'b2b_service', 'event_technology_service', 'car_rental_service', 'automotive_service']);
const CAR_CLEAR = /\b(limo|limos|limousines?|chauffeur\w*|black car|airport (transfers?|limo|transportation)|party bus|executive (transport\w*|car service|cars)|luxury transport\w*)\b/i;
const CARS_ONLY = /\b(car|auto|van|truck|exotic|vehicle|automobile|rv|motorcycle|scooter) (rentals?|hire|leasing|location)\b|\brent[- ]a[- ](car|wreck|van)\b|\blocation d'autos?\b/i;

const host = (u: string): string => { try { return new URL(/^https?:/i.test(u) ? u : `http://${u}`).hostname.toLowerCase().replace(/^www\./, ''); } catch { return ''; } };
/** A website as it was written, or null when a browser could open another host than a person reads: a name or password before an @, a
 *  backslash, a space, a number for a name. Names with accents come back in their web form. The database asks the same (app.biz_claim_host). */
export function plainSite(u: string | null | undefined): string | null {
  const t = (u ?? '').trim();
  if (!t || /[\s\\\u0000-\u001f]/.test(t)) return null;
  try {
    const x = new URL(/^https?:\/\/[^/]/i.test(t) ? t : `https://${t}`);
    if (x.username || x.password || /^[^/?#]*@/.test(t.replace(/^https?:\/\//i, '')) || !/^([a-z0-9-]+\.)+[a-z][a-z0-9-]*\.?$/.test(x.hostname)) return null;
    return /^[!-~]+$/.test(t) ? t : x.href;
  } catch { return null; }
}
// what advertisers add to an address: it never says which page it is
const TRACKING = /^(utm_\w+|gclid|gbraid|wbraid|dclid|fbclid|msclkid|yclid|y_source|mc_[ce]id|_ga)$/i;
/** Goes up when the rules in this file learn more. */
const PICK = 2;
/** What an import remembers of a map release: also the rules it was read with, so that better rules read the same release once more. */
export const readMark = (release: string): string => `${release}-${PICK}`;
/** The business's own website, or null when the address is a booking site, a directory or a social page. The page and what follows the
 * ? stay: `portal/?shop=5` is one shop at a portal, and its front page would say that the portal is the shop's own. An address that is
 * too long to keep becomes the front page with a lone ?, which is never read as a whole domain (app.biz_claim_path). */
export function ownSite(urls: readonly string[] | null | undefined): string | null {
  for (const u of urls ?? []) {
    const h = host(u);
    if (!plainSite(u) || !h || !h.includes('.') || /^[\d.]+$/.test(h) || h.length > 100 || NOT_OWN_SITE.test(h) || CHAIN_SITE.test(h)) continue;
    try {
      const x = new URL(/^https?:/i.test(u) ? u : `http://${u}`); if (x.port) continue;
      for (const k of [...x.searchParams.keys()]) if (TRACKING.test(k)) x.searchParams.delete(k);
      const at = `${x.protocol}//${x.hostname}`, rest = x.pathname + x.search + x.hash;
      return at.length + rest.length <= 240 ? at + rest : `${at}/?`;
    } catch { continue; }
  }
  return null;
}
const REGION: Record<string, string> = { ontario: 'ON', quebec: 'QC', 'québec': 'QC', 'british columbia': 'BC', alberta: 'AB', manitoba: 'MB', saskatchewan: 'SK', 'nova scotia': 'NS', 'new brunswick': 'NB', 'prince edward island': 'PE', 'newfoundland and labrador': 'NL', newfoundland: 'NL', nf: 'NL', pq: 'QC', yukon: 'YT', 'northwest territories': 'NT', nunavut: 'NU' };
const CA_REGIONS = new Set(['ON', 'QC', 'BC', 'AB', 'MB', 'SK', 'NS', 'NB', 'PE', 'NL', 'YT', 'NT', 'NU']);
const POSTAL_REGION: Record<string, string> = { A: 'NL', B: 'NS', C: 'PE', E: 'NB', G: 'QC', H: 'QC', J: 'QC', K: 'ON', L: 'ON', M: 'ON', N: 'ON', P: 'ON', R: 'MB', S: 'SK', T: 'AB', V: 'BC', Y: 'YT' };
/** The province code from what the map wrote, else from the postal code's first letter, else null. */
export function regionOf(region: string | null | undefined, postcode: string | null | undefined): string | null {
  const r = (region ?? '').replace(/^CA-/, '').trim();
  const code = CA_REGIONS.has(r.toUpperCase()) ? r.toUpperCase() : REGION[r.toLowerCase()];
  return code ?? POSTAL_REGION[(postcode ?? '').trim().charAt(0).toUpperCase()] ?? null;
}

// "Dog Lake Resort" and "Church Street Inn" are named after places
const PLACE_NAME = /\b[\w'-]+ (lake|river|bay|beach|creek|street|st|avenue|ave|road|rd|island|point|cove|harbou?r|falls|hill|mountain|springs?)\b/gi;
const clean = (s: string | null | undefined) => (s ?? '').split(' | ')[0]!.replace(/[\u0000-\u001f\u007f<>*\u2122\u00ae]/g, ' ').replace(/[\u2013\u2014]/g, '-').replace(/\s+/g, ' ').trim();

/** "toronto" and "TORONTO" are Toronto. */
const townName = (t: string) => (t === t.toLowerCase() || (t === t.toUpperCase() && t.length > 3) ? t.toLowerCase().replace(/(^|[\s-])(\p{L})/gu, (_, a: string, b: string) => a + b.toUpperCase()) : t.charAt(0).toUpperCase() + t.slice(1));
export function pickLocal(p: OverturePlace, opts: { minConfidence?: number } = {}): LocalBusiness | null {
  const name = clean(p.names?.primary), cat = p.taxonomy?.primary ?? '', a = p.addresses?.[0];
  if (name.length < 3 || name.length > 90 || (p.operating_status && p.operating_status !== 'open')) return null;
  const sites = p.websites ?? [];
  if (CHAIN.test(name.replace(PLACE_NAME, ' ')) || sites.some((u) => CHAIN_SITE.test(host(u)))) return null;
  let kinds: SupplyKind[], style: string, sure = true, canAsk = false;
  if (STAY_STYLE[cat]) {
    if (NOT_STAY.test(name.replace(PLACE_NAME, ' '))) return null;
    kinds = ['stay']; style = STAY_STYLE[cat]!;
    const says = STAY_SAYS.test(name);
    if (!says && SOFT_NOT_STAY.test(name)) return null;
    // a big hotel, an address or an odd name stays out whatever its site says; a plain name without a stay word may be asked
    canAsk = !DOUBT_STAY.test(name) && !isAddress(name) && !large(name, style, clean(a?.locality));
    sure = canAsk && (says || !NEEDS_STAY_WORD.has(style));
  } else if (BOAT_STYLE[cat] || cat === 'marina' || (BOAT_ELSEWHERE.has(cat) && BOAT_CLEAR.test(name) && !NOT_ON_WATER.test(name))) {
    if (NOT_BOAT.test(name)) return null;
    const known = !!BOAT_STYLE[cat] || (cat === 'marina' && /\brentals?|location\b/i.test(name));
    style = BOAT_STYLE[cat] ?? (cat === 'marina' && !known ? 'marina' : /charter/i.test(name) ? 'boat_charter' : /tour|cruise|croisi|whale|excursion/i.test(name) ? 'boat_tour' : /kayak|canoe|canot|paddle|raft|\bsup\b/i.test(name) ? 'paddle_rental' : 'boat_rental');
    const jet = JET_SAYS.test(name) || cat === 'jet_skis_rental';
    kinds = jet ? (/\bboats?|pontoons?|yachts?\b/i.test(name) ? ['boat', 'jet_ski'] : ['jet_ski']) : ['boat'];
    // the map files drafting offices under canoe hire: the name must say water
    if (cat === 'canoe_and_kayak_hire_service' && !BOAT_SAYS.test(name)) return null;
    sure = known && BOAT_SAYS.test(name); canAsk = true;
  } else if (CAR_STYLE[cat] || (CAR_ELSEWHERE.has(cat) && CAR_CLEAR.test(name))) {
    if (NOT_CHAUFFEUR.test(name) || CARS_ONLY.test(name)) return null;
    kinds = ['chauffeur']; style = CAR_STYLE[cat] ?? 'limousine'; sure = CAR_SAYS.test(name) && (!!CAR_STYLE[cat] || cat === 'taxi_service'); canAsk = true;
    if (cat === 'town_car_service' && !sure) return null;
  } else return null;
  const region = regionOf(a?.region, a?.postcode);
  if (!region || (a?.country && a.country !== 'CA')) return null;
  const website = ownSite(sites), phone = p.phones?.[0] ?? null, confidence = p.confidence ?? 0, town = townName(clean(a?.locality)).slice(0, 80) || null;
  // listed: the map is sure that the place exists, its name fits, and a visitor can check it on its own website
  // (a stay with no website of its own must at least say in its name that it is one: the map files ski hills and ballrooms as hotels)
  const listed = sure && confidence >= (opts.minConfidence ?? 0.6) && !!town && (website ? true : !!phone && (kinds[0] !== 'stay' || STAY_SAYS.test(name)));
  const ask = !listed && canAsk && !!website && !!town && confidence >= 0.2;
  const email = (p.emails ?? []).map((e) => e.trim().toLowerCase()).find((e) => /^[^\s@<>"']+@[^\s@]+\.[a-z]{2,}$/.test(e)) ?? null;
  return { id: p.id, name, kinds, style, listed, ask, confidence: Math.round(confidence * 100) / 100, street: clean(a?.freeform).slice(0, 160) || null, town, region, country: 'CA', postcode: a?.postcode?.trim() || null, lat: p.lat, lng: p.lng, website, phone, email };
}

/** No hotel chain and no big resort, by its name (for a register that gives the number of rooms itself). */
export const smallStayName = (name: string): boolean => !CHAIN.test(name.replace(PLACE_NAME, ' ')) && !LARGE.test(name);

/** One row a business: the same phone, or the same website in the same town, is the same business. The surer row stays. */
export function dedupe(rows: readonly LocalBusiness[]): LocalBusiness[] {
  const seen = new Set<string>(), out: LocalBusiness[] = [];
  for (const r of [...rows].sort((a, b) => Number(b.listed) - Number(a.listed) || Number(b.ask) - Number(a.ask) || b.confidence - a.confidence || a.id.localeCompare(b.id))) {
    const plain = (x: string) => x.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]/g, '');
    const phone = (r.phone ?? '').replace(/\D/g, '').slice(-10), town = plain(r.town ?? ''), k0 = r.kinds[0];
    // a phone shared by two kinds (a lodge that also rents boats) stays two businesses
    const keys = [phone.length === 10 ? `p:${k0}:${phone}` : '', r.website ? `w:${k0}:${host(r.website)}:${town}` : '', `n:${k0}:${plain(r.name)}:${town}`].filter(Boolean);
    if (keys.some((k) => seen.has(k))) continue;
    keys.forEach((k) => seen.add(k)); out.push(r);
  }
  return out;
}
