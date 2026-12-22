import { MediaTab } from "@/lib/types";
import { buildDiscEntries, normalizeCaseType } from "@/lib/collector-utils";

export const TAB_LABELS: Record<string, string> = {
  movies: "Movies",
  "music-films": "Music Media",
  cds: "CDs",
  games: "Games",
};

// Maps CLZ / Blu-ray.com / common CSV headers → our DB columns
const COLUMN_MAP: Record<string, string> = {
  title: "title",
  name: "title",
  "movie title": "title",
  movie: "title",
  release: "title",
  "release title": "title",
  "original title": "title",
  "album title": "title",
  "book title": "title",
  "game title": "title",
  year: "year",
  "movie release year": "year",
  "theatrical year": "year",
  "original release year": "year",
  "release year": "year",
  released: "year",
  "blu-ray release year": "_package_year",
  "bluray release year": "_package_year",
  "physical release year": "_package_year",
  "package release year": "_package_year",
  "package year": "_package_year",
  "disc release year": "_package_year",
  format: "format",
  media: "format",
  "video format": "format",
  edition: "edition",
  version: "edition",
  "edition/notes": "_edition_notes",
  "edition notes": "_edition_notes",
  source: "_source",
  "digital source": "_digital_source",
  "library source": "_digital_source",
  "digital library": "_digital_source",
  genre: "genre",
  genres: "genre",
  rating: "rating",
  "my rating": "rating",
  notes: "notes",
  comments: "notes",
  "sort title": "sort_title",
  "index title": "sort_title",
  barcode: "_barcode",
  upc: "_barcode",
  ean: "_barcode",
  "upc/ean": "_barcode",
  "ean/upc": "_barcode",
  "upc (barcode)": "_barcode",
  // External IDs — carry exact identity so posters/metadata resolve by ID
  // instead of fuzzy title search. CLZ can export these columns.
  tmdb: "_tmdb_id",
  "tmdb id": "_tmdb_id",
  tmdbid: "_tmdb_id",
  "tmdb url": "_tmdb_id",
  themoviedb: "_tmdb_id",
  "themoviedb id": "_tmdb_id",
  "tmdb series id": "_tmdb_series_id",
  "series tmdb id": "_tmdb_series_id",
  "tmdb tv id": "_tmdb_series_id",
  imdb: "_imdb_id",
  "imdb id": "_imdb_id",
  imdbid: "_imdb_id",
  "imdb url": "_imdb_id",
  "running time": "_running_time",
  runtime: "_running_time",
  "run time": "_running_time",
  "no. of discs/tapes": "_disc_count",
  discs: "_disc_count",
  "disc count": "_disc_count",
  "audio tracks": "_audio_tracks",
  audio: "_audio_tracks",
  quantity: "_quantity",
  qty: "_quantity",
  subtitles: "_subtitles",
  director: "_director",
  directors: "_director",
  studio: "_studio",
  studios: "_studio",
  distributor: "_distributor",
  distributors: "_distributor",
  country: "_country",
  countries: "_country",
  region: "_region",
  regions: "_region",
  "region code": "_region",
  "aspect ratio": "_aspect_ratio",
  aspect: "_aspect_ratio",
  ratio: "_aspect_ratio",
  "case type": "_case_type",
  case: "_case_type",
  slipcover: "_slipcover",
  "slip cover": "_slipcover",
  slip: "_slipcover",
  tagline: "_tagline",
  tags: "_tags",
  "user tags": "_tags",
  "purchase price": "_purchase_price",
  price: "_purchase_price",
  cost: "_purchase_price",
  "purchase date": "_purchase_date",
  bought: "_purchase_date",
  acquired: "_purchase_date",
  store: "_purchase_location",
  location: "_purchase_location",
  // Additional Blu-ray.com / Spreadsheet headers
  "country code": "_country",
  asin: "_asin",
  casing: "_case_type",
  memorabilia: "_memorabilia",
  "blu-ray discs": "_bluray_discs",
  "bluray discs": "_bluray_discs",
  "dvd discs": "_dvd_discs",
  "4k discs": "_4k_discs",
  "uhd discs": "_4k_discs",
  "digital copy": "_digital_copy",
  "digital code": "_digital_copy",
  "digital copy status": "_digital_code_status",
  "digital status": "_digital_code_status",
  "digital code status": "_digital_code_status",
  "digital redeemed": "_digital_code_status",
  "digital code redeemed": "_digital_code_status",
  "digital platform": "_digital_code_platform",
  "digital service": "_digital_code_platform",
  "redemption service": "_digital_code_platform",
  "redeemed where": "_digital_code_platform",
  "redeemed at": "_digital_code_platform",
  "digital-on-disc": "_digital_copy_type",
  "digital on disc": "_digital_copy_type",
  "digital copy disc": "_digital_copy_type",
  "digital disc": "_digital_copy_type",
  "date added": "_date_added",
  added: "_date_added",
  watched: "_watched",
  comment: "notes",
  retailer: "_purchase_location",
  "price comment": "_price_comment",
  "price comments": "_price_comment",
  "missing discs": "_missing_discs",
  "missing disc": "_missing_discs",
  "missing discs / notes": "notes",
  "missing discs / condition notes": "notes",
  "studio / distributor": "_studio",
  "barcode / upc": "_barcode",
  // CLZ Music Collector columns
  artist: "_artist",
  label: "_label",
  tracks: "_tracks",
  length: "_length",
  "cat. number": "_catalog_number",
  "cat number": "_catalog_number",
  "catalog number": "_catalog_number",
  "catalog no": "_catalog_number",
  subtitle: "_subtitle",
  live: "_live",
  rare: "_rare",
  "vinyl color": "_vinyl_color",
  packaging: "_packaging",
  "package/sleeve condition": "_package_condition",
  "image files": "_image_files",
  "cover front": "_cover_front",
  "cover back": "_cover_back",
  "clz albumid": "_clz_album_id",
  "clz discid": "_clz_disc_id",
  // CLZ Games columns
  platform: "_platform",
  platforms: "_platform",
  developer: "_developer",
  publisher: "_publisher",
  condition: "_condition",
  completed: "_completed",
  "sound/music": "_sound_music",
  "multiplayer support": "_multiplayer_support",
  "release date": "_release_date",
  language: "_language",
  links: "_links",
};

/**
 * Phrases that identify a title as a multi-film box set.
 *
 * Matched with word boundaries against the *normalized* title (lowercase,
 * punctuation stripped). Bare substrings are deliberately avoided: the previous
 * keyword list held "set", "pack" and "saga", which matched inside ordinary
 * words and ordinary titles — "Sunset Boulevard", a "Neo-pack/Digipack"
 * packaging note, "Furiosa: A Mad Max Saga" — and those discs were then deleted
 * from the user's imported collection.
 *
 * normalizeTitle() strips hyphens without inserting a space, so "3-Movie
 * Collection" arrives as "3movie collection"; the numeric patterns below match
 * both spellings.
 */
const BOX_SET_PATTERNS: RegExp[] = [
  /\b(trilogy|quadrilogy|quadrology|pentalogy|anthology)\b/,
  /\bcollections?\b/,
  /\bbox\s?sets?\b/,
  /\b(gift|movie|film|dvd|bluray)\s?sets?\b/,
  /\bcomplete (series|seasons?|saga|adventures|works|filmography)\b/,
  /\b\d+\s*-?\s*(film|movie|feature|disc)s?\b/,
  /\b(double|triple|quadruple)\s+features?\b/,
  /\bfilm\s+favou?rites\b/,
  /\bmulti\s?(film|movie|feature)\b/,
];

/** Packaging words. A "/" between two of these describes a case, not two films. */
const PACKAGING_WORD_PATTERN =
  /\b(digipack|digipak|digibook|neopack|steelbook|slipcover|slipcase|slipbox|amaray|keepcase|snapcase|booklet|packaging|mediabook|fold\s?out)\b/;

function matchesBoxSetPhrase(normalizedTitle: string): boolean {
  return BOX_SET_PATTERNS.some((re) => re.test(normalizedTitle));
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Whole-phrase containment on normalized titles.
 *
 * Substring matching found "her" inside "the shepherd" and "rio" inside
 * "priority", manufacturing box-set "contents" out of unrelated films.
 */
function containsTitlePhrase(haystack: string, needle: string): boolean {
  if (!needle) return false;
  return new RegExp(`(?:^|\\s)${escapeRegExp(needle)}(?:\\s|$)`).test(haystack);
}

/**
 * A title short enough to appear coincidentally inside a longer one ("Up",
 * "Heat", "Rio") is not usable evidence of box-set membership on its own.
 */
function isUsableContentTitle(normalizedTitle: string): boolean {
  if (normalizedTitle.length < 3) return false;
  const words = normalizedTitle.split(" ").filter(Boolean);
  return words.length >= 2 || normalizedTitle.length >= 6;
}

const ALIEN_TITLES = ["alien", "aliens", "alien3", "alien 3", "alien resurrection", "alien³"];
const ALIEN_EDITIONS = ["special edition", "collector's edition", "collectors edition"];

const TV_ORDINAL_WORDS: Record<string, number> = {
  first: 1, second: 2, third: 3, fourth: 4, fifth: 5, sixth: 6,
  seventh: 7, eighth: 8, ninth: 9, tenth: 10, eleventh: 11, twelfth: 12,
  thirteenth: 13, fourteenth: 14, fifteenth: 15, sixteenth: 16,
  seventeenth: 17, eighteenth: 18, nineteenth: 19, twentieth: 20,
};
const TV_CARDINAL_WORDS: Record<string, number> = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8,
  nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14,
  fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20,
};

