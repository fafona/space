import test from "node:test";
import assert from "node:assert/strict";
import { createClient } from "@supabase/supabase-js";
import {
  handleMerchantBusinessHoursGet,
  handleMerchantBusinessHoursPatch,
  hasConflictingMerchantSlug,
} from "@/app/api/merchant-domain-binding/route-handler";
import { validateMerchantBusinessHours } from "@/lib/merchantBusinessHours";
import { loadMerchantBusinessHours, saveMerchantBusinessHours } from "@/lib/merchantBusinessHoursStore.server";
import { pickPublishedPageRow } from "@/lib/publishedSiteData";

test("hasConflictingMerchantSlug ignores rows owned by the same merchant", () => {
  assert.equal(
    hasConflictingMerchantSlug(
      [
        { merchant_id: "10000000", slug: "abc" },
        { merchant_id: "10000000", slug: "abc" },
      ],
      "10000000",
    ),
    false,
  );
});

test("hasConflictingMerchantSlug blocks rows owned by another merchant", () => {
  assert.equal(
    hasConflictingMerchantSlug(
      [
        { merchant_id: "10000000", slug: "abc" },
        { merchant_id: "10000001", slug: "abc" },
      ],
      "10000000",
    ),
    true,
  );
});

const origin = "https://hours.example.invalid";
const merchantId = "01000001";
const otherMerchantId = "01000002";
const morning = { opens: "09:00", closes: "12:00" };
const afternoon = { opens: "12:00", closes: "24:00" };
const hours = {
  weekly: { sat: [morning], mon: [afternoon, morning], thu: [] },
  exceptions: [{ date: "2028-02-29", intervals: [morning] }, { date: "2027-12-25", intervals: [] }],
};
const canonicalHours = {
  weekly: { mon: [morning, afternoon], sat: [morning] },
  exceptions: [{ date: "2027-12-25", intervals: [] }, { date: "2028-02-29", intervals: [morning] }],
};

test("canonical business hours retain non-overlapping shifts, leap-day exceptions and explicit closures", () => {
  assert.deepEqual(validateMerchantBusinessHours(hours), { ok: true, value: canonicalHours });
  assert.deepEqual(validateMerchantBusinessHours({ weekly: { mon: [] }, exceptions: [] }), { ok: true, value: null });
  assert.deepEqual(validateMerchantBusinessHours({ weekly: {}, exceptions: [{ date: "2027-12-25", intervals: [] }] }),
    { ok: true, value: { weekly: {}, exceptions: [{ date: "2027-12-25", intervals: [] }] } });
});

test("validation rejects impossible dates, repeated holidays and invalid or overlapping shifts before write", () => {
  const cases = [
    [{ weekly: { monday: [] }, exceptions: [] }, "invalid_shape"],
    [{ weekly: { mon: [{ opens: "24:00", closes: "24:01" }] }, exceptions: [] }, "invalid_time"],
    [{ weekly: { mon: [{ opens: "20:00", closes: "10:00" }] }, exceptions: [] }, "invalid_range"],
    [{ weekly: { mon: [morning, { opens: "11:59", closes: "13:00" }] }, exceptions: [] }, "overlapping_intervals"],
    [{ weekly: { mon: Array(7).fill(morning) }, exceptions: [] }, "too_many_intervals"],
    [{ weekly: {}, exceptions: [{ date: "2027-02-29", intervals: [] }] }, "invalid_date"],
    [{ weekly: {}, exceptions: [{ date: "2027-11-31", intervals: [] }] }, "invalid_date"],
    [{ weekly: {}, exceptions: Array(2).fill({ date: "2027-12-25", intervals: [] }) }, "duplicate_date"],
    [{ weekly: {}, exceptions: Array(61).fill({ date: "2027-12-25", intervals: [] }) }, "too_many_exceptions"],
    [{ weekly: {}, exceptions: [{ date: "2027-12-25", intervals: [], unknown: 1 }] }, "invalid_shape"],
  ] as const;
  for (const [input, error] of cases) assert.deepEqual(validateMerchantBusinessHours(input), { ok: false, error });
});

