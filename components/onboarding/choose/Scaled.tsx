"use client";

import { useLayoutEffect, useRef, useState } from "react";

/**
 * Render children at the width the owner's own screen shows the site (their window, at most 1280 px)
 * and scale them down to fit the container, so three whole sites fit side by side. Rendering at the
 * owner's width, not a fixed desktop one, means a section looks the same here as on their real site. On narrow screens it renders at native width instead:
 * a phone should see the phone layout, not a tiny desktop.
 */
export function Scaled({ children, width = 1280 }: { children: React.ReactNode; width?: number }) {
  const outer = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState({ scale: 1, height: 0, native: true, w: width });

  useLayoutEffect(() => {
    const o = outer.current;
    const i = inner.current;
    if (!o || !i) return;
    const update = () => {
      const cw = o.clientWidth;
      // Phone (viewport narrow): show the real mobile layout at 1:1.
      const native = window.innerWidth < 768 || cw < 200;
      const w = Math.min(width, document.documentElement.clientWidth);
      const scale = native ? 1 : Math.min(1, cw / w);
      setBox({ scale, height: i.scrollHeight * scale, native, w });
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(o);
    ro.observe(i);
    window.addEventListener("resize", update);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", update);
    };
  }, [width]);

  return (
    <div ref={outer} className="relative w-full overflow-hidden" style={{ height: box.native ? undefined : box.height || undefined }}>
      <div
        ref={inner}
        className={box.native ? "w-full" : "absolute left-0 top-0 origin-top-left"}
        style={box.native ? undefined : { width: box.w, transform: `scale(${box.scale})` }}
        // Previews are pictures: links and buttons inside must not navigate.
        onClickCapture={(e) => {
          if ((e.target as HTMLElement).closest("a")) e.preventDefault();
        }}
      >
        {children}
      </div>
    </div>
  );
}