export type TvDetection = {
  // "tv-season" for a single season; "tv" for a whole-show/complete-series/range box.
  mediaType: "tv" | "tv-season";
  contentType: "tv" | "tv_season";
  showName: string;
  seasonNumber?: number;
};

// Parse a token that follows the word "season" into a number: "1", "one", "3rd".
function seasonTokenToNumber(token: string): number | null {
  const t = token.toLowerCase().replace(/[.,].*$/, "");
  const digits = t.match(/^(\d+)(?:st|nd|rd|th)?$/);
  if (digits) return parseInt(digits[1], 10) || null;
  return TV_CARDINAL_WORDS[t] ?? TV_ORDINAL_WORDS[t] ?? null;
}
// Parse a token that precedes the word "season": "third", "3rd".
function ordinalTokenToNumber(token: string): number | null {
  const t = token.toLowerCase();
  const ord = t.match(/^(\d+)(?:st|nd|rd|th)$/);
  if (ord) return parseInt(ord[1], 10) || null;
  return TV_ORDINAL_WORDS[t] ?? null;
}

/**
 * Detect whether an imported title/edition describes TV rather than a movie,
 * so it can be routed to the TV tab on import.
 *
 * Deliberately STRICTER than the edge function's parseTvIndicator: a bare
 * "<words> Season <n>" is NOT treated as TV unless a delimiter (": - –") or a
 * strong TV marker (complete / series / vol / episodes) is present. Misfiling a
 * movie into the TV tab is worse than leaving a season under movies, and movie
 * franchises like "Open Season 2" / "Open Season: Scared Silly" otherwise
 * collide with the season pattern.
 */
export function detectTvFromTitle(rawTitle: string, edition?: string | null): TvDetection | null {
  const title = (rawTitle || "").trim();
  if (!title) return null;
  const cleanShow = (value: string) => value.trim().replace(/[:\-–\s]+$/g, "").trim();
  const season = (showName: string, seasonNumber: number): TvDetection =>
    ({ mediaType: "tv-season", contentType: "tv_season", showName: cleanShow(showName), seasonNumber });
  const whole = (showName: string): TvDetection =>
    ({ mediaType: "tv", contentType: "tv", showName: cleanShow(showName) });

  let m: RegExpMatchArray | null;

  if ((m = title.match(/^(.+?)\s*[:\-–]?\s*(?:the\s+)?complete\s+series\b/i))) return whole(m[1]);
  if ((m = title.match(/^(.+?)\s*[:\-–]?\s*mini[-\s]?series\b/i))) return whole(m[1]);

  // Season range ("Seasons 1-3") — requires the plural/"seasons" marker.
  if ((m = title.match(/^(.+?)\s*[:\-–]?\s*seasons?\s*(\d+)\s*[-–]\s*(\d+)\b/i))) {
    const from = parseInt(m[2], 10), to = parseInt(m[3], 10);
    if (from && to && to >= from) return whole(m[1]);
  }

  // Delimiter + "Season <n|word|ordinal>" ("24: Season 1", "The Smurfs: Season One").
  if ((m = title.match(/^(.+?)\s*[:\-–]\s*(?:the\s+)?(?:complete\s+)?season\s+([\w]+)\b/i))) {
    const n = seasonTokenToNumber(m[2]);
    if (n) return season(m[1], n);
  }
  // Delimiter + "<ordinal> Season" ("Sliders - Third Season", "...: Complete 3rd Season").
  if ((m = title.match(/^(.+?)\s*[:\-–]\s*(?:the\s+)?(?:complete\s+)?(\w+)\s+season\b/i))) {
    const n = ordinalTokenToNumber(m[2]);
    if (n) return season(m[1], n);
  }
  // No delimiter, but an explicit multi-disc/volume/episode marker makes it TV
  // ("Stargate SG-1 Season 1, Vol. 1: Episodes 1-3").
  if (/\b(?:vol\.?|volume|episodes?|discs?)\b/i.test(title)
      && (m = title.match(/^(.+?)\s+season\s+(\w+)/i))) {
    const n = seasonTokenToNumber(m[2]);
    if (n) return season(m[1].replace(/\s+season$/i, ""), n);
  }

  // CLZ often marks TV only in the edition field ("The Complete Season 1").
  const ed = (edition || "").trim();
  if (ed) {
    if ((m = ed.match(/(?:the\s+)?complete\s+season\s*(\d+)\b/i) || ed.match(/^season\s+(\w+)\b/i))) {
      const n = seasonTokenToNumber(m[1]);
      if (n) return season(title, n);
    }
    if (/complete\s+series\b/i.test(ed)) return whole(title);
  }

  return null;
}

/**
 * Digital library services whose exports/catalogs can be imported as owned
 * digital copies (Fandango at Home, Movies Anywhere, ...). A row whose
 * Source / Digital Source / Digital Platform names one of these is a digital
 * library entry, never a physical disc.
 */
const DIGITAL_LIBRARY_SOURCES: Record<string, string> = {
  "fandango": "Fandango",
  "fandango at home": "Fandango",
  "vudu": "Fandango",
  "vudu / fandango": "Fandango",
  "fandango / vudu": "Fandango",
  "movies anywhere": "Movies Anywhere",
  "apple tv": "Apple TV",
  "apple tv / itunes": "Apple TV",
  "itunes": "Apple TV",
  "prime video": "Prime Video",
  "amazon prime video": "Prime Video",
  "google play": "Google Play",
  "youtube": "Google Play",
  "microsoft": "Microsoft",
  "ultraviolet": "UltraViolet",
};

export function canonicalDigitalSource(value: unknown): string | null {
  const key = String(value || "").toLowerCase().trim().replace(/\s+/g, " ");
  return DIGITAL_LIBRARY_SOURCES[key] || null;
}

/** Detect ALL physical formats from a string (edition, audio tracks, format column) */
export function detectFormats(value: string): string[] {
  const v = value.toLowerCase();
  const found: string[] = [];
  if (v.includes("enhanced cd")) {
    found.push("CD", "Enhanced CD");
  }
  if (v.includes("dualdisc") || v.includes("dual disc")) {
    found.push("CD", "DVD", "DualDisc");
  }
  if (v.includes("4k") || v.includes("ultra hd") || v.includes("uhd") || v.includes("atmos")) {
    found.push("4K");
  }
  if (
    v.includes("blu-ray") || v.includes("blu ray") || v.includes("bluray") ||
    v.includes("bd-25") || v.includes("bd-50") || v.includes("bd-66") || v.includes("bd-100") ||
    v.includes("dts-hd") || v.includes("truehd") || v.includes("true hd")
  ) {
    found.push("Blu-ray");
  }
  if (v.includes("3d")) {
    found.push("3D");
  }
  if (v.includes("dvd")) {
    found.push("DVD");
  }
  if (
    v.includes("digital copy disc") ||
    v.includes("digital-on-disc") ||
    v.includes("digital on disc") ||
    v.includes("digital disc")
  ) {
    found.push("Digital Copy Disc", "Digital");
  } else if (
    v.trim() === "digital" ||
    v.includes("digital copy") ||
    v.includes("digital code") ||
    v.includes("digital hd") ||
    v.includes("movies anywhere") ||
    v.includes("ultraviolet") ||
    /\b(?:blu-?ray|blu ray|dvd|4k|uhd|ultra hd)\b[^\n]{0,24}(?:\+|\/|&)\s*digital\b/.test(v) ||
    /\bdigital\b[^\n]{0,24}(?:\+|\/|&)\s*(?:blu-?ray|blu ray|dvd|4k|uhd|ultra hd)\b/.test(v)
  ) {
    found.push("Digital");
  }
  if (v.includes("ultraviolet")) {
    found.push("UltraViolet");
  }
  // Music formats
  if (v.includes("sacd")) {
    found.push("SACD");
  }
  if (v.includes("dvd-audio") || v.includes("dvd audio")) {
    found.push("DVD-Audio");
  }
  if (
    (/\b(?:cd|compact disc|cdda|audio cd)\b/.test(v) || v.includes("enhanced cd") || v.includes("dualdisc")) &&
    !v.includes("sacd")
  ) {
    found.push("CD");
  }
  if (v.includes("vinyl") || v.includes("lp") || v.includes("12\"") || v.includes("7\"") || v.includes("record") || v.includes("45 rpm") || v.includes("33 rpm")) {
    found.push("Vinyl");
  }
  if (v.includes("cassette") || v.includes("tape") || v.includes("mc")) {
    found.push("Cassette");
  }
  if (v.includes("promo")) {
    if (!found.includes("CD")) found.push("CD");
  }
  return [...new Set(found)];
}