function patchRequest(businessHours: unknown, options: { sourceOrigin?: string; id?: string } = {}) {
  return new Request(`${origin}/api/merchant-domain-binding`, {
    method: "PATCH", headers: { origin: options.sourceOrigin ?? origin, "Content-Type": "application/json" },
    body: JSON.stringify({ merchantId: options.id ?? merchantId, businessHours }),
  });
}

function getRequest(id = merchantId) {
  return new Request(`${origin}/api/merchant-domain-binding?merchantId=${id}`);
}

type HoursDependencies = NonNullable<Parameters<typeof handleMerchantBusinessHoursPatch>[1]>;
const hoursSlug = `__merchant_business_hours__:v1:${merchantId}`;
const hoursId = `fa011a00-b41a-4a5e-8000-${merchantId.padStart(12, "0")}`;
type HoursRow = { id: string; merchant_id: null; slug: string; blocks: { revision: string; [key: string]: unknown } };
function hoursHarness({ authorized = true, unavailable = false, conflict = false, missing = false } = {}) {
  let row: HoursRow | null = null;
  const calls = { client: 0, auth: 0, load: 0, save: 0 };
  const client = createClient("https://local-store.example.invalid", "synthetic-service-role-key", {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { fetch: async (input, init) => {
      const request = new Request(input, init);
      const url = new URL(request.url);
      const search = url.searchParams;
      if (url.pathname === "/rest/v1/merchants") {
        assert.equal(request.method, "GET", "eligibility never modifies merchant data");
        assert.equal(search.get("id"), `eq.${merchantId}`);
        assert.equal(search.get("select"), "id");
        calls.load++;
        if (unavailable) return Response.json({ code: "unexpected", message: "database detail must not escape" }, { status: 500 });
        return Response.json(missing ? [] : [{ id: merchantId }]);
      }
      assert.equal(url.pathname, "/rest/v1/pages");
      assert.equal(search.get("select"), "id,merchant_id,slug,blocks");
      if (request.method !== "POST") {
        assert.equal(search.get("id"), `eq.${hoursId}`);
        assert.equal(search.get("merchant_id"), "is.null");
        assert.equal(search.get("slug"), `eq.${hoursSlug}`);
      }
      if (request.method === "GET") return Response.json(row ? [row] : []);
      calls.save++;
      const write = await request.json();
      if (request.method === "POST") {
        assert.deepEqual(Object.keys(write).sort(), ["blocks", "id", "merchant_id", "slug"]);
        assert.equal(write.id, hoursId);
        assert.equal(write.slug, hoursSlug);
        assert.equal(write.merchant_id, null);
        if (row || conflict) return Response.json({ code: "23505", message: "duplicate key" }, { status: 409 });
        row = write as HoursRow;
        return Response.json(row);
      }
      assert.equal(request.method, "PATCH");
      assert.deepEqual(Object.keys(write), ["blocks"], "never modify owner or slug");
      if (!row || search.get("blocks->>revision") !== `eq.${row.blocks.revision}`) {
        return Response.json({ code: "PGRST116", details: "The result contains 0 rows", message: "No result" }, { status: 406 });
      }
      row = { ...row, blocks: write.blocks };
      return Response.json(row);
    } },
  });
  const dependencies: HoursDependencies = {
    createClient: () => { calls.client++; return client as unknown as ReturnType<HoursDependencies["createClient"]>; },
    authorize: async (_request, _client, id) => { calls.auth++; return authorized && id === merchantId; },
    loadHours: loadMerchantBusinessHours,
    saveHours: saveMerchantBusinessHours,
  };
  return { client: client as unknown as Parameters<typeof loadMerchantBusinessHours>[0], dependencies, calls, row: () => row };
}

