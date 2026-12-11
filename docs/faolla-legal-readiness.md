# Legal documents and consent rollout

The Cookie settings package controls optional browser preferences and analytics. It does not publish new contracts, collect legal acceptance, gate sign-up or existing sessions, alter database permissions, or apply a migration. The existing account and business authorization remains authoritative.

## Facts still required before legal publication

The earlier legal draft remains unpublished. These five items require actual evidence or operator confirmation; an engineering test or a changed status flag cannot supply it.

| Item | Required confirmation |
| --- | --- |
| Registered address | A current registration extract or equivalent evidence identifying the registered office; distinguish it from business premises and a contact address. |
| Corporate status and authority | Current entity status and the person authorized to accept the platform obligations. Historical filings alone do not establish this. |
| Public contact details | Confirm the current contact address, telephone and legal/privacy mailboxes, including an actual mailbox receipt/reply check. |
| Business activity | Confirm the entity and activity under which the SaaS/platform service operates. Do not infer this from an earlier retail or repair declaration. |
| Production processing | Confirm contracting entities, regions, subprocessors, international-transfer arrangements, retention periods and actual deletion processes from the production configuration and agreements. |

After those facts are supplied, review the complete Chinese, English and Spanish text together. Publish immutable document versions and content hashes only after approval. Do not change the draft to `published` to bypass a release check. Contract acceptance, acknowledgement of privacy information and optional consent must remain distinguishable; no optional checkbox may gate the core service.

## Cookie package

Optional preferences and analytics default off. Choices last 180 days in a first-party cookie or local browser storage, can be withdrawn, and synchronize on same-origin storage events and on returning to a tab. An invalid or expired cookie cannot revive an earlier local grant. No marketing permission is offered. Manual language selection, sign-in, security and business operations remain available when optional uses are denied.

The settings cover both the older page/contact/performance analytics and current public traffic collection. Queued analytics are discarded on withdrawal; pending region lookup results cannot repopulate the preference cache. A request already transmitted before withdrawal cannot be recalled. Existing server records are not deleted by the browser control. The Cookie information page describes these technical behaviors and does not claim that broader legal documents have been approved.

## Separate legal-receipt database work

The old `202609020034_legal_acceptance_ledger.sql` draft must not be copied into the current release as-is:

- Its historical version would be inserted before already-existing later migrations. The migration runner requires the registered history to be a continuous prefix. A new reviewed migration needs a new, unused version after the current history, with all internal version references updated consistently.
- Its unqualified `digest()` calls are incompatible with the reviewed `extensions.digest` configuration and restricted `SECURITY DEFINER` search paths. Qualify the exact extension function; do not broaden the search path or restore an unsafe public alias.
- Presence of a migration-number row alone is insufficient proof of tables, functions, ownership, definitions and ACLs. Verify the actual schema contract.
- Legacy-owner snapshots and binding rules must be reviewed against the current authoritative account model. Do not copy the old draft's authentication or merchant-session gates; a missing receipt must not suddenly invalidate an existing account.

Before enabling an API, use an isolated PostgreSQL instance with the current migration chain and test fresh installation, upgrade, exact role/execute permissions, append-only enforcement, duplicate operation IDs, rollback, binding conflicts and recovery from interrupted requests. Versioned document hashes and receipts must agree across all three languages. Database rollout needs the original reviewed backup, maintenance, migration and restoration path; the ordinary code-only lane forbids SQL changes. This document does not authorize or execute that rollout.
