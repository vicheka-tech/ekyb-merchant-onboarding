"use client";
import { type PhotoIssue, issueText } from "@/lib/photo-check";

/** Amber box that says exactly what is wrong with the photo. There is no way past it: they need a clear photo to continue. */
export function PhotoIssues({ issues, thing }: { issues: PhotoIssue[]; thing: string }) {
  return (
    <div className="mb-3 rounded-2xl bg-amber-50 p-3 text-sm text-amber-900 ring-1 ring-amber-200">
      <div className="font-semibold">Let&apos;s retake this photo</div>
      <ul className="mt-1.5 space-y-1">
        {issues.map((i) => (
          <li key={i} className="flex gap-2"><span aria-hidden>•</span><span>{issueText(i, thing)}</span></li>
        ))}
      </ul>
      <p className="mt-2 font-semibold">Take a new photo or upload a clearer one below to continue.</p>
    </div>
  );
}

/** Green note shown when the photo is fine: either we read the card, or we only need the details typed in. */
export function PhotoLooksGood({ thing, onRetake, read = false, missing = [] }: { thing: string; onRetake: () => void; read?: boolean; missing?: string[] }) {
  return (
    <div className="mb-3 flex items-start gap-2 rounded-2xl bg-emerald-50 p-3 text-sm text-emerald-900 ring-1 ring-emerald-200">
      <span aria-hidden className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-emerald-600 text-xs font-bold text-white">✓</span>
      <div className="flex-1">
        <div className="font-semibold">{read ? (missing.length ? `We read part of your ${thing}` : `We read your ${thing}`) : "Photo looks clear"}</div>
        <div>{read ? (missing.length ? `Please type what we couldn't read: ${missing.join(" and ")}. Then check the rest.` : "We filled in the details for you. Give them a quick check.") : `Just type a few details from your ${thing} below.`}</div>
        <button className="mt-1 font-semibold underline" onClick={onRetake}>Take a different photo</button>
      </div>
    </div>
  );
}
