"use client";
// Client Component: opening a native <dialog> needs browser code.

import { useId, useLayoutEffect, useRef, type ReactNode } from "react";

/**
 * A pop-up box over the page. Render it to open it; stop rendering it
 * (in `onClose`) to close it.
 *
 * It's the browser's own <dialog>, so keyboard focus stays inside, Escape
 * closes it, and the page behind can't be clicked. Clicking outside
 * doesn't close it, so a stray tap can't lose what you've typed.
 */
export function Dialog({
  title,
  onClose,
  children,
}: {
  title: ReactNode;
  onClose: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  // A layout effect, so its cleanup runs the moment the page is hidden.
  useLayoutEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    dialog.showModal();
    // Start in the first text box, ready to type, if there is one.
    dialog.querySelector<HTMLElement>("textarea, input[type=text]")?.focus();
    // Next.js keeps a page you leave (e.g. with the Back button) alive but
    // hidden. A pop-up left open in there would block every other page.
    return () => dialog.close();
  }, []);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      // The close event arrives a moment late. In development React runs
      // effects twice, so by then it may be open again: ignore that one.
      onClose={(e) => {
        if (!e.currentTarget.open) onClose();
      }}
      className="m-auto w-[calc(100%-2rem)] max-w-md rounded-xl border border-border bg-surface p-5 text-foreground shadow-xl backdrop:bg-black/50"
    >
      <h2 id={titleId} className="text-lg font-semibold">
        {title}
      </h2>
      {children}
    </dialog>
  );
}
