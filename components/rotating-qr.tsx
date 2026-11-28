"use client";

import { useCallback, useEffect, useState } from "react";
import QRCode from "qrcode";
import { Loader2 } from "lucide-react";

/**
 * Displays a check-in QR code and refreshes its signed token periodically
 * (tokens expire after ~2.5 minutes, so a photographed code stops working).
 */
export function RotatingQr({
  fetchUrl,
  intervalMs = 25_000,
  size = 260,
  dark = "#0e1016",
  light = "#ffffff",
}: {
  fetchUrl: () => Promise<{ url: string } | { error: string }>;
  intervalMs?: number;
  size?: number;
  dark?: string;
  light?: string;
}) {
  const [src, setSrc] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await fetchUrl();
    if ("error" in res) {
      setError(res.error);
      return;
    }
    setError(null);
    setSrc(await QRCode.toDataURL(res.url, { width: size * 2, margin: 1, color: { dark, light }, errorCorrectionLevel: "M" }));
  }, [fetchUrl, size, dark, light]);

  useEffect(() => {
    // Initial fetch + periodic refresh; state updates happen asynchronously.
    const first = setTimeout(load, 0);
    const id = setInterval(load, intervalMs);
    return () => {
      clearTimeout(first);
      clearInterval(id);
    };
  }, [load, intervalMs]);

  if (error) return <p className="text-sm text-danger">{error}</p>;
  if (!src)
    return (
      <div className="flex items-center justify-center" style={{ width: size, height: size }}>
        <Loader2 className="size-6 animate-spin text-muted" />
      </div>
    );
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt="QR Code de check-in" width={size} height={size} className="rounded-xl" />;
}