test("business hours are saved independently of domain binding and read privately by the owner", async () => {
  const h = hoursHarness();
  const readFirst = await handleMerchantBusinessHoursGet(getRequest(), h.dependencies);
  assert.equal(readFirst.headers.get("Cache-Control"), "private, no-store");
  assert.deepEqual(await readFirst.json(), { ok: true, merchantId, businessHours: null });
  const saved = await handleMerchantBusinessHoursPatch(patchRequest(hours), h.dependencies);
  assert.deepEqual(await saved.json(), { ok: true, merchantId, businessHours: canonicalHours });
  assert.equal(h.calls.save, 1);
  const read = await handleMerchantBusinessHoursGet(getRequest(), h.dependencies);
  assert.deepEqual(await read.json(), { ok: true, merchantId, businessHours: canonicalHours });
  assert.equal((await handleMerchantBusinessHoursPatch(patchRequest(hours), h.dependencies)).status, 200);
  assert.equal(h.calls.save, 1, "a repeated identical save does not update the settings row");
  assert.equal((await handleMerchantBusinessHoursPatch(patchRequest(null), h.dependencies)).status, 200);
  assert.equal(h.calls.save, 2);
  assert.deepEqual(await (await handleMerchantBusinessHoursGet(getRequest(), h.dependencies)).json(), { ok: true, merchantId, businessHours: null });
});

test("business hours deny cross-origin writes, invalid requests and other actors before touching storage", async () => {
  const h = hoursHarness();
  assert.equal((await handleMerchantBusinessHoursPatch(patchRequest(hours, { sourceOrigin: "https://different.example.invalid" }), h.dependencies)).status, 403);
  assert.equal((await handleMerchantBusinessHoursPatch(patchRequest(undefined), h.dependencies)).status, 400);
  assert.equal((await handleMerchantBusinessHoursPatch(patchRequest("0".repeat(24 * 1024)), h.dependencies)).status, 413);
  assert.equal(h.calls.client, 0);
  assert.equal((await handleMerchantBusinessHoursGet(getRequest(otherMerchantId), h.dependencies)).status, 401);
  assert.equal((await handleMerchantBusinessHoursPatch(patchRequest(hours, { id: otherMerchantId }), h.dependencies)).status, 401);
  const anonymous = hoursHarness({ authorized: false });
  assert.equal((await handleMerchantBusinessHoursGet(getRequest(), anonymous.dependencies)).status, 401);
  assert.equal((await handleMerchantBusinessHoursPatch(patchRequest(hours), anonymous.dependencies)).status, 401);
  assert.equal(h.calls.load + h.calls.save + anonymous.calls.load + anonymous.calls.save, 0);
});

test("business hours fail closed on profile absence, storage errors or conflicting revisions", async () => {
  const missing = hoursHarness({ missing: true });
  assert.equal((await handleMerchantBusinessHoursGet(getRequest(), missing.dependencies)).status, 404);
  assert.equal((await handleMerchantBusinessHoursPatch(patchRequest(hours), missing.dependencies)).status, 404);
  assert.equal(missing.calls.save, 0, "cannot create a merchant or directory listing by adding hours");
  const failed = hoursHarness({ unavailable: true });
  const offline = await handleMerchantBusinessHoursGet(getRequest(), failed.dependencies);
  assert.equal(offline.status, 503);
  assert.deepEqual(await offline.json(), { error: "merchant_business_hours_unavailable" });
  assert.equal((await handleMerchantBusinessHoursPatch(patchRequest(hours), failed.dependencies)).status, 503);
  assert.equal(failed.calls.save, 0);
  const conflict = hoursHarness({ conflict: true });
  assert.equal((await handleMerchantBusinessHoursPatch(patchRequest(hours), conflict.dependencies)).status, 409);
  assert.equal(conflict.calls.save, 1);
});

test("the isolated hours row refuses stale CAS writes and is never a candidate for public pages", async () => {
  const h = hoursHarness();
  assert.equal(await saveMerchantBusinessHours(h.client, merchantId, null, canonicalHours), "saved");
  assert.equal(await saveMerchantBusinessHours(h.client, merchantId, null, null), "conflict");
  const first = await loadMerchantBusinessHours(h.client, merchantId);
  assert.equal(first.status, "ready");
  if (first.status !== "ready") return;
  const reserved = h.row();
  assert.ok(reserved);
  const publicPage = { slug: "public-store", blocks: [{ id: "a", type: "common", props: {} }] };
  assert.deepEqual(pickPublishedPageRow([reserved, publicPage]), publicPage);
  assert.equal(pickPublishedPageRow([reserved]), null);
  assert.equal(await saveMerchantBusinessHours(h.client, merchantId, first.revision, null), "saved");
  assert.equal(await saveMerchantBusinessHours(h.client, merchantId, first.revision, canonicalHours), "conflict");
  assert.equal(h.row()?.blocks.businessHours, null);
});
