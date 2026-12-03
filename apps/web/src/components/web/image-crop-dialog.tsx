'use client';

import { ZoomIn, ZoomOut } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

export type ImageFitMode = 'fit' | 'fill';

type ImageCropDialogProps = {
  file: File | null;
  /** Target frame width ÷ height. Omit to use the photo’s own proportions. */
  aspect?: number;
  title?: string;
  /** `fit` keeps the whole photo visible (letterboxing). `fill` lets you pan and zoom to crop. */
  defaultFitMode?: ImageFitMode;
  outputMaxWidth?: number;
  /** When true, user can switch between fit and fill and pick a frame shape. */
  showFramingControls?: boolean;
  aspectOptions?: Array<{ id: string; label: string; value: number | 'original' }>;
  onCancel: () => void;
  onCropped: (file: File) => void;
};

const LETTERBOX = '#0f1413';
const ZOOM_MIN = 1;
const ZOOM_MAX = 3;
const ZOOM_STEP = 0.12;
const FIT_MAG_MIN = 0.55;
const FIT_MAG_MAX = 1;
const FIT_MAG_STEP = 0.06;

export function ImageCropDialog({
  file,
  aspect: aspectProp = 4 / 3,
  title = 'Adjust photo',
  defaultFitMode = 'fit',
  outputMaxWidth = 1280,
  showFramingControls = true,
  aspectOptions,
  onCancel,
  onCropped,
}: ImageCropDialogProps) {
  const imgRef = useRef<HTMLImageElement | null>(null);
  const [objectUrl, setObjectUrl] = useState<string | null>(null);
  const [fitMode, setFitMode] = useState<ImageFitMode>(defaultFitMode);
  const [frameAspect, setFrameAspect] = useState<number | 'original'>(
    aspectOptions?.[0]?.value ?? aspectProp,
  );
  const [scale, setScale] = useState(1);
  const [fitMagnification, setFitMagnification] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const dragRef = useRef<{ x: number; y: number; ox: number; oy: number } | null>(null);
  const [ready, setReady] = useState(false);
  const [natural, setNatural] = useState<{ w: number; h: number } | null>(null);

  const resolvedAspect = useMemo(() => {
    if (frameAspect === 'original' && natural) {
      return natural.w / natural.h;
    }
    if (frameAspect === 'original') return aspectProp;
    return typeof frameAspect === 'number' ? frameAspect : aspectProp;
  }, [aspectProp, frameAspect, natural]);

  const viewport = useMemo(() => {
    const width = Math.min(400, typeof window !== 'undefined' ? window.innerWidth - 48 : 400);
    return { width, height: Math.round(width / resolvedAspect) };
  }, [resolvedAspect]);

  useEffect(() => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    setObjectUrl(url);
    setFitMode(defaultFitMode);
    setFrameAspect(aspectOptions?.[0]?.value ?? aspectProp);
    setScale(1);
    setFitMagnification(1);
    setOffset({ x: 0, y: 0 });
    setReady(false);
    setNatural(null);
    return () => URL.revokeObjectURL(url);
  }, [aspectOptions, aspectProp, defaultFitMode, file]);

  const coverScale = useCallback(() => {
    const img = imgRef.current;
    if (!img?.naturalWidth) return 1;
    return Math.max(viewport.width / img.naturalWidth, viewport.height / img.naturalHeight);
  }, [viewport.height, viewport.width]);

  function clampOffset(next: { x: number; y: number }, nextScale = scale) {
    const img = imgRef.current;
    if (!img?.naturalWidth) return next;
    const drawnW = img.naturalWidth * coverScale() * nextScale;
    const drawnH = img.naturalHeight * coverScale() * nextScale;
    const maxX = Math.max(0, (drawnW - viewport.width) / 2);
    const maxY = Math.max(0, (drawnH - viewport.height) / 2);
    return {
      x: Math.min(maxX, Math.max(-maxX, next.x)),
      y: Math.min(maxY, Math.max(-maxY, next.y)),
    };
  }

  function onPointerDown(event: React.PointerEvent) {
    if (fitMode !== 'fill') return;
    event.currentTarget.setPointerCapture(event.pointerId);
    dragRef.current = { x: event.clientX, y: event.clientY, ox: offset.x, oy: offset.y };
  }

  function onPointerMove(event: React.PointerEvent) {
    if (!dragRef.current || fitMode !== 'fill') return;
    const dx = event.clientX - dragRef.current.x;
    const dy = event.clientY - dragRef.current.y;
    setOffset(clampOffset({ x: dragRef.current.ox + dx, y: dragRef.current.oy + dy }));
  }

  function onPointerUp() {
    dragRef.current = null;
  }

  function applyCropZoom(next: number) {
    const clamped = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, next));
    setScale(clamped);
    setOffset((prev) => clampOffset(prev, clamped));
  }

  function zoomCropIn() {
    applyCropZoom(scale + ZOOM_STEP);
  }

  function zoomCropOut() {
    applyCropZoom(scale - ZOOM_STEP);
  }

  function applyFitMagnification(next: number) {
    setFitMagnification(Math.min(FIT_MAG_MAX, Math.max(FIT_MAG_MIN, next)));
  }

  function zoomFitOut() {
    applyFitMagnification(fitMagnification - FIT_MAG_STEP);
  }

  function zoomFitIn() {
    if (fitMagnification >= FIT_MAG_MAX - 0.001) {
      setFitMode('fill');
      applyCropZoom(1.08);
      return;
    }
    applyFitMagnification(fitMagnification + FIT_MAG_STEP);
  }

  function onPreviewWheel(event: React.WheelEvent) {
    event.preventDefault();
    if (fitMode === 'fill') {
      if (event.deltaY < 0) zoomCropIn();
      else zoomCropOut();
    } else {
      if (event.deltaY < 0) zoomFitIn();
      else zoomFitOut();
    }
  }

  async function confirmCrop() {
    const img = imgRef.current;
    if (!img || !file) return;
    const outputW = outputMaxWidth;
    const outputH = Math.round(outputW / resolvedAspect);
    const canvas = document.createElement('canvas');
    canvas.width = outputW;
    canvas.height = outputH;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    if (fitMode === 'fit') {
      const scaleToFit =
        Math.min(outputW / img.naturalWidth, outputH / img.naturalHeight) * fitMagnification;
      const drawnW = img.naturalWidth * scaleToFit;
      const drawnH = img.naturalHeight * scaleToFit;
      ctx.fillStyle = LETTERBOX;
      ctx.fillRect(0, 0, outputW, outputH);
      ctx.drawImage(img, (outputW - drawnW) / 2, (outputH - drawnH) / 2, drawnW, drawnH);
    } else {
      const totalScale = coverScale() * scale;
      const drawnW = img.naturalWidth * totalScale;
      const drawnH = img.naturalHeight * totalScale;
      const dx = (viewport.width - drawnW) / 2 + offset.x;
      const dy = (viewport.height - drawnH) / 2 + offset.y;
      ctx.scale(outputW / viewport.width, outputH / viewport.height);
      ctx.drawImage(img, dx, dy, drawnW, drawnH);
    }

    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.92));
    if (!blob) return;
    const cropped = new File([blob], file.name.replace(/\.[^.]+$/, '') + '-framed.jpg', { type: 'image/jpeg' });
    onCropped(cropped);
  }

  if (!file || !objectUrl) return null;

  const preview = (() => {
    if (!ready || !imgRef.current?.naturalWidth) {
      return { w: viewport.width, h: viewport.height, left: 0, top: 0, cursor: 'default' as const };
    }
    const img = imgRef.current;
    if (fitMode === 'fit') {
      const scaleToFit =
        Math.min(viewport.width / img.naturalWidth, viewport.height / img.naturalHeight) * fitMagnification;
      const w = img.naturalWidth * scaleToFit;
      const h = img.naturalHeight * scaleToFit;
      return {
        w,
        h,
        left: (viewport.width - w) / 2,
        top: (viewport.height - h) / 2,
        cursor: 'default' as const,
      };
    }
    const totalScale = coverScale() * scale;
    const w = img.naturalWidth * totalScale;
    const h = img.naturalHeight * totalScale;
    return {
      w,
      h,
      left: (viewport.width - w) / 2 + offset.x,
      top: (viewport.height - h) / 2 + offset.y,
      cursor: 'move' as const,
    };
  })();

  const options = aspectOptions ?? [
    { id: '4:3', label: '4:3', value: 4 / 3 },
    { id: '16:9', label: '16:9', value: 16 / 9 },
    { id: '3:2', label: '3:2', value: 3 / 2 },
    { id: 'original', label: 'Original', value: 'original' as const },
  ];

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/75 p-4">
      <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-border bg-card p-5 shadow-xl">
        <h2 className="text-lg font-black text-foreground">{title}</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Choose <strong className="font-bold text-foreground">Show all</strong> to keep the whole photo, or{' '}
          <strong className="font-bold text-foreground">Crop</strong> to pan and zoom.
        </p>

        {showFramingControls ? (
          <div className="mt-4 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                setFitMode('fit');
                setScale(1);
                setFitMagnification(1);
                setOffset({ x: 0, y: 0 });
              }}
              className={`rounded-full px-3 py-1.5 text-xs font-bold ${
                fitMode === 'fit' ? 'bg-ink text-white' : 'bg-muted text-foreground'
              }`}
            >
              Show all
            </button>
            <button
              type="button"
              onClick={() => setFitMode('fill')}
              className={`rounded-full px-3 py-1.5 text-xs font-bold ${
                fitMode === 'fill' ? 'bg-ink text-white' : 'bg-muted text-foreground'
              }`}
            >
              Crop
            </button>
          </div>
        ) : null}

        {showFramingControls && options.length > 1 ? (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {options.map((option) => {
              const active = frameAspect === option.value;
              return (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => setFrameAspect(option.value)}
                  className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold ${
                    active ? 'border-ink bg-ink text-white' : 'border-border text-muted-foreground'
                  }`}
                >
                  {option.label}
                </button>
              );
            })}
          </div>
        ) : null}

        <div
          className="relative mx-auto mt-4 overflow-hidden rounded-xl border border-border"
          style={{ width: viewport.width, height: viewport.height, background: LETTERBOX, cursor: preview.cursor }}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          onWheel={onPreviewWheel}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            ref={imgRef}
            src={objectUrl}
            alt=""
            draggable={false}
            className="absolute max-w-none select-none"
            style={{
              width: preview.w,
              height: preview.h,
              left: preview.left,
              top: preview.top,
            }}
            onLoad={() => {
              const img = imgRef.current;
              if (!img) return;
              setNatural({ w: img.naturalWidth, h: img.naturalHeight });
              setReady(true);
            }}
          />
        </div>

        <div className="mt-4">
          <p className="text-xs font-bold uppercase tracking-wide text-muted-foreground">
            {fitMode === 'fill' ? 'Zoom & position' : 'Zoom'}
          </p>
          <div className="mt-2 flex items-center gap-2">
            <button
              type="button"
              aria-label="Zoom out"
              disabled={fitMode === 'fill' ? scale <= ZOOM_MIN : fitMagnification <= FIT_MAG_MIN}
              onClick={() => (fitMode === 'fill' ? zoomCropOut() : zoomFitOut())}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border-2 border-border bg-muted/80 text-foreground transition hover:border-ink hover:bg-muted disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ZoomOut className="h-5 w-5 stroke-[2.5]" aria-hidden />
            </button>
            <input
              type="range"
              aria-label={fitMode === 'fill' ? 'Crop zoom' : 'Fit zoom'}
              min={fitMode === 'fill' ? ZOOM_MIN : FIT_MAG_MIN}
              max={fitMode === 'fill' ? ZOOM_MAX : FIT_MAG_MAX}
              step={fitMode === 'fill' ? 0.05 : 0.02}
              value={fitMode === 'fill' ? scale : fitMagnification}
              onChange={(event) => {
                const next = Number(event.target.value);
                if (fitMode === 'fill') applyCropZoom(next);
                else applyFitMagnification(next);
              }}
              className="min-w-0 flex-1 accent-brand"
            />
            <button
              type="button"
              aria-label="Zoom in"
              disabled={fitMode === 'fill' ? scale >= ZOOM_MAX : false}
              onClick={() => (fitMode === 'fill' ? zoomCropIn() : zoomFitIn())}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border-2 border-border bg-muted/80 text-foreground transition hover:border-ink hover:bg-muted disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ZoomIn className="h-5 w-5 stroke-[2.5]" aria-hidden />
            </button>
            <span className="w-11 shrink-0 text-right text-xs font-black tabular-nums text-foreground">
              {fitMode === 'fill' ? `${Math.round(scale * 100)}%` : `${Math.round(fitMagnification * 100)}%`}
            </span>
          </div>
          <p className="mt-2 text-[11px] text-muted-foreground">
            {fitMode === 'fill'
              ? 'Drag to reposition. Scroll or use − / + to zoom.'
              : fitMagnification < 1
                ? 'Photo is smaller inside the frame — nothing is cut off.'
                : 'Zoom in further switches to crop mode for a tighter frame.'}
          </p>
        </div>

        <div className="mt-5 flex gap-3">
          <button
            type="button"
            onClick={onCancel}
            className="flex-1 rounded-xl border border-border px-4 py-2.5 text-sm font-bold text-muted-foreground"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => void confirmCrop()}
            className="flex-1 rounded-xl bg-brand px-4 py-2.5 text-sm font-black text-white"
          >
            Use photo
          </button>
        </div>
      </div>
    </div>
  );
}