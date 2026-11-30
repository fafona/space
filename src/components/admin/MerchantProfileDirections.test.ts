import assert from "node:assert/strict";
import { test } from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import MerchantProfileDirections, { buildSavedMerchantDirectionsUrl } from "./MerchantProfileDirections";

test("maps link uses only the saved destination and encodes the address as data", () => {
  const href = buildSavedMerchantDirectionsUrl({
    savedAddress: "  Calle León & Hijos 12, portal #3 ",
    savedLocation: { city: "Sevilla", province: " Sevilla ", country: "España", countryCode: "ES" },
  });
  assert.ok(href);
  const url = new URL(href);
  assert.equal(url.origin, "https://www.google.com");
  assert.equal(url.pathname, "/maps/dir/");
  assert.deepEqual([...url.searchParams.entries()], [
    ["api", "1"],
    ["destination", "Calle León & Hijos 12, portal #3, Sevilla, España"],
  ]);
});

test("maps link stays hidden without a saved address, even when the city is saved", () => {
  for (const savedAddress of [undefined, null, "", "\t ", "—", "N/A", "未设置"]) {
    const props = { savedAddress, savedLocation: { city: "Sevilla", countryCode: "ES" } };
    assert.equal(buildSavedMerchantDirectionsUrl(props), null);
    assert.equal(renderToStaticMarkup(React.createElement(MerchantProfileDirections, props)), "");
  }
  assert.equal(buildSavedMerchantDirectionsUrl({ savedAddress: "路".repeat(500) }), null);
});

test("maps navigation only renders a click-to-open link and omits referrer data", () => {
  const props = { savedAddress: "样例街 8 号", savedLocation: { countryCode: "CN" } };
  const href = buildSavedMerchantDirectionsUrl(props);
  assert.ok(href);
  assert.equal(new URL(href).searchParams.get("destination"), "样例街 8 号, CN");
  const html = renderToStaticMarkup(React.createElement(MerchantProfileDirections, props));
  assert.match(html, /^<a href="https:\/\/www\.google\.com\/maps\/dir\/\?api=1&amp;destination=/);
  assert.match(html, /target="_blank" rel="noopener noreferrer"/);
  assert.match(html, /地图导航<\/a>$/);
  assert.doesNotMatch(html, /<(?:iframe|img|link|script)\b/);
});
