/** Pretend sanctions / PEP / internal fraud watchlist screening. */
import { demoData } from "../demo";
import { sameName } from "./registry";

export function screenName(name?: string, dob?: string) {
  if (!name) return null;
  return demoData.watchlist.find((w) => sameName(w.name, name) && (!dob || !w.dob || w.dob === dob)) ?? null;
}
