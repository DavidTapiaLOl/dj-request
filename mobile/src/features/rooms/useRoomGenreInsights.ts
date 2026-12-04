import * as React from "react";
import { useFocusEffect } from "expo-router";
import {
  ApiError,
  NetworkError,
  getRoomGenreInsights,
} from "@/api/client";
import type { GenreInsightsResponse } from "@/api/dto";

type LoadReason = "focus" | "refresh";

type Phase = "idle" | "loading" | "refreshing" | "success" | "error";

type Snapshot = {
  roomId: string | null;
  data: GenreInsightsResponse | null;
  error: string | null;
  phase: Phase;
};

type InFlightRequest = {
  roomId: string;
  sequence: number;
  promise: Promise<void>;
};

export type RoomGenreInsightsView = {
  data: GenreInsightsResponse | null;
  error: string | null;
  isLoading: boolean;
  isRefreshing: boolean;
  refresh: () => Promise<void>;
  retry: () => Promise<void>;
};

const INITIAL_SNAPSHOT: Snapshot = {
  roomId: null,
  data: null,
  error: null,
  phase: "idle",
};

function describeLoadError(err: unknown): string {
  if (err instanceof NetworkError) {
    return "Sin conexión con el servidor.";
  }

  if (err instanceof ApiError) {
    if (err.status === 404) {
      return "La sala no está disponible o ha caducado.";
    }
    if (err.status === 401 || err.status === 403) {
      return "Tu sesión no tiene permiso para ver este resumen.";
    }
    if (err.status === 429) {
      return "Demasiadas solicitudes. Inténtalo de nuevo.";
    }
  }

  return "No se pudo cargar el resumen de géneros.";
}

export function useRoomGenreInsights(
  roomId: string | null
): RoomGenreInsightsView {
  const [snapshot, setSnapshot] = React.useState<Snapshot>(INITIAL_SNAPSHOT);

  const mountedRef = React.useRef(true);
  const roomIdRef = React.useRef<string | null>(roomId);
  const activeRoomRef = React.useRef<string | null>(roomId);
  const sequenceRef = React.useRef(0);
  const inFlightRef = React.useRef<InFlightRequest | null>(null);
  const trailingRefreshRef = React.useRef(false);
  const runLoadRef = React.useRef<
    (requestedRoomId: string, reason: LoadReason) => Promise<void>
  >(async () => undefined);

  React.useEffect(() => {
    mountedRef.current = true;

    return () => {
      mountedRef.current = false;
      sequenceRef.current += 1;
      inFlightRef.current = null;
      trailingRefreshRef.current = false;
    };
  }, []);

  React.useEffect(() => {
    roomIdRef.current = roomId;
    activeRoomRef.current = roomId;
    sequenceRef.current += 1;
    inFlightRef.current = null;
    trailingRefreshRef.current = false;
    setSnapshot({
      roomId,
      data: null,
      error: null,
      phase: "idle",
    });
  }, [roomId]);

  const runLoad = React.useCallback(
    async (requestedRoomId: string, reason: LoadReason): Promise<void> => {
      const existing = inFlightRef.current;
      if (existing && existing.roomId === requestedRoomId) {
        if (reason === "refresh") {
          trailingRefreshRef.current = true;
        }
        return existing.promise;
      }

      const sequence = sequenceRef.current + 1;
      sequenceRef.current = sequence;

      setSnapshot((previous) => {
        if (previous.roomId !== requestedRoomId) {
          return {
            roomId: requestedRoomId,
            data: null,
            error: null,
            phase: "loading",
          };
        }

        return {
          ...previous,
          error: null,
          phase: previous.data ? "refreshing" : "loading",
        };
      });

      const promise = (async () => {
        try {
          const data = await getRoomGenreInsights(requestedRoomId);

          if (
            !mountedRef.current ||
            sequence !== sequenceRef.current ||
            activeRoomRef.current !== requestedRoomId
          ) {
            return;
          }

          setSnapshot({
            roomId: requestedRoomId,
            data,
            error: null,
            phase: "success",
          });
        } catch (err) {
          if (
            !mountedRef.current ||
            sequence !== sequenceRef.current ||
            activeRoomRef.current !== requestedRoomId
          ) {
            return;
          }

          const message = describeLoadError(err);
          setSnapshot((previous) => {
            if (previous.roomId !== requestedRoomId) {
              return previous;
            }

            return {
              ...previous,
              error: message,
              phase: previous.data ? "success" : "error",
            };
          });
        } finally {
          if (inFlightRef.current?.sequence === sequence) {
            inFlightRef.current = null;
          }

          if (
            trailingRefreshRef.current &&
            mountedRef.current &&
            activeRoomRef.current === requestedRoomId
          ) {
            trailingRefreshRef.current = false;
            void runLoadRef.current(requestedRoomId, "refresh");
          }
        }
      })();

      inFlightRef.current = { roomId: requestedRoomId, sequence, promise };
      return promise;
    },
    []
  );

  React.useEffect(() => {
    runLoadRef.current = runLoad;
  }, [runLoad]);

  const refresh = React.useCallback((): Promise<void> => {
    const currentRoomId = roomIdRef.current;
    if (!currentRoomId) {
      return Promise.resolve();
    }

    return runLoad(currentRoomId, "refresh");
  }, [runLoad]);

  useFocusEffect(
    React.useCallback(() => {
      if (roomId) {
        void runLoad(roomId, "focus");
      }

      return () => {
        sequenceRef.current += 1;
        inFlightRef.current = null;
        trailingRefreshRef.current = false;
      };
    }, [roomId, runLoad])
  );

  const isCurrentRoom = snapshot.roomId === roomId;

  return {
    data: isCurrentRoom ? snapshot.data : null,
    error: isCurrentRoom ? snapshot.error : null,
    isLoading:
      !isCurrentRoom || snapshot.phase === "idle" || snapshot.phase === "loading",
    isRefreshing: isCurrentRoom && snapshot.phase === "refreshing",
    refresh,
    retry: refresh,
  };
}
