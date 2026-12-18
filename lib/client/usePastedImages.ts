"use client";

import { useEffect, useRef } from "react";

/** Images in a paste or drop event (screenshots copied with Win+Shift+S, images copied from a page). */
export function imagesFrom(data: DataTransfer | null): File[] {
  if (!data) return [];
  const files = [...data.files].filter((f) => f.type.startsWith("image/"));
  if (files.length) return files;
  return [...data.items].filter((i) => i.kind === "file" && i.type.startsWith("image/")).flatMap((i) => i.getAsFile() ?? []);
}

/**
 * Ctrl+V anywhere on the page hands pasted images to onImages. Text pastes are left alone, so typing
 * into fields still works. Pass enabled=false while something else is busy.
 */
export function usePastedImages(onImages: (files: File[]) => void, enabled = true) {
  const cb = useRef(onImages);
  useEffect(() => {
    cb.current = onImages;
  });
  useEffect(() => {
    if (!enabled) return;
    const onPaste = (e: ClipboardEvent) => {
      const files = imagesFrom(e.clipboardData);
      if (!files.length) return;
      e.preventDefault();
      cb.current(files);
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [enabled]);
}
