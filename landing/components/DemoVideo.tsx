"use client";

import { useReducedMotion, useInView } from "framer-motion";
import { useEffect, useRef, useState } from "react";

/** Hero demo video — real product footage in the same browser-window chrome
 *  as the canvas mockup. Autoplays muted; falls back to controls when the
 *  user prefers reduced motion.
 *
 *  The 846 KB source is NOT loaded on first paint — the poster stands in
 *  until the window scrolls near the viewport, so the video never competes
 *  with the LCP-critical hero render for throttled mobile bandwidth. */
export function DemoVideo() {
  const reduced = useReducedMotion();
  const wrapRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  // start fetching ~400px before it enters view, so playback is ready in time
  const inView = useInView(wrapRef, { once: true, margin: "400px" });
  const [load, setLoad] = useState(false);

  useEffect(() => {
    if (!inView) return;
    // defer the 846 KB fetch until after the page's load event so it never
    // competes with the LCP poster / critical resources on the first screen
    if (document.readyState === "complete") {
      setLoad(true);
      return;
    }
    const onLoad = () => setLoad(true);
    window.addEventListener("load", onLoad, { once: true });
    return () => window.removeEventListener("load", onLoad);
  }, [inView]);

  useEffect(() => {
    const v = videoRef.current;
    if (!load || !v) return;
    v.load();
    if (!reduced) v.play().catch(() => {});
  }, [load, reduced]);

  return (
    <div ref={wrapRef} className="relative mx-auto mt-16 max-w-5xl px-5">
      {/* ambient glow behind the window */}
      <div className="absolute inset-x-10 top-6 -z-10 h-1/2 rounded-full bg-accent/14 mask-fade-radial light:bg-accent/15" />

      {/* browser window — CSS entrance, not framer-motion: this wraps the
          video poster, which is the mobile LCP element. A motion.div would
          hold it at opacity:0 until hydration and wreck LCP. */}
      <div
        className="animate-rise relative overflow-hidden rounded-2xl border border-edge/10 bg-panel shadow-2xl shadow-black/60 light:shadow-lg light:shadow-black/15"
      >
        {/* title bar */}
        <div className="flex items-center gap-2 border-b border-edge/[0.06] bg-panel-2/80 px-4 py-3">
          <span className="size-3 rounded-full bg-[#ff5f57]" />
          <span className="size-3 rounded-full bg-[#febc2e]" />
          <span className="size-3 rounded-full bg-[#28c840]" />
          <div className="mx-auto flex items-center gap-2 rounded-md bg-edge/[0.05] px-3 py-1 font-mono text-[11px] text-mist">
            <span className="size-1.5 rounded-full bg-cyan" />
            markloop.app · live demo
          </div>
          <span className="hidden items-center gap-1.5 rounded-md bg-accent/15 px-2 py-1 text-[10px] font-medium text-accent-soft sm:flex">
            <span className="relative flex size-1.5">
              <span className="absolute inline-flex size-full animate-ping rounded-full bg-accent-soft opacity-60" />
              <span className="relative inline-flex size-1.5 rounded-full bg-accent-soft" />
            </span>
            0:23
          </span>
        </div>

        <video
          ref={videoRef}
          className="block aspect-video w-full object-cover"
          width={1920}
          height={1080}
          poster="/demo-poster.jpg"
          loop
          muted
          playsInline
          controls={!!reduced}
          preload="none"
          aria-label="Markloop product demo"
        >
          {/* sources are attached only once in view, so the browser does
              not fetch the video during the LCP-critical hero render.
              AV1 codecs hint lets browsers without AV1 decode (older
              Safari) skip straight to the H.264 mp4 */}
          {load && (
            <>
              <source src="/demo.webm" type='video/webm; codecs="av01.0.05M.08"' />
              <source src="/demo.mp4" type="video/mp4" />
            </>
          )}
          Your browser does not support the video tag.
        </video>

        {/* hairline highlight so the video sits into the page */}
        <div className="pointer-events-none absolute inset-x-0 top-[49px] z-10 h-px bg-gradient-to-r from-transparent via-accent-soft/50 to-transparent" />
      </div>
    </div>
  );
}
