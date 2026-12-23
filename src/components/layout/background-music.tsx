"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Loader2, Volume2, VolumeX } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Musik latar ShelfReady.
 * Memutar video YouTube resmi lewat IFrame Player API (tidak mengunduh/menyalin audio)
 * sebagai suara latar aplikasi. Audio baru aktif setelah pengguna menekan tombol
 * (kebijakan autoplay browser) dan dapat dimatikan kapan saja.
 */
const VIDEO_ID = "e9FyikwA8LY";
export const BACKGROUND_MUSIC_TITLE = 'Background Music Loop ("Buy the World a Coke" instrumental) | The Very Best of Coca-Cola — YouTube';
const MUSIC_VOLUME = 35;

interface YTPlayer {
  playVideo: () => void;
  pauseVideo: () => void;
  setVolume: (volume: number) => void;
  destroy: () => void;
}

interface YTPlayerEvent {
  data: number;
  target: YTPlayer;
}

interface YTNamespace {
  Player: new (
    element: HTMLElement,
    options: {
      videoId: string;
      playerVars?: Record<string, string | number>;
      events?: {
        onReady?: (event: YTPlayerEvent) => void;
        onStateChange?: (event: YTPlayerEvent) => void;
        onError?: (event: YTPlayerEvent) => void;
      };
    }
  ) => YTPlayer;
}

declare global {
  interface Window {
    YT?: YTNamespace;
    onYouTubeIframeAPIReady?: () => void;
  }
}

/** State player YouTube yang dipakai: 1 = playing, 2 = paused, 0 = ended. */
const PLAYER_STATE_PLAYING = 1;
const PLAYER_STATE_PAUSED = 2;
const PLAYER_STATE_ENDED = 0;

let apiPromise: Promise<YTNamespace> | null = null;

function loadYouTubeApi(): Promise<YTNamespace> {
  if (typeof window === "undefined") return Promise.reject(new Error("Tidak ada window."));
  if (window.YT?.Player) return Promise.resolve(window.YT);
  if (apiPromise) return apiPromise;

  apiPromise = new Promise<YTNamespace>((resolve, reject) => {
    const previous = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      previous?.();
      if (window.YT?.Player) resolve(window.YT);
      else reject(new Error("YouTube IFrame API tidak tersedia."));
    };

    const existing = document.querySelector<HTMLScriptElement>('script[src="https://www.youtube.com/iframe_api"]');
    if (existing) return;

    const script = document.createElement("script");
    script.src = "https://www.youtube.com/iframe_api";
    script.async = true;
    script.onerror = () => {
      apiPromise = null;
      reject(new Error("Gagal memuat YouTube IFrame API."));
    };
    document.head.appendChild(script);
  });

  return apiPromise;
}

type MusicState = "off" | "loading" | "on" | "error";

export function BackgroundMusic() {
  const [musicState, setMusicState] = useState<MusicState>("off");
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const playerRef = useRef<YTPlayer | null>(null);

  // Bersihkan player saat komponen dilepas (mis. logout penuh / pindah halaman penuh).
  useEffect(() => {
    return () => {
      try {
        playerRef.current?.destroy();
      } catch {
        // abaikan: player mungkin sudah tidak ada
      }
      playerRef.current = null;
    };
  }, []);

  const startMusic = useCallback(async () => {
    setMusicState("loading");
    try {
      const YT = await loadYouTubeApi();

      if (playerRef.current) {
        playerRef.current.setVolume(MUSIC_VOLUME);
        playerRef.current.playVideo();
        return;
      }

      const wrapper = wrapperRef.current;
      if (!wrapper) throw new Error("Wadah pemutar musik tidak ditemukan.");

      // Elemen mount dibuat imperatif agar penggantian div -> iframe oleh YouTube
      // tidak mengganggu rekonsiliasi React.
      const mount = document.createElement("div");
      wrapper.appendChild(mount);

      playerRef.current = new YT.Player(mount, {
        videoId: VIDEO_ID,
        playerVars: {
          autoplay: 1,
          controls: 0,
          disablekb: 1,
          fs: 0,
          iv_load_policy: 3,
          loop: 1,
          playlist: VIDEO_ID,
          modestbranding: 1,
          playsinline: 1,
          rel: 0,
        },
        events: {
          onReady: (event) => {
            event.target.setVolume(MUSIC_VOLUME);
            event.target.playVideo();
          },
          onStateChange: (event) => {
            if (event.data === PLAYER_STATE_PLAYING) setMusicState("on");
            else if (event.data === PLAYER_STATE_PAUSED) setMusicState("off");
            else if (event.data === PLAYER_STATE_ENDED) {
              // Cadangan bila loop otomatis tidak aktif: ulangi dari awal.
              event.target.playVideo();
            }
          },
          onError: () => setMusicState("error"),
        },
      });
    } catch {
      playerRef.current = null;
      if (wrapperRef.current) wrapperRef.current.innerHTML = "";
      setMusicState("error");
    }
  }, []);

  const toggleMusic = useCallback(() => {
    if (musicState === "loading") return;

    if (musicState === "on") {
      playerRef.current?.pauseVideo();
      setMusicState("off");
      return;
    }

    if (musicState === "error") {
      // Coba muat ulang dari awal saat pengguna menekan lagi.
      try {
        playerRef.current?.destroy();
      } catch {
        // abaikan
      }
      playerRef.current = null;
      if (wrapperRef.current) wrapperRef.current.innerHTML = "";
    }

    void startMusic();
  }, [musicState, startMusic]);

  const label =
    musicState === "on"
      ? "Matikan Musik"
      : musicState === "loading"
        ? "Memuat musik..."
        : musicState === "error"
          ? "Musik tidak tersedia"
          : "Musik Latar";

  return (
    <>
      {/* Wadah tersembunyi untuk iframe YouTube (tetap dirender agar audio dapat berputar). */}
      <div
        ref={wrapperRef}
        aria-hidden="true"
        className="pointer-events-none fixed bottom-0 left-0 -z-50 h-px w-px overflow-hidden opacity-0"
      />
      <button
        type="button"
        onClick={toggleMusic}
        aria-pressed={musicState === "on"}
        aria-label={musicState === "on" ? "Matikan musik latar" : "Hidupkan musik latar"}
        data-music-state={musicState}
        title={`${BACKGROUND_MUSIC_TITLE} — putar/jeda musik latar`}
        className={cn(
          "fixed bottom-4 right-4 z-50 inline-flex h-11 items-center gap-2 rounded-full border px-3.5 text-xs font-semibold shadow-lg backdrop-blur transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-red focus-visible:ring-offset-2",
          musicState === "on"
            ? "border-brand-red bg-brand-red text-white hover:bg-brand-deep"
            : "border-brand-red/15 bg-white/95 text-brand-ink hover:border-brand-red/40 hover:bg-white",
          musicState === "loading" && "cursor-wait opacity-90"
        )}
      >
        {musicState === "on" ? (
          <Volume2 className="h-4 w-4 shrink-0" aria-hidden="true" />
        ) : musicState === "loading" ? (
          <Loader2 className="h-4 w-4 shrink-0 animate-spin text-brand-red" aria-hidden="true" />
        ) : (
          <VolumeX className="h-4 w-4 shrink-0 text-brand-red" aria-hidden="true" />
        )}
        <span>{label}</span>
        {musicState === "on" ? <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-white" aria-hidden="true" /> : null}
      </button>
    </>
  );
}
