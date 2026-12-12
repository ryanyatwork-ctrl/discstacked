/**
 * Multi-film sets (double features, "2-Film Collection: A / B", trilogy packs).
 *
 * A collector owns the PACKAGE: one barcode, one case, several films. Each film
 * still needs to be its own title in the library so it shows up when browsing
 * or searching, and so a film owned in several packages lists all of them.
 *
 * Blu-ray.com and CLZ exports list such a package as one row whose title joins
 * the films with " / ". This module recognises those rows.
 */

export type SetFilm = { title: string; year: number | null };

const SET_PREFIX =
  /^(?:(?:\d+|two|three|four|five|six|seven|eight|double|triple|quadruple)[\s-]*(?:film|movie|feature|pack)s?(?:\s+(?:collection|set|pack|bundle))?|double\s+feature|triple\s+feature|(?:\d+|two|three|four)[\s-]*pack)\s*[:\-–]\s*/i;

const NOT_A_FILM = /^(?:season|series|disc|volume|vol\.?|part|chapter|episode|bonus|special features|extras?)\b/i;

function parseFilmPart(part: string): SetFilm | null {
  let title = part.trim();
  let year: number | null = null;
  const yearMatch = title.match(/\s*\((19\d\d|20\d\d)\)\s*$/);
  if (yearMatch) {
    year = parseInt(yearMatch[1], 10);
    title = title.slice(0, yearMatch.index).trim();
  }
  if (!title || NOT_A_FILM.test(title)) return null;
  return { title, year };
}

/**
 * Returns the films in a set title, or null when the title is a single film.
 * Only " / " with spaces on both sides counts as a separator, so titles such as
 * "Face/Off" or "Fahrenheit 9/11" are never split.
 */
export function splitMultiFilmSetTitle(rawTitle: string | null | undefined): SetFilm[] | null {
  const title = String(rawTitle || "").trim();
  if (!/\s\/\s/.test(title)) return null;

  const withoutPrefix = title.replace(SET_PREFIX, "").trim();
  const parts = withoutPrefix.split(/\s+\/\s+/).map((p) => p.trim()).filter(Boolean);
  if (parts.length < 2 || parts.length > 12) return null;

  const films: SetFilm[] = [];
  for (const part of parts) {
    const film = parseFilmPart(part);
    if (!film) return null;
    films.push(film);
  }

  const unique = new Set(films.map((f) => f.title.toLowerCase()));
  if (unique.size !== films.length) return null;
  return films;
}

/**
 * Attach set contents to an import row's metadata. The row year belongs to the
 * first film in Blu-ray.com exports, so it is only given to that film when no
 * film carries its own year.
 */
export function annotateMultiFilmSet<T extends { title?: unknown; year?: unknown; metadata?: unknown }>(row: T): T {
  const films = splitMultiFilmSetTitle(typeof row.title === "string" ? row.title : "");
  if (!films) return row;
  const rowYear = typeof row.year === "number" && row.year > 0 ? row.year : null;
  const anyYear = films.some((f) => f.year != null);
  const contents = films.map((film, index) => ({
    title: film.title,
    year: film.year ?? (!anyYear && index === 0 ? rowYear : null),
  }));
  const metadata = (row.metadata && typeof row.metadata === "object" ? row.metadata : {}) as Record<string, unknown>;
  return {
    ...row,
    metadata: { ...metadata, set_contents: contents, is_multi_title: true },
  };
}

export function getSetContents(metadata: unknown): SetFilm[] {
  if (!metadata || typeof metadata !== "object") return [];
  const contents = (metadata as Record<string, unknown>).set_contents;
  if (!Array.isArray(contents)) return [];
  return contents
    .map((entry) => {
      const e = entry as Record<string, unknown>;
      const title = typeof e?.title === "string" ? e.title.trim() : "";
      const year = typeof e?.year === "number" && e.year > 0 ? e.year : null;
      return title ? { title, year } : null;
    })
    .filter(Boolean) as SetFilm[];
}
