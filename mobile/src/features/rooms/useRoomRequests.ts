import * as React from "react";
import { ApiError, NetworkError, listSolicitudes } from "@/api/client";
import type { SolicitudResponse } from "@/api/dto";
import {
  isCurrentRequest,
  mergeRequestPage,
  requestCriteriaKey,
  scheduleDebouncedSearch,
  type RequestStatusFilter,
} from "./requestListState";

type LoadMode = "replace" | "refresh" | "append";
type Phase = "idle" | "loading" | "refreshing" | "loadingMore" | "success" | "error";

export type RoomRequestsView = {
  items: SolicitudResponse[];
  searchText: string;
  statusFilter: RequestStatusFilter;
  highlightedOnly: boolean;
  totalCount: number;
  hasMore: boolean;
  error: string | null;
  isLoadingInitial: boolean;
  isRefreshing: boolean;
  isLoadingMore: boolean;
  hasActiveCriteria: boolean;
  hasOnlyHighlightFilter: boolean;
  setSearchText: (value: string) => void;
  setStatusFilter: (value: RequestStatusFilter) => void;
  setHighlightedOnly: (value: boolean) => void;
  clearCriteria: () => void;
  refresh: () => Promise<void>;
  synchronize: () => Promise<void>;
  loadMore: () => Promise<void>;
};

function describeError(error: unknown): string {
  if (error instanceof NetworkError) return "Sin conexión con el servidor.";
  if (error instanceof ApiError) {
    if (error.status === 401 || error.status === 403) {
      return "Tu sesión no tiene permiso para ver las solicitudes.";
    }
    if (error.status === 404) return "Sala no encontrada.";
  }
  return "No se pudieron cargar las solicitudes.";
}

