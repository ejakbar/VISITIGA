"use client";

import Hls from "hls.js";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Radio, RefreshCw, Settings2, VideoOff } from "lucide-react";

export function CctvHlsPlayer({
  hlsUrl,
  webrtcUrl,
  siteName,
  onConfigure,
  configureHref,
  configureLabel = "Atur URL CCTV",
}: {
  hlsUrl: string | null;
  webrtcUrl?: string | null;
  siteName: string;
  onConfigure?: () => void;
  configureHref?: string;
  configureLabel?: string;
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [mode, setMode] = useState<"hls" | "webrtc">("hls");
  const [failedStreamKey, setFailedStreamKey] = useState<string | null>(null);
  const [retryKey, setRetryKey] = useState(0);

  const currentStreamKey = `${hlsUrl ?? ""}|${retryKey}`;
  const streamError = failedStreamKey === currentStreamKey;

  useEffect(() => {
    if (mode !== "hls") return;
    const video = videoRef.current;
    if (!video || !hlsUrl) return;

    let hls: Hls | null = null;
    let disposed = false;
    let userPaused = false;
    let recovering = false;
    let networkRetryCount = 0;
    let networkRetryTimer: number | null = null;

    const clearRetryTimer = () => {
      if (networkRetryTimer !== null) {
        window.clearTimeout(networkRetryTimer);
        networkRetryTimer = null;
      }
    };

    const tryResume = () => {
      if (disposed || userPaused) return;
      if (video.paused) {
        void video.play().catch(() => undefined);
      }
    };

    const onPlay = () => {
      userPaused = false;
    };
    const onPlaying = () => {
      recovering = false;
      networkRetryCount = 0;
    };
    const onPause = () => {
      if (
        !recovering &&
        !video.ended &&
        video.readyState >= 3 &&
        document.visibilityState === "visible"
      ) {
        userPaused = true;
      }
    };
    const onCanPlay = () => {
      tryResume();
    };
    const onVisibilityChange = () => {
      if (document.visibilityState !== "visible" || disposed || userPaused) return;
      if (hls?.liveSyncPosition && video.currentTime < hls.liveSyncPosition - 8) {
        video.currentTime = hls.liveSyncPosition;
      }
      tryResume();
    };

    video.addEventListener("play", onPlay);
    video.addEventListener("playing", onPlaying);
    video.addEventListener("pause", onPause);
    video.addEventListener("canplay", onCanPlay);
    document.addEventListener("visibilitychange", onVisibilityChange);

    if (Hls.isSupported()) {
      hls = new Hls({
        enableWorker: true,
        lowLatencyMode: true,
        // Cadangan 2 segmen agar tahan jitter internet/tunnel sambil tetap menjaga delay 3-5 detik
        liveSyncDurationCount: 2,
        liveMaxLatencyDurationCount: 4,
        maxLiveSyncPlaybackRate: 1.1,
        backBufferLength: 8,
        maxBufferLength: 16,
        maxMaxBufferLength: 30,
        fragLoadingMaxRetry: 6,
        manifestLoadingMaxRetry: 6,
        levelLoadingMaxRetry: 6,
      });
      hls.loadSource(hlsUrl);
      hls.attachMedia(video);
      hls.on(Hls.Events.MANIFEST_PARSED, () => {
        tryResume();
      });
      hls.on(Hls.Events.FRAG_BUFFERED, () => {
        tryResume();
      });
      hls.on(Hls.Events.ERROR, (_evt, data) => {
        if (!data.fatal) {
          if (data.details === Hls.ErrorDetails.BUFFER_STALLED_ERROR) {
            if (hls?.liveSyncPosition && video.currentTime < hls.liveSyncPosition - 1.5) {
              recovering = true;
              video.currentTime = hls.liveSyncPosition;
            }
            tryResume();
          }
          return;
        }
        if (data.type === Hls.ErrorTypes.MEDIA_ERROR) {
          recovering = true;
          hls?.recoverMediaError();
          tryResume();
          return;
        }
        if (data.type === Hls.ErrorTypes.NETWORK_ERROR && networkRetryCount < 4) {
          recovering = true;
          networkRetryCount += 1;
          clearRetryTimer();
          const delayMs = networkRetryCount * 2000;
          networkRetryTimer = window.setTimeout(() => {
            if (!disposed && hls) {
              hls.startLoad();
              tryResume();
            }
          }, delayMs);
          return;
        }
        setFailedStreamKey(currentStreamKey);
      });
    } else if (video.canPlayType("application/vnd.apple.mpegurl")) {
      video.src = hlsUrl;
    } else {
      queueMicrotask(() => setFailedStreamKey(currentStreamKey));
    }

    return () => {
      disposed = true;
      clearRetryTimer();
      video.removeEventListener("play", onPlay);
      video.removeEventListener("playing", onPlaying);
      video.removeEventListener("pause", onPause);
      video.removeEventListener("canplay", onCanPlay);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      hls?.destroy();
    };
  }, [hlsUrl, mode, retryKey, currentStreamKey]);

  const hasAnyStream = Boolean(hlsUrl || webrtcUrl);

  return (
    <div className="space-y-1.5">
      {hasAnyStream && (
        <div className="flex items-center justify-between text-[10.5px]">
          <span className="inline-flex items-center gap-1 font-mono text-emerald-700">
            <Radio className="h-3 w-3" />
            <span>MediaMTX Live Stream</span>
          </span>
          <div className="flex rounded-lg bg-[#f8f9ff] p-0.5 font-mono font-bold ring-1 ring-slate-900/[0.06]">
            <button
              type="button"
              onClick={() => setMode("hls")}
              className={`cursor-pointer rounded-md px-2 py-0.5 ${mode === "hls"
                ? "bg-white text-[#f25f22] shadow-2xs"
                : "text-[#555d68]"
                }`}
            >
              HLS
            </button>
            <button
              type="button"
              disabled={!webrtcUrl}
              onClick={() => setMode("webrtc")}
              className={`cursor-pointer rounded-md px-2 py-0.5 disabled:opacity-40 ${mode === "webrtc"
                ? "bg-white text-[#f25f22] shadow-2xs"
                : "text-[#555d68]"
                }`}
            >
              WebRTC
            </button>
          </div>
        </div>
      )}

      {mode === "webrtc" && webrtcUrl ? (
        <div className="relative overflow-hidden rounded-xl border border-slate-800 bg-black">
          <iframe
            src={webrtcUrl}
            title={`CCTV WebRTC ${siteName}`}
            className="aspect-video w-full border-0"
            allow="autoplay; fullscreen"
          />
          <span className="pointer-events-none absolute top-2 left-2 inline-flex items-center gap-1.5 rounded bg-black/75 px-2 py-0.5 font-mono text-[10px] font-bold text-emerald-400">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
            LIVE WebRTC
          </span>
        </div>
      ) : !hlsUrl || streamError ? (
        <div className="flex aspect-video w-full flex-col items-center justify-center rounded-xl border border-slate-800 bg-[#0d131f] px-4 text-center text-slate-300">
          <VideoOff className="mb-2 h-6 w-6 text-slate-500" />
          <p className="text-xs font-semibold text-white">
            {hlsUrl ? "Menunggu Stream MediaMTX" : "URL CCTV Belum Dikonfigurasi"}
          </p>
          <p className="mt-1 max-w-xs font-mono text-[10px] text-slate-400">
            {hlsUrl
              ? `Stream ${siteName} (${hlsUrl}) belum aktif / offline.`
              : "Tambahkan URL stream RTSP atau slug MediaMTX di pengaturan site."}
          </p>
          <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
            {hlsUrl && streamError && (
              <button
                type="button"
                onClick={() => setRetryKey((k) => k + 1)}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/80 px-2.5 py-1.5 text-[11px] font-semibold text-slate-200 transition-colors hover:border-slate-500 hover:bg-slate-800"
              >
                <RefreshCw className="h-3 w-3" />
                <span>Muat Ulang Stream</span>
              </button>
            )}
            {onConfigure ? (
              <button
                type="button"
                onClick={onConfigure}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[#f25f22] px-3 py-1.5 text-[11px] font-semibold text-white transition-colors hover:bg-[#dc4f14]"
              >
                <Settings2 className="h-3 w-3" />
                <span>{hlsUrl ? "Ubah URL CCTV" : configureLabel}</span>
              </button>
            ) : (
              configureHref && (
                <Link
                  href={configureHref}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#f25f22] px-3 py-1.5 text-[11px] font-semibold text-white transition-colors hover:bg-[#dc4f14]"
                >
                  <Settings2 className="h-3 w-3" />
                  <span>{hlsUrl ? "Ubah URL CCTV" : configureLabel}</span>
                </Link>
              )
            )}
          </div>
        </div>
      ) : (
        <div className="relative overflow-hidden rounded-xl bg-black">
          <video
            ref={videoRef}
            autoPlay
            muted
            playsInline
            controls
            className="aspect-video w-full bg-black object-contain"
          />
          <span className="pointer-events-none absolute top-2 left-2 inline-flex items-center gap-1.5 rounded bg-black/70 px-2 py-0.5 font-mono text-[10px] font-bold text-emerald-400">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
            LIVE HLS
          </span>
        </div>
      )}
    </div>
  );
}
