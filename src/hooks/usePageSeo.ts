import { useEffect } from "react";

const SITE_ORIGIN = "https://discstacked.app";

interface PageSeoOptions {
  /** Path for the canonical link, e.g. "/terms". Omit to leave index.html's canonical alone. */
  canonicalPath?: string;
  /** When true, adds a robots noindex meta and drops the canonical link. */
  noindex?: boolean;
}

/**
 * Per-route SEO tweaks for the SPA. index.html ships a site-wide canonical of "/",
 * so pages with their own content point canonical at themselves, and the
 * catch-all NotFound marks itself noindex. Everything is restored on unmount.
 */
export function usePageSeo({ canonicalPath, noindex }: PageSeoOptions) {
  useEffect(() => {
    const head = document.head;
    const canonical = head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    const previousHref = canonical?.getAttribute("href") ?? null;
    let robots: HTMLMetaElement | null = null;

    if (noindex) {
      robots = document.createElement("meta");
      robots.name = "robots";
      robots.content = "noindex";
      head.appendChild(robots);
      canonical?.remove();
    } else if (canonicalPath && canonical) {
      canonical.setAttribute("href", `${SITE_ORIGIN}${canonicalPath}`);
    }

    return () => {
      robots?.remove();
      if (!canonical) return;
      if (!canonical.isConnected) head.appendChild(canonical);
      if (previousHref !== null) canonical.setAttribute("href", previousHref);
    };
  }, [canonicalPath, noindex]);
}
