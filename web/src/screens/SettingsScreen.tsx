import { memo } from "react";
import { useNavigate } from "react-router";
import { Button, Section, Slider, Toggle } from "../components/controls";
import { Screen } from "../components/Screen";
import { WallpaperPicker } from "../components/WallpaperPicker";
import { MUSIC_TRACKS } from "../audio/engine";
import { enterFullscreen, exitFullscreen } from "../components/FullscreenControl";
import { useSettings } from "../stores/settings";
import { installApp, isIOS, useInstall } from "../lib/pwa";
import { THEMES } from "../theme/themes";

// Each section listens only to the settings it shows, so moving a slider or picking a theme
// redraws that section, not the whole page (and not the 18 background previews).
const set = (patch: Parameters<ReturnType<typeof useSettings.getState>["set"]>[0]) => useSettings.getState().set(patch);

export default function SettingsScreen() {
  const navigate = useNavigate();
  return (
    <Screen title="Settings" subtitle="Saved on this device.">
      <div className="grid max-w-4xl gap-2 [&>section]:[content-visibility:auto] [&>section]:[contain-intrinsic-block-size:auto_420px]">
        <ThemeSection />
        <MusicSection />
        <DisplaySection />
        <Section title="Background">
          <WallpaperPicker />
        </Section>
        <SoundSection />
        <AccessibilitySection />
        <InstallSection />
        <Section title="Controller">
          <Button icon="gamepad" className="justify-start self-start" onClick={() => navigate("/settings/controller")}>
            Controller test
          </Button>
        </Section>
      </div>
    </Screen>
  );
}

const ThemeSection = memo(function ThemeSection() {
  const theme = useSettings((st) => st.theme);
  return (
    <Section title="Theme">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4" role="radiogroup" aria-label="Theme">
        {THEMES.map((t) => {
          const on = theme === t.id;
          return (
            <button
              key={t.id}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => set({ theme: t.id })}
              className={`overflow-hidden rounded-xl border-2 text-left transition-colors ${on ? "border-fg" : "border-line hover:border-line-strong"}`}
              style={{ background: t.vars["--color-surface"] }}
            >
              <div className="flex h-16 items-end gap-1.5 p-2.5" style={{ background: `linear-gradient(135deg, ${t.vars["--color-bg"]}, ${t.vars["--color-surface-2"]})` }}>
                <span className="h-8 w-8 rounded-lg" style={{ background: t.vars["--color-accent"] }} />
                <span className="h-5 w-12 rounded-md" style={{ background: t.vars["--color-line-strong"] }} />
                <span className="h-5 w-6 rounded-md" style={{ background: t.vars["--color-line"] }} />
              </div>
              <div className="px-3 py-2">
                <span className="block font-bold" style={{ color: on ? t.vars["--color-accent"] : undefined }}>{t.name}{on ? " ✓" : ""}</span>
                <span className="block text-sm text-muted">{t.description}</span>
              </div>
            </button>
          );
        })}
      </div>
    </Section>
  );
});

const MusicSection = memo(function MusicSection() {
  const track = useSettings((st) => st.musicTrack);
  return (
    <Section title="Music">
      <div className="grid gap-2 sm:grid-cols-2" role="radiogroup" aria-label="Menu music">
        {MUSIC_TRACKS.map((m) => {
          const on = track === m.id;
          return (
            <button
              key={m.id}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => set({ musicTrack: m.id, muted: false })}
              className={`flex items-center gap-3 rounded-xl border-2 bg-surface px-4 py-3 text-left transition-colors ${on ? "border-accent" : "border-line hover:border-line-strong"}`}
            >
              <span className={`grid size-9 shrink-0 place-items-center rounded-full ${on ? "bg-accent text-on-accent" : "bg-white/10"}`}>{on ? "♪" : "▶"}</span>
              <span>
                <span className="block font-bold">{m.name} <span className="text-sm font-normal text-muted">· {m.bpm} BPM</span></span>
                <span className="block text-sm text-muted">{m.description}</span>
              </span>
            </button>
          );
        })}
      </div>
    </Section>
  );
});

const DisplaySection = memo(function DisplaySection() {
  const autoFullscreen = useSettings((st) => st.autoFullscreen);
  return (
    <Section title="Display">
      <Toggle
        label="Open in fullscreen"
        description="PlayChain goes fullscreen on your first click or key press. Esc always means back, in menus and in games. To return to a window, use the fullscreen button in the top bar, the ✕ in the corner, or the PlayChain menu in a game (or hold Esc for two seconds)."
        checked={autoFullscreen}
        onChange={(v) => set({ autoFullscreen: v })}
      />
      <div className="flex gap-3">
        <Button className="justify-start self-start" onClick={() => enterFullscreen()}>Go fullscreen</Button>
        <Button className="justify-start self-start" onClick={() => exitFullscreen()}>Leave fullscreen</Button>
      </div>
    </Section>
  );
});

const SoundSection = memo(function SoundSection() {
  const musicVolume = useSettings((st) => st.musicVolume);
  const sfxVolume = useSettings((st) => st.sfxVolume);
  const muted = useSettings((st) => st.muted);
  return (
    <Section title="Sound">
      <Slider label="Music" value={musicVolume} onChange={(v) => set({ musicVolume: v })} format={(v) => `${v}%`} />
      <Slider label="Effects" value={sfxVolume} onChange={(v) => set({ sfxVolume: v })} format={(v) => `${v}%`} />
      <Toggle label="Mute all sound" checked={muted} onChange={(v) => set({ muted: v })} />
    </Section>
  );
});

const AccessibilitySection = memo(function AccessibilitySection() {
  const reduceMotion = useSettings((st) => st.reduceMotion);
  return (
    <Section title="Accessibility">
      <Toggle
        label="Reduce motion"
        description="Turns off animations. Your system's reduce-motion setting is always respected too."
        checked={reduceMotion}
        onChange={(v) => set({ reduceMotion: v })}
      />
    </Section>
  );
});

/** Install PlayChain on this device, like an app. */
function InstallSection() {
  const { prompt, installed } = useInstall();
  return (
    <Section title="App">
      {installed ? (
        <p className="text-muted">PlayChain is installed on this device. Open it from your home screen or app list.</p>
      ) : prompt ? (
        <div className="flex flex-col gap-2">
          <p className="text-muted">Install PlayChain to open it full screen from your home screen, like a console app.</p>
          <Button icon="plus" variant="primary" className="self-start" onClick={() => void installApp()}>Install PlayChain</Button>
        </div>
      ) : isIOS() ? (
        <p className="text-muted">On iPhone or iPad: tap <b>Share</b> in Safari, then <b>Add to Home Screen</b>.</p>
      ) : (
        <p className="text-muted">Your browser can install PlayChain from its menu: look for <b>Install app</b> or <b>Add to Home screen</b>.</p>
      )}
    </Section>
  );
}
