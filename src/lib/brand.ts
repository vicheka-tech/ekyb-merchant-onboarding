export const BANK = process.env.NEXT_PUBLIC_BANK_NAME || "Demo Bank";
/** Demo helpers (on-screen SMS, sample files, demo panel). Set NEXT_PUBLIC_DEMO_MODE=0 at build time to turn them off. */
export const DEMO = process.env.NEXT_PUBLIC_DEMO_MODE !== "0";
