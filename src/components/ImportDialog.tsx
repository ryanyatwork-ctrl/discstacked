import { useMemo, useState, useRef } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Upload, ArrowLeft, Trash2, Download, FileSpreadsheet, ClipboardCheck, AlertTriangle, CircleCheck } from "lucide-react";
import { useImportItems } from "@/hooks/useMediaItems";
import { MediaTab } from "@/lib/types";
import { toast } from "@/hooks/use-toast";
import { TAB_LABELS, mapClzRow, parseCsv, generateImportTemplateCsv, downloadImportTemplateXlsx } from "@/lib/import-utils";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { checkImportList, importCheckToCsv } from "@/lib/import-validation";
import type { ImportSourceRow } from "@/lib/import-validation";
import { prepareImportItemsOneToOne } from "@/lib/import-preview";
import { annotateMultiFilmSet, getSetContents } from "@/lib/multi-film-sets";

interface ImportDialogProps {
  activeTab: MediaTab;
}

export function ImportDialog({ activeTab }: ImportDialogProps) {
  // Never wipe a collection by default: a re-import adds new packages and updates matches.
  const defaultReplaceExisting = false;
  const [open, setOpen] = useState(false);
  const [previewItems, setPreviewItems] = useState<Record<string, any>[] | null>(null);
  const [rawRowCount, setRawRowCount] = useState(0);
  const [importFileName, setImportFileName] = useState("");
  const [replaceExisting, setReplaceExisting] = useState(defaultReplaceExisting);
  const [previewSearch, setPreviewSearch] = useState("");
  const [sourceRows, setSourceRows] = useState<ImportSourceRow[]>([]);
  const [showImportCheck, setShowImportCheck] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const importMutation = useImportItems();

  const resetPreview = () => {
    setPreviewItems(null);
    setRawRowCount(0);
    setImportFileName("");
    setPreviewSearch("");
    setSourceRows([]);
    setShowImportCheck(false);
    setReplaceExisting(defaultReplaceExisting);
  };

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      let rawItems: Record<string, string>[];
      const fileName = file.name.toLowerCase();

      if (fileName.endsWith(".json")) {
        const text = await file.text();
        const parsed = JSON.parse(text);
        rawItems = Array.isArray(parsed) ? parsed : [parsed];
      } else if (fileName.endsWith(".csv") || fileName.endsWith(".txt")) {
        const text = await file.text();
        rawItems = parseCsv(text);
      } else if (fileName.endsWith(".xlsx") || fileName.endsWith(".xls")) {
        const XLSX = await import("xlsx");
        const buffer = await file.arrayBuffer();
        const workbook = XLSX.read(buffer, { type: "array" });
        const firstSheet = workbook.SheetNames[0];
        const sheet = workbook.Sheets[firstSheet];
        const csvText = XLSX.utils.sheet_to_csv(sheet);
        rawItems = parseCsv(csvText);
      } else {
        toast({ title: "Invalid file", description: "Please upload a .csv, .txt, .xlsx, or .json file.", variant: "destructive" });
        return;
      }

      if (rawItems.length === 0) {
        toast({ title: "Empty file", description: "No items found in the file.", variant: "destructive" });
        return;
      }

      const prepared = prepareImportItemsOneToOne(rawItems, activeTab);
      const mappedSourceRows = rawItems.map((row, index) => {
        const mapped = mapClzRow(row, activeTab);
        return {
          sourceRow: index + 2,
          title: mapped.title,
          barcode: mapped.barcode,
        };
      });
      setPreviewItems(prepared);
      setSourceRows(mappedSourceRows);
      setRawRowCount(rawItems.length);
      setImportFileName(file.name);
      toast({ title: "Import ready for review", description: `${prepared.length} items parsed from ${file.name}.` });
    } catch (err: any) {
      toast({ title: "Import failed", description: err.message, variant: "destructive" });
    }

    if (fileRef.current) fileRef.current.value = "";
  };

  const updatePreviewItem = (previewId: string, patch: Record<string, any>) => {
    setPreviewItems((prev) =>
      (prev || []).map((item) => {
        if (item._previewId !== previewId) return item;
        let next = { ...item, ...patch };
        if ("title" in patch && (activeTab === "movies" || activeTab === "music-films") && !item._mediaTypeOverride) {
          const { set_contents: _oldSet, is_multi_title: _oldMulti, ...restMeta } = (item.metadata || {}) as Record<string, any>;
          next = annotateMultiFilmSet({ ...next, metadata: restMeta });
        }
        if (patch.formats) {
          next.format = patch.formats[0] || null;
        }
        return next;
      }),
    );
  };

  const updateFormats = (previewId: string, rawValue: string) => {
    const formats = rawValue
      .split(",")
      .map((value) => value.trim())
      .filter(Boolean);
    updatePreviewItem(previewId, { formats, format: formats[0] || null });
  };

  const removePreviewItem = (previewId: string) => {
    setPreviewItems((prev) => (prev || []).filter((item) => item._previewId !== previewId));
  };

  const handleImport = async (skipBlockedRows = false) => {
    if (!previewItems || previewItems.length === 0) return;

    try {
      const blockedRows = new Set(importCheck.blockedSourceRows);
      const selectedItems = skipBlockedRows
        ? previewItems.filter((item) => !blockedRows.has(Number(item._sourceRow)))
        : previewItems;
      toast({ title: "Importing…", description: `Saving ${selectedItems.length} reviewed items…` });
      const cleaned = selectedItems.map(({ _previewId, _sourceRow, ...item }) => item);
      const outcome = await importMutation.mutateAsync({
        items: cleaned,
        mediaType: activeTab,
        replace: replaceExisting,
      });
      const sets = outcome.sets;
      const setNote = sets.packages > 0
        ? `; ${sets.packages} multi-film set${sets.packages === 1 ? "" : "s"} saved with ${sets.films} films`
        : "";
      const setSkipNote = sets.skipped > 0
        ? `; ${sets.skipped} set${sets.skipped === 1 ? " was" : "s were"} already in your collection`
        : "";

      toast({
        title: "Import complete",
        description: `${cleaned.length} items imported from ${importFileName || "your file"}${setNote}${setSkipNote}${skipBlockedRows ? `; skipped rows ${importCheck.blockedSourceRows.join(", ")}` : ""}.`,
      });
      resetPreview();
      setOpen(false);
    } catch (err: any) {
      toast({ title: "Import failed", description: err.message, variant: "destructive" });
    }
  };

  const isCds = activeTab === "cds";
  const isMovies = activeTab === "movies" || activeTab === "music-films";
  const filteredPreviewItems = (previewItems || []).filter((item) => {
    if (!previewSearch.trim()) return true;
    const needle = previewSearch.toLowerCase();
    return [
      item.title,
      item.barcode,
      item.metadata?.artist,
      item.metadata?.catalog_number,
      item.metadata?.label,
      item.metadata?.edition,
      item.metadata?.edition?.package_title,
    ]
      .filter(Boolean)
      .some((value) => String(value).toLowerCase().includes(needle));
  });
  const previewRows = filteredPreviewItems.slice(0, 75);
  const setRowCount = (previewItems || []).filter((item) => getSetContents(item.metadata).length > 1).length;
  const barcodeCount = (previewItems || []).filter((item) => item.barcode).length;
  const destinationCounts = useMemo(
    () => (previewItems || []).reduce<Record<string, number>>((counts, item) => {
      const destination = item._mediaTypeOverride || activeTab;
      counts[destination] = (counts[destination] || 0) + 1;
      return counts;
    }, {}),
    [activeTab, previewItems],
  );
  const destinationSummary = Object.entries(destinationCounts)
    .map(([destination, count]) => `${count} ${TAB_LABELS[destination] || destination}`)
    .join(" · ");
  const importCheck = useMemo(
    () => checkImportList(sourceRows, previewItems || []),
    [sourceRows, previewItems],
  );
  const itemDelta = importCheck.importItemCount - importCheck.sourceRowCount;
  const blockedRowsSummary = importCheck.blockedSourceRows.length > 0
    ? importCheck.blockedSourceRows.slice(0, 8).join(", ") + (importCheck.blockedSourceRows.length > 8 ? ", …" : "")
    : "";

  const downloadImportCheck = () => {
    const csv = importCheckToCsv(importCheck);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${(importFileName || "import").replace(/\.[^.]+$/, "")}-discstacked-check.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <Dialog open={open} onOpenChange={(nextOpen) => { setOpen(nextOpen); if (!nextOpen) resetPreview(); }}>
      <DialogTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="text-muted-foreground hover:text-foreground"
          aria-label={`Import to ${TAB_LABELS[activeTab]}`}
        >
          <Upload className="h-4 w-4" />
        </Button>
      </DialogTrigger>
      <DialogContent className="bg-card border-border max-w-4xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-foreground">Import to {TAB_LABELS[activeTab]}</DialogTitle>
        </DialogHeader>
        {!previewItems ? (
          <div className="space-y-4 py-4">
            <p className="text-sm text-muted-foreground">
              Upload a <strong>.csv</strong>, <strong>.txt</strong>, <strong>.xlsx</strong>, or <strong>.json</strong> file. You’ll get a review step before anything is imported.
            </p>
            <p className="text-xs text-muted-foreground">
              {isCds ? (
                <>Supports <code className="text-accent">CLZ Music Collector</code> exports and standard files. Catalog number, label, country, packaging, sleeve condition, and other edition fields are preserved for collector-grade imports.</>
              ) : activeTab === "games" ? (
                <>Supports <code className="text-accent">CLZ Game Collector</code> exports and standard files. When <code>Replace existing</code> is off, DiscStacked now merges CLZ games into matching VideoGameGeek items instead of blindly duplicating them.</>
              ) : (
                <>Supports <code className="text-accent">CLZ</code> and <code className="text-accent">Blu-ray.com</code> exports. Every parsed source row remains one owned item, including box sets and multi-movie packages.</>
              )}
            </p>
            {activeTab === "games" && (
              <div className="rounded-md border border-border/60 bg-secondary/20 p-3 space-y-2 text-xs text-muted-foreground">
                <p className="font-medium text-foreground">Recommended CLZ Game export settings</p>
                <p>Use <strong>Export to &gt; Text...</strong> in CLZ Game Collector with <strong>UTF8</strong>, <strong>Include Field Names on First Row</strong>, <strong>Comma (,)</strong> delimiter, <strong>Double Quote</strong> text qualifier, and <strong>Replace Line Breaks by Space</strong>.</p>
                <p><strong>Best fields:</strong> <code>Title</code>, <code>Platform</code>, <code>Genre</code>, <code>Release Year</code>, <code>Publisher</code>, <code>Developer</code>, plus <code>Barcode</code>, <code>Condition</code>, <code>Completed</code>, <code>Release Date</code>, <code>Language</code>, <code>Sound/Music</code>, <code>Multiplayer Support</code>, and <code>Links</code> when available.</p>
                <p>Imports match existing games by <code>barcode</code> first, then by <code>title + platform + year</code>, so CLZ can safely enrich your VGG imports when you leave <code>Replace existing</code> off.</p>
              </div>
            )}
            {isCds && (
              <div className="rounded-md border border-border/60 bg-secondary/20 p-3 space-y-2 text-xs text-muted-foreground">
                <p className="font-medium text-foreground">Recommended CLZ Music export settings</p>
                <p>Use <strong>Export to &gt; Text...</strong> in CLZ Music Collector with <strong>UTF8</strong>, <strong>Include Field Names on First Row</strong>, <strong>Comma (,)</strong> delimiter, <strong>Double Quote</strong> text qualifier, and <strong>Replace Line Breaks by Space</strong>.</p>
                <p><strong>Best fields:</strong> <code>Artist</code>, <code>Title</code>, <code>Release Year</code>, <code>Format</code>, <code>Tracks</code>, <code>Length</code>, <code>Genre</code>, <code>Label</code>, <code>Cat. Number</code>, <code>UPC (Barcode)</code>, <code>Discs</code>, <code>Subtitle</code>, <code>Country</code>, <code>Notes</code>, <code>Packaging</code>, <code>Package/Sleeve Condition</code>, and any cover/image references you keep in CLZ.</p>
                <p>Music imports do <strong>not</strong> silently merge duplicate-looking rows now. If CLZ has multiple copies or multiple variants, DiscStacked keeps them as separate owned items.</p>
              </div>
            )}
            {isMovies && (
              <div className="rounded-md border border-border/60 bg-secondary/20 p-3 space-y-3 text-xs text-muted-foreground">
                <div className="space-y-1">
                  <p className="font-medium text-foreground">Collector Field Key & Supported Values</p>
                  <p className="text-[11px]">The import engine is extremely lenient and case-insensitive (e.g. <code>bluray</code>, <code>Blu-Ray</code>, and <code>STANDARD</code> work seamlessly):</p>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-[11px] bg-background/60 p-2.5 rounded border border-border/40">
                  <div>
                    <strong className="text-foreground">Formats:</strong> <code>4K</code>, <code>Blu-ray</code>, <code>3D</code>, <code>DVD</code>, <code>Digital</code> (combo strings like <em>"4K Ultra HD + Blu-ray + Digital"</em> are parsed into individual disc formats).
                  </div>
                  <div>
                    <strong className="text-foreground">Case Types:</strong> <code>Standard</code>, <code>SteelBook</code>, <code>Box Set</code>, <code>DigiPack</code>, <code>DigiBook</code>, <code>Slipcase</code>, <code>Collection</code>, <code>Multi Pack</code>, <code>Metal Tin</code>, <code>Clamshell</code>.
                  </div>
                  <div>
                    <strong className="text-foreground">Release Years:</strong> <code>Movie Release Year</code> (theatrical premiere, e.g. 1982) vs <code>Blu-Ray Release Year</code> (physical disc edition, e.g. 2017).
                  </div>
                  <div>
                    <strong className="text-foreground">Digital Code Status:</strong> <code>Included (Unused)</code>, <code>Used / Redeemed</code>, <code>Digital Copy Disc (Digital-on-Disc)</code>, <code>Missing</code>, <code>Expired</code>, <code>Not Included</code>.
                  </div>
                  <div>
                    <strong className="text-foreground">Digital Platforms:</strong> <code>Movies Anywhere</code>, <code>Apple TV / iTunes</code>, <code>Vudu / Fandango</code>, <code>Google Play</code>, <code>Prime Video</code>, <code>UltraViolet</code>.
                  </div>
                  <div>
                    <strong className="text-foreground">Slipcover:</strong> <code>Yes</code>, <code>No</code>, <code>Included</code>, <code>Missing</code>, <code>Damaged</code>, <code>Embossed</code>, <code>Lenticular</code> (or 1 / 0).
                  </div>
                </div>
                <p className="text-[11px] text-muted-foreground/80">
                  Directly accepts <strong>Blu-ray.com</strong>, <strong>CLZ Movie Collector</strong>, custom <strong>.csv</strong>, <strong>.xlsx</strong>, and <strong>.json</strong> exports.
                </p>
              </div>
            )}
            <input
              ref={fileRef}
              type="file"
              accept=".csv,.txt,.xlsx,.xls,.json"
              onChange={handleFile}
              className="hidden"
            />
            <div className="flex flex-col sm:flex-row gap-2 pt-2">
              <Button
                onClick={() => fileRef.current?.click()}
                disabled={importMutation.isPending}
                className="flex-1 gap-2"
              >
                <Upload className="h-4 w-4" />
                {importMutation.isPending ? "Importing..." : "Choose File to Import"}
              </Button>
              <Button
                variant="outline"
                onClick={async () => {
                  try {
                    await downloadImportTemplateXlsx(activeTab);
                    toast({ title: "Excel template downloaded", description: `Saved discstacked-template-${activeTab}.xlsx with sample items and field key guide.` });
                  } catch (e: any) {
                    toast({ title: "Download failed", description: e.message, variant: "destructive" });
                  }
                }}
                className="gap-2"
              >
                <FileSpreadsheet className="h-4 w-4 text-emerald-500" />
                Download Excel (.xlsx)
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  const csvContent = generateImportTemplateCsv(activeTab);
                  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
                  const url = URL.createObjectURL(blob);
                  const link = document.createElement("a");
                  link.setAttribute("href", url);
                  link.setAttribute("download", `discstacked-template-${activeTab}.csv`);
                  document.body.appendChild(link);
                  link.click();
                  document.body.removeChild(link);
                  URL.revokeObjectURL(url);
                  toast({ title: "Template downloaded", description: `Saved discstacked-template-${activeTab}.csv` });
                }}
                className="gap-1.5 text-xs text-muted-foreground hover:text-foreground"
              >
                <Download className="h-3.5 w-3.5" />
                .csv
              </Button>
            </div>
          </div>
        ) : (
          <div className="space-y-4 py-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-sm font-medium text-foreground">{importFileName}</p>
                <p className="text-xs text-muted-foreground">
                  {rawRowCount} parsed source rows → {previewItems.length} prepared import items
                </p>
                <p className="text-[11px] text-muted-foreground">
                  {barcodeCount} prepared items with barcodes · {previewItems.length - barcodeCount} without barcodes
                </p>
                {destinationSummary && (
                  <p className="text-[11px] text-muted-foreground">
                    Destination: {destinationSummary}
                  </p>
                )}
              </div>
              <Button variant="outline" size="sm" className="gap-2" onClick={resetPreview}>
                <ArrowLeft className="h-3.5 w-3.5" />
                Choose Different File
              </Button>
            </div>

            <div className="rounded-md border border-border/60 bg-secondary/10 p-3">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-start gap-2">
                  {importCheck.blockers.length > 0 ? (
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-destructive" />
                  ) : (
                    <CircleCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
                  )}
                  <div>
                    <p className="text-sm font-medium text-foreground">
                      {importCheck.blockers.length > 0
                        ? `${importCheck.blockers.length} blocking issue${importCheck.blockers.length === 1 ? "" : "s"}`
                        : "List is safe to import"}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {importCheck.warnings.length} warning{importCheck.warnings.length === 1 ? "" : "s"}
                      {itemDelta === 0
                        ? " · one prepared item per source row"
                        : ` · count mismatch: ${Math.abs(itemDelta)} ${itemDelta > 0 ? "extra" : "missing"} prepared item${Math.abs(itemDelta) === 1 ? "" : "s"}`}
                    </p>
                    {blockedRowsSummary && (
                      <p className="text-xs font-medium text-destructive">
                        Rows {blockedRowsSummary} won&apos;t import unless corrected.
                      </p>
                    )}
                  </div>
                </div>
                <Button variant="outline" size="sm" className="gap-2" onClick={() => setShowImportCheck((value) => !value)}>
                  <ClipboardCheck className="h-3.5 w-3.5" />
                  {showImportCheck ? "Hide list check" : "Check this list"}
                </Button>
              </div>

              {showImportCheck && (
                <div className="mt-3 space-y-3 border-t border-border/60 pt-3">
                  <div className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-3 lg:grid-cols-6">
                    <div className="rounded bg-background/60 p-2"><span className="block text-muted-foreground">Parsed source rows</span><strong>{importCheck.sourceRowCount}</strong></div>
                    <div className="rounded bg-background/60 p-2"><span className="block text-muted-foreground">Prepared items</span><strong>{importCheck.importItemCount}</strong></div>
                    <div className="rounded bg-background/60 p-2"><span className="block text-muted-foreground">Valid to import</span><strong>{importCheck.validItemCount}</strong></div>
                    <div className="rounded bg-background/60 p-2"><span className="block text-muted-foreground">Rows blocked</span><strong>{importCheck.blockedSourceRows.length}</strong></div>
                    <div className="rounded bg-background/60 p-2"><span className="block text-muted-foreground">With barcode</span><strong>{importCheck.barcodeCount}</strong></div>
                    <div className="rounded bg-background/60 p-2"><span className="block text-muted-foreground">Without barcode</span><strong>{importCheck.missingBarcodeCount}</strong></div>
                  </div>

                  {(importCheck.blockers.length > 0 || importCheck.warnings.length > 0) ? (
                    <>
                      <div className="max-h-56 space-y-1.5 overflow-y-auto pr-1">
                        {[...importCheck.blockers, ...importCheck.warnings].map((issue, index) => (
                          <div key={`${issue.severity}-${issue.location}-${index}`} className="rounded border border-border/50 bg-background/50 p-2 text-xs">
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                              <span className={issue.severity === "blocker" ? "font-medium text-destructive" : "font-medium text-amber-500"}>
                                {issue.severity === "blocker" ? "BLOCKER" : "WARNING"}
                              </span>
                              <span className="text-muted-foreground">{issue.location}</span>
                              <span className="font-medium text-foreground">{issue.title}</span>
                              {issue.barcode && <code className="text-muted-foreground">{issue.barcode}</code>}
                            </div>
                            <p className="mt-1 text-muted-foreground">{issue.message}</p>
                          </div>
                        ))}
                      </div>
                      <Button variant="ghost" size="sm" className="gap-2" onClick={downloadImportCheck}>
                        <Download className="h-3.5 w-3.5" />
                        Download full check report (.csv)
                      </Button>
                    </>
                  ) : (
                    <p className="text-xs text-muted-foreground">No row-level problems were found.</p>
                  )}
                </div>
              )}
            </div>

            <div className="flex flex-col gap-3 rounded-md border border-border/60 bg-secondary/10 p-3 md:flex-row md:items-center md:justify-between">
              <div className="space-y-1">
                <Label htmlFor="preview-search" className="text-xs text-muted-foreground">Search titles or barcodes</Label>
                <Input
                  id="preview-search"
                  value={previewSearch}
                  onChange={(e) => setPreviewSearch(e.target.value)}
                  placeholder="Filter preview..."
                  className="h-8 w-full md:w-72"
                />
              </div>
              <div className="flex flex-col gap-1">
                <div className="flex items-center gap-3">
                  <Switch id="replace-existing" checked={replaceExisting} onCheckedChange={setReplaceExisting} />
                  <Label htmlFor="replace-existing" className="text-sm text-foreground">
                    Replace existing {TAB_LABELS[activeTab]}
                  </Label>
                </div>
                {replaceExisting ? (
                  <p className="flex items-center gap-1 text-[11px] text-destructive">
                    <AlertTriangle className="h-3 w-3" />
                    Deletes everything already in {TAB_LABELS[activeTab]} first, including edits and disc notes.
                  </p>
                ) : (
                  <p className="text-[11px] text-muted-foreground">
                    Adds new packages and updates ones you already have.
                  </p>
                )}
              </div>
            </div>
            {setRowCount > 0 && (
              <p className="text-xs text-muted-foreground">
                {setRowCount} multi-film set{setRowCount === 1 ? "" : "s"} found. Each set is saved as one package, and every film in it gets its own title.
              </p>
            )}

            <div className="rounded-md border border-border overflow-x-auto">
              <div className="min-w-[680px]">
              <div className="grid grid-cols-[minmax(220px,2fr)_90px_minmax(150px,1.2fr)_minmax(170px,1.3fr)_44px] gap-2 border-b border-border bg-secondary/20 px-3 py-2 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                <span>Title</span>
                <span>Year</span>
                <span>Barcode</span>
                <span>Formats</span>
                <span />
              </div>
              <div className="max-h-[46vh] overflow-y-auto">
                {previewRows.map((item) => (
                  <div
                    key={item._previewId}
                    className="grid grid-cols-[minmax(220px,2fr)_90px_minmax(150px,1.2fr)_minmax(170px,1.3fr)_44px] gap-2 border-b border-border/60 px-3 py-2"
                  >
                    <div className="min-w-0">
                      <Input
                        value={item.title || ""}
                        onChange={(e) => updatePreviewItem(item._previewId, { title: e.target.value })}
                        className="h-8"
                      />
                      {getSetContents(item.metadata).length > 1 && (
                        <p className="mt-1 truncate text-[10px] text-primary">
                          Set of {getSetContents(item.metadata).length}: {getSetContents(item.metadata).map((film) => film.title).join(", ")}
                        </p>
                      )}
                    </div>
                    <Input
                      value={item.year ?? ""}
                      onChange={(e) => updatePreviewItem(item._previewId, { year: e.target.value ? parseInt(e.target.value, 10) || null : null })}
                      className="h-8"
                      inputMode="numeric"
                    />
                    <Input
                      value={item.barcode || ""}
                      onChange={(e) => updatePreviewItem(item._previewId, { barcode: e.target.value })}
                      className="h-8 font-mono"
                    />
                    <Input
                      value={(item.formats || []).join(", ")}
                      onChange={(e) => updateFormats(item._previewId, e.target.value)}
                      className="h-8"
                      placeholder="Blu-ray, DVD, Digital"
                    />
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8"
                      onClick={() => removePreviewItem(item._previewId)}
                    >
                      <Trash2 className="h-3.5 w-3.5 text-muted-foreground" />
                    </Button>
                  </div>
                ))}
              </div>
              </div>
            </div>

            {filteredPreviewItems.length > previewRows.length && (
              <p className="text-xs text-muted-foreground">
                Showing the first {previewRows.length} matching rows. Use search to edit a specific item before import.
              </p>
            )}

            <div className="flex flex-wrap justify-end gap-2">
              {importCheck.blockedSourceRows.length > 0 && !importCheck.hasUnskippableBlockers && importCheck.validItemCount > 0 && (
                <Button
                  onClick={() => handleImport(true)}
                  disabled={importMutation.isPending}
                  className="min-w-52"
                >
                  {importMutation.isPending ? "Importing..." : `Import ${importCheck.validItemCount} Valid Items`}
                </Button>
              )}
              <Button onClick={() => handleImport(false)} disabled={importMutation.isPending || previewItems.length === 0 || importCheck.blockers.length > 0} className="min-w-44">
                {importMutation.isPending
                  ? "Importing..."
                  : importCheck.blockers.length > 0
                    ? `Fix ${importCheck.blockers.length} Blocker${importCheck.blockers.length === 1 ? "" : "s"}`
                    : `Import ${previewItems.length} Items`}
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
