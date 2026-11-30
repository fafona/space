import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { test } from "node:test";
import assert from "node:assert/strict";
import MerchantBookingCustomerName from "./MerchantBookingCustomerName";
import { formatMerchantBookingDisplayName } from "../../lib/merchantBookingLocale";

test("booking names preserve their spelling while honorifics retain localized placement", () => {
  const name = "Rose Élodie";
  for (const locale of ["zh-CN", "es-ES"]) {
    const html = renderToStaticMarkup(React.createElement(MerchantBookingCustomerName, { name, title: "女士", locale }));
    assert.equal((html.match(/<span data-no-translate="1" translate="no">Rose Élodie<\/span>/g) ?? []).length, 1);
    assert.equal(html.replace(/<[^>]+>/g, ""), formatMerchantBookingDisplayName(name, "女士", locale));
  }
});

test("unnamed and restricted booking labels remain translatable", () => {
  const unnamed = renderToStaticMarkup(React.createElement(MerchantBookingCustomerName, { name: "", title: "", locale: "zh-CN" }));
  assert.equal(unnamed, "未命名预约");
  const restricted = renderToStaticMarkup(React.createElement(MerchantBookingCustomerName, { name: "客户", title: "", locale: "zh-CN", nameIsAuthored: false }));
  assert.equal(restricted, "客户");
});
