# AutoFindex design contract

## Source of truth
- Status: Active. Product increments through TASK-0117 are accepted on main through their delivery checkpoints. TASK-0118 adds name-only editing under its own [task gates](roadmap/tasks/TASK-0118-rename-saved-comparisons.md), without infrastructure admission.
- Updated 2026-11-30 with the international buyer direction and a proposed SalvageAlert-inspired decision flow. Existing surface contracts remain scoped to their accepted tasks; the new proposals are not shipped UI.
- Primary web surfaces include the public launch page, sign-in, authenticated PostgreSQL catalogue, vehicle detail and member tools. The synthetic prototype retains its own routes.
- Evidence reviewed: [product UX](docs/PRODUCT_UX.md), [roadmap](ROADMAP.md), [Definition of Done](docs/DEFINITION_OF_DONE.md), [vehicle intelligence](docs/VEHICLE_INTELLIGENCE.md), implemented `apps/web/src/app/`, shared `packages/design-system/` and [reviewed viewport/state screenshots](docs/validation/TASK-0007.md#visual-and-interaction-evidence).

## Proposed decision flow — SalvageAlert reference

[Reference evidence and proposals](docs/product/SALVAGEALERT-2026-11-30.md), 30 November 2026. The owner selects SalvageAlert as an inspiration; retain AutoFindex branding, tokens and five target destinations. The observed reference is an extension panel in promotional images, not a tested website or mobile interaction.

For the next J1/J2 design brief, bring vehicle identity, seller price/original currency, sale country when known, cost summary, dated evidence and the next action together. Use internal sections or anchors for overview, costs and history. Explore a compact desktop summary and a single-column mobile flow; avoid overlaying a narrow extension panel over our own product. Keep source/contact, save, follow and compare actions distinct, with one primary action per state.

Reuse the prototype's direct selection of two or three results when adapting the member comparison, subject to session and withdrawal controls. Preserve criteria, sort, scroll, focus and valid selection when returning. Unknown or revoked facts must not reappear from a visual cache. Keep known subtotal, estimated costs and complete qualified total distinct; the existing synthetic maximum-bid tool is not a real-market price or tax calculator.

Saving does not subscribe the user. Cross-device recovery, alerts and following a resolved vehicle require the identity, storage, event and source contracts in EPIC-001. Validate narrow screens, enlarged text, keyboard, reduced motion, stable loading and slow/offline/error states before a UI task can be Done. Reuse shared primitives; no new component system or browser extension is prescribed.

## Member search

On the member catalogue, keep make, its dependent model and the budget visible above results. Group the detailed criteria by vehicle characteristics, mileage and year, interior, history and listing media. The native disclosures and the GET form support keyboard navigation and shareable criteria. Removing the make also clears its model. Only observed, publishable characteristics appear on each vehicle.

## Brand

The owner’s [AutoFindex presentation](https://autofindex-lancement-terre.paris-clement.chatgpt.site/) supplies the original wordmark, globe artwork and six-phase roadmap. Use the visual name **AutoFindex** across the public entry, sign-in, member catalogue, guides and page metadata.

The landing page introduces the private catalogue and its current availability. The Earth illustration and roadmap belong to the public project presentation. International coverage, VIN archives and other projected capabilities carry their own roadmap status. Member listings use the photos and facts associated with their actual source.

## Product goals
- Target roadmap: best purchase across markets, understandable acquisition/import cost and a selection the buyer can revisit. See [EPIC-001](roadmap/epics/EPIC-001-buyer-decision.md). The following synthetic goals and non-goals describe that existing slice, not the limit of the global product.
- Goals: understand a small search result quickly, narrow it by exact fictitious make/model/first-registration year, inspect separate canonical observations and authored-description evidence, then save and revisit it without losing context.
- Non-goals for synthetic P1: real marketplace inventory, AI search, account sync, valuation, VIN/history reports and import estimates.
- Success signals: task completion in the E2E flow, readable cards, stable layout, accessible controls and measured responsiveness.

## Personas and jobs
- Primary persona: a mobile-first vehicle shopper comparing possible listings; desktop shoppers use the same core flow.
- Jobs: narrow results, inspect price/mileage observations and their source, save/remove a listing and recover from missing data.
- Key context: one-handed phone use, slower networks, screen readers and keyboard navigation on web.

## Information architecture
- Primary navigation in this slice: Search/Results and Saved; synthetic listing detail is reached from a result or saved item. A resolved Vehicle page is later scope.
- Core routes: search/results, synthetic listing detail and local saved list. Return to results preserves filters and scroll.
- Navigation labels: Recherche / Enregistrés; retain `#saved` and avoid an ambiguous combined counter. Saved contains compact Recherches enregistrées (n sur 10), Comparaisons enregistrées (n sur 10), then Favoris synthétiques. One global empty state when all three collections are authoritatively empty; concise section-empty copy otherwise. No extra destination or home dashboard.
- Content hierarchy: persistent demo disclosure, search controls, scannable synthetic listing card, evidence/history on demand, one clear next action.

## Design principles
- Show only accepted facts by default; disclose observation provenance and authored-fixture provenance separately, with distinct historical observations progressively available. A historical variation alone does not establish a contradiction.
- Make search and save actions immediate, reversible and understandable.
- Prefer an honest empty field over a guessed make, model, year, image, price signal or VIN.
- Tradeoff: the synthetic slice has less automotive detail than the target product, but never pretends placeholder content is verified inventory.

## Visual language
- The member catalogue and sign-in use a petroleum canvas (#0b1319), raised navy surfaces (#111d25), ivory text (#fff8eb) and amber (#fba823) for actions and focus. The light variant uses a dark orange with the warm background. Status colors carry their existing semantic meaning. [Shared tokens](packages/design-system/src/tokens.ts)
- Use Inter when available locally and the native UI font stack otherwise. Set prices and mileage in tabular numerals. The public page and the member header share the owner's original lettering.
- Spacing/layout rhythm: consistent token scale, generous touch spacing and stable card geometry.
- Use capsule buttons, compact field corners and thin separators. Reserve the entrance artwork for editorial surfaces. Listing evidence, histories and comparison rows take priority in the workspace.
- Motion: brief, interruptible feedback; no transition may delay the primary action; honor reduced motion.
- Imagery/iconography: synthetic routes use labeled local illustrations. Member results render only admitted source photos with attribution and a stable frame. Missing media has an explicit fallback. Use one small, consistent line-icon family implemented from reviewed local vectors.

## Components
- Existing components to reuse: `@auto-world/design-system` Button, Field, Chip, Card, Skeleton and Banner; shared tokens and local Search/Bookmark/Filter/Back/Close vectors. `apps/web` demonstrates these primitives without vehicle data.
- New/changed components: the existing advanced-filter disclosure owns exact fictitious make/model/year controls; the make selection scopes models and clears an incompatible model. Result, Detail and Saved reuse one description summary plus a separate authored-description history. Catalog loading/error/retry reuses Skeleton, Banner and Button rather than adding a second component system.
- Variants and states: default, focus, hover, pressed, disabled, loading, empty, error, offline, partial and success where applicable.
- Saved-search controls reuse Button, Field, Banner and token spacing. Results progressively reveals a short name form after accepted criteria; Saved uses compact rows rather than nested cards. Name is trimmed/NFC, 1–60 Unicode code points; maximum 10 entries. All summaries include exact numeric criteria and sort, never raw taxonomy identifiers.
- Token/component ownership: one shared design-system boundary before web duplication; native consumers may later reuse semantic tokens without forcing identical platform widgets.

## Accessibility
- Target standard: WCAG 2.2 AA for web.
- Keyboard/focus behavior: every action operable in document order, visible focus, Escape closes overlays, focus returns to trigger.
- Contrast/readability: verify semantic tokens in light and dark themes; do not convey status by color alone.
- Screen-reader semantics: labelled search/filter/save controls, useful result counts and polite state announcements; evidence timestamps and uncertainty have readable text.
- Saved-search focus: opening the form focuses its name; cancel/success returns to its trigger (or the duplicate destination action). Loading criteria focuses Search heading without submitting. Deletion focuses its own undo action; undo focuses the restored row's removal action. Independent confirmations reset searches or favorites, never both.
- Reduced motion and sensory considerations: honor `prefers-reduced-motion`; no essential meaning in animation or haptics.

## Responsive behavior
- Supported review viewports: 390 × 844 phone, 768 × 1024 tablet and 1440 × 900 desktop; also test narrow 320 px width for overflow.
- Layout adaptations: one-column phone cards and reachable filters; wider layouts may place filters beside results without changing the evidence order.
- Touch/hover differences: touch targets at least 44 × 44 CSS px; hover is enhancement, never the only disclosure path.

## Interaction states
- Loading: stable-geometry skeletons and nonblocking feedback.
- Empty: explain that the synthetic corpus has no match and offer clear filter reset.
- Error: identify a safe retry or return path without displaying raw payloads.
- Success: results count and save/remove feedback; no fake verification badge.
- Disabled: explain why an action is unavailable.
- Offline/slow network: the demo API may be unavailable after disconnect. Preserve the query/filters and offer retry; local Saved IDs remain viewable/removable with details marked unavailable. Do not bundle a second browser-side fixture/search implementation or imply offline search still works.
- Catalog mismatch: never expose raw taxonomy identifiers or stale labels. Keep price/mileage/year usable, hide unresolved description labels, and perform one bounded refresh against the explicit catalog route.
- Saved searches: save only the immutable first accepted cursorless criteria, not an edited draft or result pages. Loading fills editable filters and clears/cancels prior search state; it never submits. Matching fixture/release and make/model parent are required to restore identity. Otherwise explain the unavailable identity and offer explicit Charger sans marque ni modèle; retain budget, mileage, year and sort. No silent omission or automatic/background search.
- Storage: separate versioned key; no account, sync or alert. Denied/quota/unavailable storage keeps changes in memory with session-only copy. Corrupt bytes are preserved until confirmed reset; future versions are read-only and cannot be reset. Session reset clears memory only and says so. A changed cross-tab snapshot invalidates pending undo/reset authority; simultaneous writes remain last-writer, not transactionally synchronized. Disabled demo permits local management only, with zero API requests.

## Content voice
- Tone: concise, neutral and decision-oriented.
- Terminology: say “données de démonstration” persistently; say “observé le …” for canonical observations, “première immatriculation fictive” for the authored year, and “déclaration issue d’une fixture synthétique, non vérifiée” for make/model/year provenance. Never shorten this year to “année-modèle”.
- Microcopy rules: no “bonne affaire”, “historique vérifié”, “VIN certifié” or real-source endorsement in the synthetic slice.
- Saved heading: Mes listes. Initial Éléments enregistrés fragmented a word at200% with wider font metrics; the shorter title preserves hierarchy and the no-fragmentation guard. Persistent disclosure includes searches, comparisons and favorites stored only in this browser, without an account or alert. Distinguish enregistré sur cet appareil from conservé pour cette session; clearing browser data loses local records.

## Implementation constraints
- Framework/styling system: the TASK-0007 foundation uses Next.js 16.4.2 / React 19.3.0 / TypeScript 5.9.2 on the pinned workspace toolchain after [2026-10-22 security maintenance](docs/validation/runtime-security-2026-10-22.md). Server-rendered document/page plus one ephemeral client island; CSS handles initial system appearance without storage reads or hydration effects. The only layout effect restores focus after a user-triggered state replacement. No second UI framework.
- Design-token constraints: establish semantic tokens in a shared boundary; do not create an additional UI framework or add dependencies without a reviewed need.
- Performance constraints: search p95 under 500 ms outside generation, stable layout, responsive input and no LLM in the deterministic path; measure rather than infer.
- Compatibility constraints: public DTOs are separate from internal VIN/policy/raw contracts; synthetic composition is dev/test only.
- Test/screenshot expectations: E2E keyboard/touch/offline/reopen flows; viewport screenshots and independent UX/accessibility/performance review before a user-facing task is Done.

## Open questions and sign-off
- [ ] Product/reference review: inspect SalvageAlert's actual home, transitions and mobile layout when an accessible session or owner-provided recording is available. The 2026-11-30 review saw its official extension listing and two static promotional images; the website itself returned HTTP 403. No measured fluidity claim is accepted.
- [x] Independent Product/UX reviewer: APPROVE for TASK-0007's exact palette, platform-native hierarchy, wordmark, local icons and 14 phone/tablet/desktop/state screenshots plus two wider-font regressions. Original 320px clipping and the later real Linux system-font wrapping defect are repaired; final regenerated screenshots/copy are independently re-reviewed with primary action and focus outline fully contained. Final production branding remains separate; this sign-off covers the implemented component preview, not later screens.
- [x] Frontend/architecture boundary: exact framework versions and server/client hydration contract recorded in TASK-0007 validation and architecture docs; no persistent storage in this task.
- [x] TASK-0103 owner: the separately versioned `localStorage` favorite schema, denied/quota/corrupt recovery and Saved flow are implemented and retained by TASK-0107.
- [x] TASK-0108 implementation: independent code APPROVE, architecture CLEAR and actual Windows/Linux viewport/enlarged-text UX APPROVE. Local gates and125 passing browser tests per platform validate the saved-search flow; [evidence](docs/validation/TASK-0108.md).
- [x] TASK-0108 delivery: sourceCI38707338245/mainCI38708392017 SUCCESS; accepted main45bcb652. [Final checkpoint](https://github.com/CleMeY15/auto-world/pull/173#issuecomment-6188438418).
- [x] TASK-0109 implementation: independent code APPROVE, architecture CLEAR and final actual-pixel Windows/Linux UX APPROVE/CLEAR;149 browser tests per platform, accessibility and performance gates pass. [Evidence](docs/validation/TASK-0109.md). Final-head/main delivery remains a separate PR checkpoint.
- [x] TASK-0109 delivery: sourceCI38729166121/mainCI38730858398 SUCCESS, accepted main d929158. [Final checkpoint](https://github.com/CleMeY15/auto-world/pull/176#issuecomment-6191690565).
- [x] TASK-0110 implementation: selected observation plus native field-history disclosure, exact representation and honest snapshot states; independent code/architecture/final Windows/Linux pixel approvals,192 passing browser tests per platform and performance/accessibility gates. [Evidence](docs/validation/TASK-0110.md). Exact-source/main CI delivery remains a separate PR checkpoint.
- [x] TASK-0110 delivery: sourceCI38744869739/mainCI38746704125 SUCCESS, accepted main5e220c7. [Final checkpoint](https://github.com/CleMeY15/auto-world/pull/177#issuecomment-6248301095).
- [x] TASK-0111 implementation: explicit criteria-only create/copy/review/load/search flow; independent architecture/code/actual-pixel Windows/Linux UX/acceptance reviews CLEAR or APPROVE;255 browser tests passed per platform, accessibility and performance budgets retained. [Evidence and preserved first-run performance incident](docs/validation/TASK-0111.md). Final-head/main delivery remains a separate PR checkpoint.
- [ ] Product owner: decide whether a later public-ready search includes natural-language parsing; the synthetic slice explicitly does not claim it.

## TASK-0109 comparison contract
- Current-results publications only,2–3, ephemeral IDs. Selection reset on first-page request/restore/reload; no new storage/API or vehicle identity claim. Reuse buttons/tokens, keep primary navigation unchanged.
- Availability is active at the accepted search instant, not a live lifecycle status; the existing search protocol rejects non-active results before comparison.
- Results selection → compact count/Comparer action → local #compare. Entry focuses Comparer heading; return restores Results scroll and comparison trigger. Removal focuses next remove or heading. Below2 retains remaining item and return CTA. Pending first-page refresh locks old-result selection.
- Semantic fact table, readable columns, labelled keyboard-focusable horizontal scroll region and narrow-screen hint; no viewport overflow. Ordinary table headers preferred over overlapping sticky labels. Text states Identique/Différences/Incomplet/Non comparable, not color alone. Unknown values are not equal; currencies/units are never converted or ranked. Preserve exact values when formatting would hide a distinction.
- Decision hierarchy: availability, then observed price/mileage, then authored make/model/year. Consolidate their shared authored provenance once per publication under the year rather than repeating it in three rows. The scroll hint explicitly applies to narrow screens. Both engines validate two- and three-publication layouts in every required viewport/theme.
- Result selection uses concise Comparer / Retirer labels with publication-specific accessible names that include the visible label. Enlarged wide-font text must not split those words; cards and actions can shrink without clipping. Table cells and headings explicitly bind to semantic text tokens to preserve contrast during WebKit theme changes.
- Values from the accepted search, dataAsOf visible, never auto-refreshed. Partial/stale/offline and differing histories explicit. Observed evidence dates/confidence stay distinct from authored make/model/year declarations; unmatched catalog makes that whole declaration unavailable, but observed price/mileage remain usable. No fabricated photos/specs/scores/AI explanation.
- Validate320/390/768/1440 light/dark,200% platform/wide-font, keyboard/focus/44px/axe and responsiveness before sign-off. Production Compare/Garage remains separate scope.

## TASK-0110 history contract
- Detail remains the existing destination. Display accepted facts/availability and dataAsOf before Historique des observations. State plainly that values are not automatically refreshed; partial/stale/offline qualify only the already-loaded response.404 is unavailable, not proof of withdrawal/deletion; successful ended detail keeps status and evidence.
- Separate Prix observé and Kilométrage observé sections. Show Observation affichée selected by exact evidenceId; all other observations live in field-specific native details/summary, with no empty disclosure. Preserve reverse accepted-array order, including timestamp ties, without claiming precedence among ties. Keep every retained record; no chart, trend, conversion or inferred vehicle history.
- Clear currency codes in history; exact minor-unit and tiny mileage values shared with other observation surfaces. UTC dates with seconds/nonzero milliseconds; observation confidence preserves basis points. Unknowns, mixed units/currencies and same-instant observations use neutral explanatory text. Authored declarations remain separate and catalogue-gated; varied declarations are not automatically contradictions.
- Reuse tokens, restrained borders and native disclosure behavior. Selected row has subtle emphasis; auto-fit field columns collapse naturally on narrow/enlarged text.44px summaries, visible keyboard focus, focus retained during toggle, no new navigation/requests/storage/analytics schema. Open state resets when the detail response is replaced.
- Validate both engines320/390/768/1440 light/dark,200% platform/Verdana, empty/hostile/expanded states, axe/content fit and256-record interaction feedback≤100ms. Actual-pixel review is mandatory, not inferred from automated passes.

## TASK-0111 search-link contract
- One secondary Créer un lien action near saved-search controls on accepted Results, never one per listing. Inline labelled region, aria-expanded/controls, readonly Lien de recherche field dir=ltr, focus/select on open; Copier le lien and Fermer. Close restores trigger focus. Reuse tokens, Field, Button and existing criteria summary; no modal or new primary destination.
- State that the link contains criteria, not results, and anyone holding it can read them. Current local-demo constraint is visible before copy. No automatic clipboard access; visible polite success only after confirmed write, manual selectable-field fallback on failure/unavailable API. Replacement/navigation cannot announce obsolete completion.
- Recherche reçue is a shallow received-link screen with exact readable criteria, never raw identifiers. Opening leaves existing draft untouched. Explicit Charger les critères loads editable Search and focuses its heading; only Rechercher submits. Ignorer le lien preserves draft. Invalid/unsupported links show fixed recovery copy without echoing payload.
- Catalogue loading explains disabled identity load; missing/mismatched catalogue offers explicit Charger sans marque ni modèle, retaining budget/km/year/sort. Numeric links restore offline; API availability remains honest. Disabled demo remains Saved-only with no API calls.
- Inspect320/390/768/1440 light/dark,200% platform/Verdana, long-link internal field scrolling with no page overflow,44px targets, keyboard/focus/axe/reduced motion and create/load feedback≤100ms. Clipboard OS latency is outside that UI budget. [Task and evidence](roadmap/tasks/TASK-0111-synthetic-search-links.md) govern final sign-off.

## TASK-0112 publication-link contract

- Accepted detail only: response ID must equal route ID for the entire body/creator. Keep all availability, partial/stale/offline qualifiers; successful missing is distinct from HTTP404.
- Inline creator after snapshot summary, before evidence/history. Reuse link field/actions/status/tokens; no extra modal, card, navigation destination or header competition with favorites. Label « Lien de publication »; explicit create/copy/manual fallback/close with focus restoration.
- Copy: « Ce lien pointe vers cette publication synthétique. Il ne fige ni les valeurs ni sa disponibilité et n’identifie pas un véhicule réel. » Retain local-computer/demo-only disclosure. Only validated public ID in URL, no frozen/current-across-fixtures guarantee.
- Same clipboard lifecycle and access/performance matrix as0111; stale completion after close/navigation/replacement must not announce success. No clipboard read or implicit write. [Task](roadmap/tasks/TASK-0112-synthetic-publication-links.md) and [evidence](docs/validation/TASK-0112.md) govern sign-off.
- TASK-0111 delivery is accepted: sourceCI39139363548/mainCI39140493041 SUCCESS, main3cccfb4; [checkpoint](https://github.com/CleMeY15/auto-world/pull/180#issuecomment-6251833551).
- TASK-0112 implementation: independent code APPROVE/architecture CLEAR and final Windows/Linux actual-pixel UX APPROVE;291 passing browser tests per platform,78 web unit tests and existing accessibility/performance budgets pass. Exact-head/main delivery remains separate; [evidence](docs/validation/TASK-0112.md).

## TASK-0113 comparison-link contract

- TASK0112 delivery is accepted on main1d0133e17a9b8bcf763ae520ab1a2a05bc25e334, sourceCI39145354060/mainCI39146578449 SUCCESS; [checkpoint](https://github.com/CleMeY15/auto-world/pull/181#issuecomment-6252629201).
- Existing Compare gains one inline secondary Créer un lien action for2–3 publications, using the shared labelled field/copy/manual fallback/focus pattern. No new modal, card stack, primary navigation or visual theme. Use the established calm palette, tokens and touch targets.
- Received Comparaison reçue explains that the link contains publication references, not frozen values or a real vehicle identity. State the local-computer/current-runtime limit before explicit Charger la comparaison. No implicit detail reads/search/save/copy; no editing of existing draft/results/selection.
- Show each requested numbered slot during loading/failure. Full comparison appears only after all requested compatible detail reads succeed; unavailable/mixed-fixture data offers explained retry-all rather than a silently reduced table. Successful ended/missing publications retain their availability label.
- Each column has its own read timestamp (UTC seconds/nonzero milliseconds) and partial/stale qualification. Catalogue mismatch leaves identity unavailable; observed price/km retain their provenance and exact units. No fabricated common instant, conversion or rank.
- Explicit re-read clears old table and provides immediate loading/slow feedback; no late response or clipboard completion may announce a superseded action. Offline loaded data stays qualified. Return/retry/focus/keyboard/44px/axe and both-engine viewport/enlarged-text gates remain mandatory. [Task](roadmap/tasks/TASK-0113-synthetic-comparison-links.md) and [validation](docs/validation/TASK-0113.md) govern acceptance.
- Local sign-off: code APPROVE, architecture CLEAR and independently inspected Windows/Linux Chromium/WebKit pixels APPROVE. Both full browser suites361 pass/7 existing exclusions; Windows full production-source run precedes two fixture-only clock repairs validated20/20 separately, Linux full run includes them. No relaxed assertion/budget/exclusion. Exact-source/main delivery remains pending and is not implied by visual approval.

## TASK-0114 official registration guide

- Independent static `/carte-grise`, reached through root/demo footer links. Not a synthetic vehicle result or an Auto World calculation. Keep existing root/demo navigation and disclosures unchanged.
- Clear title, short context for an already French-registered vehicle, one primary official simulator link. Visible and programmatically associated new-tab notice; fixed destination, no data/referrer/opener. No duplicate form or card stack.
- Short nonexhaustive preparation list using the existing certificate, first circulation date, P.6, P.3 and residence department; official service owns further questions/applicability. No fiscal amounts or eligibility claim.
- Reuse shared semantic tokens, platform font, native links/details and shared button styling. Responsive one-column reading order; wider two-column preparation layout only when content fits. No external images, new font, dependency or client island.
- Native help disclosure handles connection/external-service limitations with the official guidance link. Static content remains usable after disconnect; no fabricated availability status or completion message. Page works without JavaScript and independently of demo flag.
- Validate both engines at320/390/768/1440 light/dark,200% platform/Verdana,44px/focus/keyboard/axe/reduced motion/content fit, actual screenshots, LCP/CLS and disclosure latency. Source/CI/main delivery stays separate from design approval.

## TASK-0115 official history guide

- Independent static `/historique-vehicule`, reached from root/demo footer « Historique du véhicule ». Preserve existing navigation, registration entry and synthetic disclosure. No listing-specific association.
- H1 « Demander un rapport HistoVec ». Explain current certificate-holder generation, buyer request and access through the holder's shared report link. One primary « Ouvrir le site officiel HistoVec » action opens the general site, not a report. Visible/associated new-tab notice; no opener/referrer/prefill.
- Three short steps and one native help disclosure. Explicitly distinguish administrative history from condition guarantees and separate sale checks. Auto World does not retrieve or verify a report. No input, upload, technical data panel, confidence badge or fake completion state.
- Reuse shared semantic tokens, platform fonts and shared action styling. Calm one-column mobile reading order; desktop separation only when content fits. Small route-owned styles, no shared provider framework, decorative card stack or imagery.
- Help explains connection needs and unavailable report links with a secondary official sale-guidance link. Native operation without JS/demo, local loaded content remains useful offline. No automatic external traffic or collected data.
- Validate both engines320/390/768/1440 light/dark and200% platform/Verdana, keyboard/focus/44px/axe/reduced motion, actual pixels and existing performance budgets before acceptance. [Task](roadmap/tasks/TASK-0115-official-history-guide.md) governs delivery, not merely compilation.

## TASK-0116 comparison differences

- Full factual table remains the default in local and received comparisons. One native « Différences uniquement » checkbox hides only confirmed-identical rows; explain that incomplete/non-comparable information stays visible. No secondary navigation, card stack, ranking or data conversion.
- Use existing surface/text/focus tokens for restrained different-row emphasis, always paired with the existing text status. Keep full per-column snapshot qualification. When availability is hidden as identical, retain it in column context. Move shared authored provenance to the last visible authored row, never drop it while make/model remain visible.
- A compact wrapping toolbar provides a 44px label target and polite visible/total criterion count. Disabled below two publications; no-difference state explains the limited comparison without implying vehicle identity. Unchecking restores every row. View state is ephemeral and resets on leaving/reopening or re-reading.
- Preserve semantic headers and the labelled horizontal-scroll region. Two-publication tables need three readable columns, not the width reserved for four. No sticky labels that obscure values at narrow widths or enlarged text.
- [TASK-0116](roadmap/tasks/TASK-0116-comparison-differences.md) requires both-engine viewport/theme/enlarged-text/keyboard/axe checks, actual-pixel review, no-side-effect regressions and measured responsiveness before delivery.

## TASK-0117 named comparison shortcuts

- Reuse the inline name form, Button/Field/Banner, existing calm tokens and compact saved rows. No new primary destination, visual system, modal or decorative imagery. The comparison save action sits near the existing link action; only 2–3 accepted publications can be saved.
- Store only a normalized name and canonical comparison fragment in a separate versioned key. State before saving that references point to the current local demo, not frozen values or real vehicles. Prices and provenance are reread only after explicit `Charger la comparaison`.
- Mes listes adds a compact named comparison section between searches and favorites. Each row shows its name, publication count and Open/Delete; no repeated vehicle table or frozen summaries. Open leads to existing review without detail reads. Optional local title/back context is ephemeral; ordinary received links remain unchanged.
- Opening the form focuses the name; invalid submission keeps focus; cancel/success returns to a stable action. Changing selection or leaving destroys stale form intent. Open focuses the review heading. Deletion focuses its own undo; undo focuses the restored row. Reset has a separate confirmation invalidated by changed storage.
- Persisted/session/denied/quota/corrupt/future states remain honest and independent of the other collections. Future data cannot be reset. Payloads beyond the bounded 64 KiB format inspection are also preserved read-only; copy says newer or unsupported format without claiming a known version. Offline local management remains possible; comparison loading uses existing all-or-nothing, mismatch and retry states. Disabled demo does no API work.
- Validate form/list/reopening across both browsers, viewport/theme/enlarged-text/reduced-motion matrix, semantic focus/44px/axe/content-fit checks, actual pixels and 100ms local feedback at 4x CPU. Preserve the existing table and provenance regression suite. [TASK-0117](roadmap/tasks/TASK-0117-saved-comparisons.md) governs acceptance, not merely compilation.

## TASK-0118 rename a saved comparison

- TASK-0117 is accepted on main4517b12, [final checkpoint](https://github.com/CleMeY15/auto-world/pull/204#issuecomment-6505532536). Extend its compact row with one secondary Renommer action. Assumption under autonomous direction: edit the local label only; keep references/order unchanged. No saved-search rename or new destination.
- Reveal a single inline prefilled name field, shared Field/Button/Banner and current tokens. Select/focus on open, Enregistrer/Annuler, Escape cancels. Invalid names remain editable; success/cancel restores the current row action. Use restrained wrapping actions, not nested decorative panels. No network spinner for local work.
- A changed collection invalidates an old draft, explains the conflict and preserves external bytes. Restore focus by fragment only if the removed editor held focus, otherwise do not interrupt. Navigation discards editing intent. Same-name save is a quiet no-op; quota/denied copy says changes are session-only, not persisted.
- Keep synthetic/current-runtime disclosure, no new vehicle facts or backend reads. Both-browser viewport/theme/enlarged-text/reduced-motion/axe/44px/actual-pixel and100ms feedback checks remain required by [TASK-0118](roadmap/tasks/TASK-0118-rename-saved-comparisons.md).

## TASK-0119 persistent local prototype

- Reuse the complete V2 search/detail/compare/saved journey and existing tokens. No new navigation, imagery, component framework or restyling. An explicit server mode changes the data source, not the interaction model.
- Header says « Prototype local »; nearby concise copy explains that fictitious listings are retained locally, while personal lists remain in this browser. Keep authored-synthetic provenance visible. No production readiness, real vehicle or cloud synchronization claim.
- Separate fixed storage keys and distinct origin3111 preserve the original demo's lists. API outage remains unavailable with criteria/retry intact, never an automatic fallback to offline fixtures. Local saved-item management remains usable.
- Existing loading/skeleton/empty/offline/stale/error/focus/undo/read-only states and viewport/accessibility/performance budgets apply. Actual-pixel and both-browser persistent journeys are required by [TASK-0119](roadmap/tasks/TASK-0119-persistent-web-prototype.md).

## TASK-0120 keyword search

- Reuse the existing search field, Button/Field and criteria summaries. Label « Recherche par mots »; hint « Marque ou modèle fictifs. Tous les mots sont recherchés. » No extra destination, decorative panel or new visual system. Explicit Enter/Rechercher only; typing and loading saved/shared criteria never fetch.
- Invalid bounded text stays editable with a concise field-linked error and no request. Valid nonmatch has the normal empty state. Preserve all loading/offline/error/retry/stale/partial states and focus. Accepted words, not a changed draft, follow next-page/detail/back/save/share.
- Show canonical words as ordinary escaped text in readable criteria summaries. Saved/shared restore preserves words and fills the form only; explicit Rechercher reruns current catalog matching. Catalog-mismatch identity removal preserves words. State that shared links contain readable criteria, not frozen results.
- Existing light/dark tokens,44px targets, keyboard/focus/axe,320/390/768/1440 and enlarged-text checks remain. Inspect actual screenshots and existing response budgets before acceptance; no new imagery, fonts or dependencies. [Task](roadmap/tasks/TASK-0120-keyword-search.md) and [validation](docs/validation/TASK-0120.md) govern completion.

## TASK-0121 applied-criterion refinement

- From accepted results, offer a compact wrapping list of labelled remove actions for present criteria; preserve existing typography/tokens/Button. No decorative chips, new filter category or additional layout system. Make removal explicitly includes its dependent model. Sort remains intact.
- Removal prepares the existing form and explains that Rechercher applies the change; never fetch automatically or relabel old results as newly filtered. Keep accepted results, cursor and saved/shared criteria unchanged until actual submission.
- Annuler l’ajustement restores the prior draft and returns to unchanged results only while the prepared form remains untouched and accepted/response/catalog authority is unchanged. Edits, reset, submit, restore and route departure invalidate it; no persisted undo stack or obsolete identity restoration.
- Opening/hiding advanced fields or changing appearance is inspection/presentation, not a criterion edit, and keeps cancellation available. Cancel restores the prior draft's disclosure state along with its values before returning to results.
- Busy actions are disabled; incompatible remaining identity has an explanation, never a silent downgrade. Preserve synthetic labels/provenance, empty/offline/error/stale/partial states, live feedback and existing heading focus.44px controls,320/390/768/1440 light/dark, enlarged text, actual-pixel review, axe and existing responsiveness budgets remain acceptance requirements. [Task](roadmap/tasks/TASK-0121-refine-search.md).

## TASK-0122 rename a saved search

- Complete local-list parity with comparisons: Charger remains primary, Renommer then Supprimer secondary, wrapping at mobile widths. Reuse inline shared Field/Button and existing spacing, no modal or new destination. Accepted criteria and catalog warnings remain unchanged and visible.
- Prefill/select the name; Enregistrer or Annuler/Escape. One editor across both collections. Invalid names stay editable; success/cancel returns focus to the current row. A common generation prevents stale deferred focus callbacks overriding a newer editor. Navigation discards drafts; external invalidation restores focus only when owned, locating by criteria identity.
- Rename only the local label, never criteria/order/provenance. Same-name save does not write or emit mutation analytics. Read-only and session-only copy covers all modifications. Offline and disabled-demo editing stays local, with no artificial network loading state.
- Preserve the existing tokens, keyboard/44px/axe/viewport/theme/enlarged-text and100ms responsiveness contracts. [TASK-0122](roadmap/tasks/TASK-0122-rename-saved-searches.md) requires independent actual-pixel and exact-source/main validation before acceptance.

## TASK-0123 saved-search criteria disclosure

- In Mes listes only, names and Charger/Renommer/Supprimer remain visible while exact criteria sit under a native Voir les critères summary, collapsed initially. This supersedes TASK-0122's always-visible criteria presentation, not its data or warning contract. Shared Results/received-link summaries stay unchanged.
- Keep catalogue-loading, unavailable-identity and storage warnings outside. Native keyboard/pointer behavior, contextual accessible name,44px target and existing focus/color/spacing tokens; no custom accordion, menu, animation or decorative container.
- Open state follows the existing criteria-key row, survives renaming/reordering that row, and resets on replacement/unmount/reload. No storage, query or analytics mutation from inspection. Rename editor stays outside; load remains explicit and never submits automatically.
- Both-engine viewport/theme/enlarged-text/reduced-motion/axe checks, actual collapsed/expanded screenshots and100ms feedback measurements are required by [TASK-0123](roadmap/tasks/TASK-0123-saved-search-criteria.md). Local synthetic scope and all provenance/unknown qualifications remain unchanged.

## TASK-0124 direct Results sorting

- Place one compact native sort selector with an explicit Appliquer le tri action near the Results heading/accepted criteria. Reuse the Search form's five options, shared Button and existing tokens. Stack naturally at narrow widths; no menu framework, new card layer, imagery or animation.
- Selector changes are drafts, not accepted order. Submit changes only the accepted query's sort, not unsent Search filters. New ordering is server-authoritative and restarts pagination; hide old actionable results until acceptance rather than imply local sorting or a successful request.
- Native select text can truncate at narrow widths or enlarged text. Always show its full, wrapping Tri appliqué label outside the control; a different draft adds a separate full Tri choisi label. Associate both descriptions with the select. The applied label stays unchanged until server acceptance; retain currency/unit qualifiers without horizontal scrolling.
- Give immediate busy feedback, skeleton/slow state and honest offline/error retry. Success focuses the heading, failure the retry. No obsolete response can override navigation or a newer request. Keep provenance, currency/unit order qualifiers, unknowns, partial/stale and synthetic disclosure unchanged.
- Same-sort submission is a no-op; busy controls prevent overlap. Preserve the independent Search draft except its explicitly selected sort. No storage or new dependency. Both-engine responsive/enlarged-text/axe/keyboard/actual-pixel and100ms feedback gates apply; [TASK-0124](roadmap/tasks/TASK-0124-results-sort.md) defines acceptance.

## Favoris dans le catalogue membre

Le menu du catalogue relie Annonces et Favoris en conservant la recherche. Le bouton Favori à signet garde son libellé au changement d’état, avec remplissage, couleur et état pressé annoncés. La collection reprend les rangées, liens et boutons du catalogue. Elle affiche la durée de conservation dès l’entrée et les valeurs relues à l’instant, y compris la mention de prix inconnu. Une référence retirée conserve seulement une action de retrait et une explication générique. [TASK-0151](roadmap/tasks/TASK-0151-catalogue-favorites.md)
