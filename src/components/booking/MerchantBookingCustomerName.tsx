import React from "react";
import { getMerchantBookingDisplayNameParts } from "@/lib/merchantBookingLocale";

export default function MerchantBookingCustomerName({ name, title, locale, nameIsAuthored = true }: {
  name: string;
  title: string;
  locale: string;
  nameIsAuthored?: boolean;
}) {
  const { prefix, name: originalName, suffix } = getMerchantBookingDisplayNameParts(name, title, locale);
  return (
    <>
      {prefix}
      {originalName && nameIsAuthored ? <span data-no-translate="1" translate="no">{originalName}</span> : originalName}
      {suffix}
    </>
  );
}
