"use client";
import { useSyncExternalStore } from "react";
import { readFaollaCookieConsent, subscribeFaollaCookieConsent, type FaollaCookieConsent } from "@/lib/faollaCookieConsent";

const snapshot = () => JSON.stringify(readFaollaCookieConsent());
const serverSnapshot = () => "pending";

export function useFaollaCookieConsent(): FaollaCookieConsent | null | undefined {
  const value = useSyncExternalStore(subscribeFaollaCookieConsent, snapshot, serverSnapshot);
  return value === "pending" ? undefined : JSON.parse(value) as FaollaCookieConsent | null;
}
