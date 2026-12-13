"use client";

import { AnalyserLink } from "../analyser-link";
import { useCallback, useEffect, useEffectEvent, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import type { FormEvent } from "react";
import { Banner, Button, Card, Field, FilterIcon, SearchIcon, Skeleton } from "@auto-world/design-system/primitives";
import type { DemoCatalogResponseV2, DemoResultV2, DemoSearchQueryV2, DemoSearchQueryV3, DemoSearchResponseV2, DemoSearchSort } from "@auto-world/demo-search-contract";

import { recordAnalyticsEvent, type DemoAnalyticsOutcome, type DemoAnalyticsScreen } from "../../demo/analytics";
import { createDemoClientV2, createSavedDetailReader, createSearchPaginationV2, loadSavedDetailsV2, type DemoClientErrorCode, type DemoClientOutcomeV2, type SavedDetailResultV2 } from "../../demo/client";
import { matchingCatalog, modelsForMake } from "../../demo/catalog";
import { decodeComparisonLinkFragment, encodeComparisonLinkFragment, isComparisonLinkFragment, resolveComparisonBundle } from "../../demo/comparison-link";
import { COMPARISON_LIMIT, selectComparisonEntries, toggleComparisonSelection, type ComparisonEntry } from "../../demo/comparison";
import { createFavoritesStore, hasSessionFavorites, type FavoritesSnapshot, type FavoritesStorageStatus } from "../../demo/favorites";
import { parseFilterInputV3, type DemoFilterInputV2 } from "../../demo/model";
import { parsePublicListingId } from "../../demo/protocol";
import { removeSearchCriterion, type SearchCriterion } from "../../demo/search-refinement";
import type { DemoStorageNamespace } from "../../demo/storage-namespace";
import { decodeSearchLinkFragment, isSearchLinkFragment } from "../../demo/search-link";
import {
  createSavedComparisonStore,
  SAVED_COMPARISON_LIMIT,
  type SavedComparison,
  type SavedComparisonSnapshot,
  type SavedComparisonStorageStatus,
} from "../../demo/saved-comparisons";
import {
  captureSavedSearchCriteria,
  createSavedSearchStore,
  getSavedSearchKey,
  savedSearchToFilterInput,
  type SavedSearch,
  type SavedSearchCriteria,
  type SavedSearchSnapshot,
  type SavedSearchStorageStatus,
} from "../../demo/saved-searches";
import {
  ActiveCriteria,
  EvidenceDetails,
  LoadingResults,
  DemoPhotoPlaceholder,
  SearchScene,
  ResultCard,
  ResultSummary,
  ScreenHeader,
  StatePanel,
  SyntheticDisclosure,
} from "./demo-components";
import { ComparisonScreen } from "./comparison-components";
import { ComparisonLinkReview, type ComparisonLinkLoadState, type ComparisonLinkSlotState } from "./comparison-link-components";
import { DetailSnapshot } from "./history-components";
import { SaveComparisonControl, SavedComparisonsSection, type SaveComparisonResult } from "./saved-comparison-components";
import { FavoritePriceWatch, useFavoritePriceWatches } from "./favorite-price-watch";
import { SavedSearchesSection } from "./saved-search-components";
import { reportFixtureVersion } from "../../demo/vehicle-reports";
import { VehicleReports } from "./vehicle-reports";
import { PublicationLinkCreator, SearchLinkCreator, SearchLinkReview } from "./search-link-components";

type Screen = "search" | "results" | "detail" | "saved" | "compare" | "shared" | "received-comparison";
type ListingId = NonNullable<ReturnType<typeof parsePublicListingId>>;
type DetailState = { readonly status: "idle" | "loading" } | { readonly status: "ready"; readonly response: DemoSearchResponseV2; readonly result: DemoResultV2 } | { readonly status: "error"; readonly code: DemoClientErrorCode };
type CatalogState = { readonly status: "idle" | "loading" } | { readonly status: "ready"; readonly data: DemoCatalogResponseV2 } | { readonly status: "error"; readonly code: DemoClientErrorCode; readonly mismatch?: boolean; readonly empty?: boolean };
type SearchError = DemoClientErrorCode | "changed_snapshot" | "changed_state" | "duplicate_result" | "inconsistent_page" | "projection_overflow" | "late_page";
const favoriteResetCancelled = "L’effacement a été annulé. Vérifiez la liste des favoris.";

type Theme = "system" | "light" | "dark";
type SavedComparisonOrigin = { readonly name: string; readonly fragment: string; awaitingOpen: boolean };
type SaveComparisonAuthority = { readonly screen: "compare" | "received-comparison"; readonly fragment: string; readonly rawHash: string };
type SearchFieldError = { readonly field: "text" | "priceMaxEUR" | "mileageMaxKm" | "sort" | "makeId" | "modelId" | "firstRegistrationYear"; readonly message: string };
type SearchDraftSnapshot = DemoFilterInputV2 & { readonly advanced: boolean; readonly fieldError?: SearchFieldError };
type SearchRefinementContext = {
  readonly criterion: SearchCriterion;
  readonly previousDraft: SearchDraftSnapshot;
  readonly acceptedCriteria: SavedSearchCriteria;
  readonly response: DemoSearchResponseV2;
  readonly catalog: CatalogState;
  readonly sourceHash: string;
  readonly awaitingSearch: boolean;
};
type SavedComparisonRenameDraft = {
  readonly fragment: string;
  readonly expectedSnapshot: SavedComparisonSnapshot;
  readonly rawHash: string;
  readonly name: string;
  readonly error?: "invalid";
};
type SavedSearchRenameDraft = {
  readonly key: string;
  readonly expectedSnapshot: SavedSearchSnapshot;
  readonly rawHash: string;
  readonly name: string;
  readonly error?: "invalid";
};

const RESULT_SORT_OPTIONS: readonly { readonly value: DemoSearchSort; readonly label: string }[] = Object.freeze([
  { value: "listing_asc", label: "Ordre stable de publication" },
  { value: "price_asc", label: "Prix croissant (EUR d’abord)" },
  { value: "price_desc", label: "Prix décroissant (EUR d’abord)" },
  { value: "mileage_asc", label: "Kilométrage croissant (km d’abord)" },
  { value: "mileage_desc", label: "Kilométrage décroissant (km d’abord)" },
]);

function ResultsSortControl({ acceptedSort, disabled, disabledReason, onApply }: {
  readonly acceptedSort: DemoSearchSort;
  readonly disabled: boolean;
  readonly disabledReason?: string;
  readonly onApply: (sort: DemoSearchSort) => void;
}) {
  const [draftSort, setDraftSort] = useState<DemoSearchSort>(acceptedSort);
  const unchanged = draftSort === acceptedSort;
  const acceptedLabel = RESULT_SORT_OPTIONS.find((option) => option.value === acceptedSort)?.label;
  const chosenLabel = RESULT_SORT_OPTIONS.find((option) => option.value === draftSort)?.label;
  const descriptionIds = ["demo-results-sort-applied", unchanged ? undefined : "demo-results-sort-chosen", disabledReason ? "demo-results-sort-hint" : undefined].filter(Boolean).join(" ");

  return (
    <form className="demo-results-sort-control" onSubmit={(event) => { event.preventDefault(); onApply(draftSort); }}>
      <label htmlFor="demo-results-sort">
        Trier ces résultats
        <select id="demo-results-sort" value={draftSort} disabled={disabled} aria-describedby={descriptionIds} onChange={(event) => setDraftSort(event.target.value as DemoSearchSort)}>
          {RESULT_SORT_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
        </select>
      </label>
      <Button id="demo-results-sort-apply" type="submit" disabled={disabled || unchanged}>Appliquer le tri</Button>
      <p className="demo-field-hint" id="demo-results-sort-applied">Tri appliqué : {acceptedLabel}</p>
      {!unchanged ? <p className="demo-field-hint" id="demo-results-sort-chosen">Tri choisi : {chosenLabel}</p> : null}
      {disabledReason ? <p className="demo-field-hint" id="demo-results-sort-hint">{disabledReason}</p> : null}
    </form>
  );
}

const client = createDemoClientV2();

function subscribeHash(listener: () => void) {
  window.addEventListener("hashchange", listener);
  return () => window.removeEventListener("hashchange", listener);
}
function currentHistoryEntryId() {
  return (window as Window & { navigation?: { currentEntry: NavigationHistoryEntry | null } }).navigation?.currentEntry?.id;
}

function getHashSnapshot() { return window.location.hash || "#search"; }
function getHashServerSnapshot() { return "#search"; }
function subscribeOnline(listener: () => void) {
  window.addEventListener("online", listener); window.addEventListener("offline", listener);
  return () => { window.removeEventListener("online", listener); window.removeEventListener("offline", listener); };
}
function getOnlineSnapshot() { return navigator.onLine; }
function getOnlineServerSnapshot() { return true; }

function parseLocation(hash: string): { readonly screen: Screen; readonly listingId?: ListingId; readonly resultSet?: string; readonly invalid?: boolean } {
  if (isComparisonLinkFragment(hash)) return { screen: "received-comparison" };
  if (isSearchLinkFragment(hash)) return { screen: "shared" };
  if (hash === "#demo-main") return { screen: "search" };
  if (hash === "#saved") return { screen: "saved" };
  if (hash === "#results") return { screen: "results" };
  if (hash === "#compare") return { screen: "compare" };
  // Older engines lack entry identity. Keep their result-set nonce in the local route.
  const contextual = /^#result-detail\/([0-9a-f-]{36})\/(.+)$/u.exec(hash);
  if (hash.startsWith("#detail/") || contextual) {
    let raw: string;
    try { raw = decodeURIComponent(contextual?.[2] ?? hash.slice(8)); } catch { return { screen: "search", invalid: true }; }
    const parsed = parsePublicListingId(raw);
    return parsed === undefined ? { screen: "search", invalid: true } : { screen: "detail", listingId: parsed, ...(contextual ? { resultSet: contextual[1] } : {}) };
  }
  return { screen: "search", invalid: hash !== "" && hash !== "#search" };
}

function comparisonSlots(count: number, status: ComparisonLinkSlotState["status"], message: string): readonly ComparisonLinkSlotState[] {
  return Object.freeze(Array.from({ length: count }, () => Object.freeze({ status, message })));
}

function errorCopy(code: SearchError | undefined) {
  if (code === "offline") return "La connexion est indisponible. Vos critères restent ici pour réessayer.";
  if (code === "cancelled") return "La demande a pris trop de temps. Vous pouvez la relancer.";
  if (code === "invalid_cursor") return "Cette page suivante n’est plus disponible. Recommencez la recherche avec les mêmes critères.";
  if (code === "projection_overflow") return "La projection dépasse la limite de démonstration. Affinez les critères puis recommencez.";
  if (code === "changed_snapshot" || code === "changed_state" || code === "duplicate_result" || code === "inconsistent_page" || code === "late_page") return "Les pages ne décrivent plus le même instant de démonstration. Relancez la recherche pour repartir d’un ensemble cohérent.";
  if (code) return "La lecture synthétique est momentanément indisponible. Vos critères n’ont pas été perdus.";
  return "";
}

type SavedRead = DemoClientOutcomeV2 | AbortController;

function canRetrySavedRead(read: SavedRead | undefined) {
  return read !== undefined && !(read instanceof AbortController) && !read.ok
    && (read.code === "read_unavailable" || read.code === "cancelled" || read.code === "offline");
}

function outcomeForResponse(response: DemoSearchResponseV2): DemoAnalyticsOutcome {
  if (response.results.length === 0) return "empty";
  return response.state === "complete" ? "success" : response.state;
}

function storageCopy(status: FavoritesStorageStatus) {
  if (status === "session") return "Les favoris restent disponibles dans cette session, mais ils ne sont pas enregistrés sur cet appareil.";
  if (status === "quota") return "L’enregistrement local est plein. Les changements restent limités à cette session.";
  if (status === "denied") return "Le stockage local est inaccessible. Les changements restent limités à cette session.";
  if (status === "corrupt") return "Les favoris enregistrés sont illisibles. Vous pouvez les réinitialiser explicitement.";
  if (status === "future") return "Les favoris enregistrés sont préservés. Leur format est trop volumineux ou provient d’une version plus récente. Vos changements restent limités à cette session.";
  return undefined;
}

function savedSearchStorageCopy(status: SavedSearchStorageStatus) {
  if (status === "session") return "Les recherches enregistrées restent disponibles dans cette session, mais elles ne sont pas enregistrées sur cet appareil.";
  if (status === "quota") return "L’enregistrement local est plein. Les modifications des recherches restent limitées à cette session.";
  if (status === "denied") return "Le stockage local est inaccessible. Les modifications des recherches restent limitées à cette session.";
  if (status === "corrupt") return "Les recherches enregistrées sont illisibles. Vous pouvez les réinitialiser explicitement.";
  if (status === "future") return "Ces recherches enregistrées sont préservées en lecture seule (version plus récente ou inconnue).";
  return undefined;
}

function savedComparisonStorageCopy(status: SavedComparisonStorageStatus) {
  if (status === "session") return "Les comparaisons restent disponibles dans cette session, mais elles ne sont pas enregistrées sur cet appareil.";
  if (status === "quota") return "L’enregistrement local est plein. Les modifications des comparaisons restent limitées à cette session.";
  if (status === "denied") return "Le stockage local est inaccessible. Les modifications des comparaisons restent limitées à cette session.";
  if (status === "corrupt") return "Les comparaisons enregistrées sont illisibles. Vous pouvez les réinitialiser explicitement.";
  if (status === "future") return "Ces comparaisons sont préservées en lecture seule (version plus récente ou inconnue).";
  return undefined;
}

export function DemoApp({ enabled, storageNamespace = "offline", analyserEnabled = false }: { readonly enabled: boolean; readonly storageNamespace?: DemoStorageNamespace; readonly analyserEnabled?: boolean }) {
  const hash = useSyncExternalStore(subscribeHash, getHashSnapshot, getHashServerSnapshot);
  const online = useSyncExternalStore(subscribeOnline, getOnlineSnapshot, getOnlineServerSnapshot);
  const location = parseLocation(hash);
  const screen: Screen = enabled ? location.screen : "saved";
  const sharedHash = screen === "shared" ? hash : undefined;
  const receivedComparisonHash = screen === "received-comparison" ? hash : undefined;
  const decodedComparisonLink = decodeComparisonLinkFragment(hash);
  const [favorites] = useState(() => createFavoritesStore({ namespace: storageNamespace }));
  const [savedReader] = useState(() => createSavedDetailReader(client));
  const priceWatches = useFavoritePriceWatches(favorites);
  const [savedSearches] = useState(() => createSavedSearchStore({ namespace: storageNamespace }));
  const [savedComparisons] = useState(() => createSavedComparisonStore({ namespace: storageNamespace }));
  const [pagination] = useState(() => createSearchPaginationV2());
  const favoriteSnapshot = useSyncExternalStore(favorites.subscribe, favorites.getSnapshot, favorites.getServerSnapshot);
  const savedSearchSnapshot = useSyncExternalStore(savedSearches.subscribe, savedSearches.getSnapshot, savedSearches.getServerSnapshot);
  const savedComparisonSnapshot = useSyncExternalStore(savedComparisons.subscribe, savedComparisons.getSnapshot, savedComparisons.getServerSnapshot);
  const [theme, setTheme] = useState<Theme>("dark");
  const [text, setText] = useState("");
  const [price, setPrice] = useState("");
  const [mileage, setMileage] = useState("");
  const [makeId, setMakeId] = useState("");
  const [modelId, setModelId] = useState("");
  const [firstRegistrationYear, setFirstRegistrationYear] = useState("");
  const [sort, setSort] = useState<DemoSearchSort>("listing_asc");
  const [advanced, setAdvanced] = useState(false);
  const [fieldError, setFieldError] = useState<SearchFieldError>();
  const [response, setResponse] = useState<DemoSearchResponseV2>();
  const [resultSetKey, setResultSetKey] = useState<string>();
  // WebKit can recreate the JS wrapper for a live history entry between renders.
  const [detailOrigins] = useState(() => new Map<string, string>());
  const entry = screen === "detail" ? currentHistoryEntryId() : undefined;
  const [favoriteDetailEntries] = useState(() => new Set<string>());
  const fromFavorite = screen === "detail" && favoriteDetailEntries.has(entry ?? window.history.state?.demoEntryId);
  const entryResultSet = entry ? detailOrigins.get(entry) : location.resultSet;
  const loadedDetailIndex = screen === "detail" && resultSetKey && entryResultSet === resultSetKey
    ? response?.results.findIndex((result) => result.listingId === location.listingId) ?? -1
    : -1;
  const [comparisonIds, setComparisonIds] = useState<readonly string[]>([]);
  const [acceptedCriteria, setAcceptedCriteria] = useState<SavedSearchCriteria>();
  const [saveSearchOpen, setSaveSearchOpen] = useState(false);
  const [saveSearchName, setSaveSearchName] = useState("");
  const [saveSearchError, setSaveSearchError] = useState<"invalid" | "duplicate" | "full" | "readonly">();
  const [catalog, setCatalog] = useState<CatalogState>({ status: "idle" });
  const [catalogSlow, setCatalogSlow] = useState(false);
  const [catalogRetry, setCatalogRetry] = useState(0);
  const [searchError, setSearchError] = useState<SearchError>();
  const [pageFailure, setPageFailure] = useState(false);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [slow, setSlow] = useState(false);
  const [resultsSortQuery, setResultsSortQuery] = useState<DemoSearchQueryV2 | DemoSearchQueryV3>();
  const [resultsSortDraftGeneration, setResultsSortDraftGeneration] = useState(0);
  const [detail, setDetail] = useState<DetailState>({ status: "idle" });
  const acceptedDetail = detail.status === "ready" && detail.result.listingId === location.listingId ? detail : undefined;
  const [detailRetry, setDetailRetry] = useState(0);
  const savedReads = useRef(new Map<ListingId, SavedRead>());
  const [savedDetails, setSavedDetails] = useState<ReadonlyMap<ListingId, SavedRead>>(() => new Map());
  const [comparisonLinkState, setComparisonLinkState] = useState<{ readonly rawHash: string; readonly load: ComparisonLinkLoadState }>(() => ({ rawHash: "", load: { status: "idle", slots: Object.freeze([]) } }));
  const [comparisonLinkSlow, setComparisonLinkSlow] = useState(false);
  const [announcement, setAnnouncement] = useState("");
  const [linkedCriteriaNotice, setLinkedCriteriaNotice] = useState<string>();
  const [favoriteResetToken, setFavoriteResetToken] = useState<FavoritesSnapshot>();
  const [savedSearchResetArmed, setSavedSearchResetArmed] = useState(false);
  const [savedSearchResetToken, setSavedSearchResetToken] = useState<SavedSearchSnapshot>();
  const [savedSearchRenameDraft, setSavedSearchRenameDraft] = useState<SavedSearchRenameDraft>();
  const [savedComparisonResetArmed, setSavedComparisonResetArmed] = useState(false);
  const [savedComparisonResetToken, setSavedComparisonResetToken] = useState<SavedComparisonSnapshot>();
  const [savedComparisonRenameDraft, setSavedComparisonRenameDraft] = useState<SavedComparisonRenameDraft>();
  const [savedComparisonOrigin, setSavedComparisonOrigin] = useState<SavedComparisonOrigin>();
  const [searchRefinement, setSearchRefinement] = useState<SearchRefinementContext>();
  const searchAbort = useRef<AbortController | undefined>(undefined);
  const searchOriginHash = useRef("#search");
  const resultsSortQueryRef = useRef<DemoSearchQueryV2 | DemoSearchQueryV3 | undefined>(undefined);
  const detailAbort = useRef<AbortController | undefined>(undefined);
  const catalogAbort = useRef<AbortController | undefined>(undefined);
  const comparisonLinkAbort = useRef<AbortController | undefined>(undefined);
  const searchEpoch = useRef(0);
  const detailEpoch = useRef(0);
  const catalogEpoch = useRef(0);
  const comparisonLinkEpoch = useRef(0);
  const comparisonLinkLoading = useRef(false);
  const comparisonLinkSlowTimer = useRef<number | undefined>(undefined);
  const comparisonLinkDeadlineTimer = useRef<number | undefined>(undefined);
  const catalogMismatchAttempts = useRef(new Set<string>());
  const catalogStateRef = useRef<CatalogState>(catalog);
  const lastQuery = useRef<DemoSearchQueryV2 | DemoSearchQueryV3 | undefined>(undefined);
  const routeHistoryState = useRef<Record<string, unknown> | null>(null);
  useLayoutEffect(() => {
    // Native fragment entries may have null state. Preserve the router's document state
    // for legacy browsers that need a custom history entry key.
    if (!currentHistoryEntryId()) routeHistoryState.current = window.history.state;
  }, []);
  const favoriteReturnId = useRef<ListingId | undefined>(undefined);
  const resultsScroll = useRef(0);
  const resultsReturnIndex = useRef<number | undefined>(undefined);
  const comparisonReturnPending = useRef(false);
  const appendStartIndex = useRef(0);
  const removedFavoriteIndex = useRef<number | undefined>(undefined);
  const removedSavedSearchIndex = useRef<number | undefined>(undefined);
  const removedSavedComparisonIndex = useRef<number | undefined>(undefined);
  const savedSearchRenameDraftRef = useRef<SavedSearchRenameDraft | undefined>(undefined);
  const savedSearchRenameCommit = useRef(false);
  const savedComparisonOriginRef = useRef<SavedComparisonOrigin | undefined>(undefined);
  const saveComparisonAuthorityRef = useRef<SaveComparisonAuthority | undefined>(undefined);
  const savedComparisonRenameDraftRef = useRef<SavedComparisonRenameDraft | undefined>(undefined);
  const savedComparisonRenameCommit = useRef(false);
  const savedComparisonResetConfirmFocused = useRef(false);
  const savedComparisonResetArmedRef = useRef(false);
  const savedComparisonResetTokenRef = useRef<SavedComparisonSnapshot | undefined>(undefined);
  const renameFocusGeneration = useRef(0);
  const searchRefinementRef = useRef<SearchRefinementContext | undefined>(undefined);
  const pendingResponseFocus = useRef<string | undefined>(undefined);
  const initialSearchFocus = useRef(true);
  const markHydrated = useCallback((node: HTMLElement | null) => { if (node) node.dataset.demoHydrated = "true"; }, []);

  const changeTheme = useCallback((value: Theme) => {
    setTheme(value);
    if (value === "system") delete document.documentElement.dataset.awTheme;
    else document.documentElement.dataset.awTheme = value;
  }, []);

  const updateSearchRefinement = useCallback((next: SearchRefinementContext | undefined) => {
    searchRefinementRef.current = next;
    setSearchRefinement(next);
  }, []);

  const invalidateSearchRefinement = useCallback(() => updateSearchRefinement(undefined), [updateSearchRefinement]);
  const resetResultsSortDraft = useCallback(() => setResultsSortDraftGeneration((generation) => generation + 1), []);

  const cancelSearchOnDeparture = useCallback((nextHash: string) => {
    const sorting = resultsSortQueryRef.current !== undefined;
    if (!sorting && !searchAbort.current) return;
    if (nextHash === (sorting ? "#results" : searchOriginHash.current)) return;
    // A replacement discarded the previous page token. An interrupted append can retry it.
    if (sorting || pagination.getSnapshot().data === undefined) setResponse(undefined);
    searchAbort.current?.abort();
    searchAbort.current = undefined;
    searchEpoch.current += 1;
    resultsSortQueryRef.current = undefined;
    pendingResponseFocus.current = undefined;
    setResultsSortQuery(undefined);
    setSearchError(undefined);
    setPageFailure(false);
    setLoading(false);
    setLoadingMore(false);
    setSlow(false);
  }, [pagination]);

  const navigate = useCallback((next: Screen, listingId?: ListingId, fromResultSet?: string) => {
    if (next !== "search") invalidateSearchRefinement();
    saveComparisonAuthorityRef.current = undefined;
    renameFocusGeneration.current += 1;
    savedSearchRenameDraftRef.current = undefined;
    setSavedSearchRenameDraft(undefined);
    savedComparisonRenameDraftRef.current = undefined;
    setSavedComparisonRenameDraft(undefined);
    if (screen === "results" && (next === "detail" || next === "compare")) resultsScroll.current = window.scrollY;
    const detailPrefix = fromResultSet && !currentHistoryEntryId() ? `#result-detail/${fromResultSet}/` : "#detail/";
    const nextHash = next === "detail" && listingId ? detailPrefix + encodeURIComponent(listingId) : `#${next}`;
    cancelSearchOnDeparture(nextHash);
    if (window.location.hash === nextHash) window.dispatchEvent(new HashChangeEvent("hashchange"));
    else window.location.hash = nextHash;
    if (next === "detail" && screen === "saved") {
      let id = currentHistoryEntryId();
      if (!id) {
        // Legacy browsers need an opaque entry key. Its meaning lives only in this document.
        id = crypto.randomUUID();
        window.history.replaceState({ ...routeHistoryState.current, ...window.history.state, demoEntryId: id }, "");
      }
      favoriteDetailEntries.add(id);
    } else if (fromResultSet) {
      const id = currentHistoryEntryId();
      if (id) detailOrigins.set(id, fromResultSet);
    }
  }, [cancelSearchOnDeparture, detailOrigins, favoriteDetailEntries, invalidateSearchRefinement, screen]);

  function openLoadedDetail(index: number) {
    const target = response?.results[index];
    const replacingResults = searchAbort.current !== undefined && pagination.getSnapshot().data === undefined;
    if (!target || !resultSetKey || replacingResults || getHashSnapshot() !== hash) return;
    navigate("detail", target.listingId, resultSetKey);
    recordAnalyticsEvent({ eventName: "detail_opened", screen, outcome: "success" });
  }

  useEffect(() => {
    const onHashChange = (event: HashChangeEvent) => {
      const nextHash = event.newURL ? new URL(event.newURL).hash || "#search" : getHashSnapshot();
      if (nextHash !== "#results" && window.location.hash === "#results") resetResultsSortDraft();
      cancelSearchOnDeparture(nextHash);
    };
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, [cancelSearchOnDeparture, resetResultsSortDraft]);

  useEffect(() => { favorites.hydrate(); savedSearches.hydrate(); savedComparisons.hydrate(); }, [favorites, savedComparisons, savedSearches]);
  useEffect(() => {
    const label = screen === "search" ? "Recherche" : screen === "results" ? "Résultats" : screen === "detail" ? "Détail synthétique" : screen === "compare" ? "Comparer" : screen === "shared" ? "Recherche reçue" : screen === "received-comparison" ? "Comparaison reçue" : "Mes listes";
    document.title = `${label} — AutoFindex`;
  }, [screen]);
  useEffect(() => {
    if (["session", "corrupt", "future", "denied", "quota"].includes(favoriteSnapshot.storageStatus)) {
      recordAnalyticsEvent({ eventName: "storage_failed", screen, outcome: "error" });
    }
  }, [favoriteSnapshot.storageStatus, screen]);
  useEffect(() => {
    if (["session", "corrupt", "future", "denied", "quota"].includes(savedSearchSnapshot.storageStatus)) {
      recordAnalyticsEvent({ eventName: "storage_failed", screen, outcome: "error" });
    }
  }, [savedSearchSnapshot.storageStatus, screen]);
  useEffect(() => {
    if (["session", "corrupt", "future", "denied", "quota"].includes(savedComparisonSnapshot.storageStatus)) {
      recordAnalyticsEvent({ eventName: "storage_failed", screen, outcome: "error" });
    }
  }, [savedComparisonSnapshot.storageStatus, screen]);
  const reconcileFavoriteReset = useEffectEvent((event: StorageEvent) => {
    const panel = document.getElementById("demo-reset-confirm")?.parentElement;
    const restoreFocus = panel?.contains(document.activeElement) === true;
    favorites.reconcileStorageEvent(event);
    if (favoriteResetToken && favoriteResetToken !== favorites.getSnapshot()) {
      setFavoriteResetToken(undefined);
      if (screen === "saved") {
        setAnnouncement(favoriteResetCancelled);
        if (restoreFocus) focusFavoriteResetNotice();
      }
    }
  });
  useEffect(() => {
    const listener = (event: StorageEvent) => { reconcileFavoriteReset(event); savedSearches.reconcileStorageEvent(event); savedComparisons.reconcileStorageEvent(event); };
    window.addEventListener("storage", listener);
    return () => window.removeEventListener("storage", listener);
  }, [favorites, savedComparisons, savedSearches]);

  useEffect(() => savedSearches.subscribe(() => {
    const current = savedSearches.getSnapshot();
    const renameDraft = savedSearchRenameDraftRef.current;
    if (savedSearchRenameCommit.current || renameDraft === undefined || renameDraft.expectedSnapshot === current) return;
    const editor = document.querySelector(".demo-rename-search-form");
    const restoreRenameFocus = editor?.contains(document.activeElement) === true;
    renameFocusGeneration.current += 1;
    const focusGeneration = renameFocusGeneration.current;
    savedSearchRenameDraftRef.current = undefined;
    setSavedSearchRenameDraft(undefined);
    setAnnouncement("Les recherches enregistrées ont changé. Le renommage a été annulé.");
    if (!restoreRenameFocus) return;
    window.requestAnimationFrame(() => window.requestAnimationFrame(() => {
      if (renameFocusGeneration.current !== focusGeneration || savedSearchRenameDraftRef.current !== undefined || savedComparisonRenameDraftRef.current !== undefined || window.location.hash !== renameDraft.rawHash || (enabled && parseLocation(window.location.hash).screen !== "saved")) return;
      const latest = savedSearches.getSnapshot();
      const index = latest.searches.findIndex((search) => getSavedSearchKey(search.criteria) === renameDraft.key);
      const rename = index < 0 ? null : document.getElementById(`demo-saved-search-rename-${index}`) as HTMLButtonElement | null;
      const target = rename?.disabled === false
        ? rename
        : document.getElementById("demo-saved-searches-title") ?? document.getElementById("demo-screen-title");
      target?.focus();
    }));
  }), [enabled, savedSearches]);

  useEffect(() => savedComparisons.subscribe(() => {
    const current = savedComparisons.getSnapshot();
    const renameDraft = savedComparisonRenameDraftRef.current;
    if (!savedComparisonRenameCommit.current && renameDraft !== undefined && renameDraft.expectedSnapshot !== current) {
      const editor = document.querySelector(".demo-rename-comparison-form");
      const restoreRenameFocus = editor?.contains(document.activeElement) === true;
      renameFocusGeneration.current += 1;
      const focusGeneration = renameFocusGeneration.current;
      savedComparisonRenameDraftRef.current = undefined;
      setSavedComparisonRenameDraft(undefined);
      setAnnouncement("Les comparaisons enregistrées ont changé. Le renommage a été annulé.");
      if (restoreRenameFocus) {
        window.requestAnimationFrame(() => window.requestAnimationFrame(() => {
          if (renameFocusGeneration.current !== focusGeneration || savedSearchRenameDraftRef.current !== undefined || savedComparisonRenameDraftRef.current !== undefined || window.location.hash !== renameDraft.rawHash || (enabled && parseLocation(window.location.hash).screen !== "saved")) return;
          const latest = savedComparisons.getSnapshot();
          const index = latest.comparisons.findIndex((comparison) => comparison.fragment === renameDraft.fragment);
          const rename = index < 0 ? null : document.getElementById(`demo-saved-comparison-rename-${index}`) as HTMLButtonElement | null;
          const target = rename?.disabled === false
            ? rename
            : document.getElementById("demo-saved-comparisons-title") ?? document.getElementById("demo-screen-title");
          target?.focus();
        }));
      }
    }
    const token = savedComparisonResetTokenRef.current;
    if (!savedComparisonResetArmedRef.current || token === undefined || token === current) return;
    const restoreFocus = savedComparisonResetConfirmFocused.current;
    savedComparisonResetConfirmFocused.current = false;
    savedComparisonResetArmedRef.current = false;
    savedComparisonResetTokenRef.current = undefined;
    setSavedComparisonResetToken(undefined);
    setSavedComparisonResetArmed(false);
    if (!restoreFocus) return;
    setAnnouncement("Les comparaisons enregistrées ont changé. La confirmation a été annulée.");
    window.requestAnimationFrame(() => window.requestAnimationFrame(() => {
      const target = document.getElementById("demo-saved-comparison-reset-start")
        ?? document.getElementById("demo-saved-comparisons-title")
        ?? document.getElementById("demo-screen-title");
      target?.focus();
    }));
  }), [enabled, savedComparisons]);

  useEffect(() => {
    const reconcileSavedComparisonOrigin = () => {
      const origin = savedComparisonOriginRef.current;
      if (origin === undefined) return;
      if (origin.awaitingOpen && window.location.hash === origin.fragment) {
        origin.awaitingOpen = false;
        return;
      }
      savedComparisonOriginRef.current = undefined;
      setSavedComparisonOrigin(undefined);
    };
    window.addEventListener("hashchange", reconcileSavedComparisonOrigin);
    return () => window.removeEventListener("hashchange", reconcileSavedComparisonOrigin);
  }, []);

  useEffect(() => {
    const searchDraft = savedSearchRenameDraftRef.current;
    const comparisonDraft = savedComparisonRenameDraftRef.current;
    const searchStillCurrent = searchDraft === undefined || (screen === "saved" && searchDraft.rawHash === hash);
    const comparisonStillCurrent = comparisonDraft === undefined || (screen === "saved" && comparisonDraft.rawHash === hash);
    if (searchStillCurrent && comparisonStillCurrent) return;
    renameFocusGeneration.current += 1;
    savedSearchRenameDraftRef.current = undefined;
    setSavedSearchRenameDraft(undefined);
    savedComparisonRenameDraftRef.current = undefined;
    setSavedComparisonRenameDraft(undefined);
  }, [hash, screen]);

  useEffect(() => {
    const reconcileSearchRefinementRoute = (event: HashChangeEvent) => {
      const current = searchRefinementRef.current;
      if (current === undefined) return;
      if (!event.oldURL || !event.newURL) { invalidateSearchRefinement(); return; }
      const previousHash = new URL(event.oldURL).hash || "#search";
      const nextHash = new URL(event.newURL).hash || "#search";
      if (current.awaitingSearch && previousHash === current.sourceHash && nextHash === "#search") {
        updateSearchRefinement(Object.freeze({ ...current, awaitingSearch: false }));
        return;
      }
      invalidateSearchRefinement();
    };
    window.addEventListener("hashchange", reconcileSearchRefinementRoute);
    return () => window.removeEventListener("hashchange", reconcileSearchRefinementRoute);
  }, [invalidateSearchRefinement, updateSearchRefinement]);

  useEffect(() => {
    const current = searchRefinementRef.current;
    if (current === undefined) return;
    if (current.acceptedCriteria !== acceptedCriteria || current.response !== response || current.catalog !== catalog) {
      invalidateSearchRefinement();
      return;
    }
    if (screen === "search" && hash === "#search") {
      return;
    }
    if (current.awaitingSearch && screen === "results" && hash === current.sourceHash) return;
    invalidateSearchRefinement();
  }, [acceptedCriteria, catalog, hash, invalidateSearchRefinement, response, screen, updateSearchRefinement]);

  useEffect(() => {
    let active = true;
    const resetComparisonLink = () => {
      if (!active) return;
      const saveAuthority = saveComparisonAuthorityRef.current;
      const keepLocalAuthority = saveAuthority?.screen === "compare" && saveAuthority.rawHash === window.location.hash;
      if (!keepLocalAuthority) saveComparisonAuthorityRef.current = undefined;
      comparisonLinkAbort.current?.abort();
      comparisonLinkAbort.current = undefined;
      if (comparisonLinkSlowTimer.current !== undefined) window.clearTimeout(comparisonLinkSlowTimer.current);
      if (comparisonLinkDeadlineTimer.current !== undefined) window.clearTimeout(comparisonLinkDeadlineTimer.current);
      comparisonLinkSlowTimer.current = undefined;
      comparisonLinkDeadlineTimer.current = undefined;
      comparisonLinkEpoch.current += 1;
      comparisonLinkLoading.current = false;
      // Keep exact received fragments (including invalid ones), but no per-screen
      // link state outside that flow. Cancellation above still runs on every event.
      const rawHash = isComparisonLinkFragment(window.location.hash) ? window.location.hash : "";
      const decoded = enabled ? decodeComparisonLinkFragment(rawHash) : undefined;
      const slots = comparisonSlots(decoded?.status === "valid" ? decoded.listingIds.length : 0, "idle", "Prête à être lue. Aucun détail n’a été chargé.");
      setComparisonLinkSlow(false);
      setComparisonLinkState((current) => (
        rawHash === "" && current.rawHash === "" && current.load.status === "idle" && current.load.slots.length === 0
          ? current
          : { rawHash, load: { status: "idle", slots } }
      ));
    };
    // Observe every navigation, including a leave-and-return batched into one render.
    window.addEventListener("hashchange", resetComparisonLink);
    queueMicrotask(resetComparisonLink);
    return () => {
      active = false;
      window.removeEventListener("hashchange", resetComparisonLink);
    };
  }, [enabled]);

  const retryCatalog = useCallback(() => {
    catalogMismatchAttempts.current.clear();
    setCatalogRetry((value) => value + 1);
  }, []);

  useEffect(() => { catalogStateRef.current = catalog; }, [catalog]);

  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    catalogAbort.current?.abort(); catalogAbort.current = controller;
    const epoch = ++catalogEpoch.current;
    queueMicrotask(() => { if (!controller.signal.aborted && epoch === catalogEpoch.current) { setCatalog({ status: "loading" }); setCatalogSlow(false); } });
    const slowTimer = window.setTimeout(() => { if (!controller.signal.aborted && epoch === catalogEpoch.current) setCatalogSlow(true); }, 750);
    void client.catalog({ signal: controller.signal }).then((outcome) => {
      if (controller.signal.aborted || epoch !== catalogEpoch.current) return;
      const next: CatalogState = outcome.ok
        ? outcome.data.taxonomyRelease.makes.length === 0
          ? { status: "error", code: "read_unavailable", empty: true }
          : { status: "ready", data: outcome.data }
        : { status: "error", code: outcome.code };
      catalogStateRef.current = next;
      setCatalog(next);
      if (next.status !== "ready") { setMakeId(""); setModelId(""); }
    }).finally(() => window.clearTimeout(slowTimer));
    return () => { controller.abort(); window.clearTimeout(slowTimer); };
  }, [catalogRetry, enabled]);

  const ensureCatalogForResponse = useCallback((data: DemoSearchResponseV2) => {
    const currentCatalog = catalogStateRef.current;
    if (currentCatalog.status !== "ready" || matchingCatalog(currentCatalog.data, data) !== undefined) return;
    const key = `${data.fixtureVersion}\u0000${data.taxonomyRelease.catalogId}\u0000${data.taxonomyRelease.releaseId}\u0000${data.taxonomyRelease.revision}`;
    const repeated = catalogMismatchAttempts.current.has(key);
    catalogMismatchAttempts.current.add(key);
    const next: CatalogState = repeated ? { status: "error", code: "read_unavailable", mismatch: true } : { status: "loading" };
    catalogStateRef.current = next;
    setCatalog(next);
    setMakeId(""); setModelId("");
    setAnnouncement("Le catalogue a changé. Les critères de marque et de modèle ont été réinitialisés.");
    if (!repeated) setCatalogRetry((value) => value + 1);
  }, []);

  useLayoutEffect(() => {
    if (initialSearchFocus.current && screen === "search") {
      initialSearchFocus.current = false;
      return;
    }
    initialSearchFocus.current = false;
    const heading = document.getElementById("demo-screen-title");
    const returningFavorite = favoriteReturnId.current;
    favoriteReturnId.current = fromFavorite ? location.listingId : undefined;
    if (screen === "detail") resultsReturnIndex.current = loadedDetailIndex >= 0 ? loadedDetailIndex : undefined;
    if (screen === "saved" && returningFavorite) {
      const target = document.getElementById(`demo-favorite-card-${returningFavorite}`)
        ?? document.getElementById("demo-favorites-title") ?? heading;
      target?.focus({ preventScroll: true });
      target?.scrollIntoView({ block: "nearest" });
    } else if (screen === "results" && comparisonReturnPending.current) {
      const comparisonOpen = document.getElementById("demo-comparison-open") as HTMLButtonElement | null;
      const selectedToggle = document.querySelector<HTMLButtonElement>('[id^="demo-result-compare-"][aria-pressed="true"]');
      const returnTarget = comparisonOpen?.disabled === false ? comparisonOpen : selectedToggle ?? heading;
      returnTarget?.focus({ preventScroll: true });
      window.scrollTo({ top: resultsScroll.current });
      comparisonReturnPending.current = false;
    } else if (screen === "results" && resultsReturnIndex.current !== undefined) {
      const trigger = document.getElementById(`demo-result-open-${resultsReturnIndex.current}`);
      trigger?.focus({ preventScroll: true });
      window.scrollTo({ top: resultsScroll.current });
      trigger?.scrollIntoView({ block: "nearest" });
      resultsReturnIndex.current = undefined;
    } else {
      heading?.focus({ preventScroll: true });
      window.scrollTo({ top: 0 });
    }
  }, [screen, location.listingId, fromFavorite, loadedDetailIndex, receivedComparisonHash, sharedHash]);
  useLayoutEffect(() => {
    // A saved card can be focused immediately, before its action finishes reloading.
    if (screen === "saved" && document.activeElement?.matches(".demo-saved-list > li")) {
      const trigger = document.activeElement.querySelector<HTMLButtonElement>("[data-favorite-open]");
      if (trigger) {
        trigger.focus({ preventScroll: true });
        requestAnimationFrame(() => {
          if (document.activeElement === trigger) trigger.scrollIntoView({ block: "center" });
        });
      }
    }
  }, [savedDetails, screen]);

  useLayoutEffect(() => {
    if (!response || pendingResponseFocus.current === undefined) return;
    document.getElementById(pendingResponseFocus.current)?.focus({ preventScroll: true });
    pendingResponseFocus.current = undefined;
  }, [response]);

  useEffect(() => {
    if (screen !== "detail" || !enabled || !location.listingId) return;
    const controller = new AbortController();
    detailAbort.current?.abort(); detailAbort.current = controller;
    const epoch = ++detailEpoch.current;
    queueMicrotask(() => { if (!controller.signal.aborted && epoch === detailEpoch.current) setDetail({ status: "loading" }); });
    void client.listing(location.listingId, { signal: controller.signal }).then((outcome) => {
      if (controller.signal.aborted || epoch !== detailEpoch.current) return;
      if (outcome.ok && outcome.data.results[0]) { ensureCatalogForResponse(outcome.data); setDetail({ status: "ready", response: outcome.data, result: outcome.data.results[0] }); }
      else setDetail({ status: "error", code: outcome.ok ? "invalid_response" : outcome.code });
    });
    return () => controller.abort();
  }, [detailRetry, enabled, ensureCatalogForResponse, location.listingId, screen]);

  const canReadFavorite = useCallback((listingId: ListingId) => (
    enabled && getHashSnapshot() === "#saved" && getOnlineSnapshot() && favorites.getSnapshot().listingIds.includes(listingId)
  ), [enabled, favorites]);

  const acceptSavedRead = useCallback((listingId: ListingId, outcome: DemoClientOutcomeV2) => {
    savedReads.current.set(listingId, outcome);
    setSavedDetails(new Map(savedReads.current));
    if (outcome.ok) ensureCatalogForResponse(outcome.data);
  }, [ensureCatalogForResponse]);

  useEffect(() => {
    const reads = savedReads.current;
    return () => {
      for (const read of reads.values()) if (read instanceof AbortController) read.abort();
      reads.clear();
    };
  }, []);

  useEffect(() => {
    const ids = screen === "saved" && enabled && online ? favoriteSnapshot.listingIds : [];
    const reads = savedReads.current;
    let pruned = false;
    for (const [id, read] of reads) {
      if (ids.includes(id)) continue;
      if (read instanceof AbortController) read.abort();
      reads.delete(id);
      pruned = true;
    }
    const controller = new AbortController();
    if (pruned) queueMicrotask(() => {
      if (!controller.signal.aborted) setSavedDetails(new Map(reads));
    });
    void loadSavedDetailsV2(savedReader, ids.filter((id) => !reads.has(id)), {
      signal: controller.signal,
      onItem({ listingId, outcome }) {
        if (canReadFavorite(listingId)) acceptSavedRead(listingId, outcome);
      },
    });
    return () => controller.abort();
  }, [acceptSavedRead, canReadFavorite, enabled, favoriteSnapshot.listingIds, online, savedReader, screen]);

  async function retrySavedRead(listingId: ListingId, trigger: HTMLButtonElement) {
    const reads = savedReads.current;
    if (!canReadFavorite(listingId) || !canRetrySavedRead(reads.get(listingId))) return;
    const controller = new AbortController();
    reads.set(listingId, controller);
    setSavedDetails(new Map(reads));
    const outcome = await savedReader.listing(listingId, { signal: controller.signal });
    if (reads.get(listingId) !== controller || !canReadFavorite(listingId)) return;
    const index = favorites.getSnapshot().listingIds.indexOf(listingId);
    if (!outcome.ok && !canRetrySavedRead(outcome) && document.activeElement === trigger) {
      document.getElementById(`demo-saved-remove-${index}`)?.focus({ preventScroll: true });
    }
    acceptSavedRead(listingId, outcome);
    const position = index + 1;
    setAnnouncement(outcome.ok ? `Détail du favori ${position} chargé.` : `Détail du favori ${position} indisponible.`);
  }

  useEffect(() => {
    if (catalog.status !== "ready") return;
    if (response !== undefined) ensureCatalogForResponse(response);
    if (detail.status === "ready") ensureCatalogForResponse(detail.response);
    for (const outcome of savedDetails.values()) if (!(outcome instanceof AbortController) && outcome.ok) ensureCatalogForResponse(outcome.data);
  }, [catalog, detail, ensureCatalogForResponse, response, savedDetails]);

  useEffect(() => () => {
    searchAbort.current?.abort(); detailAbort.current?.abort(); catalogAbort.current?.abort(); comparisonLinkAbort.current?.abort();
    if (comparisonLinkSlowTimer.current !== undefined) window.clearTimeout(comparisonLinkSlowTimer.current);
    if (comparisonLinkDeadlineTimer.current !== undefined) window.clearTimeout(comparisonLinkDeadlineTimer.current);
    comparisonLinkEpoch.current += 1;
    comparisonLinkLoading.current = false;
  }, []);

  const focusAfterRender = useCallback((id: string) => {
    window.requestAnimationFrame(() => window.requestAnimationFrame(() => document.getElementById(id)?.focus()));
  }, []);

  const runSearch = useCallback(async (query: DemoSearchQueryV2 | DemoSearchQueryV3, append: boolean, focusAfter?: "refresh" | "results-sort") => {
    if (getHashSnapshot() !== hash) return;
    if ((query.makeId !== undefined || query.modelId !== undefined) && catalogStateRef.current.status !== "ready") { navigate("search"); return; }
    // A refresh keeps the accepted pages until its replacement passes the request guards.
    const refreshing = focusAfter === "refresh";
    const pageToken = append ? pagination.beginNext() : refreshing ? undefined : pagination.beginSearch();
    if (append && pageToken === undefined) return;
    if (!append) {
      comparisonReturnPending.current = false;
      setComparisonIds([]);
      if (!refreshing) setAcceptedCriteria(undefined);
      setSaveSearchOpen(false);
      setSaveSearchName("");
      setSaveSearchError(undefined);
    }
    const commonQuery = {
      schemaVersion: query.schemaVersion,
      sort: query.sort,
      ...(query.priceMaxMinor === undefined ? {} : { priceMaxMinor: query.priceMaxMinor }),
      ...(query.mileageMaxKm === undefined ? {} : { mileageMaxKm: query.mileageMaxKm }),
      ...(query.makeId === undefined ? {} : { makeId: query.makeId }),
      ...(query.modelId === undefined ? {} : { modelId: query.modelId }),
      ...(query.firstRegistrationYear === undefined ? {} : { firstRegistrationYear: query.firstRegistrationYear }),
      ...(pageToken?.cursor === undefined ? {} : { cursor: pageToken.cursor }),
    };
    const requestedQuery: DemoSearchQueryV2 | DemoSearchQueryV3 = query.schemaVersion === 3
      ? { ...commonQuery, schemaVersion: 3, ...(query.text === undefined ? {} : { text: query.text }) }
      : { ...commonQuery, schemaVersion: 2 };
    const controller = new AbortController();
    searchAbort.current?.abort(); searchAbort.current = controller;
    searchOriginHash.current = hash;
    const epoch = ++searchEpoch.current;
    if (append) setLoadingMore(true); else setLoading(true);
    setSearchError(undefined); setPageFailure(false); setSlow(false);
    const slowTimer = window.setTimeout(() => { if (!controller.signal.aborted && epoch === searchEpoch.current) setSlow(true); }, 750);
    const outcome = await client.search(requestedQuery, { signal: controller.signal });
    window.clearTimeout(slowTimer);
    if (controller.signal.aborted
      || epoch !== searchEpoch.current
      || getHashSnapshot() !== hash
      || (focusAfter === "results-sort" && (window.location.hash !== "#results" || resultsSortQueryRef.current !== query))) return;
    searchAbort.current = undefined;
    setSlow(false); if (append) setLoadingMore(false); else setLoading(false);
    if (!outcome.ok) {
      if (append && pageToken && outcome.code === "invalid_cursor") pagination.rejectNext(pageToken);
      setPageFailure(append);
      setSearchError(outcome.code);
      if (append || refreshing) focusAfterRender("demo-page-retry");
      else if (focusAfter === "results-sort") focusAfterRender("demo-results-sort-retry");
      return;
    }
    const accepted = append && pageToken
      ? pagination.acceptNext(pageToken, outcome.data)
      : pagination.acceptFirst(pageToken ?? pagination.beginSearch(), outcome.data);
    if (!accepted.ok) {
      setPageFailure(append);
      setSearchError(accepted.code);
      if (append || refreshing) focusAfterRender("demo-page-retry");
      else if (focusAfter === "results-sort") focusAfterRender("demo-results-sort-retry");
      return;
    }
    const next = accepted.data;
    ensureCatalogForResponse(next);
    if (append) pendingResponseFocus.current = next.nextCursor ? "demo-load-more" : `demo-result-open-${appendStartIndex.current}`;
    else if (focusAfter === "refresh" || focusAfter === "results-sort") pendingResponseFocus.current = "demo-screen-title";
    setResponse(next);
    if (!append) {
      detailOrigins.clear();
      setResultSetKey(crypto.randomUUID());
      setAcceptedCriteria(captureSavedSearchCriteria(requestedQuery, next, outcome.receivedAt));
    }
    if (focusAfter === "results-sort") {
      resultsSortQueryRef.current = undefined;
      setResultsSortQuery(undefined);
    }
    recordAnalyticsEvent({ eventName: "results_shown", screen: "results", outcome: outcomeForResponse(next) });
    if (!append && focusAfter !== "refresh") navigate("results");
  }, [detailOrigins, ensureCatalogForResponse, focusAfterRender, hash, navigate, pagination]);

  function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    invalidateSearchRefinement();
    setLinkedCriteriaNotice(undefined);
    const parsed = parseFilterInputV3({ priceMaxEUR: price, mileageMaxKm: mileage, sort, text, makeId, modelId, firstRegistrationYear });
    if (!parsed.ok) {
      const message = parsed.code === "invalid_text" ? "Utilisez de 1 à 8 mots simples de marque ou de modèle fictifs, sans caractère de contrôle." : "Vérifiez cette valeur avant de rechercher.";
      setFieldError({ field: parsed.field, message });
      window.requestAnimationFrame(() => document.getElementById(`demo-${parsed.field}`)?.focus());
      return;
    }
    setFieldError(undefined); setResponse(undefined); setAcceptedCriteria(undefined); lastQuery.current = parsed.query;
    recordAnalyticsEvent({ eventName: "search_submitted", screen: "search", outcome: "success" });
    void runSearch(parsed.query, false);
  }

  function resetFilters() {
    invalidateSearchRefinement();
    setLinkedCriteriaNotice(undefined);
    setText(""); setPrice(""); setMileage(""); setMakeId(""); setModelId(""); setFirstRegistrationYear(""); setSort("listing_asc"); setFieldError(undefined);
    setAnnouncement("Les critères ont été réinitialisés.");
  }

  function removeAcceptedCriterion(criterion: SearchCriterion) {
    if (screen !== "results" || hash !== "#results" || window.location.hash !== "#results" || acceptedCriteria === undefined || response === undefined || loading || loadingMore) return;
    const input = removeSearchCriterion(acceptedCriteria, criterion, catalog.status === "ready" ? catalog.data : undefined);
    if (input === undefined) {
      setAnnouncement("Ce critère ne peut pas être ajusté avec le catalogue actuel.");
      return;
    }
    const context = Object.freeze<SearchRefinementContext>({
      criterion,
      previousDraft: Object.freeze({ text, priceMaxEUR: price, mileageMaxKm: mileage, makeId, modelId, firstRegistrationYear, sort, advanced, ...(fieldError === undefined ? {} : { fieldError }) }),
      acceptedCriteria,
      response,
      catalog,
      sourceHash: hash,
      awaitingSearch: true,
    });
    updateSearchRefinement(context);
    setText(input.text); setPrice(input.priceMaxEUR); setMileage(input.mileageMaxKm); setMakeId(input.makeId); setModelId(input.modelId);
    setFirstRegistrationYear(input.firstRegistrationYear); setSort(input.sort); setFieldError(undefined);
    setAdvanced(input.mileageMaxKm !== "" || input.makeId !== "" || input.modelId !== "" || input.firstRegistrationYear !== "" || input.sort !== "listing_asc");
    setLinkedCriteriaNotice(undefined);
    const removed = criterion === "makeId" && acceptedCriteria.query.modelId !== undefined
      ? "La marque et son modèle ont été retirés."
      : criterion === "text" ? "Les mots ont été retirés."
        : criterion === "makeId" ? "La marque a été retirée."
          : criterion === "modelId" ? "Le modèle a été retiré."
            : criterion === "firstRegistrationYear" ? "La première immatriculation fictive a été retirée."
              : criterion === "priceMaxMinor" ? "Le budget maximum a été retiré."
                : "Le kilométrage maximum a été retiré.";
    setAnnouncement(`${removed} Vérifiez les critères, puis lancez la recherche.`);
    navigate("search");
  }

  function cancelSearchRefinement() {
    const current = searchRefinementRef.current;
    if (current === undefined) return;
    const authorityIsCurrent = screen === "search"
      && hash === "#search"
      && window.location.hash === "#search"
      && current.acceptedCriteria === acceptedCriteria
      && current.response === response
      && current.catalog === catalog;
    if (!authorityIsCurrent) {
      invalidateSearchRefinement();
      setAnnouncement("L’ajustement ne peut plus être annulé, car les résultats ou le catalogue ont changé.");
      return;
    }
    const draft = current.previousDraft;
    updateSearchRefinement(undefined);
    setText(draft.text); setPrice(draft.priceMaxEUR); setMileage(draft.mileageMaxKm); setMakeId(draft.makeId); setModelId(draft.modelId);
    setFirstRegistrationYear(draft.firstRegistrationYear); setSort(draft.sort); setAdvanced(draft.advanced); setFieldError(draft.fieldError);
    setLinkedCriteriaNotice(undefined);
    setAnnouncement("L’ajustement a été annulé. Les résultats et votre brouillon précédent sont inchangés.");
    navigate("results");
    focusAfterRender(`demo-remove-${current.criterion}`);
  }

  function loadMore() {
    if (!response?.nextCursor || !lastQuery.current || loading || loadingMore) return;
    appendStartIndex.current = response.results.length;
    recordAnalyticsEvent({ eventName: "retry_clicked", screen: "results", outcome: outcomeForResponse(response) });
    void runSearch(lastQuery.current, true);
  }

  function retrySearch() {
    if (!lastQuery.current) { navigate("search"); return; }
    recordAnalyticsEvent({ eventName: "retry_clicked", screen: "results", outcome: searchError === "offline" ? "offline" : "error" });
    void runSearch(lastQuery.current, false, screen === "results" ? "refresh" : undefined);
  }

  function applyResultsSort(nextSort: DemoSearchSort) {
    if (resultsSortQueryRef.current !== undefined || acceptedCriteria === undefined || response === undefined || loading || loadingMore || nextSort === acceptedCriteria.query.sort) return;
    const hasIdentity = acceptedCriteria.query.makeId !== undefined || acceptedCriteria.query.modelId !== undefined;
    if (hasIdentity && (catalog.status !== "ready" || responseCatalog === undefined)) return;
    const query = Object.freeze({ ...acceptedCriteria.query, sort: nextSort }) as DemoSearchQueryV2 | DemoSearchQueryV3;
    setSort(nextSort);
    lastQuery.current = query;
    resultsSortQueryRef.current = query;
    setResultsSortQuery(query);
    recordAnalyticsEvent({ eventName: "search_submitted", screen: "results", outcome: "success" });
    if (!online) {
      setComparisonIds([]);
      setAcceptedCriteria(undefined);
      setSaveSearchOpen(false);
      setSaveSearchName("");
      setSaveSearchError(undefined);
      setSearchError("offline");
      setPageFailure(false);
      setLoading(false);
      setLoadingMore(false);
      setSlow(false);
      focusAfterRender("demo-results-sort-retry");
      return;
    }
    void runSearch(query, false, "results-sort");
  }

  function retryResultsSort() {
    const query = resultsSortQueryRef.current;
    if (query === undefined || loading || loadingMore) return;
    recordAnalyticsEvent({ eventName: "retry_clicked", screen: "results", outcome: searchError === "offline" ? "offline" : "error" });
    void runSearch(query, false, "results-sort");
  }

  function refreshProjection() {
    if (!lastQuery.current || loading || loadingMore) return;
    recordAnalyticsEvent({ eventName: "retry_clicked", screen: "results", outcome: response ? outcomeForResponse(response) : "error" });
    void runSearch(lastQuery.current, false, "refresh");
  }

  function toggleSaved(listingId: ListingId, sourceScreen: DemoAnalyticsScreen) {
    const saved = favoriteSnapshot.listingIds.includes(listingId);
    if (saved && sourceScreen === "saved") removedFavoriteIndex.current = favoriteSnapshot.listingIds.indexOf(listingId);
    const changed = saved ? favorites.remove(listingId) : favorites.add(listingId);
    if (!changed) return;
    setAnnouncement(saved ? "Favori retiré. Vous pouvez annuler cette action." : "Ajouté aux favoris.");
    if (saved && sourceScreen === "saved") focusAfterRender("demo-favorite-undo");
    recordAnalyticsEvent({ eventName: saved ? "favorite_removed" : "favorite_added", screen: sourceScreen, outcome: "success" });
  }

  function undoFavorite() {
    if (!favorites.undo()) return;
    setAnnouncement("Le favori a été restauré à sa position précédente.");
    const restoredIndex = removedFavoriteIndex.current;
    if (restoredIndex !== undefined) focusAfterRender(`demo-saved-remove-${restoredIndex}`);
    recordAnalyticsEvent({ eventName: "favorite_undone", screen: "saved", outcome: "success" });
  }

  function openSaveSearch() {
    setSaveSearchOpen(true);
    setSaveSearchName("");
    setSaveSearchError(undefined);
    focusAfterRender("demo-saved-search-name");
  }

  function cancelSaveSearch() {
    setSaveSearchOpen(false);
    setSaveSearchName("");
    setSaveSearchError(undefined);
    focusAfterRender("demo-save-search-start");
  }

  function submitSavedSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (acceptedCriteria === undefined || loadingMore) return;
    const result = savedSearches.add(saveSearchName, acceptedCriteria);
    if (!result.ok) {
      setSaveSearchError(result.reason);
      if (result.reason === "invalid") focusAfterRender("demo-saved-search-name");
      return;
    }
    setSaveSearchOpen(false);
    setSaveSearchName("");
    setSaveSearchError(undefined);
    setAnnouncement(savedSearches.getSnapshot().storageStatus === "persisted" ? "Recherche enregistrée sur cet appareil." : "Recherche conservée pour cette session.");
    focusAfterRender("demo-save-search-start");
    recordAnalyticsEvent({ eventName: "saved_search_added", screen: "results", outcome: "success" });
  }

  function viewSavedSearches(index?: number) {
    navigate("saved");
    focusAfterRender(index === undefined ? "demo-saved-searches-title" : `demo-saved-search-name-${index}`);
  }

  function restoreSearchCriteria(criteria: SavedSearchCriteria, omitIdentity: boolean, message: string): boolean {
    invalidateSearchRefinement();
    const input = savedSearchToFilterInput(criteria, catalogStateRef.current.status === "ready" ? catalogStateRef.current.data : undefined, omitIdentity);
    if (input === undefined) {
      setAnnouncement("La marque ou le modèle enregistré n’est pas disponible. Choisissez le chargement sans identité.");
      return false;
    }
    searchAbort.current?.abort();
    searchAbort.current = undefined;
    searchEpoch.current += 1;
    pagination.beginSearch();
    comparisonReturnPending.current = false;
    setComparisonIds([]);
    pendingResponseFocus.current = undefined;
    resultsReturnIndex.current = undefined;
    setLoading(false); setLoadingMore(false); setSlow(false); setSearchError(undefined); setPageFailure(false);
    setResponse(undefined); setAcceptedCriteria(undefined); lastQuery.current = undefined;
    setText(input.text); setPrice(input.priceMaxEUR); setMileage(input.mileageMaxKm); setMakeId(input.makeId); setModelId(input.modelId);
    setFirstRegistrationYear(input.firstRegistrationYear); setSort(input.sort); setFieldError(undefined);
    setAdvanced(input.mileageMaxKm !== "" || input.makeId !== "" || input.modelId !== "" || input.firstRegistrationYear !== "" || input.sort !== "listing_asc");
    setSaveSearchOpen(false); setSaveSearchName(""); setSaveSearchError(undefined);
    setLinkedCriteriaNotice(undefined);
    setAnnouncement(message);
    navigate("search");
    return true;
  }

  function loadSavedSearch(search: SavedSearch, omitIdentity: boolean) {
    const message = omitIdentity
      ? `Les critères de « ${search.name} » sont prêts sans marque ni modèle. Lancez la recherche lorsque vous le souhaitez.`
      : `Les critères de « ${search.name} » sont prêts. Lancez la recherche lorsque vous le souhaitez.`;
    if (restoreSearchCriteria(search.criteria, omitIdentity, message)) recordAnalyticsEvent({ eventName: "saved_search_restored", screen: "saved", outcome: "success" });
  }

  function loadLinkedSearch(criteria: SavedSearchCriteria, omitIdentity: boolean) {
    if (!enabled || window.location.hash !== sharedHash) return;
    const message = omitIdentity
      ? "Critères reçus chargés sans marque ni modèle. Vérifiez-les, puis lancez la recherche."
      : "Critères reçus chargés. Vérifiez-les, puis lancez la recherche.";
    if (restoreSearchCriteria(criteria, omitIdentity, message)) {
      setLinkedCriteriaNotice(message);
      recordAnalyticsEvent({ eventName: "search_link_loaded", screen: "shared", outcome: "success" });
    }
  }

  async function loadLinkedComparison() {
    if (!enabled || receivedComparisonHash === undefined || window.location.hash !== receivedComparisonHash || decodedComparisonLink.status !== "valid" || comparisonLinkLoading.current) return;
    saveComparisonAuthorityRef.current = undefined;
    comparisonLinkLoading.current = true;
    const rawHash = receivedComparisonHash;
    const requestedIds = decodedComparisonLink.listingIds;
    const controller = new AbortController();
    comparisonLinkAbort.current?.abort();
    comparisonLinkAbort.current = controller;
    const epoch = ++comparisonLinkEpoch.current;
    let deadlineReached = false;
    setComparisonLinkSlow(false);
    setComparisonLinkState({ rawHash, load: { status: "loading", slots: comparisonSlots(requestedIds.length, "loading", "Lecture en cours…") } });
    const slowTimer = window.setTimeout(() => {
      if (!controller.signal.aborted && epoch === comparisonLinkEpoch.current && window.location.hash === rawHash) setComparisonLinkSlow(true);
    }, 750);
    const deadline = window.setTimeout(() => { deadlineReached = true; controller.abort(); }, 15_000);
    comparisonLinkSlowTimer.current = slowTimer;
    comparisonLinkDeadlineTimer.current = deadline;
    let items: readonly SavedDetailResultV2[];
    try {
      items = await loadSavedDetailsV2(client, requestedIds, {
        signal: controller.signal,
        onItem(item, index) {
          if (epoch !== comparisonLinkEpoch.current || window.location.hash !== rawHash) return;
          setComparisonLinkState((current) => {
            if (current.rawHash !== rawHash || current.load.status !== "loading") return current;
            const slots = [...current.load.slots];
            slots[index] = Object.freeze(item.outcome.ok
              ? { status: "ready" as const, message: "Lecture reçue." }
              : { status: "error" as const, message: item.outcome.code === "not_found" ? "Publication introuvable dans cette lecture." : item.outcome.code === "offline" ? "Lecture impossible hors connexion." : "Lecture indisponible." });
            return { rawHash, load: { status: "loading", slots: Object.freeze(slots) } };
          });
        },
      });
    } catch (error) {
      // Expected network/protocol failures are structured client outcomes.
      // Programming failures must remain observable, never become an empty batch.
      controller.abort();
      throw error;
    } finally {
      window.clearTimeout(slowTimer);
      window.clearTimeout(deadline);
      if (comparisonLinkSlowTimer.current === slowTimer) comparisonLinkSlowTimer.current = undefined;
      if (comparisonLinkDeadlineTimer.current === deadline) comparisonLinkDeadlineTimer.current = undefined;
      if (epoch === comparisonLinkEpoch.current) {
        comparisonLinkLoading.current = false;
        setComparisonLinkSlow(false);
      }
      if (comparisonLinkAbort.current === controller) comparisonLinkAbort.current = undefined;
    }
    if (epoch !== comparisonLinkEpoch.current || window.location.hash !== rawHash) return;

    const itemsById = new Map(items.map((item) => [item.listingId, item]));
    const slots = Object.freeze(requestedIds.map((listingId) => {
      const item = itemsById.get(listingId);
      if (item?.outcome.ok) return Object.freeze({ status: "ready" as const, message: "Lecture reçue." });
      if (item !== undefined && !item.outcome.ok) {
        const message = item.outcome.code === "not_found"
          ? "Publication introuvable dans cette lecture."
          : item.outcome.code === "offline"
            ? "Lecture impossible hors connexion."
            : item.outcome.code === "cancelled"
              ? "La lecture a dépassé le délai autorisé."
              : "Lecture indisponible.";
        return Object.freeze({ status: "error" as const, message });
      }
      return Object.freeze({ status: "error" as const, message: deadlineReached ? "La lecture a dépassé le délai autorisé." : "Aucune lecture valide n’a été reçue." });
    }));
    const resolution = resolveComparisonBundle(requestedIds, items);
    const load: ComparisonLinkLoadState = resolution.status === "ready"
      ? { status: "ready", slots, entries: resolution.entries, responses: resolution.responses }
      : { status: resolution.status, slots };
    setComparisonLinkState({ rawHash, load });
    recordAnalyticsEvent({ eventName: "comparison_link_loaded", screen: "received-comparison", outcome: resolution.status === "ready" ? "success" : "error" });
  }

  function removeSavedSearch(search: SavedSearch, index: number) {
    if (!savedSearches.remove(getSavedSearchKey(search.criteria))) return;
    removedSavedSearchIndex.current = index;
    setAnnouncement("Recherche enregistrée supprimée. Vous pouvez annuler cette action.");
    focusAfterRender("demo-saved-search-undo");
    recordAnalyticsEvent({ eventName: "saved_search_removed", screen: "saved", outcome: "success" });
  }

  function undoSavedSearch() {
    if (savedSearches.undo() === undefined) return;
    setAnnouncement("La recherche enregistrée a été restaurée à sa position précédente.");
    const restoredIndex = removedSavedSearchIndex.current;
    if (restoredIndex !== undefined) focusAfterRender(`demo-saved-search-remove-${restoredIndex}`);
    recordAnalyticsEvent({ eventName: "saved_search_undone", screen: "saved", outcome: "success" });
  }

  function armSavedSearchReset() {
    setSavedSearchResetToken(savedSearches.getSnapshot());
    setSavedSearchResetArmed(true);
    focusAfterRender("demo-saved-search-reset-confirm");
  }

  function cancelSavedSearchReset() {
    setSavedSearchResetToken(undefined);
    setSavedSearchResetArmed(false);
    focusAfterRender("demo-saved-search-reset-start");
  }

  function confirmSavedSearchReset() {
    if (savedSearchResetToken !== savedSearches.getSnapshot()) {
      setSavedSearchResetToken(undefined);
      setSavedSearchResetArmed(false);
      setAnnouncement("Les recherches enregistrées ont changé. La confirmation a été annulée.");
      focusAfterRender("demo-saved-search-reset-start");
      return;
    }
    const result = savedSearches.reset();
    if (!result.ok) {
      setSavedSearchResetToken(undefined);
      setSavedSearchResetArmed(false);
      setAnnouncement("La réinitialisation a été annulée car les données enregistrées ont changé.");
      focusAfterRender("demo-saved-search-reset-start");
      return;
    }
    setSavedSearchResetToken(undefined);
    setSavedSearchResetArmed(false);
    setAnnouncement(result.scope === "session" ? "Les recherches de cette session ont été effacées." : "Les recherches enregistrées dans ce navigateur ont été effacées.");
    focusAfterRender("demo-saved-searches-title");
  }

  function focusSavedSearchRename(key: string, rawHash: string, select = false, expectedDraft?: SavedSearchRenameDraft) {
    renameFocusGeneration.current += 1;
    const focusGeneration = renameFocusGeneration.current;
    window.requestAnimationFrame(() => window.requestAnimationFrame(() => {
      if (renameFocusGeneration.current !== focusGeneration || window.location.hash !== rawHash || (enabled && parseLocation(window.location.hash).screen !== "saved")) return;
      if (select) {
        if (savedSearchRenameDraftRef.current !== expectedDraft || savedComparisonRenameDraftRef.current !== undefined) return;
        const input = document.getElementById("demo-rename-search-name") as HTMLInputElement | null;
        input?.focus();
        input?.select();
        return;
      }
      if (savedSearchRenameDraftRef.current !== undefined || savedComparisonRenameDraftRef.current !== undefined) return;
      const current = savedSearches.getSnapshot();
      const index = current.searches.findIndex((search) => getSavedSearchKey(search.criteria) === key);
      const rename = index < 0 ? null : document.getElementById(`demo-saved-search-rename-${index}`) as HTMLButtonElement | null;
      const target = rename?.disabled === false
        ? rename
        : document.getElementById("demo-saved-searches-title") ?? document.getElementById("demo-screen-title");
      target?.focus();
    }));
  }

  function startSavedSearchRename(search: SavedSearch) {
    if (enabled && parseLocation(window.location.hash).screen !== "saved") return;
    renameFocusGeneration.current += 1;
    savedComparisonRenameDraftRef.current = undefined;
    setSavedComparisonRenameDraft(undefined);
    savedSearches.reconcileStorageEvent({ key: savedSearches.storageKey, newValue: null });
    const current = savedSearches.getSnapshot();
    const key = getSavedSearchKey(search.criteria);
    const stored = current.searches.find((candidate) => getSavedSearchKey(candidate.criteria) === key && candidate.name === search.name);
    if (stored === undefined || current.storageStatus === "unhydrated" || current.storageStatus === "corrupt" || current.storageStatus === "future") {
      setAnnouncement("Cette recherche a changé ou ne peut pas être renommée. La liste a été actualisée.");
      focusSavedSearchRename(key, window.location.hash);
      return;
    }
    const draft: SavedSearchRenameDraft = {
      key,
      expectedSnapshot: current,
      rawHash: window.location.hash,
      name: stored.name,
    };
    savedSearchRenameDraftRef.current = draft;
    setSavedSearchRenameDraft(draft);
    focusSavedSearchRename(key, draft.rawHash, true, draft);
  }

  function changeSavedSearchRename(name: string) {
    const draft = savedSearchRenameDraftRef.current;
    if (draft === undefined) return;
    const next = { ...draft, name, error: undefined };
    savedSearchRenameDraftRef.current = next;
    setSavedSearchRenameDraft(next);
  }

  function cancelSavedSearchRename() {
    const draft = savedSearchRenameDraftRef.current;
    if (draft === undefined) return;
    savedSearchRenameDraftRef.current = undefined;
    setSavedSearchRenameDraft(undefined);
    focusSavedSearchRename(draft.key, draft.rawHash);
  }

  function submitSavedSearchRename() {
    const draft = savedSearchRenameDraftRef.current;
    if (draft === undefined) return;
    renameFocusGeneration.current += 1;
    if (screen !== "saved" || window.location.hash !== draft.rawHash || (enabled && parseLocation(window.location.hash).screen !== "saved")) {
      savedSearchRenameDraftRef.current = undefined;
      setSavedSearchRenameDraft(undefined);
      return;
    }
    const result = (() => {
      savedSearchRenameCommit.current = true;
      try {
        return savedSearches.rename(draft.key, draft.name, draft.expectedSnapshot);
      } finally {
        savedSearchRenameCommit.current = false;
      }
    })();
    if (!result.ok && result.reason === "invalid") {
      const invalidDraft = { ...draft, error: "invalid" as const };
      savedSearchRenameDraftRef.current = invalidDraft;
      setSavedSearchRenameDraft(invalidDraft);
      focusSavedSearchRename(draft.key, draft.rawHash, true, invalidDraft);
      return;
    }
    savedSearchRenameDraftRef.current = undefined;
    setSavedSearchRenameDraft(undefined);
    if (!result.ok) {
      setAnnouncement(result.reason === "readonly"
        ? "Le renommage a été annulé car ces recherches sont maintenant en lecture seule."
        : "Le renommage a été annulé car les recherches enregistrées ont changé.");
      focusSavedSearchRename(draft.key, draft.rawHash);
      return;
    }
    if (result.outcome === "renamed") {
      const status = savedSearches.getSnapshot().storageStatus;
      setAnnouncement(status === "persisted" ? "Recherche renommée sur cet appareil." : "Recherche renommée pour cette session.");
      recordAnalyticsEvent({ eventName: "saved_search_renamed", screen: "saved", outcome: "success" });
    } else {
      setAnnouncement("Le nom de la recherche est inchangé.");
    }
    focusSavedSearchRename(draft.key, draft.rawHash);
  }

  function saveComparison(name: string, fragment: string, sourceScreen: "compare" | "received-comparison"): SaveComparisonResult {
    const authority = saveComparisonAuthorityRef.current;
    if (!enabled || authority?.screen !== sourceScreen || authority.fragment !== fragment || authority.rawHash !== window.location.hash) return "stale";
    const result = savedComparisons.add(name, fragment);
    return result.ok ? "saved" : result.reason;
  }

  function announceSavedComparison(sourceScreen: "compare" | "received-comparison") {
    const status = savedComparisons.getSnapshot().storageStatus;
    setAnnouncement(status === "persisted" ? "Comparaison enregistrée sur cet appareil." : "Comparaison conservée pour cette session.");
    recordAnalyticsEvent({ eventName: "saved_comparison_added", screen: sourceScreen, outcome: "success" });
  }

  function viewSavedComparisons(index?: number) {
    navigate("saved");
    focusAfterRender(index === undefined ? "demo-saved-comparisons-title" : `demo-saved-comparison-name-${index}`);
  }

  function focusSavedComparisonRename(fragment: string, rawHash: string, select = false, expectedDraft?: SavedComparisonRenameDraft) {
    renameFocusGeneration.current += 1;
    const focusGeneration = renameFocusGeneration.current;
    window.requestAnimationFrame(() => window.requestAnimationFrame(() => {
      if (renameFocusGeneration.current !== focusGeneration || window.location.hash !== rawHash || (enabled && parseLocation(window.location.hash).screen !== "saved")) return;
      if (select) {
        if (savedComparisonRenameDraftRef.current !== expectedDraft || savedSearchRenameDraftRef.current !== undefined) return;
        const input = document.getElementById("demo-rename-comparison-name") as HTMLInputElement | null;
        input?.focus();
        input?.select();
        return;
      }
      if (savedSearchRenameDraftRef.current !== undefined || savedComparisonRenameDraftRef.current !== undefined) return;
      const current = savedComparisons.getSnapshot();
      const index = current.comparisons.findIndex((comparison) => comparison.fragment === fragment);
      const rename = index < 0 ? null : document.getElementById(`demo-saved-comparison-rename-${index}`) as HTMLButtonElement | null;
      const target = rename?.disabled === false
        ? rename
        : document.getElementById("demo-saved-comparisons-title") ?? document.getElementById("demo-screen-title");
      target?.focus();
    }));
  }

  function startSavedComparisonRename(comparison: SavedComparison) {
    if (enabled && parseLocation(window.location.hash).screen !== "saved") return;
    renameFocusGeneration.current += 1;
    savedSearchRenameDraftRef.current = undefined;
    setSavedSearchRenameDraft(undefined);
    savedComparisons.reconcileStorageEvent({ key: savedComparisons.storageKey, newValue: null });
    const current = savedComparisons.getSnapshot();
    const stored = current.comparisons.find((candidate) => candidate.fragment === comparison.fragment && candidate.name === comparison.name);
    if (stored === undefined || current.storageStatus === "unhydrated" || current.storageStatus === "corrupt" || current.storageStatus === "future") {
      setAnnouncement("Cette comparaison a changé ou ne peut pas être renommée. La liste a été actualisée.");
      focusSavedComparisonRename(comparison.fragment, window.location.hash);
      return;
    }
    const draft: SavedComparisonRenameDraft = {
      fragment: stored.fragment,
      expectedSnapshot: current,
      rawHash: window.location.hash,
      name: stored.name,
    };
    savedComparisonRenameDraftRef.current = draft;
    setSavedComparisonRenameDraft(draft);
    focusSavedComparisonRename(stored.fragment, draft.rawHash, true, draft);
  }

  function changeSavedComparisonRename(name: string) {
    const draft = savedComparisonRenameDraftRef.current;
    if (draft === undefined) return;
    const next = { ...draft, name, error: undefined };
    savedComparisonRenameDraftRef.current = next;
    setSavedComparisonRenameDraft(next);
  }

  function cancelSavedComparisonRename() {
    const draft = savedComparisonRenameDraftRef.current;
    if (draft === undefined) return;
    savedComparisonRenameDraftRef.current = undefined;
    setSavedComparisonRenameDraft(undefined);
    focusSavedComparisonRename(draft.fragment, draft.rawHash);
  }

  function submitSavedComparisonRename() {
    const draft = savedComparisonRenameDraftRef.current;
    if (draft === undefined) return;
    renameFocusGeneration.current += 1;
    if (screen !== "saved" || window.location.hash !== draft.rawHash || (enabled && parseLocation(window.location.hash).screen !== "saved")) {
      savedComparisonRenameDraftRef.current = undefined;
      setSavedComparisonRenameDraft(undefined);
      return;
    }
    const result = (() => {
      savedComparisonRenameCommit.current = true;
      try {
        return savedComparisons.rename(draft.fragment, draft.name, draft.expectedSnapshot);
      } finally {
        savedComparisonRenameCommit.current = false;
      }
    })();
    if (!result.ok && result.reason === "invalid") {
      const invalidDraft = { ...draft, error: "invalid" as const };
      savedComparisonRenameDraftRef.current = invalidDraft;
      setSavedComparisonRenameDraft(invalidDraft);
      focusSavedComparisonRename(draft.fragment, draft.rawHash, true, invalidDraft);
      return;
    }
    savedComparisonRenameDraftRef.current = undefined;
    setSavedComparisonRenameDraft(undefined);
    if (!result.ok) {
      setAnnouncement(result.reason === "readonly"
        ? "Le renommage a été annulé car ces comparaisons sont maintenant en lecture seule."
        : "Le renommage a été annulé car les comparaisons enregistrées ont changé.");
      focusSavedComparisonRename(draft.fragment, draft.rawHash);
      return;
    }
    if (result.outcome === "renamed") {
      const status = savedComparisons.getSnapshot().storageStatus;
      setAnnouncement(status === "persisted" ? "Comparaison renommée sur cet appareil." : "Comparaison renommée pour cette session.");
      recordAnalyticsEvent({ eventName: "saved_comparison_renamed", screen: "saved", outcome: "success" });
    } else {
      setAnnouncement("Le nom de la comparaison est inchangé.");
    }
    focusSavedComparisonRename(draft.fragment, draft.rawHash);
  }

  function openSavedComparison(comparison: SavedComparison) {
    savedComparisons.reconcileStorageEvent({ key: savedComparisons.storageKey, newValue: null });
    const current = savedComparisons.getSnapshot();
    if (current.storageStatus === "unhydrated" || current.storageStatus === "corrupt" || current.storageStatus === "future") {
      setAnnouncement("Cette comparaison ne peut pas être ouverte tant que les données enregistrées ne sont pas lisibles et modifiables.");
      return;
    }
    const stored = current.comparisons.find((candidate) => candidate.fragment === comparison.fragment && candidate.name === comparison.name);
    const decoded = stored === undefined ? undefined : decodeComparisonLinkFragment(stored.fragment);
    const canonical = decoded?.status === "valid" ? encodeComparisonLinkFragment(decoded.listingIds) : undefined;
    if (stored === undefined || canonical !== stored.fragment) {
      setAnnouncement("Cette comparaison enregistrée a changé ou n’est plus disponible. La liste a été actualisée.");
      return;
    }
    const origin: SavedComparisonOrigin = { name: stored.name, fragment: stored.fragment, awaitingOpen: true };
    savedComparisonOriginRef.current = origin;
    setSavedComparisonOrigin(origin);
    window.location.hash = stored.fragment;
    recordAnalyticsEvent({ eventName: "saved_comparison_opened", screen: "saved", outcome: "success" });
  }

  function removeSavedComparison(comparison: SavedComparison, index: number) {
    if (!savedComparisons.remove(comparison.fragment)) return;
    removedSavedComparisonIndex.current = index;
    setAnnouncement("Comparaison enregistrée supprimée. Vous pouvez annuler cette action.");
    focusAfterRender("demo-saved-comparison-undo");
    recordAnalyticsEvent({ eventName: "saved_comparison_removed", screen: "saved", outcome: "success" });
  }

  function undoSavedComparison() {
    if (savedComparisons.undo() === undefined) return;
    setAnnouncement("La comparaison enregistrée a été restaurée à sa position précédente.");
    const restoredIndex = removedSavedComparisonIndex.current;
    if (restoredIndex !== undefined) focusAfterRender(`demo-saved-comparison-remove-${restoredIndex}`);
    recordAnalyticsEvent({ eventName: "saved_comparison_undone", screen: "saved", outcome: "success" });
  }

  function armSavedComparisonReset() {
    savedComparisonResetConfirmFocused.current = false;
    const token = savedComparisons.getSnapshot();
    savedComparisonResetArmedRef.current = true;
    savedComparisonResetTokenRef.current = token;
    setSavedComparisonResetToken(token);
    setSavedComparisonResetArmed(true);
    focusAfterRender("demo-saved-comparison-reset-confirm");
  }

  function cancelSavedComparisonReset() {
    savedComparisonResetConfirmFocused.current = false;
    savedComparisonResetArmedRef.current = false;
    savedComparisonResetTokenRef.current = undefined;
    setSavedComparisonResetToken(undefined);
    setSavedComparisonResetArmed(false);
    focusAfterRender("demo-saved-comparison-reset-start");
  }

  function confirmSavedComparisonReset() {
    savedComparisonResetConfirmFocused.current = false;
    savedComparisonResetArmedRef.current = false;
    savedComparisonResetTokenRef.current = undefined;
    if (savedComparisonResetToken !== savedComparisons.getSnapshot()) {
      setSavedComparisonResetToken(undefined);
      setSavedComparisonResetArmed(false);
      setAnnouncement("Les comparaisons enregistrées ont changé. La confirmation a été annulée.");
      focusAfterRender("demo-saved-comparison-reset-start");
      return;
    }
    const result = savedComparisons.reset();
    if (!result.ok) {
      setSavedComparisonResetToken(undefined);
      setSavedComparisonResetArmed(false);
      setAnnouncement("La réinitialisation a été annulée car les données enregistrées ont changé.");
      focusAfterRender("demo-saved-comparison-reset-start");
      return;
    }
    setSavedComparisonResetToken(undefined);
    setSavedComparisonResetArmed(false);
    setAnnouncement(result.scope === "session" ? "Les comparaisons de cette session ont été effacées." : "Les comparaisons enregistrées dans ce navigateur ont été effacées.");
    focusAfterRender(result.scope === "session" ? "demo-screen-title" : "demo-saved-comparisons-title");
  }


  function focusFavoriteResetNotice() {
    const origin = window.location.hash;
    window.requestAnimationFrame(() => {
      if (window.location.hash !== origin) return;
      const target = document.getElementById("demo-favorite-reset-notice")
        ?? document.getElementById("demo-favorites-title")
        ?? document.getElementById("demo-screen-title");
      target?.focus({ preventScroll: true });
      target?.scrollIntoView({ block: "center", behavior: "instant" });
    });
  }

  function armReset() {
    setAnnouncement("");
    setFavoriteResetToken(favoriteSnapshot);
    focusAfterRender("demo-reset-confirm");
  }
  function cancelReset() { setFavoriteResetToken(undefined); focusAfterRender("demo-reset-start"); }
  function confirmReset() {
    if (!favoriteResetToken) return;
    setFavoriteResetToken(undefined);
    if (!favorites.reset(favoriteResetToken)) {
      setAnnouncement(favoriteResetCancelled);
      focusFavoriteResetNotice();
      return;
    }
    setAnnouncement(hasSessionFavorites(favoriteResetToken.storageStatus)
      ? "Les modifications de favoris de cette session ont été effacées."
      : "Les favoris de cette version ont été effacés.");
    focusAfterRender("demo-screen-title");
  }

  function toggleComparison(listingId: string) {
    if (loading) return;
    saveComparisonAuthorityRef.current = undefined;
    const selected = comparisonIds.includes(listingId);
    const next = toggleComparisonSelection(comparisonIds, response, listingId);
    const changed = next.length !== comparisonIds.length || next.some((value, index) => value !== comparisonIds[index]);
    if (!changed) {
      if (!selected) setAnnouncement(`Vous pouvez comparer jusqu’à ${COMPARISON_LIMIT} publications.`);
      return;
    }
    setComparisonIds(next);
    setAnnouncement(selected ? "Publication retirée de la comparaison." : "Publication ajoutée à la comparaison.");
    recordAnalyticsEvent({ eventName: selected ? "comparison_removed" : "comparison_added", screen: "results", outcome: "success" });
  }

  function openComparison() {
    if (loading || comparisonEntries.length < 2) return;
    comparisonReturnPending.current = true;
    recordAnalyticsEvent({ eventName: "comparison_opened", screen: "results", outcome: "success" });
    navigate("compare");
  }

  function returnFromComparison() {
    navigate(response === undefined ? "search" : "results");
  }

  function removeFromComparison(entry: ComparisonEntry) {
    saveComparisonAuthorityRef.current = undefined;
    const position = comparisonEntries.findIndex((candidate) => candidate.result.listingId === entry.result.listingId);
    const nextIds = toggleComparisonSelection(comparisonIds, response, entry.result.listingId);
    const nextEntries = selectComparisonEntries(response, nextIds);
    setComparisonIds(nextIds);
    setAnnouncement("Publication retirée de la comparaison.");
    recordAnalyticsEvent({ eventName: "comparison_removed", screen: "compare", outcome: "success" });
    const nextEntry = nextEntries[position] ?? nextEntries[position - 1];
    focusAfterRender(nextEntry === undefined ? "demo-screen-title" : `demo-comparison-remove-${nextEntry.index}`);
  }

  const effectiveSearch = screen === "results" && response === undefined;
  const storageMessage = storageCopy(favoriteSnapshot.storageStatus);
  const savedSearchStorageMessage = savedSearchStorageCopy(savedSearchSnapshot.storageStatus);
  const savedComparisonStorageMessage = savedComparisonStorageCopy(savedComparisonSnapshot.storageStatus);
  const catalogData = catalog.status === "ready" ? catalog.data : undefined;
  const availableModels = catalogData === undefined || makeId === "" ? [] : modelsForMake(catalogData, makeId);
  const responseCatalog = matchingCatalog(catalogData, response);
  const comparisonEntries = selectComparisonEntries(response, comparisonIds);
  const comparisonLinkLoad = comparisonLinkState.rawHash === receivedComparisonHash
    ? comparisonLinkState.load
    : {
      status: "idle" as const,
      slots: decodedComparisonLink.status === "valid"
        ? comparisonSlots(decodedComparisonLink.listingIds.length, "idle", "Prête à être lue. Aucun détail n’a été chargé.")
        : Object.freeze([]),
    };
  const acceptedSearchKey = acceptedCriteria === undefined ? undefined : getSavedSearchKey(acceptedCriteria);
  const acceptedSearchIndex = acceptedSearchKey === undefined ? -1 : savedSearchSnapshot.searches.findIndex((search) => getSavedSearchKey(search.criteria) === acceptedSearchKey);
  const savedSearchResetActive = savedSearchResetArmed && savedSearchResetToken === savedSearchSnapshot;
  const savedComparisonResetActive = savedComparisonResetArmed && savedComparisonResetToken === savedComparisonSnapshot;
  const allSavedListsEmpty = savedSearchSnapshot.searches.length === 0 && savedComparisonSnapshot.comparisons.length === 0 && favoriteSnapshot.listingIds.length === 0;
  const savedCollectionsHydrating = savedSearchSnapshot.storageStatus === "unhydrated" || savedComparisonSnapshot.storageStatus === "unhydrated" || favoriteSnapshot.storageStatus === "unhydrated";
  const allSavedListsPersisted = savedSearchSnapshot.storageStatus === "persisted" && savedComparisonSnapshot.storageStatus === "persisted" && favoriteSnapshot.storageStatus === "persisted";
  const showAuthoritativeSavedEmpty = allSavedListsEmpty && allSavedListsPersisted;
  const showSavedSections = !savedCollectionsHydrating && (!allSavedListsEmpty || allSavedListsPersisted);
  const favoriteResetPrompt = hasSessionFavorites(favoriteSnapshot.storageStatus)
    ? "Abandonner les modifications de cette session ? Les favoris enregistrés dans le navigateur seront conservés."
    : showSavedSections
      ? "Confirmez la suppression des favoris de cette version de démonstration."
      : "Confirmez la suppression des favoris illisibles de cette version de démonstration.";
  const favoriteResetNotice = announcement === favoriteResetCancelled
    ? <p id="demo-favorite-reset-notice" tabIndex={-1}>{announcement}</p>
    : null;
  const favoriteResetControl = (
    <div className="demo-reset">
      {favoriteResetToken === favoriteSnapshot ? <>
        <p>{favoriteResetPrompt}</p>
        <Button id="demo-reset-confirm" onClick={confirmReset}>Confirmer la réinitialisation</Button>
        <Button variant="secondary" onClick={cancelReset}>Conserver</Button>
      </> : <Button id="demo-reset-start" variant="secondary" onClick={armReset}>Réinitialiser les favoris</Button>}
    </div>
  );
  const savedSearchEmptyCopy = savedSearchSnapshot.storageStatus === "persisted"
    ? "Aucune recherche enregistrée. Vous pouvez en nommer une depuis les résultats."
    : ["session", "quota", "denied"].includes(savedSearchSnapshot.storageStatus)
      ? "Aucune recherche conservée pour cette session."
      : undefined;
  const favoriteEmptyCopy = favoriteSnapshot.storageStatus === "persisted"
    ? "Aucun favori. Ajoutez une publication synthétique depuis les résultats pour la retrouver ici."
    : ["session", "quota", "denied"].includes(favoriteSnapshot.storageStatus)
      ? "Aucun favori conservé pour cette session."
      : undefined;
  const savedComparisonEmptyCopy = savedComparisonSnapshot.storageStatus === "persisted"
    ? "Aucune comparaison enregistrée. Enregistrez-en une depuis une comparaison prête."
    : ["session", "quota", "denied"].includes(savedComparisonSnapshot.storageStatus)
      ? "Aucune comparaison conservée pour cette session."
      : undefined;
  const savedSearchResetIsSession = ["session", "quota", "denied"].includes(savedSearchSnapshot.storageStatus);
  const savedComparisonResetIsSession = ["session", "quota", "denied"].includes(savedComparisonSnapshot.storageStatus);
  const savedComparisonReadOnly = savedComparisonSnapshot.storageStatus === "future" || savedComparisonSnapshot.storageStatus === "corrupt";
  const localComparisonFragment = comparisonEntries.length >= 2 ? encodeComparisonLinkFragment(comparisonEntries.map((entry) => entry.result.listingId)) : undefined;
  const receivedComparisonFragment = comparisonLinkLoad.status === "ready" && decodedComparisonLink.status === "valid" ? encodeComparisonLinkFragment(decodedComparisonLink.listingIds) : undefined;
  const localSavedComparisonIndex = localComparisonFragment === undefined ? -1 : savedComparisonSnapshot.comparisons.findIndex((item) => item.fragment === localComparisonFragment);
  const receivedSavedComparisonIndex = receivedComparisonFragment === undefined ? -1 : savedComparisonSnapshot.comparisons.findIndex((item) => item.fragment === receivedComparisonFragment);
  const localSaveComparisonControl = localComparisonFragment === undefined ? undefined : (
    <SaveComparisonControl
      key={`compare:${localComparisonFragment}`}
      fragment={localComparisonFragment}
      existingIndex={localSavedComparisonIndex}
      full={savedComparisonSnapshot.comparisons.length >= SAVED_COMPARISON_LIMIT}
      readOnly={savedComparisonReadOnly}
      onSave={(name, fragment) => saveComparison(name, fragment, "compare")}
      onSaved={() => announceSavedComparison("compare")}
      onViewSaved={viewSavedComparisons}
    />
  );
  const receivedSaveComparisonControl = receivedComparisonFragment === undefined ? undefined : (
    <SaveComparisonControl
      key={`received-comparison:${receivedComparisonFragment}`}
      fragment={receivedComparisonFragment}
      existingIndex={receivedSavedComparisonIndex}
      full={savedComparisonSnapshot.comparisons.length >= SAVED_COMPARISON_LIMIT}
      readOnly={savedComparisonReadOnly}
      onSave={(name, fragment) => saveComparison(name, fragment, "received-comparison")}
      onSaved={() => announceSavedComparison("received-comparison")}
      onViewSaved={viewSavedComparisons}
    />
  );
  const detailReturnScreen = fromFavorite ? "saved" : response ? "results" : "search";
  const detailReturnLabel = { saved: "Retour à mes listes", results: "Retour aux résultats", search: "Retour à la recherche" }[detailReturnScreen];
  const savedComparisonOriginActive = savedComparisonOrigin?.fragment === receivedComparisonHash;
  const pageSnapshot = pagination.getSnapshot();
  const canLoadMore = pageSnapshot.data?.nextCursor !== undefined && !pageSnapshot.cursorRejected;
  const resultsError = searchError ?? (!loading && pageSnapshot.cursorRejected ? "invalid_cursor" : undefined);

  useLayoutEffect(() => {
    if (!enabled) {
      saveComparisonAuthorityRef.current = undefined;
    } else if (screen === "compare" && localComparisonFragment !== undefined) {
      saveComparisonAuthorityRef.current = { screen: "compare", fragment: localComparisonFragment, rawHash: "#compare" };
    } else if (screen === "received-comparison" && receivedComparisonFragment !== undefined && receivedComparisonHash !== undefined) {
      saveComparisonAuthorityRef.current = { screen: "received-comparison", fragment: receivedComparisonFragment, rawHash: receivedComparisonHash };
    } else {
      saveComparisonAuthorityRef.current = undefined;
    }
  }, [enabled, localComparisonFragment, receivedComparisonFragment, receivedComparisonHash, screen]);

  return (
    <main className="demo-shell demo-main" data-aw-default-theme={theme} id="demo-main" ref={markHydrated} tabIndex={-1}>
      <SyntheticDisclosure persistent={storageNamespace === "prototype"} />
      <div className="demo-toolbar" aria-label="Navigation de la démonstration">
        <nav aria-label="Sections principales">
          <Button aria-current={screen === "search" || screen === "results" ? "page" : undefined} variant={screen === "search" || screen === "results" ? "primary" : "secondary"} onClick={() => navigate(response ? "results" : "search")}><SearchIcon />Recherche</Button>
          <Button aria-current={screen === "saved" ? "page" : undefined} variant={screen === "saved" ? "primary" : "secondary"} onClick={() => navigate("saved")}>Enregistrés</Button>
        </nav>
        <label htmlFor="demo-theme">Apparence<select id="demo-theme" value={theme} onChange={(event) => changeTheme(event.target.value as Theme)}><option value="system">Automatique</option><option value="light">Clair</option><option value="dark">Sombre</option></select></label>
      </div>
      <p aria-live="polite" className="demo-announcement">{announcement}</p>
      {enabled && catalog.status === "error" ? <div className="demo-catalog-error"><Banner tone="warning">{catalog.mismatch ? "Le catalogue ne correspond pas aux publications affichées." : catalog.empty ? "Le catalogue synthétique ne contient aucune marque." : catalog.code === "offline" || !online ? "Le catalogue est indisponible hors connexion." : "Les libellés synthétiques sont indisponibles."} Le budget, le kilométrage et l’année restent utilisables.</Banner><Button type="button" variant="secondary" onClick={retryCatalog}>Réessayer les libellés</Button></div> : null}

      {(screen === "search" || effectiveSearch) && enabled ? (
        <section aria-labelledby="demo-screen-title" className="demo-search-layout">
          <div className="demo-search-controls">
            <ScreenHeader title="Explorer la démo" description="Indiquez un modèle ou un budget pour parcourir les annonces." />
            {linkedCriteriaNotice ? <p className="demo-loaded-link">{linkedCriteriaNotice}</p> : null}
            {searchRefinement ? <div className="demo-refinement-notice"><Banner tone="info">Le critère est retiré du formulaire. Lancez Rechercher pour appliquer ce changement aux résultats.</Banner><Button id="demo-refinement-cancel" type="button" variant="secondary" onClick={cancelSearchRefinement}>Annuler l’ajustement</Button></div> : null}
            {location.invalid ? <Banner tone="warning">Le lien demandé n’est pas valide. La recherche est de nouveau disponible.</Banner> : null}
            {effectiveSearch ? <Banner tone="info">Les résultats ne sont pas conservés après un rechargement. Relancez la recherche avec vos critères.</Banner> : null}
            <form className="demo-search-form" noValidate onSubmit={submitSearch}>
              <Field id="demo-text" label="Recherche par mots" value={text} onChange={(event) => { invalidateSearchRefinement(); setText(event.target.value); setFieldError(undefined); }} error={fieldError?.field === "text" ? fieldError.message : undefined} hint="Marque ou modèle fictifs. Tous les mots sont recherchés." autoComplete="off" />
              <Field id="demo-priceMaxEUR" label="Budget maximum (€)" inputMode="decimal" value={price} onChange={(event) => { invalidateSearchRefinement(); setPrice(event.target.value); setFieldError(undefined); }} error={fieldError?.field === "priceMaxEUR" ? fieldError.message : undefined} autoComplete="off" />
              <button className="demo-advanced-toggle" type="button" aria-expanded={advanced} onClick={() => setAdvanced((value) => !value)}><FilterIcon />{advanced ? "Masquer les critères avancés" : "Afficher les critères avancés"}</button>
              {advanced ? <div className="demo-advanced">
                <Field id="demo-mileageMaxKm" label="Kilométrage maximum (km)" inputMode="decimal" value={mileage} onChange={(event) => { invalidateSearchRefinement(); setMileage(event.target.value); setFieldError(undefined); }} error={fieldError?.field === "mileageMaxKm" ? fieldError.message : undefined} autoComplete="off" />
                <Field id="demo-firstRegistrationYear" label="Année de première immatriculation fictive" inputMode="numeric" value={firstRegistrationYear} onChange={(event) => { invalidateSearchRefinement(); setFirstRegistrationYear(event.target.value); setFieldError(undefined); }} error={fieldError?.field === "firstRegistrationYear" ? fieldError.message : undefined} hint="Quatre chiffres. Il ne s’agit pas d’une année-modèle vérifiée." autoComplete="off" />
                {catalog.status === "loading" || catalog.status === "idle" ? <div aria-busy="true" aria-live="polite" className="demo-catalog-loading"><span>{catalogSlow ? "Le catalogue prend plus de temps que prévu. Les filtres numériques restent disponibles." : "Chargement des libellés synthétiques…"}</span><Skeleton /><Skeleton /></div> : null}
                <label htmlFor="demo-makeId">Marque fictive<select id="demo-makeId" value={makeId} disabled={catalogData === undefined} aria-describedby="demo-identity-hint" onChange={(event) => { invalidateSearchRefinement(); const nextMake = event.target.value; setMakeId(nextMake); if (catalogData === undefined || !modelsForMake(catalogData, nextMake).some((model) => model.modelId === modelId)) { setModelId(""); if (modelId !== "") setAnnouncement("Le modèle a été réinitialisé pour correspondre à la nouvelle marque."); } setFieldError(undefined); }}><option value="">Toutes les marques fictives</option>{catalogData?.taxonomyRelease.makes.map((make) => <option key={make.makeId} value={make.makeId}>{make.primaryName.value}</option>)}</select></label>
                <label htmlFor="demo-modelId">Modèle fictif<select id="demo-modelId" value={modelId} disabled={catalogData === undefined || makeId === ""} aria-describedby="demo-identity-hint" onChange={(event) => { invalidateSearchRefinement(); setModelId(event.target.value); setFieldError(undefined); }}><option value="">Tous les modèles fictifs</option>{availableModels.map((model) => <option key={model.modelId} value={model.modelId}>{model.primaryName.value}</option>)}</select></label>
                <p className="demo-field-hint" id="demo-identity-hint">Libellés fournis par le catalogue de démonstration validé. Ils ne décrivent aucun véhicule réel.</p>
                <label htmlFor="demo-sort">Trier les résultats<select id="demo-sort" value={sort} onChange={(event) => { invalidateSearchRefinement(); setSort(event.target.value as DemoSearchSort); setFieldError(undefined); }}>{RESULT_SORT_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select></label>
              </div> : null}
              <div className="demo-form-actions"><Button type="submit" className="demo-search-submit" variant="secondary" loading={loading}>
                {loading ? "Recherche…" : "Rechercher"}
                <span aria-hidden="true" className="demo-submit-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M4 12h15m-6-6 6 6-6 6" /></svg></span>
              </Button><Button type="button" variant="secondary" onClick={resetFilters}>Réinitialiser les critères</Button></div>
              {slow && loading ? <p className="demo-slow" role="status">La lecture prend plus de temps que prévu. Vous pouvez continuer à parcourir la page.</p> : null}
            </form>
            {searchError ? <StatePanel tone="danger" title="Recherche indisponible" action={<Button onClick={retrySearch}>Réessayer</Button>}><p>{errorCopy(searchError)}</p></StatePanel> : null}
          </div>
          <SearchScene />
        </section>
      ) : null}

      {screen === "results" && resultsSortQuery ? (
        <section aria-labelledby="demo-screen-title">
          <ScreenHeader title="Résultats de la démo" description="Le tri repart de la première page, sans modifier les critères." action={<Button variant="secondary" onClick={() => navigate("search")}>Modifier les critères</Button>} />
          {searchError ? (
            <StatePanel tone="danger" title="Tri indisponible" action={<Button id="demo-results-sort-retry" onClick={retryResultsSort}>Réessayer le tri</Button>}>
              <p>{errorCopy(searchError)} Le nouvel ordre n’a pas été appliqué.</p>
            </StatePanel>
          ) : <LoadingResults label={slow ? "Le nouveau tri prend plus de temps que prévu…" : "Application du tri…"} />}
        </section>
      ) : null}

      {screen === "results" && response && resultsSortQuery === undefined ? (
        <section aria-labelledby="demo-screen-title">
          <ScreenHeader title="Résultats de la démo" description={response.state === "complete" ? `${response.totalCount} publication${response.totalCount > 1 ? "s" : ""} dans cet instant de démonstration.` : "Le nombre total ne peut pas être annoncé pour cet état."} action={<Button variant="secondary" onClick={() => navigate("search")}>Modifier les critères</Button>} />
          <ActiveCriteria
            query={acceptedCriteria?.query}
            catalog={responseCatalog}
            busy={loading || loadingMore}
            canRemove={(criterion) => acceptedCriteria !== undefined && removeSearchCriterion(acceptedCriteria, criterion, catalogData) !== undefined}
            onRemove={removeAcceptedCriterion}
          />
          {acceptedCriteria ? (
            <ResultsSortControl
              key={`${acceptedSearchKey}:${resultsSortDraftGeneration}`}
              acceptedSort={acceptedCriteria.query.sort}
              disabled={loading || loadingMore || ((acceptedCriteria.query.makeId !== undefined || acceptedCriteria.query.modelId !== undefined) && (catalog.status !== "ready" || responseCatalog === undefined))}
              disabledReason={(acceptedCriteria.query.makeId !== undefined || acceptedCriteria.query.modelId !== undefined) && (catalog.status !== "ready" || responseCatalog === undefined) ? "Le catalogue lié à ces résultats doit être disponible avant de les retrier." : undefined}
              onApply={applyResultsSort}
            />
          ) : null}
          <div className="demo-comparison-controls" aria-live="polite">
            <p>{comparisonEntries.length} publication{comparisonEntries.length > 1 ? "s" : ""} sur {COMPARISON_LIMIT} sélectionnée{comparisonEntries.length > 1 ? "s" : ""}.</p>
            <Button id="demo-comparison-open" disabled={loading || comparisonEntries.length < 2} onClick={openComparison}>Comparer</Button>
          </div>
          {acceptedCriteria ? <div className="demo-save-search">
            <p className="demo-field-hint" id="demo-save-search-limit">Uniquement dans ce navigateur. Aucun compte ni alerte.</p>
            {acceptedSearchIndex >= 0 ? <Button id="demo-save-search-start" variant="secondary" onClick={() => viewSavedSearches(acceptedSearchIndex)}>Voir la recherche enregistrée</Button> : savedSearchSnapshot.searches.length >= 10 ? <><Button id="demo-save-search-start" variant="secondary" onClick={() => viewSavedSearches()}>Gérer les recherches</Button><p className="demo-field-hint">Vous avez atteint la limite de 10 recherches enregistrées.</p></> : savedSearchSnapshot.storageStatus === "future" || savedSearchSnapshot.storageStatus === "corrupt" ? <Button id="demo-save-search-start" variant="secondary" onClick={() => viewSavedSearches()}>Gérer les recherches</Button> : !saveSearchOpen ? <Button id="demo-save-search-start" variant="secondary" disabled={loadingMore} onClick={openSaveSearch}>Enregistrer cette recherche</Button> : (
              <form className="demo-save-search-form" noValidate onSubmit={submitSavedSearch}>
                <Field id="demo-saved-search-name" label="Nom de la recherche" value={saveSearchName} onChange={(event) => { setSaveSearchName(event.target.value); setSaveSearchError(undefined); }} error={saveSearchError === "invalid" ? "Choisissez un nom de 1 à 60 caractères, sans caractères de contrôle." : undefined} autoComplete="off" />
                {saveSearchError === "duplicate" ? <Banner role="alert" tone="warning">Cette recherche est déjà enregistrée.</Banner> : null}
                {saveSearchError === "full" ? <Banner role="alert" tone="warning">Vous avez atteint la limite de 10 recherches enregistrées.</Banner> : null}
                {saveSearchError === "readonly" ? <Banner role="alert" tone="warning">Ces données enregistrées sont en lecture seule. Gérez-les depuis l’écran Enregistrés.</Banner> : null}
                <div className="demo-form-actions">
                  <Button type="submit" disabled={loadingMore}>Enregistrer</Button>
                  <Button id="demo-save-search-cancel" type="button" variant="secondary" onClick={cancelSaveSearch}>Annuler</Button>
                  {saveSearchError === "duplicate" ? <Button type="button" variant="secondary" onClick={() => viewSavedSearches(acceptedSearchIndex >= 0 ? acceptedSearchIndex : undefined)}>Voir la recherche enregistrée</Button> : null}
                  {saveSearchError === "full" || saveSearchError === "readonly" ? <Button type="button" variant="secondary" onClick={() => viewSavedSearches()}>Gérer les recherches</Button> : null}
                </div>
              </form>
            )}
            {savedSearchStorageMessage ? <Banner role="note" tone="warning">{savedSearchStorageMessage}</Banner> : null}
            <SearchLinkCreator key={acceptedSearchKey} criteria={acceptedCriteria} />
          </div> : null}
          {response.state === "partial" ? <div className="demo-projection-state"><Banner tone="warning">La projection est partielle. Les éléments affichés restent consultables, mais la liste n’est pas complète.</Banner><Button variant="secondary" loading={loading} disabled={loadingMore} onClick={refreshProjection}>{loading ? "Actualisation…" : "Actualiser"}</Button></div> : null}
          {response.state === "stale" ? <div className="demo-projection-state"><Banner tone="warning">Cet instant de démonstration est ancien. Les éléments restent synthétiques et peuvent ne plus refléter la projection la plus récente.</Banner><Button variant="secondary" loading={loading} disabled={loadingMore} onClick={refreshProjection}>{loading ? "Actualisation…" : "Actualiser"}</Button></div> : null}
          {resultsError ? <StatePanel tone="danger" title="Impossible de poursuivre la lecture" action={pageFailure && (searchError === "offline" || searchError === "cancelled" || searchError === "read_unavailable") ? <Button id="demo-page-retry" onClick={loadMore}>Réessayer la page</Button> : <Button id="demo-page-retry" onClick={retrySearch}>Recommencer la recherche</Button>}><p>{errorCopy(resultsError)}</p></StatePanel> : null}
          {response.results.length === 0 ? <StatePanel title="Aucun résultat synthétique" action={<Button onClick={() => navigate("search")}>Ajuster les critères</Button>}><p>Aucune publication active ne correspond à ces critères.</p>{analyserEnabled ? <p>Vous avez trouvé une annonce ailleurs ? <AnalyserLink /></p> : null}</StatePanel> : (
            <div className="demo-results" aria-busy={loading || loadingMore || undefined}>
              {response.results.map((result, index) => {
                const selectedForComparison = comparisonIds.includes(result.listingId);
                return <ResultCard key={result.listingId} index={index} result={result} catalog={responseCatalog} saved={favoriteSnapshot.listingIds.includes(result.listingId)} selectedForComparison={selectedForComparison} detailDisabled={loading} comparisonDisabled={loading || (!selectedForComparison && comparisonEntries.length >= COMPARISON_LIMIT)} onToggleComparison={() => toggleComparison(result.listingId)} onToggleSaved={() => toggleSaved(result.listingId, "results")} onOpen={() => openLoadedDetail(index)} />;
              })}
            </div>
          )}
          {loadingMore ? <LoadingResults label={slow ? "La page suivante prend plus de temps que prévu…" : "Chargement de la page suivante…"} /> : null}
          {canLoadMore || loadingMore ? <div className="demo-load-more"><Button id="demo-load-more" disabled={loading} aria-busy={loadingMore || undefined} aria-disabled={loadingMore || undefined} onClick={loadMore}>{loadingMore ? "Chargement…" : "Charger plus"}</Button></div> : null}
        </section>
      ) : null}

      {screen === "shared" && enabled ? <SearchLinkReview link={decodeSearchLinkFragment(hash)} catalog={catalogData} catalogPending={catalog.status === "idle" || catalog.status === "loading"} onLoad={loadLinkedSearch} onIgnore={() => navigate("search")} /> : null}

      {screen === "received-comparison" && enabled ? <ComparisonLinkReview link={decodedComparisonLink} load={comparisonLinkLoad} catalog={catalogData} online={online} slow={comparisonLinkSlow} saveControl={receivedSaveComparisonControl} title={savedComparisonOriginActive ? "Comparaison enregistrée" : undefined} returnLabel={savedComparisonOriginActive ? "Retour à mes listes" : undefined} onLoad={() => { void loadLinkedComparison(); }} onReturn={() => navigate(savedComparisonOriginActive ? "saved" : "search")} /> : null}

      {screen === "compare" && enabled ? (
        <ComparisonScreen
          entries={comparisonEntries}
          response={response}
          catalog={responseCatalog}
          online={online}
          refreshError={searchError ? errorCopy(searchError) : undefined}
          saveControl={localSaveComparisonControl}
          onReturn={returnFromComparison}
          onRemove={removeFromComparison}
        />
      ) : null}

      {screen === "detail" && enabled ? (
        <section aria-labelledby="demo-screen-title">
          <ScreenHeader title="Détail de la publication synthétique" description="Les valeurs ci-dessous sont des observations de démonstration, pas une offre commerciale." backLabel={detailReturnLabel} onBack={() => navigate(detailReturnScreen)} action={location.listingId ? <Button variant="secondary" onClick={() => toggleSaved(location.listingId!, "detail")}>{favoriteSnapshot.listingIds.includes(location.listingId) ? "Retirer des favoris" : "Ajouter aux favoris"}</Button> : undefined} />
          {response && response.results.length > 1 && loadedDetailIndex >= 0 ? (
            <nav className="demo-listing-navigation" aria-label="Annonces chargées">
              <p className="demo-field-hint" role="status">Annonce {loadedDetailIndex + 1} sur {response.results.length} chargées</p>
              <div className="demo-form-actions">
                <Button variant="secondary" disabled={loadedDetailIndex === 0} onClick={() => openLoadedDetail(loadedDetailIndex - 1)}>Annonce précédente</Button>
                <Button variant="secondary" disabled={loadedDetailIndex === response.results.length - 1} onClick={() => openLoadedDetail(loadedDetailIndex + 1)}>Annonce suivante</Button>
              </div>
            </nav>
          ) : null}
          {detail.status === "loading" ? <LoadingResults label="Chargement du détail synthétique…" /> : null}
          {detail.status === "error" ? <StatePanel tone="danger" title={detail.code === "not_found" ? "Publication non disponible" : "Détail indisponible"} action={<Button onClick={() => setDetailRetry((value) => value + 1)}>Réessayer</Button>}><p>{detail.code === "not_found" ? "Cette publication synthétique est introuvable dans cette lecture." : detail.code === "offline" ? "Reconnectez-vous pour charger ce détail, puis réessayez." : "Le détail ne peut pas être chargé pour le moment. Vous pouvez réessayer."}</p></StatePanel> : null}
          {acceptedDetail !== undefined ? (
            <div className="demo-detail" key={`${acceptedDetail.result.listingId}:${acceptedDetail.response.dataAsOf}`}>
              <DemoPhotoPlaceholder />
              <p className="demo-status">{acceptedDetail.result.availability === "active" ? "Publication active" : acceptedDetail.result.availability === "withdrawn" ? "Publication retirée" : acceptedDetail.result.availability === "deleted" ? "Publication supprimée" : "Publication introuvable"}</p>
              <ResultSummary result={acceptedDetail.result} catalog={matchingCatalog(catalogData, acceptedDetail.response)} />
              <VehicleReports listingId={acceptedDetail.result.listingId} hasExampleCorpus={storageNamespace === "offline" && acceptedDetail.response.fixtureVersion === reportFixtureVersion} />
              <DetailSnapshot response={acceptedDetail.response} online={online} />
              <PublicationLinkCreator listingId={acceptedDetail.result.listingId} />
              <EvidenceDetails result={acceptedDetail.result} catalog={matchingCatalog(catalogData, acceptedDetail.response)} />
            </div>
          ) : null}
        </section>
      ) : null}

      {screen === "saved" ? (
        <section aria-labelledby="demo-screen-title">
          <ScreenHeader title="Mes listes" description="Recherches, comparaisons et favoris conservés uniquement dans ce navigateur. Les veilles de prix restent dans cet onglet." action={enabled ? <Button variant="secondary" onClick={() => navigate(response ? "results" : "search")}>Retour à la recherche</Button> : undefined} />
          {!enabled ? <Banner role="note" tone="warning">La recherche et le détail sont désactivés. Aucun appel réseau n’est effectué depuis cet écran.</Banner> : null}
          {!online && enabled ? <Banner role="note" tone="warning">Vous êtes hors connexion. Les listes restent gérables, mais les détails des favoris et des comparaisons ne sont pas chargés.</Banner> : null}
          {savedSearchStorageMessage ? <Banner role="note" tone="warning">{savedSearchStorageMessage}</Banner> : null}
          {savedComparisonStorageMessage ? <Banner role="note" tone="warning">{savedComparisonStorageMessage}</Banner> : null}
          {storageMessage ? <Banner role="note" tone="warning">{storageMessage}</Banner> : null}
          {savedCollectionsHydrating ? <LoadingResults label="Chargement des éléments enregistrés…" /> : null}
          {showAuthoritativeSavedEmpty ? <StatePanel title="Aucun élément enregistré"><p>Enregistrez une recherche ou une comparaison, ou ajoutez une publication synthétique aux favoris pour la retrouver ici.</p>{enabled ? <Button onClick={() => navigate(response ? "results" : "search")}>Rechercher</Button> : null}</StatePanel> : null}
          {savedSearchSnapshot.canUndo ? <div className="demo-undo"><span>Une recherche enregistrée vient d’être supprimée.</span><Button id="demo-saved-search-undo" variant="secondary" onClick={undoSavedSearch}>Annuler la suppression</Button></div> : null}
          {showSavedSections ? <SavedSearchesSection searches={savedSearchSnapshot.searches} catalog={catalogData} catalogPending={enabled && (catalog.status === "idle" || catalog.status === "loading")} enabled={enabled} readOnly={savedSearchSnapshot.storageStatus === "future" || savedSearchSnapshot.storageStatus === "corrupt"} renameDraft={savedSearchRenameDraft} emptyCopy={showAuthoritativeSavedEmpty ? undefined : savedSearchEmptyCopy} showCount={savedSearchSnapshot.searches.length > 0 || savedSearchSnapshot.storageStatus === "persisted"} onLoad={loadSavedSearch} onRenameStart={startSavedSearchRename} onRenameChange={changeSavedSearchRename} onRenameSubmit={submitSavedSearchRename} onRenameCancel={cancelSavedSearchRename} onRemove={removeSavedSearch} /> : null}
          {(savedSearchSnapshot.searches.length > 0 || savedSearchStorageMessage) && savedSearchSnapshot.storageStatus !== "future" ? <div className="demo-reset">{savedSearchResetActive ? <><p>{savedSearchResetIsSession ? "Confirmez la suppression des recherches conservées pour cette session uniquement." : "Confirmez la suppression des recherches enregistrées dans ce navigateur."}</p><Button id="demo-saved-search-reset-confirm" onClick={confirmSavedSearchReset}>Confirmer la réinitialisation</Button><Button variant="secondary" onClick={cancelSavedSearchReset}>Conserver</Button></> : <Button id="demo-saved-search-reset-start" variant="secondary" onClick={armSavedSearchReset}>{savedSearchResetIsSession ? "Effacer les recherches de cette session" : "Effacer les recherches enregistrées"}</Button>}</div> : null}
          {showSavedSections || savedComparisonSnapshot.canUndo ? (
            <SavedComparisonsSection
              comparisons={savedComparisonSnapshot.comparisons}
              enabled={enabled}
              readOnly={savedComparisonReadOnly}
              renameDraft={savedComparisonRenameDraft}
              emptyCopy={showAuthoritativeSavedEmpty ? undefined : savedComparisonEmptyCopy}
              showCount={savedComparisonSnapshot.comparisons.length > 0 || savedComparisonSnapshot.storageStatus === "persisted"}
              undoNotice={savedComparisonSnapshot.canUndo ? <div className="demo-undo"><span>Une comparaison enregistrée vient d’être supprimée.</span><Button id="demo-saved-comparison-undo" variant="secondary" onClick={undoSavedComparison}>Annuler la suppression</Button></div> : null}
              onOpen={openSavedComparison}
              onRenameStart={startSavedComparisonRename}
              onRenameChange={changeSavedComparisonRename}
              onRenameSubmit={submitSavedComparisonRename}
              onRenameCancel={cancelSavedComparisonRename}
              onRemove={removeSavedComparison}
            />
          ) : null}
          {(savedComparisonSnapshot.comparisons.length > 0 || savedComparisonStorageMessage) && savedComparisonSnapshot.storageStatus !== "future" ? <div className="demo-reset">{savedComparisonResetActive ? <><p>{savedComparisonResetIsSession ? "Confirmez la suppression des comparaisons conservées pour cette session uniquement." : "Confirmez la suppression des comparaisons enregistrées dans ce navigateur."}</p><Button id="demo-saved-comparison-reset-confirm" onFocus={() => { savedComparisonResetConfirmFocused.current = true; }} onBlur={() => { savedComparisonResetConfirmFocused.current = false; }} onClick={confirmSavedComparisonReset}>Confirmer la réinitialisation</Button><Button variant="secondary" onClick={cancelSavedComparisonReset}>Conserver</Button></> : <Button id="demo-saved-comparison-reset-start" variant="secondary" onClick={armSavedComparisonReset}>{savedComparisonResetIsSession ? "Effacer les comparaisons de cette session" : "Effacer les comparaisons enregistrées"}</Button>}</div> : null}
          {favoriteSnapshot.canUndo ? <div className="demo-undo"><span>Un favori vient d’être retiré.</span><Button id="demo-favorite-undo" variant="secondary" onClick={undoFavorite}>Annuler</Button></div> : null}
          {!showSavedSections ? favoriteResetNotice : null}
          {showSavedSections ? <section aria-labelledby="demo-favorites-title" className="demo-saved-section">
            <div className="demo-section-heading"><h2 id="demo-favorites-title" tabIndex={-1}>Favoris synthétiques</h2><p>{enabled ? "Les détails sont relus uniquement lorsque cet écran est actif." : "Les identifiants restent gérables localement."}</p></div>
          {favoriteResetNotice}
          {favoriteSnapshot.listingIds.length === 0 ? (showAuthoritativeSavedEmpty ? null : favoriteEmptyCopy ? <p className="demo-section-empty">{favoriteEmptyCopy}</p> : null) : (
            <ol className="demo-saved-list">
              {favoriteSnapshot.listingIds.map((listingId, index) => {
                const removeButtonId = `demo-saved-remove-${index}`;
                const read = savedDetails.get(listingId);
                const readable = enabled && online;
                const retrying = read instanceof AbortController;
                const outcome = retrying ? undefined : read;
                const result = readable && outcome?.ok ? outcome.data.results[0] : undefined;
                return <li key={listingId} id={`demo-favorite-card-${listingId}`} tabIndex={-1}><Card className="demo-saved-card">
                  <div>
                    <p className="demo-status">Favori synthétique {index + 1}</p>
                    {readable && outcome === undefined ? <span>Chargement du détail…</span> : null}
                    {result && outcome?.ok ? <ResultSummary result={result} catalog={matchingCatalog(catalogData, outcome.data)} /> : null}
                    {readable && outcome && !outcome.ok ? <p>Détail indisponible. Le favori est conservé.</p> : null}
                    {!readable ? <p>Détail non chargé dans cet état.</p> : null}
                  </div>
                  <div className="demo-card-actions">
                    {readable && (result || retrying || canRetrySavedRead(read)) ? (
                      <Button data-favorite-open={result ? true : undefined} aria-disabled={retrying || undefined} aria-busy={retrying || undefined}
                        aria-label={result ? undefined : `${retrying ? "Lecture en cours" : "Réessayer la lecture"} du favori ${index + 1}`}
                        onClick={(event) => result ? navigate("detail", listingId) : void retrySavedRead(listingId, event.currentTarget)}>
                        {result ? "Voir le détail" : retrying ? "Lecture en cours…" : "Réessayer la lecture"}
                      </Button>
                    ) : null}
                    <Button id={removeButtonId} variant="secondary" onClick={() => toggleSaved(listingId, "saved")}>Retirer</Button>
                  </div>
                  <FavoritePriceWatch removeButtonId={removeButtonId} result={result} readState={result && outcome?.ok ? outcome.data.state : undefined} watch={priceWatches.watches.get(listingId)} onChange={(watch) => priceWatches.update(listingId, watch)} />
                </Card></li>;
              })}
            </ol>
          )}
          {(favoriteSnapshot.listingIds.length > 0 || storageMessage) && favoriteSnapshot.storageStatus !== "future" ? favoriteResetControl : null}
          </section> : favoriteSnapshot.storageStatus === "corrupt" ? favoriteResetControl : null}
        </section>
      ) : null}
    </main>
  );
}
