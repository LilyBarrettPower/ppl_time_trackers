"use client";

import Script from "next/script";
import { useCallback, useEffect, useRef } from "react";

/** The parts of Cloudflare's Turnstile script we use. */
interface TurnstileApi {
  render(container: HTMLElement, options: Record<string, unknown>): string;
  reset(widgetId: string): void;
  remove(widgetId: string): void;
}
declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

/**
 * Cloudflare Turnstile's "verify you're human" box.
 *
 * When it passes, Turnstile puts a one-time token in a hidden input called
 * `turnstileToken` inside our form, so it's sent with the other fields.
 * The server then checks that token with Cloudflare.
 *
 * Tokens are single-use, so after every submit (`resetSignal` changes) the
 * widget is reset to produce a fresh one.
 */
export function TurnstileWidget({
  siteKey,
  action,
  resetSignal,
}: {
  siteKey: string;
  action: string;
  /** Any value that changes after each submit (e.g. the form state). */
  resetSignal: unknown;
}) {
  const container = useRef<HTMLDivElement>(null);
  const widgetId = useRef<string | null>(null);

  const render = useCallback(() => {
    if (!container.current || !window.turnstile || widgetId.current) return;
    widgetId.current = window.turnstile.render(container.current, {
      sitekey: siteKey,
      action,
      "response-field-name": "turnstileToken",
      theme: "auto", // follows light/dark mode
      size: "flexible", // fills the form's width
    });
  }, [siteKey, action]);

  // Render once the script is ready (it may already be loaded from an
  // earlier visit), and clean up when leaving the page.
  useEffect(() => {
    render();
    return () => {
      if (widgetId.current) window.turnstile?.remove(widgetId.current);
      widgetId.current = null;
    };
  }, [render]);

  // A fresh token after each submit.
  const firstRun = useRef(true);
  useEffect(() => {
    if (firstRun.current) {
      firstRun.current = false;
      return;
    }
    if (widgetId.current) window.turnstile?.reset(widgetId.current);
  }, [resetSignal]);

  return (
    <>
      <Script
        src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"
        strategy="afterInteractive"
        onReady={render}
      />
      {/* Reserve the widget's height so the form doesn't jump when it appears. */}
      <div ref={container} className="min-h-[65px]" />
    </>
  );
}
