import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { runInNewContext } from "node:vm";

const readSource = (...parts) => readFileSync(path.join(process.cwd(), ...parts), "utf8");

const cardTypesSource = readSource("src", "lib", "merchantBusinessCards.ts");
const managerSource = readSource("src", "components", "admin", "MerchantBusinessCardManager.tsx");
const profileDialogSource = readSource("src", "components", "admin", "MerchantProfileDialog.tsx");

test("business card changes expose a shared metadata contract", () => {
  for (const changeType of ["create", "update", "delete", "select_chat", "system_sync", "normalize"]) {
    assert.ok(cardTypesSource.includes(`"${changeType}"`), `missing business card change type: ${changeType}`);
  }
  assert.match(cardTypesSource, /export type BusinessCardChangeMeta = \{[\s\S]*type: BusinessCardChangeType;/);
  assert.match(cardTypesSource, /cardId\?: string;/);
  assert.match(cardTypesSource, /cardName\?: string;/);
  assert.match(
    managerSource,
    /onCardsChange: \(cards: MerchantBusinessCardAsset\[\], meta\?: BusinessCardChangeMeta\)/,
  );
});

test("business card manager labels user changes and background changes separately", () => {
  assert.match(managerSource, /type: existingCard \? "update" : "create"/);
  assert.match(managerSource, /type: "delete"/);
  assert.match(managerSource, /type: "select_chat"/);
  assert.match(managerSource, /type: "system_sync"/);
  assert.match(managerSource, /type: "normalize"/);
  assert.match(managerSource, /persistBusinessCardList\(nextCards, \{[\s\S]{0,120}type: "update"/);
});

function profileCardChangeHandler(context) {
  const callback = /onCardsChange=\{(async \(cards, meta\) => \{[\s\S]*?\n\s*\})\}\s*\/>/.exec(profileDialogSource)?.[1];
  assert.ok(callback, "the profile dialog must wire the actual asynchronous card change handler");
  return runInNewContext(`(${callback})`, context);
}

test("merchant profile dialog forwards business card change metadata", async () => {
  assert.match(
    profileDialogSource,
    /onCardsChange\?: \(cards: MerchantBusinessCardAsset\[\], meta\?: BusinessCardChangeMeta\) => void \| Promise<void>/,
  );
  const cards = [{ id: "fixture-card" }];
  const meta = { type: "system_sync", cardId: cards[0].id, cardName: "Fixture" };
  const calls = [];
  const change = profileCardChangeHandler({
    mountedRef: { current: true },
    setBusinessCards: (next) => calls.push(["display", next]),
    onCardsChange: (next, changeMeta) => calls.push(["forward", next, changeMeta]),
  });
  await change(cards, meta);
  assert.deepEqual(calls, [["display", cards], ["forward", cards, meta]]);
  assert.equal(calls[1][2], meta, "forward the original metadata object");

  const standalone = [];
  const changeWithoutParent = profileCardChangeHandler({
    mountedRef: { current: true },
    setBusinessCards: (next) => standalone.push(next),
    onCardsChange: undefined,
  });
  await changeWithoutParent(cards, meta);
  assert.deepEqual(standalone, [cards], "an unmarked change can still update a standalone dialog");
});

test("merchant profile dialog waits for explicit opening-effect saves before updating its card list", async () => {
  const cards = [{ id: "fixture-card" }];
  const intent = { version: 2, cardId: cards[0].id, createdAt: "2026-09-08T00:00:00.000Z", shareKey: "" };
  for (const outcome of ["saved", "refused", "unmounted", "missing-handler"]) {
    const meta = { type: outcome === "saved" ? "create" : "update", cardId: cards[0].id, introImageEffectEdit: intent };
    const mountedRef = { current: true };
    const displayed = [], forwarded = [];
    let resolve, reject;
    const promise = new Promise((accept, refuse) => { resolve = accept; reject = refuse; });
    const change = profileCardChangeHandler({
      mountedRef,
      setBusinessCards: (next) => displayed.push(next),
      onCardsChange: outcome === "missing-handler" ? undefined : (next, changeMeta) => {
        forwarded.push([next, changeMeta]);
        return promise;
      },
    });
    const saving = change(cards, meta);
    assert.deepEqual(displayed, [], `${outcome}: do not optimistically display the unconfirmed edit`);
    if (outcome === "missing-handler") {
      await assert.rejects(saving, { message: "business_card_save_unavailable" });
      assert.deepEqual(forwarded, []);
    } else {
      assert.deepEqual(forwarded, [[cards, meta]]);
      assert.equal(forwarded[0][1], meta, "forward the exact edit sidecar unchanged");
      if (outcome === "refused") {
        const error = new Error("business_card_save_unavailable");
        const refusal = assert.rejects(saving, (reason) => reason === error);
        reject(error);
        await refusal;
      } else {
        mountedRef.current = outcome !== "unmounted";
        resolve();
        await saving;
      }
    }
    assert.deepEqual(displayed, outcome === "saved" ? [cards] : []);
  }
});
