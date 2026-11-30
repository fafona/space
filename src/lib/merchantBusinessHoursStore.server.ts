import { randomUUID } from "node:crypto";
import { validateMerchantBusinessHours, type MerchantBusinessHours } from "@/lib/merchantBusinessHours";
import { MERCHANT_ID_REGEX } from "@/lib/merchantIdRules";

// Keep independent settings out of the public directory and out of versioned
// super-admin snapshot envelopes, so an older application can still roll back.
const PREFIX = "__merchant_business_hours__:v1:";
const COLUMNS = "id,merchant_id,slug,blocks";
const REVISION_PATTERN = /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/;

type QueryResult = { data?: unknown; error: { code?: string } | null };
type Query = {
  select: (columns: string) => Query;
  eq: (column: string, value: string) => Query;
  is: (column: string, value: null) => Query;
  limit: (number: number) => Query;
  maybeSingle: () => PromiseLike<QueryResult>;
  insert: (value: Record<string, unknown>) => Query;
  update: (value: Record<string, unknown>) => Query;
};

export type MerchantBusinessHoursStoreClient = { from: (table: string) => Query };

export type MerchantBusinessHoursState =
  | { status: "profile_not_ready" }
  | { status: "ready"; revision: string | null; businessHours: MerchantBusinessHours | null };

function unavailable(): never {
  throw new Error("merchant_business_hours_unavailable");
}

function scope(merchantId: string) {
  if (!MERCHANT_ID_REGEX.test(merchantId)) return unavailable();
  return {
    // A stable one-to-one UUID keys each merchant's first insert even on an
    // older deployment without the conditional (merchant_id, slug) index.
    id: `fa011a00-b41a-4a5e-8000-${merchantId.padStart(12, "0")}`,
    merchant_id: null,
    slug: `${PREFIX}${merchantId}`,
  };
}

function readState(merchantId: string, value: unknown) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return unavailable();
  const expected = scope(merchantId);
  const row = value as Record<string, unknown>;
  if (row.id !== expected.id || row.merchant_id !== expected.merchant_id || row.slug !== expected.slug ||
    !row.blocks || typeof row.blocks !== "object" || Array.isArray(row.blocks)) return unavailable();
  const document = row.blocks as Record<string, unknown>;
  if (Object.keys(document).length !== 4 || document.version !== 1 || document.merchantId !== merchantId ||
    typeof document.revision !== "string" || !REVISION_PATTERN.test(document.revision) || !Object.hasOwn(document, "businessHours")) {
    return unavailable();
  }
  const validated = validateMerchantBusinessHours(document.businessHours);
  if (!validated.ok) return unavailable();
  return { status: "ready" as const, revision: document.revision, businessHours: validated.value };
}

/** Call only after the same-origin merchant API verifies owner/session access. */
export async function loadMerchantBusinessHours(
  client: MerchantBusinessHoursStoreClient,
  merchantId: string,
): Promise<MerchantBusinessHoursState> {
  const expected = scope(merchantId);
  const merchant = await client.from("merchants").select("id").eq("id", merchantId).limit(2).maybeSingle();
  if (merchant.error || merchant.data === undefined) return unavailable();
  if (merchant.data === null) return { status: "profile_not_ready" };
  if ((merchant.data as { id?: unknown }).id !== merchantId) return unavailable();

  const row = await client.from("pages").select(COLUMNS).eq("id", expected.id).is("merchant_id", null).eq("slug", expected.slug).limit(2).maybeSingle();
  if (row.error || row.data === undefined) return unavailable();
  return row.data === null ? { status: "ready", revision: null, businessHours: null } : readState(merchantId, row.data);
}

export async function saveMerchantBusinessHours(
  client: MerchantBusinessHoursStoreClient,
  merchantId: string,
  expectedRevision: string | null,
  businessHours: MerchantBusinessHours | null,
): Promise<"saved" | "conflict"> {
  const expected = scope(merchantId);
  if (expectedRevision !== null && !REVISION_PATTERN.test(expectedRevision)) return unavailable();
  const validated = validateMerchantBusinessHours(businessHours);
  if (!validated.ok) return unavailable();
  const blocks = { version: 1, merchantId, revision: randomUUID(), businessHours: validated.value };
  const table = client.from("pages");
  const write = expectedRevision === null
    ? table.insert({ ...expected, blocks })
    : table.update({ blocks }).eq("id", expected.id).is("merchant_id", null).eq("slug", expected.slug)
      .eq("blocks->>revision", expectedRevision);
  const result = await write.select(COLUMNS).maybeSingle();
  if (expectedRevision === null && result.error?.code === "23505") return "conflict";
  if (result.error || result.data === undefined) return unavailable();
  if (result.data === null) return "conflict";
  const actual = readState(merchantId, result.data);
  if (actual.revision !== blocks.revision || JSON.stringify(actual.businessHours) !== JSON.stringify(validated.value)) return unavailable();
  return "saved";
}
