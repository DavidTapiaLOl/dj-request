import * as React from "react";
import { AppState, Platform, type AppStateStatus } from "react-native";
import { useFocusEffect } from "expo-router";
import {
  HubConnectionBuilder,
  LogLevel,
  type HubConnection,
} from "@microsoft/signalr";
import {
  ApiError,
  BASE_URL,
  getRealtimeAccessToken,
  refreshRealtimeAccessToken,
} from "@/api/client";
import {
  getSessionGeneration,
  registerRealtimeStop,
} from "@/auth/sessionLifecycle";
import {
  RoomRealtimeCoordinator,
  type RealtimeStatus,
} from "./roomRealtimeCoordinator";

type RoomRealtimeView = {
  status: RealtimeStatus;
  hasAttemptedConnection: boolean;
  newRequestCount: number;
  clearNewRequests: () => void;
  retry: () => void;
};

function isDocumentVisible(): boolean {
  return typeof document === "undefined" || document.visibilityState === "visible";
}

function isDefinitiveAuthError(error: unknown): boolean {
  return (
    error instanceof ApiError &&
    (error.status === 401 || error.status === 403)
  );
}

export function useRoomRealtime(
  roomId: string | null,
  authenticated: boolean,
  refreshRequests: () => Promise<void>,
  refreshGenreInsights: () => Promise<void>
): RoomRealtimeView {
  const [focused, setFocused] = React.useState(false);
  const [visible, setVisible] = React.useState(
    Platform.OS === "web" ? isDocumentVisible() : AppState.currentState === "active"
  );
  const [status, setStatus] = React.useState<RealtimeStatus>("disconnected");
  const [hasAttemptedConnection, setHasAttemptedConnection] = React.useState(false);
  const [newRequestCount, setNewRequestCount] = React.useState(0);
  const coordinatorRef = React.useRef<RoomRealtimeCoordinator | null>(null);
  const refreshRequestsRef = React.useRef(refreshRequests);
  const refreshGenreInsightsRef = React.useRef(refreshGenreInsights);
  const seenCreatedIdsRef = React.useRef<Set<string>>(new Set());
  refreshRequestsRef.current = refreshRequests;
  refreshGenreInsightsRef.current = refreshGenreInsights;

  useFocusEffect(
    React.useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, [])
  );

  React.useEffect(() => {
    if (Platform.OS === "web" && typeof document !== "undefined") {
      const handleVisibility = () => setVisible(isDocumentVisible());
      document.addEventListener("visibilitychange", handleVisibility);
      return () => document.removeEventListener("visibilitychange", handleVisibility);
    }

    const subscription = AppState.addEventListener(
      "change",
      (nextState: AppStateStatus) => setVisible(nextState === "active")
    );
    return () => subscription.remove();
  }, []);

  React.useEffect(() => {
    seenCreatedIdsRef.current.clear();
    setNewRequestCount(0);
    setHasAttemptedConnection(false);
  }, [roomId]);

  React.useEffect(() => {
    if (!roomId || !authenticated || !focused || !visible) {
      setStatus("disconnected");
      return;
    }

    const generation = getSessionGeneration();
    const connection: HubConnection = new HubConnectionBuilder()
      .withUrl(`${BASE_URL}/hubs/dj-rooms`, {
        accessTokenFactory: getRealtimeAccessToken,
        withCredentials: false,
      })
      .withAutomaticReconnect([0, 2000, 10000, 30000])
      .configureLogging(LogLevel.None)
      .build();
    const coordinator = new RoomRealtimeCoordinator({
      roomId,
      connection,
      isSessionCurrent: () => generation === getSessionGeneration(),
      refreshRequests: () => refreshRequestsRef.current(),
      refreshGenreInsights: () => refreshGenreInsightsRef.current(),
      refreshAccessToken: refreshRealtimeAccessToken,
      isDefinitiveRejection: isDefinitiveAuthError,
      seenCreatedIds: seenCreatedIdsRef.current,
      onStatusChange: (nextStatus) => {
        setStatus(nextStatus);
        if (nextStatus !== "connecting") {
          setHasAttemptedConnection(true);
        }
      },
      onCreatedRequests: (count) => setNewRequestCount((current) => current + count),
    });
    const unregisterStop = registerRealtimeStop(() => coordinator.stop());
    coordinatorRef.current = coordinator;
    coordinator.start();

    return () => {
      unregisterStop();
      if (coordinatorRef.current === coordinator) coordinatorRef.current = null;
      void coordinator.stop();
    };
  }, [authenticated, focused, roomId, visible]);

  const clearNewRequests = React.useCallback(() => setNewRequestCount(0), []);
  const retry = React.useCallback(() => coordinatorRef.current?.retry(), []);
  return {
    status,
    hasAttemptedConnection,
    newRequestCount,
    clearNewRequests,
    retry,
  };
}
