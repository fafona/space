import test from "node:test";
import assert from "node:assert/strict";
import {
  GET,
  isPublishedBlocksPayload,
  isMissingPublishedSlugColumn,
  pickPublishedPageRow,
} from "@/app/api/site-published/route-handler";
import type { Block } from "@/data/homeBlocks";

const demoBlocks = [{ id: "search", type: "search-bar", props: { heading: "搜索" } }] as Block[];

test("pickPublishedPageRow ignores empty block payloads and keeps the newest valid row", () => {
  const chosen = pickPublishedPageRow([
    { blocks: [], slug: "old-empty", updated_at: "2026-03-09T10:00:00.000Z" },
    { blocks: demoBlocks, slug: "old-valid", updated_at: "2026-03-10T10:00:00.000Z" },
    { blocks: demoBlocks, slug: "new-valid", updated_at: "2026-03-11T10:00:00.000Z" },
  ]);

  assert.equal(chosen?.slug, "new-valid");
});

test("pickPublishedPageRow ignores internal rows whose blocks are not real published blocks", () => {
  const chosen = pickPublishedPageRow([
    {
      blocks: [
        {
          id: "O202604172303304RUF",
          siteId: "10000000",
          status: "pending",
          items: [],
        },
      ],
      slug: "__merchant_orders__:10000000",
      updated_at: "2026-04-18T08:00:00.000Z",
    },
    { blocks: demoBlocks, slug: "fafona", updated_at: "2026-04-18T07:00:00.000Z" },
  ]);

  assert.equal(chosen?.slug, "fafona");
});

test("isPublishedBlocksPayload rejects order-like arrays and accepts real block arrays", () => {
  assert.equal(
    isPublishedBlocksPayload([
      {
        id: "O202604172303304RUF",
        siteId: "10000000",
        status: "pending",
        items: [],
      },
    ]),
    false,
  );
  assert.equal(isPublishedBlocksPayload(demoBlocks), true);
});

test("isMissingPublishedSlugColumn detects known schema-cache slug errors", () => {
  assert.equal(isMissingPublishedSlugColumn('column pages.slug does not exist'), true);
  assert.equal(
    isMissingPublishedSlugColumn('could not find the "slug" column of "pages" in the schema cache'),
    true,
  );
  assert.equal(isMissingPublishedSlugColumn("other failure"), false);
});

test("site-published rejects invalid site ids before touching env or backend", async () => {
  const response = await GET(new Request("http://localhost/api/site-published?siteId=portal"));
  assert.equal(response.status, 400);
  assert.deepEqual(await response.json(), { error: "invalid_site_id" });
});

test("publication summary reads a valid published page only, returns no content, and confirms again after a change", async () => {
  const oldFetch = globalThis.fetch;
  const env = {
    NEXT_PUBLIC_SUPABASE_URL: "https://published-fixture.example.invalid",
    SUPABASE_URL: "https://published-fixture.example.invalid",
    SUPABASE_SERVICE_ROLE_KEY: "synthetic-server-role",
    FAOLLA_CANONICAL_PORTAL_ORIGIN: "https://www.faolla.com",
  };
  const previous = Object.fromEntries(Object.keys(env).map((key) => [key, process.env[key]]));
  Object.assign(process.env, env);
  let slug = "first-published";
  let blocks = demoBlocks;
  let fail = false;
  const queries: URL[] = [];
  globalThis.fetch = (async (input) => {
    const url = new URL(input instanceof Request ? input.url : input);
    queries.push(url);
    assert.equal(url.origin, env.SUPABASE_URL);
    assert.equal(url.pathname, "/rest/v1/pages", "summary must not query profile or entitlement state");
    assert.equal(url.searchParams.get("merchant_id"), "eq.10000000");
    if (fail) return Response.json({ message: "synthetic database error", code: "08000" }, { status: 503 });
    return Response.json([
      { slug: "__merchant_draft__:10000000", blocks: demoBlocks, updated_at: "2026-11-30T10:00:00Z" },
      { slug, blocks, updated_at: "2026-11-29T10:00:00Z" },
    ].filter((row) => !url.searchParams.get("slug") || `eq.${row.slug}` === url.searchParams.get("slug")));
  }) as typeof fetch;

  const read = () => GET(new Request("https://ignored-request-host.example.invalid/api/site-published?siteId=10000000&summary=1"));
  try {
    const published = await read();
    assert.equal(published.status, 200);
    assert.equal(published.headers.get("cache-control"), "no-store, max-age=0");
    assert.deepEqual(await published.json(), { ok: true, siteId: "10000000", websiteUrl: "https://first-published.faolla.com" });

    slug = "second-published";
    assert.equal((await (await read()).json()).websiteUrl, "https://second-published.faolla.com");
    slug = "home";
    assert.equal((await (await read()).json()).websiteUrl, "https://www.faolla.com/site/10000000");

    blocks = [];
    const unpublished = await read();
    assert.equal(unpublished.status, 404);
    assert.equal(unpublished.headers.get("cache-control"), "no-store, max-age=0");
    assert.deepEqual(await unpublished.json(), { error: "site_published_not_found" });

    fail = true;
    assert.equal((await read()).status, 500, "backend failure is not an unpublished result");
    assert.ok(queries.length >= 10);
  } finally {
    globalThis.fetch = oldFetch;
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});
