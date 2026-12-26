import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  FileText,
  Loader2,
  Maximize2,
  Minimize2,
  RotateCw,
  Scan,
  X,
  ZoomIn,
  ZoomOut
} from 'lucide-react';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { clampPdfPage, clampPdfZoom, stepPdfZoom } from '../domain/calculations';
import { MediaPreview } from '../types';
import { isPdfDataUrl } from '../utils/core';

// Bundle worker locally via Vite so PDFs render 100% offline without external CDNs.
pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

interface MediaViewerProps {
  media: MediaPreview | null;
  onClose: () => void;
}

function decodeDataUrlToBytes(dataUrl: string): Uint8Array | null {
  try {
    const commaIdx = dataUrl.indexOf(',');
    if (commaIdx === -1) return null;
    const b64 = dataUrl.slice(commaIdx + 1);
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) {
      bytes[i] = bin.charCodeAt(i);
    }
    return bytes;
  } catch {
    return null;
  }
}

/**
 * Full-screen Lightbox & Offline Canvas PDF Viewer.
 * Renders PDFs natively onto high-DPI canvas via pdf.js with zoom in/out, fit-width,
 * rotation, page navigation, download, and true Fullscreen toggle across phone/tablet/desktop.
 */
export function MediaViewer({ media, onClose }: MediaViewerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const pdfDocRef = useRef<pdfjsLib.PDFDocumentProxy | null>(null);
  const loadingTaskRef = useRef<pdfjsLib.PDFDocumentLoadingTask | null>(null);
  const renderTaskRef = useRef<pdfjsLib.RenderTask | null>(null);

  const [zoom, setZoom] = useState(1);
  const [fitWidthMode, setFitWidthMode] = useState(true);
  const [rotation, setRotation] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);

  // PDF specific states
  const [pageNum, setPageNum] = useState(1);
  const [numPages, setNumPages] = useState(0);
  const [pdfLoading, setPdfLoading] = useState(false);
  const [pdfError, setPdfError] = useState<string | null>(null);
  const [stageWidth, setStageWidth] = useState(800);

  const isPdf = Boolean(media && (media.kind === 'pdf' || isPdfDataUrl(media.src) || /\.pdf($|\?)/i.test(media.filename || media.src)));

  // Track stage container width for responsive fit-width rendering on phone/tablet & orientation change
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const updateSize = () => {
      const next = Math.max(240, el.clientWidth - 24);
      setStageWidth(next);
    };
    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(el);
    window.addEventListener('orientationchange', updateSize);
    return () => {
      ro.disconnect();
      window.removeEventListener('orientationchange', updateSize);
    };
  }, [media, isFullscreen]);

  // Reset states when opening a new file
  useEffect(() => {
    setZoom(1);
    setFitWidthMode(true);
    setRotation(0);
    setPageNum(1);
    setNumPages(0);
    setPdfError(null);
  }, [media?.src]);

  // Track browser fullscreen state
  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const toggleFullscreen = useCallback(async () => {
    const el = containerRef.current;
    if (!el) return;
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else if (el.requestFullscreen) {
        await el.requestFullscreen();
      } else {
        // Fallback CSS maximized state for iOS Safari / sandboxed WebViews
        setIsFullscreen(f => !f);
      }
    } catch {
      setIsFullscreen(f => !f);
    }
  }, []);

  // Load PDF document via pdf.js
  useEffect(() => {
    if (!media || !isPdf) return;
    let cancelled = false;
    let activeTask: pdfjsLib.PDFDocumentLoadingTask | null = null;
    setPdfLoading(true);
    setPdfError(null);

    const load = async () => {
      try {
        if (loadingTaskRef.current) {
          const prevTask = loadingTaskRef.current;
          loadingTaskRef.current = null;
          pdfDocRef.current = null;
          await prevTask.destroy().catch(() => {});
        }
        const loadingTask = media.src.startsWith('data:')
          ? pdfjsLib.getDocument({ data: decodeDataUrlToBytes(media.src) || undefined })
          : pdfjsLib.getDocument({ url: media.src });

        activeTask = loadingTask;
        loadingTaskRef.current = loadingTask;

        const doc = await loadingTask.promise;
        if (cancelled) {
          await loadingTask.destroy().catch(() => {});
          return;
        }
        pdfDocRef.current = doc;
        setNumPages(doc.numPages);
        setPageNum(1);
      } catch (err) {
        if (!cancelled) {
          console.warn('PDF load error:', err);
          setPdfError('File PDF tidak dapat ditampilkan langsung di sini. Anda tetap dapat mengunduhnya.');
        }
      } finally {
        if (!cancelled) setPdfLoading(false);
      }
    };

    void load();
    return () => {
      cancelled = true;
      if (renderTaskRef.current) {
        try { renderTaskRef.current.cancel(); } catch { /* ignore */ }
        renderTaskRef.current = null;
      }
      pdfDocRef.current = null;
      if (activeTask) {
        if (loadingTaskRef.current === activeTask) {
          loadingTaskRef.current = null;
        }
        void activeTask.destroy().catch(() => {});
      }
    };
  }, [media, isPdf]);

  // Render active PDF page to high-DPI canvas
  useEffect(() => {
    const doc = pdfDocRef.current;
    const canvas = canvasRef.current;
    if (!isPdf || !doc || !canvas || numPages === 0 || pdfError) return;

    let cancelled = false;
    const renderPage = async () => {
      try {
        if (renderTaskRef.current) {
          try { renderTaskRef.current.cancel(); } catch { /* ignore */ }
        }
        const safePage = clampPdfPage(pageNum, doc.numPages);
        const page = await doc.getPage(safePage);
        if (cancelled) return;

        const unscaled = page.getViewport({ scale: 1, rotation });
        const fitScale = Math.min(2.2, Math.max(0.35, stageWidth / unscaled.width));
        const logicalScale = fitWidthMode ? fitScale * zoom : zoom;
        const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
        const viewport = page.getViewport({ scale: logicalScale, rotation });

        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        canvas.width = Math.max(1, Math.floor(viewport.width * dpr));
        canvas.height = Math.max(1, Math.floor(viewport.height * dpr));
        canvas.style.width = `${Math.floor(viewport.width)}px`;
        canvas.style.height = `${Math.floor(viewport.height)}px`;

        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        const task = page.render({ canvasContext: ctx, viewport, canvas });
        renderTaskRef.current = task;
        await task.promise;
      } catch (err) {
        const name = (err as { name?: string })?.name;
        if (name !== 'RenderingCancelledException' && !cancelled) {
          console.warn('PDF render error:', err);
          setPdfError('Halaman PDF gagal dirender. Silakan coba zoom ulang atau unduh file.');
        }
      }
    };

    void renderPage();
    return () => {
      cancelled = true;
    };
  }, [isPdf, numPages, pageNum, zoom, fitWidthMode, rotation, stageWidth, pdfError]);

  // Keyboard shortcuts
  useEffect(() => {
    if (!media) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (document.fullscreenElement) {
          void document.exitFullscreen();
        } else {
          onClose();
        }
      }
      if (e.key === '+' || e.key === '=') setZoom(z => stepPdfZoom(z, 0.25));
      if (e.key === '-') setZoom(z => stepPdfZoom(z, -0.25));
      if (e.key === '0') {
        setZoom(1);
        setFitWidthMode(true);
        setRotation(0);
      }
      if (e.key === 'r' || e.key === 'R') setRotation(r => (r + 90) % 360);
      if (isPdf && numPages > 1) {
        if (e.key === 'ArrowRight' || e.key === 'PageDown') setPageNum(p => clampPdfPage(p + 1, numPages));
        if (e.key === 'ArrowLeft' || e.key === 'PageUp') setPageNum(p => clampPdfPage(p - 1, numPages));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [media, onClose, isPdf, numPages]);

  if (!media) return null;

  const handleDownload = () => {
    const a = document.createElement('a');
    a.href = media.src;
    a.download = media.filename || (isPdf ? 'lampiran.pdf' : 'gambar.jpg');
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  return (
    <div
      ref={containerRef}
      className="fixed inset-0 z-[70] flex flex-col bg-slate-950/96 text-white no-print"
      role="dialog"
      aria-modal="true"
      aria-label={`Pratinjau penuh: ${media.title}`}
      data-testid="media-viewer"
    >
      {/* Responsive Top Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 sm:px-4 py-2.5 border-b border-white/10 bg-slate-900/95 backdrop-blur shrink-0">
        <div className="min-w-0 flex-1">
          <div className="font-semibold text-xs sm:text-sm truncate">{media.title}</div>
          {media.subtitle && (
            <div className="text-[11px] text-slate-300 truncate">{media.subtitle}</div>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0 flex-wrap justify-end">
          <button
            type="button"
            data-testid="viewer-zoom-out"
            onClick={() => setZoom(z => stepPdfZoom(z, -0.25))}
            className="min-w-[38px] min-h-[38px] flex items-center justify-center rounded-xl bg-white/10 hover:bg-white/20 transition-colors"
            title="Perkecil (-)"
            aria-label="Perkecil"
          >
            <ZoomOut className="w-4 h-4" />
          </button>
          <span
            data-testid="viewer-zoom-label"
            className="text-xs font-mono-num min-w-[44px] text-center select-none"
          >
            {Math.round(clampPdfZoom(zoom) * 100)}%
          </span>
          <button
            type="button"
            data-testid="viewer-zoom-in"
            onClick={() => setZoom(z => stepPdfZoom(z, 0.25))}
            className="min-w-[38px] min-h-[38px] flex items-center justify-center rounded-xl bg-white/10 hover:bg-white/20 transition-colors"
            title="Perbesar (+)"
            aria-label="Perbesar"
          >
            <ZoomIn className="w-4 h-4" />
          </button>
          <button
            type="button"
            data-testid="viewer-fit-reset"
            onClick={() => { setZoom(1); setFitWidthMode(true); setRotation(0); }}
            className="min-w-[38px] min-h-[38px] hidden sm:flex items-center justify-center rounded-xl bg-white/10 hover:bg-white/20 transition-colors"
            title="Pas layar / Reset (0)"
            aria-label="Pas layar"
          >
            <Scan className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setRotation(r => (r + 90) % 360)}
            className="min-w-[38px] min-h-[38px] flex items-center justify-center rounded-xl bg-white/10 hover:bg-white/20 transition-colors"
            title="Putar 90° (R)"
            aria-label="Putar 90 derajat"
          >
            <RotateCw className="w-4 h-4" />
          </button>
          <button
            type="button"
            data-testid="viewer-fullscreen-btn"
            onClick={toggleFullscreen}
            className="min-w-[38px] min-h-[38px] flex items-center justify-center rounded-xl bg-white/10 hover:bg-white/20 transition-colors"
            title={isFullscreen ? 'Keluar layar penuh' : 'Layar penuh'}
            aria-label={isFullscreen ? 'Keluar layar penuh' : 'Layar penuh'}
          >
            {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={handleDownload}
            className="min-w-[38px] min-h-[38px] flex items-center justify-center rounded-xl bg-[#0D6A56] hover:bg-[#095343] transition-colors"
            title="Unduh file"
            aria-label="Unduh file"
          >
            <Download className="w-4 h-4" />
          </button>
          <button
            type="button"
            data-testid="viewer-close-btn"
            onClick={onClose}
            className="min-w-[38px] min-h-[38px] flex items-center justify-center rounded-xl bg-rose-600/85 hover:bg-rose-600 transition-colors"
            title="Tutup (Esc)"
            aria-label="Tutup pratinjau"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Stage */}
      <div
        ref={stageRef}
        className="flex-1 overflow-auto thin-scroll p-3 sm:p-5"
        onClick={(e) => {
          if (e.target === e.currentTarget && !isPdf) onClose();
        }}
      >
        {isPdf ? (
          <div className="w-max min-w-full min-h-full flex flex-col items-center justify-center">
            {pdfLoading && (
              <div className="flex flex-col items-center gap-2 text-slate-300 text-xs py-12">
                <Loader2 className="w-7 h-7 animate-spin text-teal-400" />
                <span>Memuat dokumen PDF...</span>
              </div>
            )}
            {!pdfLoading && pdfError && (
              <div className="max-w-sm p-6 rounded-2xl bg-slate-900 border border-white/10 text-center space-y-3">
                <FileText className="w-10 h-10 mx-auto text-teal-400" />
                <p className="text-sm font-semibold text-white">{pdfError}</p>
                <button
                  type="button"
                  onClick={handleDownload}
                  className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[42px] rounded-xl bg-[#0D6A56] text-white text-xs font-semibold"
                >
                  <Download className="w-4 h-4" /> Unduh File PDF
                </button>
              </div>
            )}
            <canvas
              ref={canvasRef}
              data-testid="pdf-canvas"
              className={`shrink-0 rounded-lg shadow-2xl bg-white ${pdfLoading || pdfError ? 'hidden' : 'block'}`}
            />
          </div>
        ) : (
          <div className="min-w-full min-h-full flex items-center justify-center">
            <img
              src={media.src}
              alt={media.title}
              draggable={false}
              onDoubleClick={() => setZoom(z => (z === 1 ? 2 : 1))}
              className="max-w-full max-h-[82dvh] object-contain rounded-lg shadow-2xl transition-transform duration-150 select-none bg-white/5"
              style={{
                transform: `scale(${zoom}) rotate(${rotation}deg)`,
                cursor: zoom > 1 ? 'zoom-out' : 'zoom-in'
              }}
            />
          </div>
        )}
      </div>

      {/* Bottom Controls: PDF Page Navigation / Hint */}
      <div className="px-3 sm:px-4 py-2 border-t border-white/10 bg-slate-900/90 shrink-0 flex flex-wrap items-center justify-center gap-3 text-[11px] text-slate-300">
        {isPdf && numPages > 0 ? (
          <>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                data-testid="pdf-prev-page"
                disabled={pageNum <= 1}
                onClick={() => setPageNum(p => clampPdfPage(p - 1, numPages))}
                className="min-w-[38px] min-h-[38px] flex items-center justify-center rounded-xl bg-white/10 hover:bg-white/20 disabled:opacity-40 transition-colors"
                aria-label="Halaman sebelumnya"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span data-testid="pdf-page-indicator" className="font-mono-num px-2 text-xs font-semibold text-white">
                Hal {pageNum} / {numPages}
              </span>
              <button
                type="button"
                data-testid="pdf-next-page"
                disabled={pageNum >= numPages}
                onClick={() => setPageNum(p => clampPdfPage(p + 1, numPages))}
                className="min-w-[38px] min-h-[38px] flex items-center justify-center rounded-xl bg-white/10 hover:bg-white/20 disabled:opacity-40 transition-colors"
                aria-label="Halaman berikutnya"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
            <span className="hidden sm:inline text-slate-400">
              Gunakan + / − untuk zoom · Tombol layar penuh untuk baca lebih lega · Esc untuk tutup
            </span>
          </>
        ) : (
          <span>
            Klik ganda atau tekan + / − untuk zoom · Putar 90° · Layar penuh · Esc untuk keluar
          </span>
        )}
      </div>
    </div>
  );
}
