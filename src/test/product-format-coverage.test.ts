import { describe, expect, it } from "vitest";
import { planProductFormatCoverage, type CoverageProduct } from "@/lib/product-format-coverage";

const product = (overrides: Partial<CoverageProduct> = {}): CoverageProduct => ({
  id: "pp-1",
  formats: ["Blu-ray"],
  barcode: null,
  is_multi_title: false,
  disc_count: 1,
  created_at: "2026-01-01T00:00:00Z",
  ...overrides,
});

describe("planProductFormatCoverage (multi-format save)", () => {
  it("extends a Blu-ray-only product when the title is a Blu-ray + DVD combo", () => {
    const plan = planProductFormatCoverage(
      { formats: ["Blu-ray", "DVD"], format: "Blu-ray", barcode: null },
      [product()],
    );
    expect(plan).toEqual({ action: "extend", productId: "pp-1", formats: ["Blu-ray", "DVD"], discCount: 2 });
  });

  it("creates one combo product for a 4K + Blu-ray + Digital title with no product", () => {
    const plan = planProductFormatCoverage(
      { formats: ["4K", "Blu-ray", "Digital"], format: "4K", barcode: "123" },
      [],
    );
    // Digital is listed on the product but is not counted as a disc.
    expect(plan).toEqual({ action: "create", formats: ["4K", "Blu-ray", "Digital"], discCount: 2 });
  });

  it("is a no-op when the products already cover every format", () => {
    expect(planProductFormatCoverage(
      { formats: ["Blu-ray", "DVD"], format: "Blu-ray", barcode: null },
      [product({ id: "a", formats: ["Blu-ray"] }), product({ id: "b", formats: ["DVD"] })],
    )).toEqual({ action: "none" });
  });

  it("leaves wishlist items and items without formats alone", () => {
    expect(planProductFormatCoverage({ formats: [], format: null, barcode: null }, [])).toEqual({ action: "none" });
    expect(planProductFormatCoverage({ formats: ["Blu-ray", "DVD"], format: "Blu-ray", barcode: null, wishlist: true }, []))
      .toEqual({ action: "none" });
  });

  it("falls back to the legacy single format column", () => {
    expect(planProductFormatCoverage({ formats: null, format: "DVD", barcode: null }, [product()]))
      .toMatchObject({ action: "extend", formats: ["Blu-ray", "DVD"] });
  });

  it("prefers the barcode-matching single-title product and never extends a box set", () => {
    const plan = planProductFormatCoverage(
      { formats: ["Blu-ray", "DVD", "4K"], format: "Blu-ray", barcode: "999" },
      [
        product({ id: "box", formats: ["Blu-ray"], is_multi_title: true, created_at: "2025-01-01" }),
        product({ id: "old", formats: ["DVD"], created_at: "2025-06-01" }),
        product({ id: "match", formats: ["DVD"], barcode: "999", created_at: "2026-06-01", disc_count: 3 }),
      ],
    );
    expect(plan).toEqual({ action: "extend", productId: "match", formats: ["DVD", "4K"], discCount: 3 });
  });

  it("creates a separate product when only a multi-title box set is linked", () => {
    expect(planProductFormatCoverage(
      { formats: ["Blu-ray", "DVD"], format: "Blu-ray", barcode: null },
      [product({ is_multi_title: true })],
    )).toEqual({ action: "create-extra", formats: ["DVD"], discCount: 1 });
  });
});
