import { describe, expect, it } from "vitest";
import { canonicalDigitalSource, mapClzRow, mergeDuplicates, parseCsv } from "@/lib/import-utils";

describe("digital library import (Fandango / Movies Anywhere)", () => {
  it("canonicalizes digital service names", () => {
    expect(canonicalDigitalSource("Fandango")).toBe("Fandango");
    expect(canonicalDigitalSource("Vudu / Fandango")).toBe("Fandango");
    expect(canonicalDigitalSource("movies anywhere")).toBe("Movies Anywhere");
    expect(canonicalDigitalSource("Blu-ray")).toBeNull();
  });

  it("imports a Fandango row as Digital, never Blu-ray, with source tagged", () => {
    const item = mapClzRow(
      { Title: "Hansel and Gretel: Witch Hunters", "Edition/Notes": "Unrated", Source: "Fandango" },
      "movies",
    );
    expect(item.format).toBe("Digital");
    expect(item.formats).toEqual(["Digital"]);
    expect(item.digital_copy).toBe(true);
    expect(item.metadata.digital_sources).toEqual(["Fandango"]);
    expect(item.metadata.digital_code_platform).toBe("Fandango");
    expect(item.metadata.edition).toBe("Unrated");
    expect(item.metadata.discs).toBeUndefined();
  });

  it("treats a bare year in Edition/Notes as the release year", () => {
    const item = mapClzRow(
      { Title: "Allegiant", "Edition/Notes": "2016", Source: "Fandango" },
      "movies",
    );
    expect(item.year).toBe(2016);
    expect(item.metadata.edition).toBeUndefined();
  });

  it("merges the same title from both services into one entry listing both", () => {
    const rows = parseCsv([
      "Title,Edition/Notes,Source",
      "Dune,,Fandango",
      "Dune,,Movies Anywhere",
      "The Fate of the Furious,Extended Director's Cut,Fandango",
      "The Fate of the Furious,,Fandango",
      "The Fate of the Furious,Extended Director's Cut,Movies Anywhere",
    ].join("\n"));
    const merged = mergeDuplicates(rows.map((r) => mapClzRow(r, "movies")), "movies");
    const dune = merged.filter((i) => i.title === "Dune");
    expect(dune).toHaveLength(1);
    expect(dune[0].metadata.digital_sources).toEqual(["Fandango", "Movies Anywhere"]);
    // Extended and theatrical cuts stay separate digital entries.
    const fate = merged.filter((i) => i.title === "The Fate of the Furious");
    expect(fate).toHaveLength(2);
    const extended = fate.find((i) => i.metadata.edition?.includes("Extended"));
    expect(extended?.metadata.digital_sources).toEqual(["Fandango", "Movies Anywhere"]);
  });

  it("does not turn a physical CLZ row digital", () => {
    const item = mapClzRow({ Title: "Dune", Format: "4K", Year: "2021" }, "movies");
    expect(item.format).toBe("4K");
    expect(item.metadata?.digital_sources).toBeUndefined();
  });
});
