import { memo, useCallback, useRef, useState, type ChangeEvent } from "react";
import { useSettings } from "../stores/settings";
import { useWallpaper } from "../stores/wallpaper";
import { DEFAULT_WALLPAPER, WALLPAPERS, type WallpaperId } from "../wallpapers/catalog";
import { WallpaperView } from "../wallpapers/Wallpaper";
import { Button, Slider } from "./controls";
import { Icon } from "./Icon";

/** Settings: choose a wallpaper or use your own picture. */
export function WallpaperPicker() {
  // Separate subscriptions: moving Dim or Blur must not redraw the 18 previews.
  const wallpaper = useSettings((st) => st.wallpaper);
  const set = useSettings((st) => st.set);
  const customUrl = useWallpaper((st) => st.customUrl);
  const setCustom = useWallpaper((st) => st.setCustom);
  const removeCustom = useWallpaper((st) => st.removeCustom);
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const choose = useCallback((id: WallpaperId) => {
    setError(null);
    if (id === "custom" && !useWallpaper.getState().customUrl) {
      fileRef.current?.click();
      return;
    }
    set({ wallpaper: id });
  }, [set]);

  const onFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      await setCustom(file);
      // Photos are often bright; start dimmed so text stays readable.
      set({ wallpaper: "custom", wallpaperDim: Math.max(useSettings.getState().wallpaperDim, 35) });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not use that image.");
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    await removeCustom();
    if (wallpaper === "custom") set({ wallpaper: DEFAULT_WALLPAPER });
  };

  return (
    <div className="grid gap-4">
      <PreviewGrid wallpaper={wallpaper} customUrl={customUrl} busy={busy} onChoose={choose} />

      <input
        ref={fileRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        aria-label="Choose a wallpaper image"
        className="hidden"
        onChange={(e) => void onFile(e)}
      />

      {customUrl && (
        <div className="flex flex-wrap gap-3">
          <Button icon="image" onClick={() => fileRef.current?.click()} disabled={busy}>
            Change image
          </Button>
          <Button icon="x" onClick={() => void remove()} disabled={busy}>
            Remove image
          </Button>
        </div>
      )}
      {error && (
        <p className="rounded-xl border border-danger/40 bg-danger/10 px-5 py-3 text-danger" role="alert">
          {error}
        </p>
      )}

      <DimSlider />
      {wallpaper === "custom" && customUrl && <BlurSlider />}
      <p className="text-sm text-muted">
        Your own image stays on this device and is never uploaded. Animated wallpapers stand still when Reduce motion is on,
        and pause while a game is running.
      </p>
    </div>
  );
}

function DimSlider() {
  const dim = useSettings((st) => st.wallpaperDim);
  const set = useSettings((st) => st.set);
  return <Slider label="Dim" value={dim} max={80} onChange={(v) => set({ wallpaperDim: v })} format={(v) => `${v}%`} />;
}

function BlurSlider() {
  const blur = useSettings((st) => st.wallpaperBlur);
  const set = useSettings((st) => st.set);
  return <Slider label="Blur" value={blur} max={30} step={2} onChange={(v) => set({ wallpaperBlur: v })} format={(v) => `${v}px`} />;
}

/** The 18 previews. Redrawn only when the choice or the uploaded image changes. */
const PreviewGrid = memo(function PreviewGrid({ wallpaper, customUrl, busy, onChoose }: { wallpaper: WallpaperId; customUrl: string | null; busy: boolean; onChoose: (id: WallpaperId) => void }) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3" role="radiogroup" aria-label="Wallpaper">
      {WALLPAPERS.map((w) => (
        <PreviewTile key={w.id} id={w.id} name={w.name} note={w.note} animated={w.animated} selected={wallpaper === w.id && (w.id !== "custom" || !!customUrl)} empty={w.id === "custom" && !customUrl} busy={busy} onChoose={onChoose} />
      ))}
    </div>
  );
});

const PreviewTile = memo(function PreviewTile({ id, name, note, animated, selected, empty, busy, onChoose }: { id: WallpaperId; name: string; note: string; animated: boolean; selected: boolean; empty: boolean; busy: boolean; onChoose: (id: WallpaperId) => void }) {
  // Only your own image follows the Blur slider in its preview.
  const blur = useSettings((st) => (id === "custom" ? st.wallpaperBlur : 0));
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      data-wallpaper-option={id}
      onClick={() => onChoose(id)}
      className={`overflow-hidden rounded-xl border-2 bg-surface text-left transition-colors ${selected ? "border-fg" : "border-line hover:border-line-strong"}`}
    >
      <div className="relative aspect-video">
        <WallpaperView id={id} preview blur={blur} />
        {empty && (
          <span className="absolute inset-0 grid place-items-center">
            <span className="flex items-center gap-2 rounded-lg bg-black/70 px-3 py-1.5 text-sm font-bold uppercase tracking-wide">
              <Icon name="upload" className="size-[1.1em]" /> {busy ? "Preparing…" : "Upload"}
            </span>
          </span>
        )}
        {selected && (
          <span className="absolute right-2 top-2 grid size-7 place-items-center rounded-full bg-fg text-bg">
            <Icon name="check" className="size-[1em]" />
          </span>
        )}
      </div>
      <div className="px-3 py-2.5">
        <div className="font-bold">{name}</div>
        <div className="text-sm text-muted">
          {note}
          {animated ? " · Animated" : ""}
        </div>
      </div>
    </button>
  );
});
