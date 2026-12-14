import { describe, it, expect, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import NotFound from "@/pages/NotFound";
import { usePageSeo } from "@/hooks/usePageSeo";

function CanonicalProbe({ path }: { path: string }) {
  usePageSeo({ canonicalPath: path });
  return null;
}

describe("usePageSeo", () => {
  beforeEach(() => {
    document.head.innerHTML = '<link rel="canonical" href="https://discstacked.app/" />';
  });

  it("marks unknown routes noindex and shows a not-found message", () => {
    const { unmount } = render(
      <MemoryRouter initialEntries={["/no-such-page"]}>
        <Routes>
          <Route path="/" element={<p>home</p>} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByText(/page not found/i)).toBeTruthy();
    expect(screen.queryByText("home")).toBeNull();
    expect(document.head.querySelector('meta[name="robots"]')?.getAttribute("content")).toBe("noindex");
    expect(document.head.querySelector('link[rel="canonical"]')).toBeNull();

    unmount();
    expect(document.head.querySelector('meta[name="robots"]')).toBeNull();
    expect(document.head.querySelector('link[rel="canonical"]')?.getAttribute("href")).toBe("https://discstacked.app/");
  });

  it("points canonical at the page's own URL and restores it", () => {
    const { unmount } = render(<CanonicalProbe path="/terms" />);
    expect(document.head.querySelector('link[rel="canonical"]')?.getAttribute("href")).toBe("https://discstacked.app/terms");
    unmount();
    expect(document.head.querySelector('link[rel="canonical"]')?.getAttribute("href")).toBe("https://discstacked.app/");
  });
});
