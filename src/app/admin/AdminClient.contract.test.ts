import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { runInNewContext } from "node:vm";
import React from "react";
import ts from "typescript";
import { renderToStaticMarkup } from "react-dom/server";
import DeferredFaollaFrame from "../../components/admin/DeferredFaollaFrame";
import { createDefaultMerchantBusinessCardDraft, normalizeMerchantBusinessCards } from "../../lib/merchantBusinessCards";
import { matchesMerchantBusinessCardIntroImageEditIntent, matchesMerchantBusinessCardIntroImageEditReceipt } from "../../lib/merchantBusinessCardIntroImageEffect";
import { canShowMerchantWorkspaceBeforeEditor } from "../../lib/merchantWorkspaceLoading";

const sourceUrl = new URL("./AdminClient.tsx", import.meta.url);

test("desktop landing keeps the loading screen until the initial editor sentinel is resolved", async () => {
  const source = await readFile(sourceUrl, "utf8");
  assert.match(source, /const awaitingMerchantWorkspaceLanding =\s*isDesktopMerchantWorkspace && merchantDesktopSection === "editor" &&\s*!merchantDesktopDefaultSectionSiteRef.current;/);
  const guard = source.indexOf("if (checkingAuth || awaitingMerchantWorkspaceLanding || awaitingMerchantBookingConfiguration) {");
  const loadingScreen = source.indexOf("<LoadingProgressScreen", guard);
  const workspace = source.indexOf("const desktopMerchantWorkspaceContent");
  const editorPreview = source.indexOf("<MemoizedInlineEditorBlock");
  assert.ok(guard >= 0 && loadingScreen > guard, "pending landing must retain the existing loading screen");
  assert.ok(workspace > loadingScreen && editorPreview > workspace, "guard must precede workspace and editor rendering");
  assert.match(source, /setMerchantDesktopSection\(defaultMerchantDesktopSection\)/);
  assert.match(source, /setMerchantDesktopSection\("faolla"\)/);
});

test("fast workspace entry requires authenticated same-site identity and loaded permissions", () => {
  const input = {
    desktopWorkspace: true,
    authenticated: true,
    merchantId: "10000000",
    authorizedMerchantIds: ["10000000"],
    profile: { id: "10000000", permissionConfig: {} },
  };
  assert.equal(canShowMerchantWorkspaceBeforeEditor(input), true);
  for (const override of [
    { desktopWorkspace: false },
    { authenticated: false },
    { merchantId: "" },
    { merchantId: "site-main" },
    { authorizedMerchantIds: [] },
    { authorizedMerchantIds: ["10000001"] },
    { profile: null },
    { profile: { id: "10000001", permissionConfig: {} } },
    { profile: { id: "10000000" } },
    { profile: { id: "10000000", permissionConfig: null } },
  ]) {
    assert.equal(canShowMerchantWorkspaceBeforeEditor({ ...input, ...override }), false, JSON.stringify(override));
  }
});