export function decodeHtmlEntities(value: string): string {
  if (!value) return "";
  return value
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/&ndash;/g, "–")
    .replace(/&mdash;/g, "—")
    .replace(/&hellip;/g, "…")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&#(\d+);/g, (_, dec) => {
      const code = parseInt(dec, 10);
      return Number.isFinite(code) && code > 0 && code < 65536 ? String.fromCharCode(code) : "";
    })
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
      const code = parseInt(hex, 16);
      return Number.isFinite(code) && code > 0 && code < 65536 ? String.fromCharCode(code) : "";
    });
}

/** Strip escaped characters like \' from strings and decode HTML entities */
export function cleanString(s: string): string {
  const unescaped = s.replace(/\\'/g, "'").replace(/\\"/g, '"').replace(/\\\\/g, "\\");
  return decodeHtmlEntities(unescaped).trim();
}

/** Normalize a title for grouping: lowercase, strip punctuation, collapse whitespace */
export function normalizeTitle(title: string): string {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function normalizeIdentityPart(value: unknown) {
  return normalizeTitle(String(value || ""));
}

function normalizeCatalogNumber(value: unknown) {
  return String(value || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "")
    .trim();
}

function collectStringValues(values: unknown[]): string[] {
  return [...new Set(values
    .flatMap((value) => Array.isArray(value) ? value : [value])
    .map((value) => String(value || "").trim())
    .filter(Boolean))];
}

export function buildImportIdentityKeys(item: Record<string, any>, mediaType?: string): string[] {
  const barcode = String(item.barcode || item.metadata?.barcode || "").trim();
  const normalizedTitle = normalizeTitle(item.title || "");
  const yearKey = item.year ? String(item.year) : "?";
  const keys: string[] = [];

  if (barcode) {
    keys.push(`barcode::${barcode}`);
  }

  if (!normalizedTitle) {
    return keys;
  }

  if (mediaType === "games") {
    const platformKeys = collectStringValues([
      item.platform,
      item.format,
      item.formats,
      item.metadata?.platform,
      item.metadata?.platforms,
    ])
      .map((value) => normalizeTitle(value))
      .filter(Boolean);

    if (platformKeys.length === 0) {
      keys.push(`game::${normalizedTitle}::?::${yearKey}`);
    } else {
      keys.push(...platformKeys.map((platform) => `game::${normalizedTitle}::${platform}::${yearKey}`));
    }

    return [...new Set(keys)];
  }

  if (mediaType === "cds") {
    const metadata = item.metadata || {};
    const artistKey = normalizeIdentityPart(item.artist || item._artist || metadata.artist || "?");
    const catalogNumber = normalizeCatalogNumber(
      metadata.catalog_number ||
      metadata.catalog_no ||
      metadata.catno ||
      metadata.cat_number
    );
    const formatKeys = collectStringValues([
      item.formats,
      item.format,
      metadata.format,
      metadata.formats,
    ]).map(normalizeIdentityPart).filter(Boolean);
    const labelKey = normalizeIdentityPart(metadata.label || "?");
    const trackCountKey = normalizeIdentityPart(metadata.track_count || metadata.tracks || "?");
    const totalLengthKey = normalizeIdentityPart(metadata.total_length || metadata.length || "?");
    const subtitleKey = normalizeIdentityPart(metadata.subtitle || "?");
    const countryKey = normalizeIdentityPart(metadata.country || "?");

    if (catalogNumber) {
      keys.push(`cd-cat::${catalogNumber}`);
    }

    if (formatKeys.length === 0) {
      keys.push(`cd::${artistKey || "?"}::${normalizedTitle}::${yearKey}::?::${labelKey || "?"}::${trackCountKey || "?"}::${totalLengthKey || "?"}::${subtitleKey || "?"}::${countryKey || "?"}`);
    } else {
      keys.push(
        ...formatKeys.map((formatKey) =>
          `cd::${artistKey || "?"}::${normalizedTitle}::${yearKey}::${formatKey}::${labelKey || "?"}::${trackCountKey || "?"}::${totalLengthKey || "?"}::${subtitleKey || "?"}::${countryKey || "?"}`
        ),
      );
    }

    return [...new Set(keys)];
  }

  // Digital library rows: edition distinguishes owned cuts (theatrical vs
  // extended) when both live in Fandango/Movies Anywhere, so the edition key
  // comes first for in-file merging. The plain title+year key stays as a
  // fallback so the row still ties to an existing physical record, which
  // usually carries no edition text.
  const editionKey = normalizeIdentityPart(item.metadata?.edition || "");
  if (item.metadata?.digital_library && editionKey) {
    keys.push(`title::${normalizedTitle}::${yearKey}::edition::${editionKey}`);
  }
  keys.push(`title::${normalizedTitle}::${yearKey}`);
  return [...new Set(keys)];
}

export function mapClzRow(raw: Record<string, string>, mediaType?: string) {
  const mapped: Record<string, any> = {};
  const metadata: Record<string, string> = {};
  const detectedFormats: string[] = [];

  for (const [key, value] of Object.entries(raw)) {
    if (!value) continue;
    const normalised = key.toLowerCase().trim();
    const dbCol = COLUMN_MAP[normalised];

    if (!dbCol) {
      metadata[normalised] = cleanString(value);
    } else if (dbCol.startsWith("_")) {
      const metaKey = dbCol.slice(1);
      metadata[metaKey] = cleanString(value);
      if (metaKey === "barcode") {
        const val = cleanString(value);
        if (val) {
          if (mapped.barcode && mapped.barcode.length === 12 && val.length === 13 && val.startsWith("0")) {
            // Keep existing 12-digit UPC
          } else if (val.length === 13 && val.startsWith("0")) {
            // 13-digit EAN starting with 0 is standard 12-digit UPC in North America
            mapped.barcode = val.slice(1);
          } else {
            mapped.barcode = val;
          }
        }
      }
      // TMDB id may arrive as a bare number or a themoviedb.org URL; keep the
      // trailing numeric id and promote it to external_id (the app's canonical
      // movie identity) so posters/metadata resolve exactly, no title guessing.
      if (metaKey === "tmdb_id") {
        const tmdbId = (cleanString(value).match(/(\d+)(?!.*\d)/) || [])[1];
        if (tmdbId) {
          mapped.external_id = tmdbId;
          metadata.tmdb_id = tmdbId;
        }
      }
      // IMDb id kept in metadata only (external_id is TMDB-based). Accept a
      // bare ttNNNNNNN or a full imdb.com URL. For TV this is the anchor the
      // metadata refresh resolves to an exact TMDB series.
      if (metaKey === "imdb_id") {
        const imdbId = (cleanString(value).match(/tt\d+/i) || [])[0];
        if (imdbId) metadata.imdb_id = imdbId;
      }
      // TMDB series id (rare in CLZ, but honored if an export provides it).
      if (metaKey === "tmdb_series_id") {
        const seriesId = (cleanString(value).match(/(\d+)(?!.*\d)/) || [])[1];
        if (seriesId) metadata.tmdb_series_id = seriesId;
      }
      if (metaKey === "cover_front") {
        const coverValue = cleanString(value);
        if (/^https?:\/\//i.test(coverValue)) {
          mapped.poster_url = coverValue;
        }
      }
      if (metaKey === "audio_tracks") {
        detectedFormats.push(...detectFormats(value));
      }
      if (metaKey === "quantity") {
        const q = parseInt(value, 10);
        if (!isNaN(q) && q > 0) mapped._quantity = q;
      }
      // Promote artist to top-level for CD imports
      if (metaKey === "artist") {
        mapped._artist = cleanString(value);
      }
      // For games, platform becomes the format
      if (metaKey === "platform" && mediaType === "games") {
        const platform = cleanString(value);
        mapped._gamePlatform = platform;
        mapped.platform = platform;
      }
    } else if (dbCol === "edition") {
      metadata["edition"] = cleanString(value);
      detectedFormats.push(...detectFormats(value));
    } else if (dbCol === "year") {
      const parsed = parseInt(value, 10);
      if (!isNaN(parsed)) mapped.year = parsed;
    } else if (dbCol === "rating") {
      const parsed = parseFloat(value);
      if (!isNaN(parsed)) mapped.rating = parsed;
    } else if (dbCol === "format") {
      const fmts = detectFormats(value);
      if (fmts.length > 0) {
        detectedFormats.push(...fmts);
      } else {
        detectedFormats.push(cleanString(value));
      }
    } else if (dbCol === "title") {
      mapped[dbCol] = cleanString(value);
    } else {
      mapped[dbCol] = cleanString(value);
    }
  }

  // Blu-ray.com multi-disc / format detection
  if (metadata.bluray_discs) {
    const bdCount = parseInt(metadata.bluray_discs, 10);
    if (!isNaN(bdCount) && bdCount > 0) {
      detectedFormats.push("Blu-ray");
    }
  }
  if (metadata.dvd_discs) {
    const dvdCount = parseInt(metadata.dvd_discs, 10);
    if (!isNaN(dvdCount) && dvdCount > 0) {
      detectedFormats.push("DVD");
    }
  }
  if (metadata["4k_discs"]) {
    const uhdCount = parseInt(metadata["4k_discs"], 10);
    if (!isNaN(uhdCount) && uhdCount > 0) {
      detectedFormats.push("4K");
    }
  }
  if (metadata.digital_copy) {
    const dig = String(metadata.digital_copy).toLowerCase().trim();
    if (dig === "1" || dig === "yes" || dig === "true" || (parseInt(dig, 10) > 0)) {
      detectedFormats.push("Digital");
      mapped.digital_copy = true;
    }
  }
  if (metadata.case_type) {
    metadata.case_type = normalizeCaseType(metadata.case_type);
    const caseFmts = detectFormats(metadata.case_type);
    if (caseFmts.length > 0) {
      detectedFormats.push(...caseFmts);
    }
  }
  if (mapped.title && /\b(4k|uhd|ultra hd)\b/i.test(mapped.title)) {
    detectedFormats.push("4K");
  }

  // Physical / Package Release year extraction
  if (metadata.package_year) {
    const pyMatch = String(metadata.package_year).match(/\b(19\d\d|20\d\d)\b/);
    if (pyMatch) {
      metadata.package_year = pyMatch[1];
    }
  }

  // Release date -> year extraction if year is missing
  if (!mapped.year && metadata.release_date) {
    const yMatch = metadata.release_date.match(/\b(19\d\d|20\d\d)\b/);
    if (yMatch) {
      mapped.year = parseInt(yMatch[1], 10);
    }
  }

  // Calculate total disc count if individual disc counts are present
  const bdCount = parseInt(metadata.bluray_discs || "0", 10) || 0;
  const dvdCount = parseInt(metadata.dvd_discs || "0", 10) || 0;
  const uhdCount = parseInt(metadata["4k_discs"] || "0", 10) || 0;
  const computedDiscs = (bdCount > 0 ? bdCount : 0) + (dvdCount > 0 ? dvdCount : 0) + (uhdCount > 0 ? uhdCount : 0);
  if (computedDiscs > 0 && (!metadata.disc_count || metadata.disc_count === "-1")) {
    metadata.disc_count = String(computedDiscs);
  }

  // Slipcover normalization
  if (metadata.slipcover === "1" || metadata.slipcover === "true") {
    metadata.slipcover = "has_slip";
  } else if (metadata.slipcover === "0" || metadata.slipcover === "false") {
    metadata.slipcover = "no_slip";
  }

  // Digital code status normalization
  if (metadata.digital_copy_type) {
    const dct = String(metadata.digital_copy_type).toLowerCase().trim();
    if (dct === "no" || dct === "0" || dct === "false" || dct === "none") {
      metadata.digital_code_status = "Not Included";
    } else {
      metadata.digital_code_status = "Digital Copy Disc";
      if (!detectedFormats.includes("Digital Copy Disc")) detectedFormats.push("Digital Copy Disc");
      if (!detectedFormats.includes("Digital")) detectedFormats.push("Digital");
      mapped.digital_copy = true;
    }
  } else if (metadata.digital_code_status) {
    const st = String(metadata.digital_code_status).toLowerCase().trim();
    if (st.includes("not included") || st === "no" || st === "0" || st === "none") {
      metadata.digital_code_status = "Not Included";
    } else if (st.includes("expired")) {
      metadata.digital_code_status = "Expired";
    } else if (st.includes("missing")) {
      metadata.digital_code_status = "Missing";
    } else if (
      st.includes("digital copy disc") ||
      st.includes("digital-on-disc") ||
      st.includes("digital on disc") ||
      (st.includes("disc") && (st.includes("digital") || st.includes("copy")))
    ) {
      metadata.digital_code_status = "Digital Copy Disc";
      if (!detectedFormats.includes("Digital Copy Disc")) detectedFormats.push("Digital Copy Disc");
      if (!detectedFormats.includes("Digital")) detectedFormats.push("Digital");
      mapped.digital_copy = true;
    } else if (st.includes("unused")) {
      metadata.digital_code_status = "Included (Unused)";
      if (!detectedFormats.includes("Digital")) detectedFormats.push("Digital");
      mapped.digital_copy = true;
    } else if (st.includes("used") || st.includes("redeemed")) {
      metadata.digital_code_status = "Used / Redeemed";
      if (!detectedFormats.includes("Digital")) detectedFormats.push("Digital");
      mapped.digital_copy = true;
    } else if (st.includes("included") || st === "yes" || st === "1") {
      metadata.digital_code_status = "Included (Unused)";
      if (!detectedFormats.includes("Digital")) detectedFormats.push("Digital");
      mapped.digital_copy = true;
    }
  }

  // Watched normalization
  if (metadata.watched === "1" || metadata.watched === "yes" || metadata.watched === "true") {
    mapped.last_watched = metadata.date_added || new Date().toISOString().split("T")[0];
    mapped.want_to_watch = false;
  }

  // Digital library rows (Fandango / Movies Anywhere catalogs): a Source
  // naming a digital service means this row is an owned digital copy. It must
  // import as format Digital with the source tagged -- never default to
  // Blu-ray like a physical CLZ row with no format column.
  // Only an explicit Source / Digital Source column marks a digital-library
  // row. A physical disc whose digital code redeemed at Apple TV also carries
  // digital_code_platform, and must keep its disc formats untouched.
  const digitalSource = canonicalDigitalSource(
    metadata.digital_source || metadata.source,
  );
  if (digitalSource) {
    (metadata as any).digital_sources = [digitalSource];
    (metadata as any).digital_library = true;
    metadata.source = digitalSource;
    metadata.digital_code_platform = digitalSource;
    if (!metadata.digital_code_status) metadata.digital_code_status = "Used / Redeemed";
    delete metadata.digital_source;
    mapped.digital_copy = true;
    const physicalFormats = detectedFormats.filter((f) => f !== "Digital");
    detectedFormats.length = 0;
    detectedFormats.push(...physicalFormats, "Digital");
  }

  // "Edition/Notes" (digital catalogs): a bare year is the release year,
  // anything else is edition text worth preserving.
  if (metadata.edition_notes) {
    const notes = String(metadata.edition_notes).trim();
    delete metadata.edition_notes;
    const yearOnly = notes.match(/^(19\d\d|20\d\d)$/);
    if (yearOnly) {
      if (!mapped.year) mapped.year = parseInt(yearOnly[1], 10);
    } else if (notes) {
      const yearInNotes = notes.match(/\b(19\d\d|20\d\d)\b/);
      if (yearInNotes && !mapped.year) mapped.year = parseInt(yearInNotes[1], 10);
      metadata.edition = metadata.edition && metadata.edition !== notes
        ? `${metadata.edition}; ${notes}`
        : notes;
    }
  }

  let uniqueFormats: string[] = [];

  // For games, use platform as the format instead of media format detection
  if (mediaType === "games" && mapped._gamePlatform) {
    const platform = mapped._gamePlatform;
    delete mapped._gamePlatform;
    mapped.format = platform;
    uniqueFormats = [platform];
    mapped._rowFormats = [platform];
    mapped.formats = [platform];
  } else {
    // Deduplicate detected formats
    uniqueFormats = [...new Set(detectedFormats)];

    // Alien format force
    const title = (mapped.title || "").toLowerCase();
    const edition = (metadata["edition"] || "").toLowerCase();
    if (
      ALIEN_TITLES.some(at => title === at || title.startsWith(at + " ")) &&
      ALIEN_EDITIONS.some(ae => edition.includes(ae)) &&
      !uniqueFormats.includes("DVD") &&
      !uniqueFormats.includes("Blu-ray")
    ) {
      uniqueFormats.push("Blu-ray");
    }

    let defaultFmt = "Blu-ray";
    if (mediaType === "cds") {
      defaultFmt = "CD";
    } else if (mediaType === "games") {
      defaultFmt = "Physical";
    } else if (mediaType === "movies" || mediaType === "music-films" || mediaType === "tv" || mediaType === "tv-season" || !mediaType) {
      defaultFmt = "Blu-ray";
    }

    mapped.format = uniqueFormats[0] || defaultFmt;
    mapped._rowFormats = uniqueFormats.length > 0 ? uniqueFormats : [defaultFmt];
    mapped.formats = uniqueFormats.length > 0 ? uniqueFormats : [defaultFmt];
  }

  if (Object.keys(metadata).length > 0) {
    if (mediaType === "cds") {
      const collectorText = [
        mapped.notes,
        metadata.notes,
        metadata.packaging,
        metadata.package_condition,
        metadata.subtitle,
      ]
        .filter(Boolean)
        .join(" \n ")
        .toLowerCase();

      if (collectorText.includes("includes obi strip") || collectorText.includes("includes obi")) {
        (metadata as any).obi_status = "included";
      }
      if (collectorText.includes("sleeved") || collectorText.includes("removed from jewel case")) {
        (metadata as any).sleeved = true;
      }
    }

    if (metadata.running_time) {
      const parsedRuntime = parseInt(metadata.running_time, 10);
      if (!isNaN(parsedRuntime)) {
        (metadata as any).runtime = parsedRuntime;
      }
    }

    if (metadata.director) {
      const directors = metadata.director
        .split(";")
        .map((entry) => cleanString(entry).trim())
        .filter(Boolean);

      if (directors.length > 0) {
        (metadata as any).crew = {
          ...((metadata as any).crew || {}),
          director: directors,
        };
      }
    }

    if (typeof metadata.tags === "string") {
      const parsedTags = metadata.tags
        .split(/[,;]/)
        .map((t) => cleanString(t).replace(/^#/, "").trim())
        .filter(Boolean);
      if (parsedTags.length > 0) {
        (metadata as any).tags = parsedTags;
      }
    }

    const digitalOnly = (metadata as any).digital_library && uniqueFormats.every((f) => f === "Digital");
    if (!digitalOnly && (mediaType === "movies" || mediaType === "music-films" || !mediaType)) {
      const discCountNum = parseInt(metadata.disc_count || "0", 10) || uniqueFormats.length || 1;
      if (!(metadata as any).discs || (metadata as any).discs.length === 0) {
        (metadata as any).discs = buildDiscEntries(uniqueFormats, discCountNum);
      }
    }

    mapped.metadata = metadata;
  }

  // Route TV titles to the TV tab regardless of which tab the import ran from,
  // mirroring how the scan flow auto-detects TV. Only applies to video imports.
  if (mediaType === "movies" || mediaType === "music-films" || mediaType === "tv") {
    const tv = detectTvFromTitle(mapped.title || "", metadata["edition"]);
    if (tv) {
      const tvMeta = (mapped.metadata as Record<string, any>) || {};
      tvMeta.content_type = tv.contentType;
      tvMeta.show_name = tv.showName;
      tvMeta.series_title = tv.showName;
      if (tv.seasonNumber != null) tvMeta.season_number = tv.seasonNumber;
      // A movie TMDB id doesn't apply to a TV row — clear it so a stray value
      // can't masquerade as the series identity.
      delete mapped.external_id;
      const seriesId = tvMeta.tmdb_series_id;
      if (seriesId) {
        mapped.external_id = tv.seasonNumber != null ? `${seriesId}:${tv.seasonNumber}` : String(seriesId);
      }
      mapped.metadata = tvMeta;
      mapped._mediaTypeOverride = tv.mediaType;
    }
  }

  return mapped;
}

/**
 * Merge duplicate titles: combine formats into a formats[] array.
 */
export function mergeDuplicates(items: Record<string, any>[], mediaType?: MediaTab): Record<string, any>[] {
  if (mediaType === "cds") {
    return items.map(({ _rowFormats, _quantity, ...item }) => {
      const formats = collectStringValues(_rowFormats || [item.format || "CD"]);
      return {
        ...item,
        format: formats[0] || item.format || "CD",
        formats,
      };
    });
  }

  const map = new Map<string, Record<string, any>>();

  for (const item of items) {
    const identityKeys = buildImportIdentityKeys(item, mediaType);
    const key = identityKeys[0];
    if (!key) continue;

    const rowFormats: string[] = item._rowFormats || [item.format || "DVD"];
    const rowQty = item._quantity || 1;

    if (map.has(key)) {
      const existing = map.get(key)!;
      const combinedFormats = collectStringValues([
        existing.formats || existing._rowFormats || [existing.format].filter(Boolean),
        rowFormats,
      ]);

      for (const fmt of rowFormats) {
        if (!existing.formats.includes(fmt)) {
          existing.formats.push(fmt);
        }
      }
      existing.formats = combinedFormats;
      existing.format = combinedFormats[0] || existing.format;
      existing._totalQty = (existing._totalQty || 1) + rowQty;
      if (!existing.rating && item.rating) existing.rating = item.rating;
      if (!existing.genre && item.genre) existing.genre = item.genre;
      if (!existing.barcode && item.barcode) existing.barcode = item.barcode;
      if (!existing.notes && item.notes) existing.notes = item.notes;
      if (!existing.platform && item.platform) existing.platform = item.platform;
      const mergedDigitalSources = collectStringValues([
        existing.metadata?.digital_sources,
        item.metadata?.digital_sources,
      ]);
      existing.metadata = {
        ...(existing.metadata || {}),
        ...(item.metadata || {}),
        ...(mergedDigitalSources.length > 0
          ? { digital_sources: mergedDigitalSources, digital_library: true }
          : {}),
      };
      if (item.digital_copy) existing.digital_copy = true;
      if (!existing.year && item.year) existing.year = item.year;
      if ((item.title || "").length > (existing.title || "").length) {
        existing.title = item.title;
      }
    } else {
      const { _rowFormats, ...rest } = item;
      map.set(key, { ...rest, formats: collectStringValues(rowFormats), _totalQty: rowQty });
    }
  }

  return Array.from(map.values()).map(({ _totalQty, _quantity, ...item }) => {
    if (_totalQty && _totalQty > 1) {
      item.metadata = { ...(item.metadata || {}), total_copies: String(_totalQty) };
    }
    return item;
  });
}

/**
 * Check if a title is a box set based on keywords or disc count.
 */
function isTvItem(item: Record<string, any>): boolean {
  if (item._mediaTypeOverride === "tv" || item._mediaTypeOverride === "tv-season") return true;
  const contentType = item.metadata?.content_type;
  return contentType === "tv" || contentType === "tv_season";
}

function isBoxSet(item: Record<string, any>): boolean {
  // TV seasons/series often contain "complete" or ship on >2 discs; they are
  // not movie box sets and must not be split into individual "movies".
  if (isTvItem(item)) return false;

  // Disc count is deliberately NOT a signal. A 4K or 3D release routinely ships
  // 3-5 discs for a single film (UHD + Blu-ray + bonus + digital), and a
  // documentary or TV set that escaped TV detection ships more. Treating
  // discCount > 2 as a box set marked "Interstellar 4K", "Dunkirk 4K",
  // "The Incredibles" and "Rogue One" as box sets, and they were then deleted
  // from the collection. Only an explicit multi-film phrase counts.
  return matchesBoxSetPhrase(normalizeTitle(item.title || ""));
}

/**
 * Detect box sets and expand:
 * 1. Titles with " / " → split into individual movie records
 * 2. Titles carrying an explicit box-set phrase (Trilogy, Collection, 3-Movie…)
 *    → whole-phrase match against the other titles in the import
 * 3. Each individual movie gets the box set format added plus a box_sets
 *    metadata entry recording the set's title, format, barcode and disc count
 * 4. The box set entry is then hidden — but only when at least two of its films
 *    are present individually, so nothing the user owns leaves the collection
 *    without a record of where it went
 */
export function expandBoxSets(items: Record<string, any>[]): Record<string, any>[] {
  // Build a lookup of normalized title+year → item for existing individual movies
  const titleMap = new Map<string, Record<string, any>>();
  for (const item of items) {
    const key = normalizeTitle(item.title || "") + "::" + (item.year || "?");
    titleMap.set(key, item);
  }
  // Also build a title-only map for fallback matching (box set contents often lack years)
  const titleOnlyMap = new Map<string, Record<string, any>[]>();
  for (const item of items) {
    const normT = normalizeTitle(item.title || "");
    if (!titleOnlyMap.has(normT)) titleOnlyMap.set(normT, []);
    titleOnlyMap.get(normT)!.push(item);
  }

  const toAdd: Record<string, any>[] = [];
  const boxSetIndices = new Set<number>(); // Track which items ARE box sets (to hide them)

  for (let idx = 0; idx < items.length; idx++) {
    const item = items[idx];
    const title: string = item.title || "";

    // TV rows are already routed to the TV tab; never split or absorb them as
    // movie box sets.
    if (isTvItem(item)) continue;

    // --- Strategy 1: Slash-separated multi-movie titles ---
    // Handle both " / " and "/ " separators
    if (title.includes(" / ") || title.includes("/ ")) {
      let moviesPart = title;
      const colonIdx = title.indexOf(": ");
      if (colonIdx > -1 && (title.indexOf(" / ", colonIdx) > -1 || title.indexOf("/ ", colonIdx) > -1)) {
        moviesPart = title.slice(colonIdx + 2);
      }

      const movieNames = moviesPart.split(/\s*\/\s*/).map(s => s.trim()).filter(Boolean);
      // "…Fold Out Neo-pack/Digipack with Booklet" is one film in fancy
      // packaging. Splitting it invented two films and deleted the real one.
      const isPackagingNote = movieNames.some(name =>
        PACKAGING_WORD_PATTERN.test(normalizeTitle(name)),
      );
      if (movieNames.length >= 2 && !isPackagingNote) {
        // Mark this box set for hiding
        boxSetIndices.add(idx);

        for (const name of movieNames) {
          linkOrCreateIndividual(name, item, titleMap, titleOnlyMap, toAdd);
        }
        continue;
      }
    }

    // --- Strategy 2: Phrase-based box set detection + whole-phrase matching ---
    if (isBoxSet(item)) {
      const normSetTitle = normalizeTitle(title);
      const matchedContents: string[] = [];
      // Collected but not applied until the set is confirmed. Applying them
      // during the scan tagged films with box sets that were never confirmed.
      const pendingLinks: typeof items = [];

      for (const [normTitleOnly, candidates] of titleOnlyMap.entries()) {
        if (normTitleOnly === normSetTitle) continue;
        if (!isUsableContentTitle(normTitleOnly)) continue;
        if (!containsTitlePhrase(normSetTitle, normTitleOnly)) continue;

        for (const existingItem of candidates) {
          // Skip if the candidate is clearly a different movie (colon subtitle + different year)
          if (existingItem.year && item.year && existingItem.year !== item.year) {
            const baseNorm = normalizeTitle(existingItem.title || "");
            if (normSetTitle.startsWith(baseNorm) && !matchesBoxSetPhrase(normSetTitle)) {
              continue;
            }
          }

          matchedContents.push(normTitleOnly);
          pendingLinks.push(existingItem);
        }
      }

      // A set is only hidden once at least two of its films are already in the
      // collection individually. One match is as likely to be a coincidence —
      // or a sequel sharing the franchise name — as it is to be real, and
      // hiding on one match deleted the user's disc while leaving the rest of
      // that set's films unrepresented anywhere.
      const distinctMatches = new Set(matchedContents).size;
      if (distinctMatches >= 2) {
        for (const existingItem of pendingLinks) {
          addBoxSetSource(existingItem, item);
        }
        boxSetIndices.add(idx);
      }
    }
  }

  // Filter out box set entries, keep only individual movies
  const filtered = items.filter((_, idx) => !boxSetIndices.has(idx));

  return [...filtered, ...toAdd];
}

/** Link an individual movie to its parent box set, or create a new entry */
function linkOrCreateIndividual(
  movieName: string,
  setItem: Record<string, any>,
  titleMap: Map<string, Record<string, any>>,
  titleOnlyMap: Map<string, Record<string, any>[]>,
  toAdd: Record<string, any>[],
) {
  const normKey = normalizeTitle(movieName);
  const setFormat = setItem.formats?.[0] || setItem.format || "DVD";

  // Try to find an existing entry by title (any year)
  const candidates = titleOnlyMap.get(normKey);
  if (candidates && candidates.length > 0) {
    // Link to the first matching candidate
    addBoxSetSource(candidates[0], setItem);
  } else {
    const newItem: Record<string, any> = {
      title: movieName,
      format: setFormat,
      formats: [setFormat],
      year: setItem.year,
      metadata: {
        box_sets: JSON.stringify([{
          title: setItem.title,
          format: setFormat,
          ...(setItem.barcode ? { barcode: String(setItem.barcode) } : {}),
          ...(setItem.metadata?.disc_count ? { disc_count: String(setItem.metadata.disc_count) } : {}),
        }]),
      },
    };
    const yearKey = newItem.year || "?";
    titleMap.set(normKey + "::" + yearKey, newItem);
    if (!titleOnlyMap.has(normKey)) titleOnlyMap.set(normKey, []);
    titleOnlyMap.get(normKey)!.push(newItem);
    toAdd.push(newItem);
  }
}

/** Add box set source info to an existing individual movie's metadata */
function addBoxSetSource(movie: Record<string, any>, setItem: Record<string, any>) {
  const setFormat = setItem.formats?.[0] || setItem.format || "DVD";

  // Add the set's format to the movie's formats if not already there
  if (!movie.formats?.includes(setFormat)) {
    movie.formats = [...(movie.formats || []), setFormat];
  }

  // Track which box sets this movie belongs to
  const existingSets: { title: string; format: string; barcode?: string; disc_count?: string }[] = (() => {
    try {
      return JSON.parse(movie.metadata?.box_sets || "[]");
    } catch {
      return [];
    }
  })();

  const alreadyLinked = existingSets.some(s => normalizeTitle(s.title) === normalizeTitle(setItem.title));
  if (!alreadyLinked) {
    // Carry the set's identifiers across. Hiding the set entry otherwise threw
    // away the barcode and disc count of a physical item the user owns, with
    // nothing left in the collection recording that the box itself exists.
    existingSets.push({
      title: setItem.title,
      format: setFormat,
      ...(setItem.barcode ? { barcode: String(setItem.barcode) } : {}),
      ...(setItem.metadata?.disc_count ? { disc_count: String(setItem.metadata.disc_count) } : {}),
    });
  }

  movie.metadata = {
    ...(movie.metadata || {}),
    box_sets: JSON.stringify(existingSets),
  };
}

/** RFC 4180-compliant CSV parser */
export function parseCsv(text: string): Record<string, string>[] {
  const rows = parseDelimitedRows(text, detectDelimiter(text));
  if (rows.length === 0) return [];

  const firstRow = rows[0].map((h) => h.trim().replace(/^\uFEFF/, ""));
  const hasHeaderRow = isLikelyHeaderRow(firstRow);
  const headers = hasHeaderRow ? firstRow : inferHeaders(firstRow.length);
  const dataRows = hasHeaderRow ? rows.slice(1) : rows;

  return dataRows.map((values) => {
    const obj: Record<string, string> = {};
    headers.forEach((h, i) => {
      const v = values[i]?.trim();
      if (v) obj[h] = v;
    });
    return obj;
  });
}

function detectDelimiter(text: string): "," | "\t" | ";" {
  const sample = text
    .split(/\r?\n/)
    .find((line) => line.trim().length > 0) || "";

  const commaCount = (sample.match(/,/g) || []).length;
  const tabCount = (sample.match(/\t/g) || []).length;
  const semicolonCount = (sample.match(/;/g) || []).length;

  if (tabCount >= commaCount && tabCount >= semicolonCount && tabCount > 0) return "\t";
  if (semicolonCount > commaCount && semicolonCount > 0) return ";";
  return ",";
}

function parseDelimitedRows(text: string, delimiter: "," | "\t" | ";"): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === delimiter) {
        row.push(field);
        field = "";
      } else if (ch === "\r" && next === "\n") {
        row.push(field);
        field = "";
        rows.push(row);
        row = [];
        i++;
      } else if (ch === "\n") {
        row.push(field);
        field = "";
        rows.push(row);
        row = [];
      } else {
        field += ch;
      }
    }
  }

  if (field || row.length > 0) {
    row.push(field);
    rows.push(row);
  }

  return rows;
}

