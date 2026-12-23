"use client";
import { useEffect, useState } from "react";
import QRCode from "qrcode";

export function KhqrCard({ payload, name, merchantId }: { payload: string; name: string; merchantId?: string }) {
  const [src, setSrc] = useState("");
  useEffect(() => {
    QRCode.toDataURL(payload, { errorCorrectionLevel: "M", margin: 1, width: 560, color: { dark: "#000000", light: "#ffffff" } }).then(setSrc);
  }, [payload]);

  const download = async () => {
    const c = document.createElement("canvas");
    c.width = 720; c.height = 1040;
    const x = c.getContext("2d")!;
    x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height);
    x.fillStyle = "#e1232e"; x.fillRect(0, 0, 720, 140);
    x.fillStyle = "#fff"; x.font = "bold 64px sans-serif"; x.textAlign = "center"; x.fillText("KHQR", 360, 95);
    x.fillStyle = "#111"; x.textAlign = "left"; x.font = "28px sans-serif"; x.fillText(name.slice(0, 32), 60, 210);
    x.fillStyle = "#666"; x.font = "22px sans-serif"; x.fillText(merchantId ?? "", 60, 250);
    x.strokeStyle = "#ddd"; x.setLineDash([8, 8]); x.beginPath(); x.moveTo(40, 290); x.lineTo(680, 290); x.stroke();
    const img = new Image(); img.src = src; await img.decode();
    x.drawImage(img, 90, 330, 540, 540);
    x.fillStyle = "#999"; x.font = "20px sans-serif"; x.textAlign = "center"; x.fillText("Scan with any Bakong / KHQR app", 360, 950);
    const a = document.createElement("a"); a.href = c.toDataURL("image/png"); a.download = `khqr-${merchantId ?? "merchant"}.png`; a.click();
  };

  return (
    <div className="mx-auto w-full max-w-[19rem]">
      <div className="overflow-hidden rounded-3xl bg-white shadow-xl ring-1 ring-black/5">
        <div className="relative flex h-16 items-center justify-center bg-khqr">
          <span className="text-2xl font-black tracking-wider text-white">KHQR</span>
          <span className="absolute -bottom-3 right-0 h-6 w-10 bg-khqr [clip-path:polygon(0_0,100%_0,100%_100%)]" />
        </div>
        <div className="px-6 pt-5">
          <div className="truncate text-sm font-semibold text-slate-900">{name}</div>
          <div className="text-xs text-slate-500">{merchantId}</div>
        </div>
        <div className="mx-6 my-4 border-t border-dashed border-slate-300" />
        <div className="relative px-6 pb-6">
          {src ? <img src={src} alt="Your KHQR payment code" className="w-full" /> : <div className="aspect-square w-full animate-pulse rounded bg-slate-100" />}
          <div className="absolute left-1/2 top-[calc(50%-12px)] grid h-11 w-11 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-white">
            <span className="grid h-9 w-9 place-items-center rounded-full bg-khqr text-xs font-black text-white">$</span>
          </div>
        </div>
      </div>
      <div className="mt-4 flex justify-center">
        <button onClick={download} className="rounded-full bg-white px-4 py-2 text-sm font-semibold text-brand-700 ring-1 ring-slate-200">Save to photos</button>
      </div>
    </div>
  );
}