test("fast entry does not cancel hydration and ignores late profile results", async () => {
  const source = await readFile(sourceUrl, "utf8");
  const start = source.indexOf("void currentMerchantProfileTask.then((result) => {");
  const end = source.indexOf("const remoteDraft = await loadMerchantDraftSnapshotViaApi", start);
  assert.ok(start > source.indexOf("const identityNotice = getMerchantIdentityNotice(resolvedMerchantIds)"));
  assert.ok(end > start, "draft hydration must continue without awaiting the profile callback");
  const callback = source.slice(start, end);
  assert.match(callback, /if \(!mounted \|\| uiReleased \|\| editorHydrationFinished\) return;/);
  assert.match(callback, /desktopWorkspace: !isPlatformEditor && !merchantEditorOnly/);
  assert.match(callback, /authenticated: merchantPayload\?\.authenticated === true/);
  assert.match(callback, /authorizedMerchantIds: merchantIds/);
  assert.ok(callback.indexOf("setMerchantWorkspaceEditorPending(true)") < callback.indexOf("releaseCheckingScreen"));
  assert.match(source, /finally \{\s*editorHydrationFinished = true;\s*if \(mounted\) setMerchantWorkspaceEditorPending\(false\);/);
  assert.match(source, /const publishedSnapshot = await loadPublishedSiteSnapshotForMerchantIds\(resolvedMerchantIds\)/);
});

test("actual profile callback releases before editor completion, but not after cancellation or completion", async () => {
  const source = await readFile(sourceUrl, "utf8");
  const start = source.indexOf("void currentMerchantProfileTask.then((result) => {");
  const end = source.indexOf("const remoteDraft = await loadMerchantDraftSnapshotViaApi", start);
  assert.ok(start > 0 && end > start);
  const callbackSource = source.slice(start, end);
  for (const scenario of ["ready", "unmounted", "already-released", "editor-finished", "unauthenticated", "editor-only", "platform", "mobile", "wrong-site", "missing-profile"] as const) {
    const events: string[] = [];
    let resolveProfile!: (value: unknown) => void;
    const currentMerchantProfileTask = new Promise((resolve) => { resolveProfile = resolve; });
    const context = {
      currentMerchantProfileTask,
      mounted: true, uiReleased: false, editorHydrationFinished: false,
      isPlatformEditor: scenario === "platform", merchantEditorOnly: scenario === "editor-only",
      forceDesktopEditorSidebar: false, isDesktopEditorSidebarRef: { current: scenario !== "mobile" },
      merchantPayload: { authenticated: scenario !== "unauthenticated" },
      currentMerchantSiteId: "10000000", merchantIds: scenario === "wrong-site" ? ["10000001"] : ["10000000"],
      canShowMerchantWorkspaceBeforeEditor,
      setMerchantWorkspaceEditorPending: (value: boolean) => events.push(`pending:${value}`),
      releaseCheckingScreen: () => events.push("release"),
    };
    runInNewContext(callbackSource, context);
    assert.deepEqual(events, [], "profile must finish before any early release");
    // These transitions occur while the profile request is still outstanding.
    if (scenario === "unmounted") context.mounted = false;
    if (scenario === "already-released") context.uiReleased = true;
    if (scenario === "editor-finished") context.editorHydrationFinished = true;
    resolveProfile(scenario === "missing-profile" ? null : { profile: { id: "10000000", permissionConfig: {} } });
    await currentMerchantProfileTask;
    await Promise.resolve();
    assert.deepEqual(events, scenario === "ready" ? ["pending:true", "release"] : [], scenario);
  }
});

test("booking remains gated during early entry on desktop, dialogs and mobile resize", async () => {
  const source = await readFile(sourceUrl, "utf8");
  const start = source.indexOf("const awaitingMerchantBookingConfiguration");
  const end = source.indexOf("if (checkingAuth ||", start);
  const guard = source.slice(start, end);
  assert.match(guard, /merchantWorkspaceEditorPending/);
  assert.match(guard, /merchantBookingManagerOpen/);
  assert.match(guard, /isDesktopMerchantWorkspace && merchantDesktopSection === "booking"/);
  assert.match(guard, /isMobileMerchantSupportOnlyMode && supportMobileHomeTab === "business" && supportMobileBusinessSection === "booking"/);
});

test("inactive Faolla frame emits no iframe or page request target", () => {
  const render = (active: boolean) => renderToStaticMarkup(React.createElement(DeferredFaollaFrame, {
    active, title: "Faolla test", src: "/synthetic-faolla-frame", className: "frame-style",
  }));
  assert.equal(render(false), "");
  assert.match(render(true), /<iframe/);
  assert.match(render(true), /src="\/synthetic-faolla-frame"/);
  assert.match(render(true), /class="frame-style"/);
});

test("both actual Faolla surfaces use the deferred frame with existing ref and load handlers", async () => {
  const source = await readFile(sourceUrl, "utf8");
  for (const surface of ["Mobile", "Desktop"]) {
    assert.match(source, new RegExp(`<DeferredFaollaFrame\\s+active=\\{support${surface}FaollaActive\\}\\s+ref=\\{support${surface}FaollaFrameRef\\}`));
  }
  assert.equal((source.match(/onLoad=\{\(event\) => handleSupportFaollaFrameLoad\(event.currentTarget\)\}/g) ?? []).length, 2);
  assert.doesNotMatch(source, /<iframe\s+ref=\{support(?:Mobile|Desktop)FaollaFrameRef\}/);
});

test("landing guard excludes explicit website and platform editors", async () => {
  const source = await readFile(sourceUrl, "utf8");
  assert.match(source, /const desktopMerchantWorkspaceActive = !isPlatformEditor && \(forceDesktopEditorSidebar \|\| isDesktopEditorSidebar\);/);
  assert.match(source, /const isDesktopMerchantWorkspace = desktopMerchantWorkspaceActive && !merchantEditorOnly;/);
  assert.match(source, /editorHref.searchParams.set\("editorOnly", "1"\)/);
});

async function readBusinessCardChangeHandler() {
  const source = await readFile(sourceUrl, "utf8");
  const start = source.indexOf("const handleMerchantBusinessCardsChange");
  const end = source.indexOf("const merchantProfileDialogCommonProps", start);
  assert.ok(start >= 0 && end > start, "business-card change handler should remain a distinct audited boundary");
  return { source, handler: source.slice(start, end) };
}

test("merchant and personal conversation reuse a saved contact link and only request creation for a missing link", async () => {
  for (const [file, name, merchant] of [
    [sourceUrl, "ensureSupportBusinessCardShareBundle", true],
    [new URL("../me/page.tsx", import.meta.url), "ensurePersonalBusinessCardShareBundle", false],
  ] as const) {
    const source = await readFile(file, "utf8");
    const parsed = ts.createSourceFile(file.pathname, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    let handler: ts.ArrowFunction | ts.FunctionDeclaration | undefined;
    const visit = (node: ts.Node) => {
      if (ts.isVariableDeclaration(node) && node.name.getText(parsed) === name && node.initializer &&
          ts.isCallExpression(node.initializer) && ts.isArrowFunction(node.initializer.arguments[0])) {
        handler = node.initializer.arguments[0];
      }
      if (ts.isFunctionDeclaration(node) && node.name?.text === name) handler = node;
      ts.forEachChild(node, visit);
    };
    visit(parsed);
    assert.ok(handler, name);
    const executable = ts.transpileModule(`(${handler.getText(parsed)});`, {
      compilerOptions: { target: ts.ScriptTarget.ES2022 },
    }).outputText;
    const existingLink = "https://example.test/card/existing";
    const createdLink = "https://example.test/card/created";
    const imageUrl = "https://example.test/card.png";
    const normalizeText = (value: string | null | undefined) => value?.trim() ?? "";
    for (const scenario of merchant ? ["saved", "no-key", "unavailable"] : ["saved", "no-key"]) {
      const posts: Record<string, unknown>[] = [];
      const checked: string[] = [];
      const card = { id: "fixture", mode: "link", shareKey: scenario === "no-key" ? "" : "existing", imageUrl };
      const buildShareInput = () => ({ ...card, targetUrl: "https://example.test/", introImageEffect: "none" });
      const buildShareUrl = () => card.shareKey ? existingLink : "https://example.test/share/business-card";
      const post = async (endpoint: string, init: RequestInit) => {
        assert.equal(endpoint, "/api/business-card-share");
        assert.equal(init.method, "POST");
        posts.push(JSON.parse(String(init.body)));
        return { json: async () => ({ shareKey: "created", shareUrl: createdLink }) };
      };
      const run = runInNewContext(executable, {
        supportSelfCardShareBundleRef: { current: {} },
        normalizeSupportDetailText: normalizeText,
        normalizeConversationDetailText: normalizeText,
        normalizePublicAssetUrl: normalizeText,
        getSupportPreferredBusinessCardPreviewUrl: () => imageUrl,
        isSupportImageAssetUrl: () => true,
        isSupportShortMerchantCardLink: (url: string) => url.startsWith("https://example.test/card/"),
        verifySupportShortMerchantCardLink: async (url: string) => {
          checked.push(url);
          return url !== existingLink || scenario !== "unavailable";
        },
        buildSupportMerchantCardShareInput: buildShareInput,
        buildConversationMerchantCardShareInput: buildShareInput,
        buildSupportMerchantCardLink: buildShareUrl,
        buildConversationMerchantCardLink: buildShareUrl,
        requestMerchantChatWithSessionRecovery: post,
        editingSiteId: "10000000",
        fetch: post,
      }) as (asset: typeof card, checkedUnavailableShareUrl?: string) => Promise<{ shareUrl: string; imageUrl: string }>;
      // The merchant mount already checked an unavailable saved link; reuse that
      // result rather than making a second public verification request.
      const bundle = await run(card, scenario === "unavailable" ? existingLink : undefined);
      assert.equal(bundle.imageUrl, imageUrl, `${name}: ${scenario}`);
      if (scenario === "saved") {
        assert.equal(bundle.shareUrl, existingLink);
        assert.deepEqual(posts, [], `${name} must not POST stale effect data for a saved link`);
        assert.deepEqual(checked, merchant ? [existingLink] : []);
      } else {
        assert.equal(bundle.shareUrl, createdLink);
        assert.equal(posts.length, 1);
        assert.equal(posts[0].reuseOrCreateOnly, true);
        assert.equal(posts[0].key, card.shareKey);
        assert.deepEqual(checked, merchant ? [createdLink] : []);
      }
    }
    if (merchant) {
      assert.match(source, /if \(fallbackHref\) \{\s*setSupportSelfResolvedCardHref\(fallbackHref\);\s*setSupportSelfResolvedCardId\(activeCard.id\);\s*return;\s*\}\s*const shareBundle = await ensureSupportBusinessCardShareBundle\(activeCard, builtHref\)/);
    }
  }
});

test("business-card logging compares the persisted current site and skips no-op writes", async () => {
  const { handler } = await readBusinessCardChangeHandler();
  const noOpGuard = handler.indexOf(
    "if (!introImageEffectEdit && JSON.stringify(previousCards) === normalizedCardsJson) return;",
  );
  const stateWrite = handler.indexOf("savePlatformState");

  assert.match(handler, /(?:const|let) currentSite = platformState\.sites\.find/);
  assert.match(handler, /normalizeMerchantBusinessCards\(currentSite\.businessCards \?\? \[\]\)/);
  assert.match(handler, /const normalizedCards = normalizeMerchantBusinessCards\(cards\)/);
  assert.match(handler, /const normalizedCardsJson = JSON\.stringify\(normalizedCards\)/);
  assert.ok(noOpGuard >= 0, "equal normalized card lists should be recognized");
  assert.ok(stateWrite > noOpGuard, "no-op changes should return before writing state");
  assert.doesNotMatch(handler, /editingSite\?\.businessCards/);
});

test("an unchanged local cache cannot acknowledge an explicit business-card opening effect edit", async () => {
  const { source } = await readBusinessCardChangeHandler();
  const parsed = ts.createSourceFile("AdminClient.tsx", source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  let handler: ts.ArrowFunction | undefined;
  const visit = (node: ts.Node) => {
    if (ts.isVariableDeclaration(node) && node.name.getText(parsed) === "handleMerchantBusinessCardsChange" &&
        node.initializer && ts.isCallExpression(node.initializer) &&
        node.initializer.expression.getText(parsed) === "useCallback") {
      const callback = node.initializer.arguments[0];
      assert.ok(callback && ts.isArrowFunction(callback));
      handler = callback;
    }
    ts.forEachChild(node, visit);
  };
  visit(parsed);
  assert.ok(handler, "the real Admin callback must remain mounted by useCallback");
  const executable = ts.transpileModule(`(${handler.getText(parsed)});`, {
    compilerOptions: { target: ts.ScriptTarget.ES2022 },
  }).outputText;

  const merchantId = "10000000";
  const cards = normalizeMerchantBusinessCards([{
    ...createDefaultMerchantBusinessCardDraft({}), mode: "image", id: "opening-effect-fixture",
    createdAt: "2026-09-08T00:00:00.000Z", imageUrl: "https://example.invalid/card.webp",
    contactIntroImageUrl: "https://example.invalid/intro.webp", contactIntroImageEffect: "lens-focus",
    contactIntroImageEffectDurationMs: 5000,
  }]);
  assert.equal(cards.length, 1);
  const [card] = cards;
  assert.equal(card.contactIntroImageEffect, "lens-focus");
  assert.equal(card.contactIntroImageEffectDurationMs, 5000);
  const intent = { version: 2, cardId: card.id, createdAt: card.createdAt, shareKey: "" };
  const meta = { type: "update", introImageEffectEdit: intent };
  const receipt = { ...intent, effect: card.contactIntroImageEffect, durationMs: card.contactIntroImageEffectDurationMs };
  const submitted: string[] = [];
  const syncPayload = { current: "" };
  let localWrites = 0;
  let responseBody: object = { ok: true, merchantId };
  const save = runInNewContext(executable, {
    editingSiteId: merchantId,
    loadPlatformState: () => ({ sites: [{ id: merchantId, businessCards: structuredClone(cards) }] }),
    normalizeMerchantBusinessCards,
    matchesMerchantBusinessCardIntroImageEditIntent,
    matchesMerchantBusinessCardIntroImageEditReceipt,
    resolveMerchantBusinessCardForChatDisplay: () => null,
    merchantChatBusinessCardSyncTimerRef: { current: null },
    merchantChatBusinessCardSyncPayloadRef: syncPayload,
    enqueueMerchantChatBusinessCardSync: async (body: string) => {
      submitted.push(body);
      return Response.json(responseBody);
    },
    savePlatformState: () => { localWrites++; },
  }) as (value: typeof cards, details?: typeof meta) => Promise<void>;

  await save(cards);
  assert.equal(submitted.length, 0, "unchanged legacy saves must not send a request");
  assert.equal(localWrites, 0);

  await assert.rejects(save(cards, meta), /business_card_save_unavailable/);
  assert.equal(submitted.length, 1, "equal cached card data does not replace the exact server request");
  assert.deepEqual(JSON.parse(submitted[0]).introImageEffectEdit, intent);
  assert.equal(syncPayload.current, "", "a legacy OK cannot acknowledge the request");

  responseBody = { ok: true, merchantId, introImageEffectEditApplied: { ...receipt, durationMs: 4500 } };
  await assert.rejects(save(cards, meta), /business_card_save_unavailable/);
  assert.equal(submitted.length, 2);
  assert.equal(syncPayload.current, "", "a receipt for different settings does not acknowledge the request");

  responseBody = { ok: true, merchantId, introImageEffectEditApplied: receipt };
  await save(cards, meta);
  assert.equal(submitted.length, 3);
  assert.deepEqual(JSON.parse(submitted[2]).introImageEffectEdit, intent);
  assert.equal(JSON.parse(syncPayload.current).merchantId, merchantId);
  assert.equal(Object.hasOwn(JSON.parse(syncPayload.current), "introImageEffectEdit"), false);
  assert.equal(localWrites, 0, "an already identical cache needs no duplicate state write or user audit");
});

test("business-card system synchronization is persisted without an artificial user log", async () => {
  const { handler } = await readBusinessCardChangeHandler();
  const systemGuard = handler.indexOf('meta?.type === "system_sync" || meta?.type === "normalize"');
  const auditWrite = handler.indexOf("recordMerchantOperationLog");

  assert.ok(systemGuard >= 0, "system and normalization changes should be recognized");
  assert.ok(auditWrite > systemGuard, "system changes should return before the user audit write");
});

test("business-card user changes have specific actions and use the stable callback", async () => {
  const { source, handler } = await readBusinessCardChangeHandler();

  assert.match(handler, /action: "新增名片"/);
  assert.match(handler, /action: "更新名片"/);
  assert.match(handler, /action: "删除名片"/);
  assert.match(handler, /action: "设置聊天展示名片"/);
  assert.match(source, /onCardsChange: handleMerchantBusinessCardsChange/);
  assert.doesNotMatch(source, /action: "更新名片夹"/);
});

test("actual login redirect boundary requires a fresh explicit session rejection", async () => {
  const source = await readFile(sourceUrl, "utf8");
  const start = source.indexOf("const releaseMerchantUnauthenticatedState = async () => {");
  const end = source.indexOf("const shouldPreserveMerchantSessionDuringResume", start);
  assert.ok(start > 0 && end > start);
  const executable = ts.transpileModule(
    `${source.slice(start, end)}\nreleaseMerchantUnauthenticatedState;`,
    { compilerOptions: { target: ts.ScriptTarget.ES2022 } },
  ).outputText;
  for (const status of ["authenticated", "unavailable", "unauthenticated", "unmounted"] as const) {
    const events: string[] = [];
    let complete!: (value: unknown) => void;
    const context = {
      mounted: true,
      preserveNativeFaollaShell: () => false,
      shouldPreserveMerchantSessionDuringResume: () => false,
      redirectNativeMerchantShellToLaunch: () => false,
      AUTH_CHECK_TIMEOUT_MS: 6000,
      readMerchantSessionResult: (timeout: number, options: { forceRefresh: boolean }) => {
        assert.equal(timeout, 6000);
        assert.equal(options.forceRefresh, true);
        return new Promise((resolve) => { complete = resolve; });
      },
      releaseMerchantUnavailableState: () => events.push("retry-unavailable"),
      setMerchantAuthRecheckVersion: () => events.push("recheck-valid-session"),
      setMerchantAuthUnavailable: () => events.push("confirmed-rejection"),
      claimAdminAutoReload: () => false,
      window: {
        sessionStorage: {},
        location: { pathname: "/99990001", search: "", hash: "", replace: () => events.push("login"), reload: () => events.push("reload") },
      },
    };
    const release = runInNewContext(executable, context) as () => Promise<void>;
    const pending = release();
    assert.deepEqual(events, [], "must await the authoritative result before navigation");
    if (status === "unmounted") context.mounted = false;
    complete({ status: status === "unmounted" ? "unauthenticated" : status, payload: null });
    await pending;
    assert.deepEqual(events, {
      authenticated: ["recheck-valid-session"],
      unavailable: ["retry-unavailable"],
      unauthenticated: ["confirmed-rejection", "login"],
      unmounted: [],
    }[status], status);
  }
});

test("actual unavailable-session retries back off, pause when hidden and clean up their listeners", async () => {
  const source = await readFile(sourceUrl, "utf8");
  const start = source.indexOf("const releaseMerchantUnavailableState = () => {");
  const end = source.indexOf("const isNativeMerchantShellRuntime", start);
  assert.ok(start > 0 && end > start);
  const executable = `${source.slice(start, end)}\nreleaseMerchantUnavailableState();`;
  const failureCount = { current: 0 };
  for (const expectedDelay of [2000, 4000, 8000, 16000, 30000, 30000]) {
    const listeners = new Map<string, () => void>();
    let scheduledRetry: (() => void) | undefined;
    let cleanup: (() => void) | undefined;
    let rechecks = 0;
    let timerCleared = false;
    const context = {
      mounted: true,
      detachUnavailableAuthRecheck: null,
      merchantAuthFailureCountRef: failureCount,
      setMerchantAuthUnavailable() {}, setRemoteContentVerified() {}, setHasEditorContent() {}, releaseCheckingScreen() {},
      setMerchantAuthRecheckVersion: () => { rechecks += 1; },
      window: {
        setTimeout: (retry: () => void, delay: number) => { assert.equal(delay, expectedDelay); scheduledRetry = retry; return 42; },
        clearTimeout: (id: number) => { assert.equal(id, 42); timerCleared = true; },
        addEventListener: (name: string, callback: () => void) => listeners.set(name, callback),
        removeEventListener: (name: string) => listeners.delete(name),
      },
      document: {
        visibilityState: "hidden",
        addEventListener: (name: string, callback: () => void) => listeners.set(name, callback),
        removeEventListener: (name: string) => listeners.delete(name),
      },
      saveCleanup: (callback: () => void) => { cleanup = callback; },
    };
    runInNewContext(`${executable}\nsaveCleanup(detachUnavailableAuthRecheck);`, context);
    scheduledRetry?.();
    assert.equal(rechecks, 0, "hidden pages must not start polling");
    context.document.visibilityState = "visible";
    listeners.get("visibilitychange")?.();
    listeners.get("online")?.();
    listeners.get("focus")?.();
    assert.equal(rechecks, 1, "all wakeup events share the same retry");
    cleanup?.();
    assert.equal(listeners.size, 0);
    assert.equal(timerCleared, true);
  }
});
