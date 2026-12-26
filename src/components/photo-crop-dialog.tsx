import { useEffect, useRef, useState } from "react";
import { Loader2, ZoomIn, ZoomOut } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  MAX_ZOOM,
  cropRect,
  initialCrop,
  panCrop,
  renderCrop,
  zoomCrop,
  type Crop,
  type PhotoSize,
} from "@/lib/photo-crop";

type Point = { x: number; y: number };
type Editing = { photo: PhotoSize; crop: Crop };

const ARROWS: Record<string, [number, number]> = {
  ArrowLeft: [12, 0],
  ArrowRight: [-12, 0],
  ArrowUp: [0, 12],
  ArrowDown: [0, -12],
};

/** Acomodar la foto en el recuadro antes de subirla. Si `onConfirm` falla, queda abierto. */
export function PhotoCropDialog({
  file,
  onCancel,
  onConfirm,
}: {
  file: File | null;
  onCancel: () => void;
  onConfirm: (cropped: File) => Promise<unknown>;
}) {
  const [url, setUrl] = useState<string | null>(null);
  const [editing, setEditing] = useState<Editing | null>(null);
  const [saving, setSaving] = useState(false);
  const imgRef = useRef<HTMLImageElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const pointers = useRef(new Map<number, Point>());

  useEffect(() => {
    setEditing(null);
    pointers.current.clear();
    if (!file) return setUrl(null);
    const next = URL.createObjectURL(file);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [file]);

  const change = (fn: (photo: PhotoSize, crop: Crop) => Crop) =>
    setEditing((prev) => prev && { ...prev, crop: fn(prev.photo, prev.crop) });

  const pan = (dx: number, dy: number) => {
    const frame = frameRef.current?.clientWidth || 1;
    change((photo, crop) => panCrop(photo, crop, dx, dy, frame));
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const before = pointers.current.get(e.pointerId);
    if (!before || saving) return;
    const now = { x: e.clientX, y: e.clientY };
    const other = [...pointers.current].find(([id]) => id !== e.pointerId)?.[1];
    pointers.current.set(e.pointerId, now);
    if (!other) return pan(now.x - before.x, now.y - before.y);
    // Dos dedos: acercar según cuánto se separan y mover con el punto medio.
    const spread = (p: Point) => Math.hypot(p.x - other.x, p.y - other.y) || 1;
    const ratio = spread(now) / spread(before);
    change((photo, crop) => zoomCrop(photo, crop, crop.zoom * ratio));
    pan((now.x - before.x) / 2, (now.y - before.y) / 2);
  };

  const release = (e: React.PointerEvent) => pointers.current.delete(e.pointerId);

  const confirm = async () => {
    if (!imgRef.current || !editing || !file) return;
    setSaving(true);
    try {
      await onConfirm(await renderCrop(imgRef.current, editing.crop, file.name));
    } catch (e) {
      toast.error(e instanceof Error && e.message ? e.message : "No pudimos guardar la foto.");
    } finally {
      setSaving(false);
    }
  };

  const rect = editing && cropRect(editing.photo, editing.crop);
  const percent = (value: number) => (rect ? `${(value / rect.side) * 100}%` : undefined);

  return (
    <Dialog open={!!file} onOpenChange={(open) => !open && !saving && onCancel()}>
      <DialogContent className="max-w-md" showCloseButton={false}>
        <DialogHeader>
          <DialogTitle>Acomodá la foto</DialogTitle>
          <DialogDescription>
            Mové y acercá la foto. Se guarda lo que queda en el recuadro.
          </DialogDescription>
        </DialogHeader>
        <div
          role="group"
          tabIndex={0}
          aria-label="Foto. Con las flechas la movés dentro del recuadro."
          className="relative aspect-square w-full cursor-grab touch-none select-none overflow-hidden rounded-2xl bg-foreground/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring active:cursor-grabbing"
          onPointerDown={(e) => {
            if (pointers.current.size >= 2) return;
            e.currentTarget.setPointerCapture(e.pointerId);
            pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
          }}
          onPointerMove={onPointerMove}
          onPointerUp={release}
          onPointerCancel={release}
          onKeyDown={(e) => {
            const move = ARROWS[e.key];
            if (!move || saving) return;
            e.preventDefault();
            pan(...move);
          }}
        >
          <div ref={frameRef} className="absolute inset-[10%]">
            {url ? (
              <img
                ref={imgRef}
                src={url}
                alt=""
                draggable={false}
                className="pointer-events-none absolute max-w-none"
                style={
                  editing && rect
                    ? {
                        width: percent(editing.photo.width),
                        height: percent(editing.photo.height),
                        left: percent(-rect.x),
                        top: percent(-rect.y),
                      }
                    : { opacity: 0 }
                }
                onLoad={(e) => {
                  const photo = {
                    width: e.currentTarget.naturalWidth,
                    height: e.currentTarget.naturalHeight,
                  };
                  setEditing({ photo, crop: initialCrop(photo) });
                }}
                onError={() => {
                  toast.error("No pudimos abrir esa imagen. Probá con una foto JPG o PNG.");
                  onCancel();
                }}
              />
            ) : null}
            <div
              aria-hidden
              className="pointer-events-none absolute inset-0 rounded-lg border-2 border-white shadow-[0_0_0_999px_rgb(0_0_0/0.55)]"
            />
          </div>
        </div>
        <div className="flex items-center gap-3 text-muted-foreground">
          <ZoomOut className="h-4 w-4 shrink-0" aria-hidden />
          <input
            type="range"
            aria-label="Acercar la foto"
            min={1}
            max={MAX_ZOOM}
            step={0.01}
            value={editing?.crop.zoom ?? 1}
            disabled={!editing || saving}
            onChange={(e) => {
              const zoom = Number(e.target.value);
              change((photo, crop) => zoomCrop(photo, crop, zoom));
            }}
            className="h-11 w-full accent-primary"
          />
          <ZoomIn className="h-4 w-4 shrink-0" aria-hidden />
        </div>
        <DialogFooter className="gap-2">
          <Button
            type="button"
            variant="outline"
            className="h-11"
            disabled={saving}
            onClick={onCancel}
          >
            Cancelar
          </Button>
          <Button type="button" className="h-11" disabled={!editing || saving} onClick={confirm}>
            {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden /> : null}
            {saving ? "Subiendo…" : "Usar esta foto"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
