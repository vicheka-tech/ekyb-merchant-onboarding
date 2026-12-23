import Link from "next/link";
import { Logo } from "@/components/ui";

export default function Home() {
  const cards = [
    { href: "/apply", title: "Merchant app", desc: "The phone flow a shop owner goes through. Open it on your phone.", cta: "Open a merchant account" },
    { href: "/ops", title: "Ops console", desc: "Where bank officers see the queue, review cases and decide.", cta: "Sign in as an officer" }
  ];
  return (
    <div className="mx-auto flex min-h-dvh max-w-4xl flex-col p-6">
      <Logo />
      <div className="mt-14">
        <h1 className="mt-4 text-4xl font-bold tracking-tight">eKYB merchant onboarding</h1>
        <p className="mt-3 max-w-2xl text-lg text-slate-600">A shop owner in Cambodia opens a merchant account on their phone in about 5 minutes. We check their ID, face and business papers on the spot, and the bank only looks at cases where something doesn&apos;t add up.</p>
      </div>
      <div className="mt-10 grid gap-4 md:grid-cols-2">
        {cards.map((c) => (
          <Link key={c.href} href={c.href} className="group rounded-3xl bg-white p-6 ring-1 ring-slate-200 transition hover:ring-brand-400">
            <h2 className="text-lg font-bold">{c.title}</h2>
            <p className="mt-1 text-sm text-slate-600">{c.desc}</p>
            <div className="mt-6 text-sm font-semibold text-brand-700 group-hover:underline">{c.cta} →</div>
          </Link>
        ))}
      </div>
    </div>
  );
}
