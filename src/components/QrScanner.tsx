"use client";
import { useEffect, useRef, useState } from "react";
import jsQR from "jsqr";
import { Camera, ImageUp, X } from "lucide-react";
import { Button } from "./ui";

async function decodeImage(src: CanvasImageSource, w: number, h: number) {
  const c = document.createElement("canvas");
  const scale = Math.min(1, 1280 / Math.max(w, h));
  c.width = Math.round(w * scale);
  c.height = Math.round(h * scale);
  const ctx = c.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(src, 0, 0, c.width, c.height);
  const d = ctx.getImageData(0, 0, c.width, c.height);
  return jsQR(d.data, c.width, c.height)?.data ?? null;
}

export function QrScanner({ onResult, label = "Scan QR" }: { onResult: (text: string) => void; label?: string }) {
  const video = useRef<HTMLVideoElement>(null);
  const [live, setLive] = useState(false);
  const [msg, setMsg] = useState("");
  const stream = useRef<MediaStream | null>(null);

  const stop = () => {
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
    setLive(false);
  };
  useEffect(() => stop, []);

  async function startCamera() {
    setMsg("");
    try {
      stream.current = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
      setLive(true);
      requestAnimationFrame(async () => {
        const v = video.current!;
        v.srcObject = stream.current;
        await v.play();
        const tick = async () => {
          if (!stream.current) return;
          if (v.readyState >= 2) {
            const text = await decodeImage(v, v.videoWidth, v.videoHeight);
            if (text) { stop(); onResult(text); return; }
          }
          setTimeout(tick, 250);
        };
        tick();
      });
    } catch {
      setMsg("Camera unavailable. Allow camera access, or upload a photo instead.");
    }
  }

  async function fromFile(f: File) {
    setMsg("Reading…");
    try {
      const img = await createImageBitmap(f);
      const text = await decodeImage(img, img.width, img.height);
      if (text) { setMsg(""); onResult(text); } else setMsg("No QR code found. Try a sharper, closer photo.");
    } catch {
      setMsg("That image could not be read.");
    }
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        {!live && <Button type="button" variant="secondary" onClick={startCamera}><Camera size={18} aria-hidden /> {label}</Button>}
        <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border border-cobalt-200 bg-white px-4 text-[15px] font-semibold text-cobalt-600 hover:border-cobalt-600">
          <ImageUp size={18} aria-hidden /> Upload photo
          <input type="file" accept="image/*" className="sr-only" onChange={(e) => e.target.files?.[0] && fromFile(e.target.files[0])} />
        </label>
      </div>
      {live && (
        <div className="relative overflow-hidden rounded-xl bg-ink">
          <video ref={video} playsInline muted className="aspect-[4/3] w-full object-cover" />
          <div className="pointer-events-none absolute inset-[18%] rounded-xl border-2 border-white/80" />
          <button type="button" onClick={stop} aria-label="Stop camera" className="absolute right-2 top-2 grid h-11 w-11 place-items-center rounded-full bg-ink/60 text-white"><X /></button>
        </div>
      )}
      {msg && <p className="text-[13px] text-muted">{msg}</p>}
    </div>
  );
}