function isLikelyHeaderRow(values: string[]) {
  const normalized = values.map((value) => value.toLowerCase().trim().replace(/['"]/g, ""));
  // If row contains any classic title column, it is guaranteed to be a header row
  if (normalized.some((val) => val === "title" || val === "name" || val === "movie" || val === "movie title" || val === "artist" || val === "album title" || val === "game title")) {
    return true;
  }
  const knownCount = normalized.filter((value) => Boolean(COLUMN_MAP[value])).length;
  return knownCount >= 2;
}

function inferHeaders(columnCount: number): string[] {
  if (columnCount >= 4) return ["Title", "Format", "Barcode", "Year"];
  if (columnCount === 3) return ["Title", "Format", "Barcode"];
  if (columnCount === 2) return ["Title", "Format"];
  if (columnCount === 1) return ["Title"];

  return Array.from({ length: columnCount }, (_, index) => `Column ${index + 1}`);
}

/**
 * Generate a downloadable, sample CSV template with all supported columns
 * and example rows for collectors.
 */
export function generateImportTemplateCsv(mediaType: MediaTab): string {
  if (mediaType === "cds") {
    const headers = [
      "Artist",
      "Title",
      "Release Year",
      "Format",
      "Barcode",
      "Catalog Number",
      "Label",
      "Country",
      "Discs",
      "Tracks",
      "Length",
      "Genre",
      "Packaging",
      "Condition",
      "Notes",
      "Purchase Price",
      "Purchase Date",
      "Store",
    ];
    const sampleRows = [
      [
        "Pink Floyd",
        "The Dark Side of the Moon",
        "1973",
        "CD",
        "077774600125",
        "CDP 7 46001 2",
        "Harvest / EMI",
        "US",
        "1",
        "10",
        "42:50",
        "Progressive Rock",
        "Jewel case",
        "Near Mint",
        "Includes lyric booklet",
        "12.99",
        "2024-05-15",
        "Amoeba Music",
      ],
      [
        "Miles Davis",
        "Kind of Blue",
        "1959",
        "Vinyl",
        "886975249219",
        "CL 1355",
        "Columbia",
        "US",
        "1",
        "5",
        "45:10",
        "Jazz",
        "Gatefold",
        "Mint",
        "180g remaster with obi",
        "24.99",
        "2024-06-10",
        "Local Record Store",
      ],
      [
        "The Beatles",
        "Abbey Road (Super Deluxe Edition)",
        "2019",
        "CD, Blu-ray",
        "602577921124",
        "0602577921124",
        "Apple Records",
        "UK",
        "4",
        "40",
        "125:30",
        "Rock",
        "Hardcover Box",
        "Mint",
        "3 CDs + 1 Blu-ray Audio",
        "89.99",
        "2024-01-20",
        "Amazon",
      ],
    ];
    return [headers.join(","), ...sampleRows.map((r) => r.map((v) => `"${v.replace(/"/g, '""')}"`).join(","))].join("\n");
  }

  if (mediaType === "games") {
    const headers = [
      "Title",
      "Platform",
      "Release Year",
      "Barcode",
      "Genre",
      "Publisher",
      "Developer",
      "Condition",
      "Completed",
      "Discs",
      "Notes",
      "Purchase Price",
      "Purchase Date",
      "Store",
    ];
    const sampleRows = [
      [
        "The Legend of Zelda: Tears of the Kingdom",
        "Switch",
        "2023",
        "045496598990",
        "Action-Adventure",
        "Nintendo",
        "Nintendo EPD",
        "Mint",
        "Yes",
        "1",
        "Includes map insert",
        "69.99",
        "2023-05-12",
        "Target",
      ],
      [
        "Elden Ring",
        "PS5",
        "2022",
        "722674128032",
        "Action RPG",
        "Bandai Namco",
        "FromSoftware",
        "Near Mint",
        "Yes",
        "1",
        "Day 1 launch edition",
        "59.99",
        "2022-02-25",
        "Best Buy",
      ],
      [
        "Halo 3",
        "Xbox 360",
        "2007",
        "882224458888",
        "First-Person Shooter",
        "Microsoft Game Studios",
        "Bungie",
        "Very Good",
        "Yes",
        "1",
        "SteelBook edition",
        "9.99",
        "2024-03-01",
        "Thrift Store",
      ],
    ];
    return [headers.join(","), ...sampleRows.map((r) => r.map((v) => `"${v.replace(/"/g, '""')}"`).join(","))].join("\n");
  }

  // Movies / TV default
  const headers = [
    "Title",
    "Movie Release Year",
    "Blu-Ray Release Year",
    "Format",
    "Barcode",
    "Edition",
    "Disc Count",
    "Case Type",
    "Slipcover",
    "Digital Code Status",
    "Digital Platform",
    "Missing Discs / Notes",
    "Studio / Distributor",
    "Region",
    "Rating",
    "Genre",
    "Watched",
    "Purchase Price",
    "Purchase Location",
    "Date Added",
  ];
  const sampleRows = [
    [
      "Inception",
      "2010",
      "2020",
      "4K, Blu-ray, Digital",
      "883929624782",
      "Collector's Edition",
      "3",
      "SteelBook",
      "Yes",
      "Included (Unused)",
      "Movies Anywhere",
      "Includes bonus features disc",
      "Warner Bros.",
      "Region A",
      "9.5",
      "Sci-Fi, Action",
      "Yes",
      "19.99",
      "Best Buy",
      "2024-01-15",
    ],
    [
      "The Matrix: 4-Film Déjà Vu Collection",
      "1999",
      "2021",
      "Blu-ray, Digital",
      "883929789702",
      "4-Film Collection",
      "4",
      "Box Set",
      "Slipcase",
      "Used / Redeemed",
      "Apple TV / iTunes",
      "All 4 Matrix movies in one multi pack",
      "Warner Bros.",
      "Region Free",
      "9.0",
      "Action, Sci-Fi",
      "Yes",
      "29.99",
      "Amazon",
      "2024-03-10",
    ],
    [
      "Spartacus: War of the Damned",
      "2013",
      "2013",
      "Blu-ray",
      "013132612102",
      "Best Buy Exclusive",
      "3",
      "DigiBook",
      "No",
      "Not Included",
      "",
      "The Complete Third Season",
      "Starz / Anchor Bay",
      "Region A",
      "8.5",
      "Action, Drama",
      "Yes",
      "14.99",
      "Best Buy",
      "2024-02-20",
    ],
    [
      "Jurassic Park",
      "1993",
      "2013",
      "Blu-ray, DVD",
      "025192128882",
      "20th Anniversary Edition",
      "2",
      "Standard",
      "No",
      "Expired",
      "UltraViolet",
      "Thrift store pickup - missing DVD disc 2",
      "Universal Studios",
      "Region A",
      "9.0",
      "Adventure, Sci-Fi",
      "Yes",
      "3.99",
      "Goodwill",
      "2024-04-05",
    ],
    [
      "Blade Runner 2049",
      "2017",
      "2018",
      "4K, Blu-ray",
      "883929571888",
      "Deluxe Edition",
      "2",
      "DigiPack",
      "Yes",
      "Used / Redeemed",
      "Vudu / Fandango at Home",
      "Near mint slipcover",
      "Warner Bros.",
      "Region Free",
      "9.5",
      "Sci-Fi, Cyberpunk",
      "Yes",
      "12.99",
      "Best Buy",
      "2024-06-12",
    ],
    [
      "The Dark Knight",
      "2008",
      "2008",
      "Blu-ray, Digital Copy Disc",
      "085391179429",
      "Special Edition",
      "3",
      "Standard",
      "Yes",
      "Digital Copy Disc",
      "Apple TV / iTunes",
      "Includes Disc 3: Physical Digital Copy Disc for PC/Mac transfer",
      "Warner Bros.",
      "Region Free",
      "9.8",
      "Action, Crime, Drama",
      "Yes",
      "14.99",
      "Target",
      "2024-02-15",
    ],
  ];

  const guideComments = [
    "#",
    "# === DISCSTACKED FIELD KEY & ALLOWED VALUES GUIDE ===",
    '# FORMAT: Any combination of "4K", "Blu-ray", "3D", "DVD", "Digital", "Digital Copy Disc", "CD", "Vinyl", "Cassette", "VHS". Case-insensitive and lenient ("bluray", "Blu-Ray", "4k uhd", "dvd", "digital copy disc" are all recognized).',
    '# CASE TYPE: Standard, SteelBook, Box Set, DigiPack, DigiBook, Slipcase, Collection, Multi Pack, Metal Tin, Clamshell, Snap Case, Unique/Custom (all case-insensitive).',
    '# SLIPCOVER: Yes, No, Included, Missing, Damaged, Embossed, Lenticular (or 1 / 0).',
    '# DIGITAL CODE STATUS: Included (Unused), Used / Redeemed, Digital Copy Disc (Digital-on-Disc), Missing, Expired, Not Included (or Yes / No / 1 / 0).',
    '# DIGITAL PLATFORM: Movies Anywhere, Apple TV / iTunes, Vudu / Fandango at Home, Google Play, Prime Video, Paramount Digital, Lionsgate VIP, Sony Pictures Core, UltraViolet.',
    '# YEARS: "Movie Release Year" is the film\'s original premiere year (e.g. 1982). "Blu-Ray Release Year" is the physical disc edition year (e.g. 2017).',
    '# MISSING DISCS / NOTES: Any collector notes, e.g. "Missing bonus disc", "Case cracked", "Includes obi strip".',
    '# WATCHED: Yes / No (or 1 / 0).',
    "#",
  ];

  return [
    headers.join(","),
    ...sampleRows.map((r) => r.map((v) => `"${v.replace(/"/g, '""')}"`).join(",")),
    "",
    ...guideComments,
  ].join("\n");
}

export async function downloadImportTemplateXlsx(mediaType: MediaTab) {
  const XLSX = await import("xlsx");
  const isCds = mediaType === "cds";
  const isGames = mediaType === "games";

  let headers: string[];
  let sampleRows: string[][];

  if (isCds) {
    headers = [
      "Artist",
      "Title",
      "Release Year",
      "Format",
      "Barcode",
      "Edition",
      "Disc Count",
      "Case Type",
      "Tracks",
      "Length",
      "Label",
      "Catalog Number",
      "Rating",
      "Genre",
      "Listened",
      "Purchase Price",
      "Purchase Location",
      "Date Added",
      "Notes",
    ];
    sampleRows = [
      ["Metal Church", "Dead To Rights", "2026", "CD", "081013707077", "Standard Edition", "1", "Jewel Case", "11", "54:20", "Reaper Entertainment", "REAP0123", "9.0", "Rock, Heavy Metal, Thrash", "Yes", "15.99", "Reaper Store", "2026-08-20", "Brand new studio album"],
      ["Scardust", "Strangers", "2020", "CD", "081013707088", "DigiPak", "1", "DigiPack", "10", "48:15", "M-Theory Audio", "MTA045", "9.5", "Rock, Progressive Metal, Symphonic Metal", "Yes", "13.99", "Bandcamp", "2024-05-12", "Includes bonus artwork booklet"],
      ["Pink Floyd", "The Dark Side of the Moon", "1973", "Vinyl", "5099902987613", "50th Anniversary Remaster", "2", "Gatefold", "10", "42:50", "Harvest / EMI", "PFRLP8", "10.0", "Rock, Progressive Rock", "Yes", "34.99", "Local Record Store", "2024-01-10", "180g heavyweight vinyl with posters and stickers"],
      ["Iron Maiden", "The Number of the Beast", "1982", "Cassette", "077771220248", "Original Cassette", "1", "Cassette Case", "8", "39:11", "EMI", "TC-EMC 3402", "9.8", "Rock, Heavy Metal", "Yes", "8.99", "Ebay", "2024-02-14", "Original vintage cassette release"],
    ];
  } else if (isGames) {
    headers = [
      "Title",
      "Platform",
      "Release Year",
      "Format",
      "Barcode",
      "Edition",
      "Region",
      "Developer",
      "Publisher",
      "Rating",
      "Genre",
      "Completed",
      "Disc Count",
      "Notes",
      "Purchase Price",
      "Date Added",
      "Purchase Location",
    ];
    sampleRows = [
      ["The Legend of Zelda: Tears of the Kingdom", "Nintendo Switch", "2023", "Physical", "045496598099", "Collector's Edition", "NTSC", "Nintendo EPD", "Nintendo", "10.0", "Action-Adventure", "Yes", "1", "SteelBook edition", "99.99", "2023-05-12", "Best Buy"],
      ["Final Fantasy VII Rebirth", "PlayStation 5", "2024", "Physical", "662248927008", "Deluxe Edition", "NTSC", "Square Enix", "Square Enix", "9.5", "RPG", "Yes", "2", "Includes steelbook and mini soundtrack", "99.99", "2024-02-29", "Amazon"],
    ];
  } else {
    headers = [
      "Title",
      "Movie Release Year",
      "Blu-Ray Release Year",
      "Format",
      "Barcode",
      "Edition",
      "Disc Count",
      "Case Type",
      "Slipcover",
      "Digital Code Status",
      "Digital Platform",
      "Missing Discs / Notes",
      "Studio / Distributor",
      "Region",
      "Rating",
      "Genre",
      "Watched",
      "Purchase Price",
      "Purchase Location",
      "Date Added",
    ];
    sampleRows = [
      ["Inception", "2010", "2020", "4K, Blu-ray, Digital", "883929624782", "Collector's Edition", "3", "SteelBook", "Yes", "Included (Unused)", "Movies Anywhere", "Includes bonus features disc", "Warner Bros.", "Region A", "9.5", "Sci-Fi, Action", "Yes", "19.99", "Best Buy", "2024-01-15"],
      ["The Matrix: 4-Film Déjà Vu Collection", "1999", "2021", "Blu-ray, Digital", "883929789702", "4-Film Collection", "4", "Box Set", "Slipcase", "Used / Redeemed", "Apple TV / iTunes", "All 4 Matrix movies in one multi pack", "Warner Bros.", "Region Free", "9.0", "Action, Sci-Fi", "Yes", "29.99", "Amazon", "2024-03-10"],
      ["Spartacus: War of the Damned", "2013", "2013", "Blu-ray", "013132612102", "Best Buy Exclusive", "3", "DigiBook", "No", "Not Included", "", "The Complete Third Season", "Starz / Anchor Bay", "Region A", "8.5", "Action, Drama", "Yes", "14.99", "Best Buy", "2024-02-20"],
      ["Jurassic Park", "1993", "2013", "Blu-ray, DVD", "025192128882", "20th Anniversary Edition", "2", "Standard", "No", "Expired", "UltraViolet", "Thrift store pickup - missing DVD disc 2", "Universal Studios", "Region A", "9.0", "Adventure, Sci-Fi", "Yes", "3.99", "Goodwill", "2024-04-05"],
      ["Blade Runner 2049", "2017", "2018", "4K, Blu-ray", "883929571888", "Deluxe Edition", "2", "DigiPack", "Yes", "Used / Redeemed", "Vudu / Fandango at Home", "Near mint slipcover", "Warner Bros.", "Region Free", "9.5", "Sci-Fi, Cyberpunk", "Yes", "12.99", "Best Buy", "2024-06-12"],
      ["The Dark Knight", "2008", "2008", "Blu-ray, Digital Copy Disc", "085391179429", "Special Edition", "3", "Standard", "Yes", "Digital Copy Disc", "Apple TV / iTunes", "Includes Disc 3: Physical Digital Copy Disc for PC/Mac transfer", "Warner Bros.", "Region Free", "9.8", "Action, Crime, Drama", "Yes", "14.99", "Target", "2024-02-15"],
    ];
  }

  // Create workbook with explicit string cells
  const data = [headers, ...sampleRows];
  const ws = XLSX.utils.aoa_to_sheet(data, { cellDates: false });

  // Ensure barcode column is explicitly stored as string ("s")
  const barcodeColIndex = headers.findIndex((h) => h.toLowerCase().includes("barcode"));
  if (barcodeColIndex !== -1) {
    const colLetter = XLSX.utils.encode_col(barcodeColIndex);
    for (let r = 1; r <= sampleRows.length; r++) {
      const cellRef = `${colLetter}${r + 1}`;
      if (ws[cellRef]) {
        ws[cellRef].t = "s";
      }
    }
  }

  // Guide sheet with key & allowed values
  const guideHeaders = ["Field Name", "Allowed Values / Examples", "Description"];
  const guideRows = [
    ["Format", '4K, Blu-ray, 3D, DVD, Digital, Digital Copy Disc, CD, Vinyl, Cassette, SACD, DVD-Audio', "Supported physical and digital media formats. Case-insensitive and lenient."],
    ["Case Type", "Standard, SteelBook, Box Set, DigiPack, DigiBook, Slipcase, Collection, Multi Pack, Metal Tin, Clamshell, Jewel Case, Gatefold", "Physical packaging type."],
    ["Slipcover", "Yes, No, Included, Missing, Damaged, Embossed, Lenticular (or 1 / 0)", "Slipcover presence and condition."],
    ["Digital Code Status", "Included (Unused), Used / Redeemed, Digital Copy Disc (Digital-on-Disc), Missing, Expired, Not Included", "Status of any bundled digital copy or redemption code."],
    ["Digital Platform", "Movies Anywhere, Apple TV / iTunes, Vudu / Fandango at Home, Google Play, Prime Video, Paramount Digital, Lionsgate VIP, UltraViolet", "Digital retailer where code is redeemable."],
    ["Release Years", "Movie Release Year (e.g. 1982) vs Blu-Ray Release Year (e.g. 2017)", "Original theatrical premiere year vs physical disc release year."],
    ["Barcode", "UPC / EAN / ISBN (e.g. 013132612102)", "Scannable barcode. Leading zeros are preserved as text."],
    ["Missing Discs / Notes", "Any notes, e.g. Missing bonus disc, Includes obi strip", "Free-form collector notes."],
    ["Watched / Listened", "Yes / No (or 1 / 0)", "Watched or listened status flag."],
  ];
  const guideWs = XLSX.utils.aoa_to_sheet([guideHeaders, ...guideRows]);

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Collection Template");
  XLSX.utils.book_append_sheet(wb, guideWs, "Field Key & Allowed Values");

  XLSX.writeFile(wb, `discstacked-template-${mediaType}.xlsx`);
}

