import { createHash } from "node:crypto";
import { writeFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";

import { requestOperationsJson } from "./check-production-operations.mjs";

const DEFAULT_MAXIMUM_AGE_HOURS = 96;
const DEFAULT_TIMEOUT_MS = 30_000;
const PRIMARY_BACKUP_SLUG = "__platform_admin_data_backup__";
const SECONDARY_BACKUP_SLUG = "__platform_admin_data_backup_backup__";
const BACKUP_SLUGS = [PRIMARY_BACKUP_SLUG, SECONDARY_BACKUP_SLUG];
const MAX_BACKUPS_PER_COPY = 8; // Existing store bounds: platformAdminDataBackup.ts and strict validation.
const BACKUP_HISTORY_PATH = "blocks->0->props->payload->backups";
const LATEST_BACKUP_PATH = `${BACKUP_HISTORY_PATH}->0`;
const BACKUP_METADATA_FIELDS = [
  "id", "at", "source", "operator", "scheduleDateKey", "summary", "userManageCounts", "supportCounts",
];
const USER_COUNT_FIELDS = [
  "siteCount", "userCount", "roleCount", "merchantAccountCount", "merchantSnapshotCount", "merchantConfigBackupCount",
];
const SUPPORT_COUNT_FIELDS = ["threadCount", "messageCount"];
const SNAPSHOT_PROJECTIONS = [
  { key: "platformState", stage: "platform_state" },
  { key: "merchantSnapshot", stage: "merchant_snapshot" },
  { key: "merchantConfigArchive", stage: "merchant_config_archive" },
  { key: "supportInbox", stage: "support_inbox" },
  { key: "merchantAccounts", stage: "merchant_accounts" },
];

function trimText(value) {
  return typeof value === "string" ? value.trim() : "";
}

function isRecord(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function isArray(value) {
  return Array.isArray(value);
}

function normalizePositiveNumber(value, fallback, maximum) {
  const numeric = Number(value);
  if (!Number.isFinite(numeric) || numeric <= 0) return fallback;
  return Math.min(maximum, numeric);
}

function hashJson(value) {
  const serialized = JSON.stringify(value);
  const parsed = JSON.parse(serialized);
  const roundTrip = JSON.stringify(parsed);
  if (serialized !== roundTrip) throw new Error("json_round_trip_mismatch");
  return createHash("sha256").update(serialized).digest("hex");
}

// Match immutable JSON values independently of object-key order, preserving array order.
function canonicalJson(value) {
  if (Array.isArray(value)) return `[${Array.from(value, canonicalJson).join(",")}]`;
  if (isRecord(value)) {
    return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${canonicalJson(value[key])}`).join(",")}}`;
  }
  if (value === null || typeof value === "string" || typeof value === "boolean" || Number.isFinite(value)) {
    return JSON.stringify(value);
  }
  throw new Error("invalid_backup_comparison_value");
}

function findBackupPayload(blocks) {
  if (!Array.isArray(blocks) || blocks.length !== 1) return null;
  const [block] = blocks;
  if (!isRecord(block) || block.type !== "common" || !isRecord(block.props) ||
    block.props.isPlatformAdminDataBackup !== true || block.props.version !== 1 ||
    !isArray(block.props.payload?.backups)) return null;
  return block.props.payload;
}

function backupEntriesFromRow(row) {
  if (!isRecord(row)) return { rawIds: [], entries: [] };
  if (Object.hasOwn(row, "latest_backup")) {
    const entry = normalizeBackupEntry(row.latest_backup);
    const rawIds = isArray(row.historyIds) ? row.historyIds : [row.latest_backup?.id];
    return {
      entries: entry ? [entry] : [],
      rawIds: rawIds.map(trimText).filter(Boolean),
      copyShapeUnconfirmed: rawIds.length > MAX_BACKUPS_PER_COPY,
    };
  }
  const payload = findBackupPayload(row.blocks);
  const rawEntries = isArray(payload?.backups) ? payload.backups : [];
  return {
    entries: rawEntries.map(normalizeBackupEntry).filter(Boolean),
    // Count named IDs before validation so a duplicate with a malformed snapshot cannot hide.
    rawIds: rawEntries.map((entry) => trimText(entry?.id)).filter(Boolean),
    copyShapeUnconfirmed: !payload || rawEntries.length > MAX_BACKUPS_PER_COPY,
  };
}

function validatePlatformState(value) {
  if (!isRecord(value)) return false;
  return [
    "tenants",
    "sites",
    "planTemplates",
    "industryCategories",
    "roles",
    "users",
    "pageAssets",
    "publishRecords",
    "approvals",
    "alerts",
    "audits",
  ].every((key) => isArray(value[key]));
}

function validateMerchantSnapshot(value) {
  return value === null || (isRecord(value) && isArray(value.snapshot));
}

function validateMerchantConfigArchive(value) {
  return isRecord(value) && isArray(value.audits) && isArray(value.backups);
}

function validateSupportInbox(value) {
  return isRecord(value) && isArray(value.threads);
}

function validateBackupSnapshot(snapshot) {
  if (!isRecord(snapshot)) return false;
  return (
    validatePlatformState(snapshot.platformState) &&
    validateMerchantSnapshot(snapshot.merchantSnapshot) &&
    validateMerchantConfigArchive(snapshot.merchantConfigArchive) &&
    validateSupportInbox(snapshot.supportInbox) &&
    isArray(snapshot.merchantAccounts)
  );
}

function validateCounts(value, fields) {
  return isRecord(value) && fields.every((key) => Number.isSafeInteger(value[key]) && value[key] >= 0);
}

function validBackupCalendarDate(value, allowTimestamp) {
  if (typeof value !== "string") return false;
  const datePrefix = (allowTimestamp ? /^(\d{4}-\d{2}-\d{2})(?:T.*)?$/ : /^(\d{4}-\d{2}-\d{2})$/).exec(value)?.[1];
  if (!datePrefix) return false;
  const requestedMidnight = new Date(`${datePrefix}T00:00:00.000Z`);
  return Number.isFinite(requestedMidnight.valueOf()) && requestedMidnight.toISOString().slice(0, 10) === datePrefix;
}

function normalizeBackupEntry(value) {
  if (!isRecord(value)) return null;
  const id = trimText(value.id);
  const at = trimText(value.at);
  const timestamp = Date.parse(at);
  if (!id || id !== value.id || !Number.isFinite(timestamp) || !validBackupCalendarDate(at, true) ||
    !["manual", "auto"].includes(value.source) || !trimText(value.operator) || !trimText(value.summary) ||
    !(value.scheduleDateKey === null || validBackupCalendarDate(value.scheduleDateKey, false)) ||
    !validateCounts(value.userManageCounts, USER_COUNT_FIELDS) || !validateCounts(value.supportCounts, SUPPORT_COUNT_FIELDS) ||
    !validateBackupSnapshot(value.snapshot)) {
    return null;
  }
  return {
    id,
    at: new Date(timestamp).toISOString(),
    timestamp,
    source: value.source,
    snapshot: value.snapshot,
    original: value,
  };
}

function snapshotCounts(snapshot) {
  return {
    sites: snapshot.platformState.sites.length,
    users: snapshot.platformState.users.length,
    roles: snapshot.platformState.roles.length,
    merchantAccounts: snapshot.merchantAccounts.length,
    publishedMerchantSnapshots: snapshot.merchantSnapshot?.snapshot.length ?? 0,
    merchantConfigArchives: snapshot.merchantConfigArchive.backups.length,
    supportThreads: snapshot.supportInbox.threads.length,
  };
}

function simulateRestoreScopes(snapshot) {
  const userManage = {
    platformState: snapshot.platformState,
    merchantSnapshot: snapshot.merchantSnapshot,
    merchantConfigArchive: snapshot.merchantConfigArchive,
    merchantAccounts: snapshot.merchantAccounts,
  };
  const supportMessages = {
    supportInbox: snapshot.supportInbox,
  };
  hashJson(userManage);
  hashJson(supportMessages);
  return ["user_manage", "support_messages"];
}

export function validatePlatformAdminBackupRows(rows, options = {}) {
  const now = options.now instanceof Date ? options.now : new Date();
  const maximumAgeHours = normalizePositiveNumber(
    options.maximumAgeHours,
    DEFAULT_MAXIMUM_AGE_HOURS,
    24 * 30,
  );
  const entriesById = new Map();
  const copies = new Map();
  let ambiguousCopyIdentity = false;

  for (const slug of BACKUP_SLUGS) {
    const matchingRows = isArray(rows) ? rows.filter((item) => trimText(item?.slug) === slug) : [];
    if (matchingRows.length > 1) ambiguousCopyIdentity = true;
    const { entries, rawIds, copyShapeUnconfirmed } = backupEntriesFromRow(matchingRows[0]);
    if (copyShapeUnconfirmed || new Set(rawIds).size !== rawIds.length) ambiguousCopyIdentity = true;
    entries.forEach((entry) => {
      const existing = entriesById.get(entry.id);
      if (!existing || entry.timestamp > existing.timestamp) {
        entriesById.set(entry.id, entry);
      }
    });
    copies.set(slug, { entries, rawIds });
  }

  const entries = [...entriesById.values()].sort(
    (left, right) => right.timestamp - left.timestamp,
  );
  const latest = entries[0] ?? null;
  if (!latest) {
    return {
      schemaVersion: 1,
      status: "critical",
      checkedAt: now.toISOString(),
      error: ambiguousCopyIdentity ? "latest_backup_copy_conflict" : "no_valid_platform_admin_backup",
      validBackupCount: 0,
      latestBackupAt: null,
      latestBackupAgeHours: null,
      redundantCopies: 0,
      restoreScopesValidated: [],
      fullBusinessDatabaseCovered: false,
      coverage: "platform_admin_only",
    };
  }

  const ageHours = Math.max(0, (now.getTime() - latest.timestamp) / 3_600_000);
  let roundTripHash = "";
  let restoreScopesValidated = [];
  let redundantCopies = 0;
  let conflictingCopies = ambiguousCopyIdentity;
  try {
    const expected = canonicalJson(latest.original);
    for (const copy of copies.values()) {
      const occurrences = copy.rawIds.filter((id) => id === latest.id).length;
      if (occurrences === 0) continue;
      const valid = copy.entries.filter((entry) => entry.id === latest.id);
      if (occurrences !== 1 || valid.length !== 1 || canonicalJson(valid[0].original) !== expected) {
        conflictingCopies = true;
      } else {
        redundantCopies += 1;
      }
    }
    if (conflictingCopies) {
      return {
        schemaVersion: 1,
        status: "critical",
        checkedAt: now.toISOString(),
        error: "latest_backup_copy_conflict",
        warnings: ageHours > maximumAgeHours ? ["latest_backup_too_old"] : [],
        validBackupCount: entries.length,
        latestBackupAt: latest.at,
        latestBackupAgeHours: Number(ageHours.toFixed(2)),
        redundantCopies: 0,
        restoreScopesValidated: [],
        fullBusinessDatabaseCovered: false,
        coverage: "platform_admin_only",
      };
    }
    roundTripHash = hashJson(latest.snapshot);
    restoreScopesValidated = simulateRestoreScopes(latest.snapshot);
  } catch {
    return {
      schemaVersion: 1,
      status: "critical",
      checkedAt: now.toISOString(),
      error: "backup_round_trip_failed",
      validBackupCount: entries.length,
      latestBackupAt: latest.at,
      latestBackupAgeHours: Number(ageHours.toFixed(2)),
      redundantCopies: 0,
      restoreScopesValidated: [],
      fullBusinessDatabaseCovered: false,
      coverage: "platform_admin_only",
    };
  }

  const warnings = [];
  if (redundantCopies < 2) warnings.push("latest_backup_not_redundant");
  if (ageHours > maximumAgeHours) warnings.push("latest_backup_too_old");
  const status = warnings.includes("latest_backup_too_old")
    ? "critical"
    : warnings.length > 0
      ? "degraded"
      : "healthy";

  return {
    schemaVersion: 1,
    status,
    checkedAt: now.toISOString(),
    warnings,
    validBackupCount: entries.length,
    latestBackupAt: latest.at,
    latestBackupAgeHours: Number(ageHours.toFixed(2)),
    latestBackupSource: latest.source,
    redundantCopies,
    roundTripDigest: roundTripHash.slice(0, 16),
    restoreScopesValidated,
    snapshotCounts: snapshotCounts(latest.snapshot),
    fullBusinessDatabaseCovered: false,
    coverage: "platform_admin_only",
  };
}

function normalizeSupabaseUrl(value) {
  const normalized = trimText(value).replace(/\/+$/, "");
  if (!normalized) return "";
  try {
    return new URL(normalized).origin;
  } catch {
    return "";
  }
}

function createBackupQuery(select, filters = {}) {
  return new URLSearchParams({
    select,
    merchant_id: "is.null",
    slug: `in.(${BACKUP_SLUGS.join(",")})`,
    limit: "3", // Detect rather than hide a duplicate destination row.
    ...filters,
  });
}

async function requestBackupProjection(options, select, stage, filters) {
  try {
    const params = createBackupQuery(select, filters);
    const result = await requestOperationsJson({
      fetchImpl: options.fetchImpl,
      label: `platform_admin_backup_${stage}`,
      url: `${options.supabaseUrl}/rest/v1/pages?${params}`,
      init: {
        headers: {
          apikey: options.serviceRoleKey,
          Authorization: `Bearer ${options.serviceRoleKey}`,
        },
      },
      attempts: options.requestAttempts,
      timeoutMs: options.timeoutMs,
    });
    if (!Array.isArray(result.body)) {
      const error = new Error("invalid_backup_projection_response");
      error.backupStage = stage;
      throw error;
    }
    return result.body;
  } catch (error) {
    if (error && typeof error === "object" && !error.backupStage) {
      error.backupStage = stage;
    }
    throw error;
  }
}

const ROW_IDENTITY_SELECT = `slug,row_id:id,updated_at,latest_id:${LATEST_BACKUP_PATH}->id,latest_source:${LATEST_BACKUP_PATH}->source`;
const ROW_IDENTITY_FIELDS = ["slug", "row_id", "updated_at", "latest_id", "latest_source"];
const HISTORY_ID_FIELDS = Array.from({ length: MAX_BACKUPS_PER_COPY }, (_, index) => `history_id_${index}`);
const BACKUP_ENVELOPE_SELECT = "block_type:blocks->0->type,backup_flag:blocks->0->props->isPlatformAdminDataBackup,backup_version:blocks->0->props->version";

function rejectBackupProjection(stage) {
  const error = new Error("backup_projection_unconfirmed");
  error.backupStage = stage;
  error.backupProjectionUnconfirmed = true;
  throw error;
}

function indexProjectedRows(rows, stage) {
  const indexed = new Map();
  for (const row of rows) {
    if (!isRecord(row) || !BACKUP_SLUGS.includes(row.slug) || indexed.has(row.slug) ||
      !ROW_IDENTITY_FIELDS.every((key) => Object.hasOwn(row, key)) ||
      !(trimText(row.row_id) || Number.isSafeInteger(row.row_id)) ||
      !trimText(row.updated_at) || !Number.isFinite(Date.parse(row.updated_at))) {
      rejectBackupProjection(stage);
    }
    indexed.set(row.slug, row);
  }
  return indexed;
}

async function loadLatestBackupRows(options) {
  // Keep the existing latest-only snapshot content scope. Older positions expose IDs only.
  const metadataSelect = [
    ROW_IDENTITY_SELECT,
    BACKUP_ENVELOPE_SELECT,
    ...BACKUP_METADATA_FIELDS.filter((key) => key !== "id" && key !== "source")
      .map((key) => `latest_${key}:${LATEST_BACKUP_PATH}->${key}`),
    ...HISTORY_ID_FIELDS.map((key, index) => `${key}:${BACKUP_HISTORY_PATH}->${index}->id`),
  ].join(",");
  const metadata = indexProjectedRows(await requestBackupProjection(options, metadataSelect, "metadata"), "metadata");
  if (!metadata.size) return [];
  // Check for a ninth position on the server without reading any historical snapshot body.
  const oversized = await requestBackupProjection(options, "slug", "history_bound", {
    [`${BACKUP_HISTORY_PATH}->${MAX_BACKUPS_PER_COPY}`]: "not.is.null",
  });
  if (oversized.length) rejectBackupProjection("history_bound");

  const rowsBySlug = new Map();
  for (const [slug, row] of metadata) {
    const requiredKeys = [...HISTORY_ID_FIELDS, ...BACKUP_METADATA_FIELDS.map((key) => `latest_${key}`)];
    if (!requiredKeys.every((key) => Object.hasOwn(row, key)) || row.history_id_0 !== row.latest_id) {
      rejectBackupProjection("metadata");
    }
    if (row.latest_id !== null && (row.block_type !== "common" || row.backup_flag !== true || row.backup_version !== 1)) {
      rejectBackupProjection("metadata");
    }
    const historyIds = [];
    let tail = false;
    for (const key of HISTORY_ID_FIELDS) {
      const id = row[key];
      if (id === null) tail = true;
      else if (tail || !trimText(id)) rejectBackupProjection("metadata");
      else historyIds.push(id.trim());
    }
    rowsBySlug.set(slug, {
      slug,
      historyIds,
      latest_backup: row.latest_id === null ? null : {
        ...Object.fromEntries(BACKUP_METADATA_FIELDS.map((key) => [key, row[`latest_${key}`]])),
        snapshot: {},
      },
    });
  }

  const activeMetadata = new Map([...metadata].filter(([, row]) => row.latest_id !== null));
  if (!activeMetadata.size) return [...rowsBySlug.values()];
  for (const projection of SNAPSHOT_PROJECTIONS) {
    const snapshotPath = `${LATEST_BACKUP_PATH}->snapshot->${projection.key}`;
    const projectedRows = indexProjectedRows(await requestBackupProjection(
      options,
      `${ROW_IDENTITY_SELECT},snapshot_value:${snapshotPath}`,
      projection.stage,
      // JSON null is a legitimate value for these two fields. `->` preserves JSON null,
      // while a missing member returns SQL NULL and cannot count as a successful read.
      // The persisted app format has exactly one backup block. Reject an extra block
      // by presence alone, including JSON null, without projecting its contents.
      { "blocks->1": "is.null", [snapshotPath]: "not.is.null", [`${LATEST_BACKUP_PATH}->scheduleDateKey`]: "not.is.null" },
    ), projection.stage);
    if (projectedRows.size !== activeMetadata.size) rejectBackupProjection(projection.stage);
    for (const [slug, row] of projectedRows) {
      const initial = activeMetadata.get(slug);
      if (!initial || !ROW_IDENTITY_FIELDS.every((key) => row[key] === initial[key]) ||
        !Object.hasOwn(row, "snapshot_value")) rejectBackupProjection(projection.stage);
      rowsBySlug.get(slug).latest_backup.snapshot[projection.key] = row.snapshot_value;
    }
  }
  const finalMetadata = indexProjectedRows(await requestBackupProjection(options, metadataSelect, "metadata_readback"), "metadata_readback");
  if (finalMetadata.size !== metadata.size || [...metadata].some(([slug, row]) =>
    !finalMetadata.has(slug) || canonicalJson(finalMetadata.get(slug)) !== canonicalJson(row))) {
    rejectBackupProjection("metadata_readback");
  }
  return [...rowsBySlug.values()];
}

function classifyBackupReadFailure(error) {
  const stage = trimText(error?.backupStage);
  const stageDetail = stage ? { stage } : {};
  if (error?.backupProjectionUnconfirmed) return { detail: "backup_projection_unconfirmed", ...stageDetail };
  const status = Number(error?.status);
  const code = trimText(error?.code);
  if (Number.isInteger(status) && status > 0) {
    return {
      detail: "http_error",
      httpStatus: status,
      ...(code && /^[A-Z0-9_]{1,40}$/i.test(code) ? { errorCode: code } : {}),
      ...stageDetail,
    };
  }
  const message =
    error instanceof Error ? `${error.name} ${error.message}` : String(error ?? "");
  if (/timeout|abort/i.test(message)) {
    return { detail: "request_timeout", ...stageDetail };
  }
  if (/fetch|network|socket|connect/i.test(message)) {
    return { detail: "network_error", ...stageDetail };
  }
  return { detail: "unexpected_request_failure", ...stageDetail };
}

export async function runProductionBackupRecoveryCheck(input = {}) {
  const supabaseUrl = normalizeSupabaseUrl(
    input.supabaseUrl || process.env.NEXT_PUBLIC_SUPABASE_URL,
  );
  const serviceRoleKey = trimText(
    input.serviceRoleKey ||
      process.env.SUPABASE_SERVICE_ROLE_KEY ||
      process.env.NEXT_SUPABASE_SERVICE_ROLE_KEY,
  );
  if (!supabaseUrl || !serviceRoleKey) {
    return {
      schemaVersion: 1,
      status: "critical",
      checkedAt: new Date().toISOString(),
      error: "required_environment_missing",
      fullBusinessDatabaseCovered: false,
      coverage: "platform_admin_only",
    };
  }

  try {
    const rows = await loadLatestBackupRows({
      fetchImpl: input.fetchImpl ?? fetch,
      supabaseUrl,
      serviceRoleKey,
      requestAttempts: input.requestAttempts ?? 3,
      timeoutMs: input.timeoutMs ?? DEFAULT_TIMEOUT_MS,
    });
    return validatePlatformAdminBackupRows(rows, {
      now: input.now,
      maximumAgeHours: input.maximumAgeHours,
    });
  } catch (error) {
    return {
      schemaVersion: 1,
      status: "critical",
      checkedAt: new Date().toISOString(),
      error: "platform_admin_backup_read_failed",
      ...classifyBackupReadFailure(error),
      fullBusinessDatabaseCovered: false,
      coverage: "platform_admin_only",
    };
  }
}

function readArgument(name) {
  const prefix = `--${name}=`;
  const inline = process.argv.find((entry) => entry.startsWith(prefix));
  if (inline) return inline.slice(prefix.length);
  const index = process.argv.indexOf(`--${name}`);
  return index >= 0 ? process.argv[index + 1] : "";
}

async function main() {
  const report = await runProductionBackupRecoveryCheck({
    maximumAgeHours:
      readArgument("maximum-age-hours") ||
      process.env.FAOLLA_BACKUP_MAXIMUM_AGE_HOURS,
  });
  console.log(
    `[backup-recovery] ${report.status.toUpperCase()} checkedAt=${report.checkedAt}`,
  );
  console.log(
    `[backup-recovery] backups=${report.validBackupCount ?? 0} redundant=${report.redundantCopies ?? 0} ` +
      `ageHours=${report.latestBackupAgeHours ?? "unknown"} coverage=${report.coverage}`,
  );
  const outputPath = trimText(readArgument("output"));
  if (outputPath) {
    await writeFile(outputPath, `${JSON.stringify(report, null, 2)}\n`, "utf8");
  }
  if (process.argv.includes("--json")) console.log(JSON.stringify(report));
  if (
    report.status === "critical" ||
    (report.status === "degraded" &&
      process.argv.includes("--fail-on-degraded"))
  ) {
    process.exitCode = 1;
  }
}

const isDirectRun =
  process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isDirectRun) {
  main().catch(() => {
    console.error("[backup-recovery] FAILED unexpected_check_failure");
    process.exitCode = 1;
  });
}
