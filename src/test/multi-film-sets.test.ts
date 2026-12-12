import { describe, expect, it } from "vitest";
import { annotateMultiFilmSet, splitMultiFilmSetTitle } from "@/lib/multi-film-sets";
import { buildDiscEntries } from "@/lib/collector-utils";
import { prepareImportItemsOneToOne } from "@/lib/import-preview";

describe("splitMultiFilmSetTitle", () => {
  it("splits Blu-ray.com style set titles", () => {
    expect(splitMultiFilmSetTitle("2-Film Collection: Doctor Sleep / The Shining")).toEqual([
      { title: "Doctor Sleep", year: null },
      { title: "The Shining", year: null },
    ]);
    expect(splitMultiFilmSetTitle("1408 / The Mist")?.map((f) => f.title)).toEqual(["1408", "The Mist"]);
    expect(splitMultiFilmSetTitle("Double Feature: Mission: Impossible / Mission: Impossible 2")?.map((f) => f.title))
      .toEqual(["Mission: Impossible", "Mission: Impossible 2"]);
    expect(splitMultiFilmSetTitle("Alien (1979) / Aliens (1986)")).toEqual([
      { title: "Alien", year: 1979 },
      { title: "Aliens", year: 1986 },
    ]);
  });

  it("leaves single films and slash titles alone", () => {
    expect(splitMultiFilmSetTitle("Face/Off")).toBeNull();
    expect(splitMultiFilmSetTitle("Fahrenheit 9/11")).toBeNull();
    expect(splitMultiFilmSetTitle("007: The Pierce Brosnan Collection")).toBeNull();
    expect(splitMultiFilmSetTitle("Friends: Season 1 / Season 2")).toBeNull();
    expect(splitMultiFilmSetTitle("Batman / Batman")).toBeNull();
  });
});

describe("annotateMultiFilmSet", () => {
  it("gives the row year to the first film only", () => {
    const row = annotateMultiFilmSet({ title: "2-Film Collection: Doctor Sleep / The Shining", year: 2019, metadata: { barcode: "883929722778" } });
    expect((row.metadata as any).set_contents).toEqual([
      { title: "Doctor Sleep", year: 2019 },
      { title: "The Shining", year: null },
    ]);
    expect((row.metadata as any).barcode).toBe("883929722778");
  });
});

describe("Blu-ray.com import rows", () => {
  it("keeps a set as one package row and records its films", () => {
    const rows = prepareImportItemsOneToOne([
      { Title: "2-Film Collection: Doctor Sleep / The Shining", Year: "2019", UPC: "883929722778", Format: "Blu-ray", Discs: "2" },
      { Title: "Face/Off", Year: "1997", UPC: "097360718048", Format: "Blu-ray" },
      { Title: "007: The Pierce Brosnan Collection", Year: "0", UPC: "883904334255", Format: "Blu-ray" },
    ], "movies");
    expect(rows).toHaveLength(3);
    expect((rows[0].metadata as any).set_contents).toHaveLength(2);
    expect((rows[1].metadata as any)?.set_contents).toBeUndefined();
    expect(rows[2].year).toBeUndefined();
  });
});

describe("buildDiscEntries", () => {
  it("lists every format, extra discs go to Blu-ray", () => {
    expect(buildDiscEntries(["DVD", "Blu-ray", "Digital"], 3).map((d) => d.format)).toEqual(["Blu-ray", "Blu-ray", "DVD"]);
    expect(buildDiscEntries(["Blu-ray", "4K"], 3).map((d) => d.format)).toEqual(["4K", "Blu-ray", "Blu-ray"]);
  });

  it("uses per-format counts when known", () => {
    expect(buildDiscEntries(["4K", "Blu-ray", "DVD"], 4, { "4K": 1, "Blu-ray": 2, DVD: 1 }).map((d) => d.format))
      .toEqual(["4K", "Blu-ray", "Blu-ray", "DVD"]);
  });

  it("keeps a digital copy disc as its own disc", () => {
    expect(buildDiscEntries(["Blu-ray", "Digital Copy Disc", "Digital"], null).map((d) => d.format))
      .toEqual(["Blu-ray", "Digital Copy Disc"]);
  });

  it("respects a stated disc count", () => {
    expect(buildDiscEntries(["Blu-ray"], 1)).toHaveLength(1);
    expect(buildDiscEntries([], 2)).toEqual([]);
  });
});