export function useRoomRequests(
  roomId: string | null,
  enabled: boolean
): RoomRequestsView {
  const [items, setItems] = React.useState<SolicitudResponse[]>([]);
  const [searchText, setSearchText] = React.useState("");
  const [effectiveSearch, setEffectiveSearch] = React.useState("");
  const [statusFilter, setStatusFilter] = React.useState<RequestStatusFilter>("all");
  const [highlightedOnly, setHighlightedOnly] = React.useState(false);
  const [page, setPage] = React.useState(1);
  const [totalCount, setTotalCount] = React.useState(0);
  const [hasMore, setHasMore] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [phase, setPhase] = React.useState<Phase>("idle");

  const mountedRef = React.useRef(true);
  const sequenceRef = React.useRef(0);
  const activeKeyRef = React.useRef("");
  const inFlightRef = React.useRef<{ key: string; page: number } | null>(null);
  const itemCountRef = React.useRef(0);
  const pageRef = React.useRef(1);
  const activeLoadPromiseRef = React.useRef<Promise<void> | null>(null);
  const loadPageRef = React.useRef<
    (requestedPage: number, mode: LoadMode) => Promise<void>
  >(async () => undefined);

  const criteriaKey = roomId
    ? requestCriteriaKey({
        roomId,
        search: effectiveSearch,
        status: statusFilter,
        highlightedOnly,
      })
    : "";
  activeKeyRef.current = criteriaKey;
  itemCountRef.current = items.length;
  pageRef.current = page;

  React.useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      sequenceRef.current += 1;
      inFlightRef.current = null;
      activeLoadPromiseRef.current = null;
    };
  }, []);

  React.useEffect(() => {
    return scheduleDebouncedSearch(searchText, setEffectiveSearch);
  }, [searchText]);

  React.useEffect(() => {
    sequenceRef.current += 1;
    inFlightRef.current = null;
    activeLoadPromiseRef.current = null;
    setSearchText("");
    setEffectiveSearch("");
    setStatusFilter("all");
    setHighlightedOnly(false);
    setItems([]);
    setPage(1);
    setTotalCount(0);
    setHasMore(false);
    setError(null);
    setPhase("idle");
  }, [roomId]);

  const loadPage = React.useCallback(
    async (requestedPage: number, mode: LoadMode): Promise<void> => {
      if (!roomId || !enabled) return;

      const requestKey = criteriaKey;
      if (
        mode === "append" &&
        inFlightRef.current?.key === requestKey
      ) {
        return;
      }

      const requestSequence = sequenceRef.current + 1;
      sequenceRef.current = requestSequence;
      inFlightRef.current = { key: requestKey, page: requestedPage };
      setError(null);

      if (mode === "append") {
        setPhase("loadingMore");
      } else if (mode === "refresh" && itemCountRef.current > 0) {
        setPhase("refreshing");
      } else {
        setItems([]);
        setPage(1);
        setTotalCount(0);
        setHasMore(false);
        setPhase("loading");
      }

      const work = (async () => {
        try {
          const result = await listSolicitudes(roomId, {
            page: requestedPage,
            pageSize: 20,
            search: effectiveSearch || undefined,
            estado: statusFilter === "all" ? undefined : statusFilter,
            highlightedOnly: highlightedOnly || undefined,
          });

          if (
            !mountedRef.current ||
            !isCurrentRequest(
              activeKeyRef.current,
              requestKey,
              sequenceRef.current,
              requestSequence
            )
          ) {
            return;
          }

          setItems((current) => mergeRequestPage(current, result, mode === "append"));
          setPage(result.page);
          setTotalCount(result.totalCount);
          setHasMore(result.hasMore);
          setPhase("success");
        } catch (loadError) {
          if (
            !mountedRef.current ||
            !isCurrentRequest(
              activeKeyRef.current,
              requestKey,
              sequenceRef.current,
              requestSequence
            )
          ) {
            return;
          }

          setError(describeError(loadError));
          setPhase(itemCountRef.current > 0 ? "success" : "error");
        } finally {
          if (
            isCurrentRequest(
              activeKeyRef.current,
              requestKey,
              sequenceRef.current,
              requestSequence
            )
          ) {
            inFlightRef.current = null;
          }
        }
      })();

      activeLoadPromiseRef.current = work;
      await work;
      if (activeLoadPromiseRef.current === work) {
        activeLoadPromiseRef.current = null;
      }
    },
    [criteriaKey, effectiveSearch, enabled, highlightedOnly, roomId, statusFilter]
  );

  loadPageRef.current = loadPage;

  React.useEffect(() => {
    if (!enabled || !roomId) return;
    void loadPage(1, "replace");
  }, [criteriaKey, enabled, loadPage, roomId]);

  const refresh = React.useCallback(
    () => loadPageRef.current(1, "refresh"),
    []
  );

  const synchronize = React.useCallback(async (): Promise<void> => {
    if (!roomId || !enabled) return;

    while (activeLoadPromiseRef.current) {
      await activeLoadPromiseRef.current;
      if (!roomId || !enabled || activeKeyRef.current !== criteriaKey) return;
    }

    const requestKey = criteriaKey;
    const requestSequence = sequenceRef.current + 1;
    sequenceRef.current = requestSequence;
    inFlightRef.current = { key: requestKey, page: 0 };
    setError(null);
    setPhase(itemCountRef.current > 0 ? "refreshing" : "loading");

    const work = (async () => {
      try {
        const targetPage = Math.max(1, pageRef.current);
        const synchronizedItems: SolicitudResponse[] = [];
        let lastPage = 1;
        let synchronizedTotal = 0;
        let synchronizedHasMore = false;

        for (let requestedPage = 1; requestedPage <= targetPage; requestedPage += 1) {
          const result = await listSolicitudes(roomId, {
            page: requestedPage,
            pageSize: 20,
            search: effectiveSearch || undefined,
            estado: statusFilter === "all" ? undefined : statusFilter,
            highlightedOnly: highlightedOnly || undefined,
          });
          synchronizedItems.push(...result.items);
          lastPage = result.page;
          synchronizedTotal = result.totalCount;
          synchronizedHasMore = result.hasMore;
          if (!result.hasMore) break;
        }

        if (
          !mountedRef.current ||
          !isCurrentRequest(
            activeKeyRef.current,
            requestKey,
            sequenceRef.current,
            requestSequence
          )
        ) {
          return;
        }

        const deduplicated = new Map<string, SolicitudResponse>();
        for (const item of synchronizedItems) deduplicated.set(item.id, item);
        setItems(Array.from(deduplicated.values()));
        setPage(lastPage);
        setTotalCount(synchronizedTotal);
        setHasMore(synchronizedHasMore);
        setPhase("success");
      } catch (loadError) {
        if (
          mountedRef.current &&
          isCurrentRequest(
            activeKeyRef.current,
            requestKey,
            sequenceRef.current,
            requestSequence
          )
        ) {
          setError(describeError(loadError));
          setPhase(itemCountRef.current > 0 ? "success" : "error");
        }
      } finally {
        if (
          isCurrentRequest(
            activeKeyRef.current,
            requestKey,
            sequenceRef.current,
            requestSequence
          )
        ) {
          inFlightRef.current = null;
        }
      }
    })();

    activeLoadPromiseRef.current = work;
    await work;
    if (activeLoadPromiseRef.current === work) activeLoadPromiseRef.current = null;
  }, [criteriaKey, effectiveSearch, enabled, highlightedOnly, roomId, statusFilter]);

  const loadMore = React.useCallback(() => {
    if (!hasMore || phase === "loadingMore") return Promise.resolve();
    return loadPage(page + 1, "append");
  }, [hasMore, loadPage, page, phase]);

  const clearCriteria = React.useCallback(() => {
    setSearchText("");
    setEffectiveSearch("");
    setStatusFilter("all");
    setHighlightedOnly(false);
  }, []);

  const hasActiveSearch = effectiveSearch.length > 0;
  const hasActiveCriteria =
    hasActiveSearch || statusFilter !== "all" || highlightedOnly;

  return {
    items,
    searchText,
    statusFilter,
    highlightedOnly,
    totalCount,
    hasMore,
    error,
    isLoadingInitial: phase === "idle" || phase === "loading",
    isRefreshing: phase === "refreshing",
    isLoadingMore: phase === "loadingMore",
    hasActiveCriteria,
    hasOnlyHighlightFilter:
      highlightedOnly && searchText.trim().length === 0 && statusFilter === "all",
    setSearchText,
    setStatusFilter,
    setHighlightedOnly,
    clearCriteria,
    refresh,
    synchronize,
    loadMore,
  };
}
