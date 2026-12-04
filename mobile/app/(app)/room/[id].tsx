import * as React from "react";
import {
  View,
  Text,
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Share,
  Platform,
  Linking,
  Pressable,
} from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import {
  request,
  listPlaylists,
  updateRoomMessage,
  updateSolicitudHighlight,
  updateSolicitudState,
  ApiError,
  NetworkError,
} from "@/api/client";
import { RoomResponse, SolicitudResponse, SolicitudState, PlaylistResponse, PlaylistPageResponse } from "@/api/dto";
import { StatusBadge } from "@/components/StatusBadge";
import { formatRoomSchedule, formatSentAt } from "@/utils/dateFormat";
import { Ionicons } from "@expo/vector-icons";
import QRCode from "react-native-qrcode-svg";
import { ScreenContainer } from "@/components/ScreenContainer";
import { ScreenHeader } from "@/components/ScreenHeader";
import { AppButton } from "@/components/AppButton";
import { AppTextField } from "@/components/AppTextField";
import { FadeInView } from "@/components/FadeInView";
import { RoomGenreInsightsCard } from "@/features/rooms/RoomGenreInsightsCard";
import { useRoomGenreInsights } from "@/features/rooms/useRoomGenreInsights";
import {
  copyRoomInvite,
  runInviteAction,
  shareRoomInvite,
  type WebShareNavigator,
} from "@/features/rooms/roomInviteSharing";
import { useRoomRequests } from "@/features/rooms/useRoomRequests";
import { useRoomRealtime } from "@/features/rooms/useRoomRealtime";
import type { RequestStatusFilter } from "@/features/rooms/requestListState";
import { useAuth } from "@/auth/provider";
import { colors, layout, radius, spacing, typography } from "@/theme/theme";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const REQUEST_FILTERS: readonly {
  value: RequestStatusFilter;
  label: string;
}[] = [
  { value: "all", label: "Todas" },
  { value: "pendiente", label: "Pendientes" },
  { value: "aceptada", label: "Aceptadas" },
  { value: "reproducida", label: "Reproducidas" },
  { value: "rechazada", label: "Rechazadas" },
];

function isValidUuid(value: string): boolean {
  return UUID_REGEX.test(value);
}

function isAbsoluteHttpUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

const linkAnchorStyle: React.CSSProperties = {
  display: "flex",
  flexDirection: "row",
  alignItems: "center",
  justifyContent: "center",
  gap: spacing.sm,
  width: "100%",
  minHeight: layout.minTouchTarget,
  paddingLeft: spacing.lg,
  paddingRight: spacing.lg,
  paddingTop: spacing.md,
  paddingBottom: spacing.md,
  border: `1px solid ${colors.border}`,
  borderRadius: radius.control,
  backgroundColor: colors.surface,
  textDecoration: "none",
  boxSizing: "border-box",
};

function SolicitudGenreText({
  generoId,
  generoNombre,
}: {
  generoId: number | null;
  generoNombre: string | null;
}) {
  const nombre = generoNombre?.trim();
  const hasGenero = generoId != null || Boolean(nombre);
  const label = !hasGenero
    ? "Género no indicado"
    : nombre
      ? `Género: ${nombre}`
      : "Género no disponible";

  return (
    <Text
      accessible
      accessibilityRole="text"
      accessibilityLabel={label}
      style={styles.solicitudGenreText}
    >
      {label}
    </Text>
  );
}

function SolicitudBadge({ estado }: { estado: string }) {
  let backgroundColor: string = colors.surfaceRaised;
  let textColor: string = colors.textSecondary;
  let label = estado;

  switch (estado) {
    case "pendiente":
      backgroundColor = "rgba(251, 191, 36, 0.15)";
      textColor = colors.warning;
      label = "Pendiente";
      break;
    case "aceptada":
      backgroundColor = "rgba(74, 222, 128, 0.15)";
      textColor = colors.success;
      label = "Aceptada";
      break;
    case "reproducida":
      backgroundColor = "rgba(107, 114, 128, 0.15)";
      textColor = colors.neutral;
      label = "Reproducida";
      break;
    case "rechazada":
      backgroundColor = "rgba(248, 113, 113, 0.15)";
      textColor = colors.danger;
      label = "Rechazada";
      break;
  }

  return (
    <View style={[styles.solicitudBadge, { backgroundColor }]}>
      <Text style={[styles.solicitudBadgeText, { color: textColor }]}>{label}</Text>
    </View>
  );
}

export default function RoomDetailScreen() {
  const router = useRouter();
  const { loginStatus } = useAuth();
  const params = useLocalSearchParams<{ id: string | string[] }>();

  const rawId = Array.isArray(params.id) ? params.id[0] : params.id;
  const id = rawId && isValidUuid(rawId) ? rawId : null;

  const [room, setRoom] = React.useState<RoomResponse | null>(null);
  const [isLoading, setIsLoading] = React.useState(true);
  const [isSaving, setIsSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [shareMessage, setShareMessage] = React.useState<string | null>(null);
  const [showManualLink, setShowManualLink] = React.useState(false);
  const [inviteAction, setInviteAction] = React.useState<"share" | "copy" | null>(null);
  const [confirmClose, setConfirmClose] = React.useState(false);
  const [djMessageDraft, setDjMessageDraft] = React.useState("");
  const [isEditingDjMessage, setIsEditingDjMessage] = React.useState(false);
  const [isSavingDjMessage, setIsSavingDjMessage] = React.useState(false);
  const [djMessageError, setDjMessageError] = React.useState<string | null>(null);
  const [confirmRemoveDjMessage, setConfirmRemoveDjMessage] = React.useState(false);
  const conflictReloadRef = React.useRef(false);
  const inviteActionInFlightRef = React.useRef(false);
  const activeRoomIdRef = React.useRef<string | null>(id);
  const roomSequenceRef = React.useRef(0);

  // --- Estado de solicitudes ---
  const [actionLoadingId, setActionLoadingId] = React.useState<string | null>(null);
  const [highlightLoadingIds, setHighlightLoadingIds] = React.useState<string[]>([]);
  const [focusedHighlightId, setFocusedHighlightId] = React.useState<string | null>(null);
  const [solicitudActionError, setSolicitudActionError] = React.useState<string | null>(null);
  const [linkError, setLinkError] = React.useState<{ id: string; message: string } | null>(null);

  // --- Pestañas y playlists compartidas (solo DJ) ---
  const [activeTab, setActiveTab] = React.useState<"solicitudes" | "playlists">("solicitudes");
  const [playlists, setPlaylists] = React.useState<PlaylistResponse[]>([]);
  const [playlistsPage, setPlaylistsPage] = React.useState(1);
  const [playlistsHasMore, setPlaylistsHasMore] = React.useState(false);
  const [playlistsLoading, setPlaylistsLoading] = React.useState(false);
  const [playlistsError, setPlaylistsError] = React.useState<string | null>(null);
  const [playlistLinkError, setPlaylistLinkError] = React.useState<{
    id: string;
    message: string;
  } | null>(null);
  const playlistsRequestedRef = React.useRef(false);
  const playlistsSequenceRef = React.useRef(0);
  const requestActionsRef = React.useRef(0);
  const requestActionWaitersRef = React.useRef<(() => void)[]>([]);

  activeRoomIdRef.current = id;

  const roomIsCurrent = room?.id === id;
  const genreInsights = useRoomGenreInsights(id);
  const roomRequests = useRoomRequests(id, roomIsCurrent);
  const synchronizeLoadedRequests = roomRequests.synchronize;
  const waitForRequestActions = React.useCallback(async (): Promise<void> => {
    if (requestActionsRef.current === 0) return;
    await new Promise<void>((resolve) => requestActionWaitersRef.current.push(resolve));
  }, []);
  const synchronizeRequests = React.useCallback(async (): Promise<void> => {
    await waitForRequestActions();
    await synchronizeLoadedRequests();
  }, [synchronizeLoadedRequests, waitForRequestActions]);
  const realtime = useRoomRealtime(
    roomIsCurrent ? id : null,
    loginStatus === "authenticated",
    synchronizeRequests,
    genreInsights.refresh
  );

  React.useEffect(() => {
    if (
      realtime.newRequestCount === 0 ||
      roomRequests.hasActiveCriteria ||
      activeTab !== "solicitudes"
    ) {
      return;
    }

    const timer = setTimeout(realtime.clearNewRequests, 5000);
    return () => clearTimeout(timer);
  }, [
    activeTab,
    realtime.clearNewRequests,
    realtime.newRequestCount,
    roomRequests.hasActiveCriteria,
  ]);

  const beginRequestAction = React.useCallback(() => {
    requestActionsRef.current += 1;
  }, []);
  const endRequestAction = React.useCallback(() => {
    requestActionsRef.current = Math.max(0, requestActionsRef.current - 1);
    if (requestActionsRef.current === 0) {
      const waiters = requestActionWaitersRef.current.splice(0);
      for (const resolve of waiters) resolve();
    }
  }, []);

  const loadRoom = React.useCallback(async () => {
    if (!id) {
      setIsLoading(false);
      setError("Identificador de sala inválido.");
      return;
    }

    const requestedId = id;
    const sequence = roomSequenceRef.current + 1;
    roomSequenceRef.current = sequence;
    setIsLoading(true);
    setError(null);

    try {
      const data = await request<RoomResponse>("GET", `/api/rooms/${requestedId}`);
      if (activeRoomIdRef.current !== requestedId || roomSequenceRef.current !== sequence) return;
      setRoom(data);
    } catch (err) {
      if (activeRoomIdRef.current !== requestedId || roomSequenceRef.current !== sequence) return;
      if (err instanceof ApiError) {
        if (err.status === 404) {
          setError("Sala no encontrada, ajena o caducada.");
        } else if (err.status === 401 || err.status === 403) {
          setError("Tu sesión no tiene permiso para ver esta sala.");
        } else {
          setError(err.message || "No se pudo cargar la sala.");
        }
      } else if (err instanceof NetworkError) {
        setError("Sin conexión con el servidor. Revisa tu red.");
      } else {
        setError("Error inesperado al cargar la sala.");
      }
    } finally {
      if (activeRoomIdRef.current === requestedId && roomSequenceRef.current === sequence) {
        setIsLoading(false);
      }
    }
  }, [id]);

  React.useEffect(() => {
    roomSequenceRef.current += 1;
    playlistsSequenceRef.current += 1;
    playlistsRequestedRef.current = false;
    setRoom(null);
    setIsLoading(true);
    setIsSaving(false);
    setError(null);
    setConfirmClose(false);
    setShareMessage(null);
    setShowManualLink(false);
    setDjMessageDraft("");
    setIsEditingDjMessage(false);
    setIsSavingDjMessage(false);
    setDjMessageError(null);
    setConfirmRemoveDjMessage(false);
    setActionLoadingId(null);
    setHighlightLoadingIds([]);
    setFocusedHighlightId(null);
    setSolicitudActionError(null);
    setLinkError(null);
    setPlaylists([]);
    setPlaylistsPage(1);
    setPlaylistsHasMore(false);
    setPlaylistsLoading(false);
    setPlaylistsError(null);
    setPlaylistLinkError(null);
    conflictReloadRef.current = false;
  }, [id]);

  React.useEffect(() => {
    loadRoom();
  }, [loadRoom]);

  const handleStateChange = async (newState: string) => {
    if (!id || isSaving || !roomIsCurrent || !room) return;

    const requestedId = id;
    setIsSaving(true);
    setError(null);

    try {
      const updated = await request<RoomResponse>(
        "PATCH",
        `/api/rooms/${id}/state`,
        {
          body: { state: newState, version: room.version },
        }
      );
      if (activeRoomIdRef.current !== requestedId) return;
      setRoom(updated);
      setConfirmClose(false);
    } catch (err) {
      if (activeRoomIdRef.current !== requestedId) return;
      if (err instanceof ApiError && err.status === 409) {
        setError(
          err.message ||
            "La sala cambió en el servidor. Recargando los datos actuales…"
        );
        if (!conflictReloadRef.current) {
          conflictReloadRef.current = true;
          await loadRoom();
          conflictReloadRef.current = false;
        }
      } else if (err instanceof ApiError && err.status === 404) {
        setError("La sala ya no existe o fue eliminada.");
      } else if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
        setError("Tu sesión no tiene permiso para modificar esta sala.");
      } else if (err instanceof NetworkError) {
        setError("Sin conexión con el servidor. Revisa tu red.");
      } else {
        setError(
          err instanceof Error ? err.message : "Error al cambiar el estado."
        );
      }
    } finally {
      if (activeRoomIdRef.current === requestedId) setIsSaving(false);
    }
  };

  const handleClose = () => {
    setConfirmClose(true);
  };

  React.useEffect(() => {
    if (!room || !roomIsCurrent || isEditingDjMessage) return;
    setDjMessageDraft(room.djMessage ?? "");
  }, [room, roomIsCurrent, isEditingDjMessage]);

  const handleStartEditDjMessage = () => {
    setDjMessageDraft(room?.djMessage ?? "");
    setIsEditingDjMessage(true);
    setDjMessageError(null);
    setConfirmRemoveDjMessage(false);
  };

  const handleCancelDjMessage = () => {
    setDjMessageDraft(room?.djMessage ?? "");
    setIsEditingDjMessage(false);
    setDjMessageError(null);
    setConfirmRemoveDjMessage(false);
  };

  const handleSaveDjMessage = async (message: string | null) => {
    if (!id || !room || !roomIsCurrent || isSavingDjMessage) return;

    const requestedId = id;
    setIsSavingDjMessage(true);
    setDjMessageError(null);

    try {
      const updated = await updateRoomMessage(requestedId, message, room.version);
      if (activeRoomIdRef.current !== requestedId) return;
      setRoom(updated);
      setDjMessageDraft(updated.djMessage ?? "");
      setIsEditingDjMessage(false);
      setConfirmRemoveDjMessage(false);
    } catch (err) {
      if (activeRoomIdRef.current !== requestedId) return;
      if (err instanceof ApiError && err.status === 409) {
        setDjMessageError(
          "La sala cambió. Revisa tu mensaje y vuelve a guardarlo."
        );
        await loadRoom();
      } else if (err instanceof ApiError && err.status === 404) {
        setDjMessageError("La sala ya no existe o fue eliminada.");
      } else if (
        err instanceof ApiError &&
        (err.status === 401 || err.status === 403)
      ) {
        setDjMessageError("Tu sesión no tiene permiso para modificar esta sala.");
      } else if (err instanceof ApiError) {
        setDjMessageError(err.message || "No se pudo guardar el mensaje.");
      } else if (err instanceof NetworkError) {
        setDjMessageError("Sin conexión con el servidor. Revisa tu red.");
      } else {
        setDjMessageError("Error inesperado al guardar el mensaje.");
      }
    } finally {
      if (activeRoomIdRef.current === requestedId) setIsSavingDjMessage(false);
    }
  };

  // --- Carga de playlists (carga perezosa al abrir la pestaña) ---
  const loadPlaylists = React.useCallback(
    async (page: number = 1, append: boolean = false) => {
      if (!id) return;

      const requestedId = id;
      const sequence = playlistsSequenceRef.current + 1;
      playlistsSequenceRef.current = sequence;
      setPlaylistsLoading(true);
      setPlaylistsError(null);

      try {
        const data: PlaylistPageResponse = await listPlaylists(requestedId, { page, pageSize: 20 });
        if (
          activeRoomIdRef.current !== requestedId ||
          playlistsSequenceRef.current !== sequence
        ) return;
        if (append) {
          setPlaylists((previous) => {
            const merged = new Map(previous.map((item) => [item.id, item]));
            for (const item of data.items) merged.set(item.id, item);
            return Array.from(merged.values());
          });
        } else {
          setPlaylists(data.items);
        }
        setPlaylistsPage(data.page);
        setPlaylistsHasMore(data.hasMore);
      } catch (err) {
        if (
          activeRoomIdRef.current !== requestedId ||
          playlistsSequenceRef.current !== sequence
        ) return;
        if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
          setPlaylistsError("Tu sesión no tiene permiso para ver las playlists.");
        } else if (err instanceof ApiError && err.status === 404) {
          setPlaylistsError("Sala no encontrada.");
        } else if (err instanceof NetworkError) {
          setPlaylistsError("Sin conexión con el servidor.");
        } else {
          setPlaylistsError("No se pudieron cargar las playlists.");
        }
      } finally {
        if (
          activeRoomIdRef.current === requestedId &&
          playlistsSequenceRef.current === sequence
        ) {
          setPlaylistsLoading(false);
        }
      }
    },
    [id]
  );

  React.useEffect(() => {
    if (activeTab === "playlists" && roomIsCurrent && !playlistsRequestedRef.current) {
      playlistsRequestedRef.current = true;
      loadPlaylists(1);
    }
  }, [activeTab, loadPlaylists, roomIsCurrent]);

  const handleRefreshPlaylists = () => {
    loadPlaylists(1);
  };

  const handleLoadMorePlaylists = () => {
    if (!playlistsLoading && playlistsHasMore) {
      loadPlaylists(playlistsPage + 1, true);
    }
  };

  const handleOpenPlaylistEnlace = React.useCallback((playlistId: string, url: string) => {
    if (Platform.OS === "web" || !isAbsoluteHttpUrl(url)) return;

    setPlaylistLinkError(null);
    Linking.openURL(url).catch(() => {
      setPlaylistLinkError({
        id: playlistId,
        message: "No se pudo abrir el enlace. Verifica la URL o inténtalo de nuevo.",
      });
    });
  }, []);

  // --- Acciones sobre solicitudes ---
  const handleSolicitudAction = async (solicitud: SolicitudResponse, nuevoEstado: SolicitudState) => {
    if (!id || actionLoadingId || highlightLoadingIds.includes(solicitud.id)) return;

    const requestedId = id;
    beginRequestAction();
    setActionLoadingId(solicitud.id);
    setSolicitudActionError(null);

    try {
      await updateSolicitudState(id, solicitud.id, nuevoEstado, solicitud.version);
      if (activeRoomIdRef.current !== requestedId) return;
      await roomRequests.synchronize();
    } catch (err) {
      if (activeRoomIdRef.current !== requestedId) return;
      if (err instanceof ApiError && err.status === 409) {
        setSolicitudActionError("La solicitud cambió en el servidor. Se muestran los datos actuales.");
        await roomRequests.synchronize();
      } else if (err instanceof ApiError && err.status === 404) {
        setSolicitudActionError("Solicitud no encontrada.");
        await roomRequests.synchronize();
      } else if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
        setSolicitudActionError("Tu sesión no tiene permiso para modificar solicitudes.");
      } else if (err instanceof NetworkError) {
        setSolicitudActionError("Sin conexión con el servidor.");
      } else {
        setSolicitudActionError("No se pudo actualizar la solicitud.");
      }
    } finally {
      endRequestAction();
      if (activeRoomIdRef.current === requestedId) setActionLoadingId(null);
    }
  };

  const handleToggleHighlight = async (solicitud: SolicitudResponse) => {
    if (
      !id ||
      actionLoadingId === solicitud.id ||
      highlightLoadingIds.includes(solicitud.id)
    ) {
      return;
    }

    const requestedId = id;
    const nextValue = !solicitud.isHighlighted;
    beginRequestAction();
    setHighlightLoadingIds((current) => [...current, solicitud.id]);
    setSolicitudActionError(null);

    try {
      await updateSolicitudHighlight(id, solicitud.id, nextValue, solicitud.version);
      if (activeRoomIdRef.current !== requestedId) return;
      await roomRequests.synchronize();
    } catch (err) {
      if (activeRoomIdRef.current !== requestedId) return;
      if (err instanceof ApiError && err.status === 409) {
        setSolicitudActionError(
          "La solicitud cambió. Actualizamos sus datos; inténtalo de nuevo"
        );
        await roomRequests.synchronize();
      } else if (err instanceof ApiError && err.status === 404) {
        setSolicitudActionError("Solicitud no encontrada.");
        await roomRequests.synchronize();
      } else if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
        setSolicitudActionError("Tu sesión no tiene permiso para modificar solicitudes.");
      } else if (err instanceof NetworkError) {
        setSolicitudActionError("Sin conexión con el servidor.");
      } else {
        setSolicitudActionError("No se pudo actualizar el destacado.");
      }
    } finally {
      endRequestAction();
      if (activeRoomIdRef.current === requestedId) {
        setHighlightLoadingIds((current) =>
          current.filter((itemId) => itemId !== solicitud.id)
        );
      }
    }
  };

  const handleRefreshSolicitudes = () => {
    setSolicitudActionError(null);
    void roomRequests.synchronize();
    void genreInsights.refresh();
  };

  const handleViewAllRequests = () => {
    roomRequests.clearCriteria();
    setActiveTab("solicitudes");
    realtime.clearNewRequests();
  };

  const handleLoadMoreSolicitudes = () => {
    void roomRequests.loadMore();
  };

  const handleOpenEnlace = React.useCallback((solicitudId: string, url: string) => {
    if (Platform.OS === "web" || !isAbsoluteHttpUrl(url)) return;

    setLinkError(null);
    Linking.openURL(url).catch(() => {
      setLinkError({
        id: solicitudId,
        message: "No se pudo abrir el enlace. Verifica la URL o inténtalo de nuevo.",
      });
    });
  }, []);

  const handleShare = async () => {
    if (!room) return;

    const webNavigator = (globalThis as { navigator?: WebShareNavigator }).navigator;
    const result = await runInviteAction(inviteActionInFlightRef, async () => {
      setInviteAction("share");
      setShareMessage(null);
      setShowManualLink(false);
      try {
        return await shareRoomInvite({
          platform: Platform.OS,
          room,
          webNavigator,
          nativeShare: Share.share,
          dismissedAction: Share.dismissedAction,
        });
      } finally {
        setInviteAction(null);
      }
    });

    if (result === "opened") {
      setShareMessage("Se abrió el menú para compartir.");
    } else if (result === "unavailable" || result === "failed") {
      setShowManualLink(true);
      setShareMessage(
        Platform.OS === "web"
          ? "No se pudo abrir el menú para compartir. Copia el enlace o selecciónalo manualmente."
          : "No se pudo abrir el menú para compartir. Selecciona el enlace y cópialo manualmente."
      );
    }
  };

  const handleCopyInvite = async () => {
    if (!room) return;

    const webNavigator = (globalThis as { navigator?: WebShareNavigator }).navigator;
    const result = await runInviteAction(inviteActionInFlightRef, async () => {
      setInviteAction("copy");
      setShareMessage(null);
      try {
        return await copyRoomInvite(room.inviteUrl, webNavigator);
      } finally {
        setInviteAction(null);
      }
    });

    if (result === "copied") {
      setShowManualLink(false);
      setShareMessage("Enlace copiado al portapapeles.");
    } else if (result === "unavailable" || result === "failed") {
      setShowManualLink(true);
      setShareMessage(
        "No se pudo copiar automáticamente. Selecciona el enlace de abajo y cópialo manualmente."
      );
    }
  };

  

  // --- Early returns ---
  const handleBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace("/(app)");
  };

  if (!id) {
    return (
      <View style={styles.centered}>
        <Text style={styles.errorText}>Identificador de sala inválido.</Text>
        <AppButton title="Volver" variant="secondary" onPress={handleBack} />
      </View>
    );
  }

  if (isLoading && !roomIsCurrent) {
    return (
      <ScreenContainer>
        <View style={styles.centered}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      </ScreenContainer>
    );
  }

  if (error && !roomIsCurrent) {
    return (
      <ScreenContainer>
        <View style={styles.stateBox}>
          <Ionicons name="cloud-offline-outline" size={40} color={colors.danger} />
          <Text style={styles.errorText}>{error}</Text>
          <AppButton title="Reintentar" variant="secondary" onPress={loadRoom} />
          <AppButton title="Volver" variant="secondary" onPress={handleBack} />
        </View>
      </ScreenContainer>
    );
  }

  if (!roomIsCurrent || !room) {
    return (
      <ScreenContainer>
        <View style={styles.centered}>
          <Text style={styles.errorText}>La sala no está disponible o ha sido eliminada.</Text>
          <AppButton title="Volver" variant="secondary" onPress={handleBack} />
        </View>
      </ScreenContainer>
    );
  }

  // Room is definitely defined after the early returns above
  const roomSafe = room;
  const canModify = !roomSafe.hasEnded && !isSaving;

  const schedule = formatRoomSchedule(roomSafe.startsAt, roomSafe.endsAt, roomSafe.timezone);
  const scheduleLabel = schedule
    ? [schedule.primary, schedule.secondary].filter(Boolean).join(" – ")
    : null;

  return (
    <ScreenContainer>
      <ScreenHeader showBack showBrand />
      <FadeInView style={styles.fade}>
        <ScrollView
          style={styles.scrollView}
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.nombreRow}>
            <Text style={styles.nombreText}>{roomSafe.nombre}</Text>
          </View>

          <View style={styles.estadoRow}>
            <StatusBadge estado={roomSafe.estado} hasEnded={roomSafe.hasEnded} />
          </View>

          {scheduleLabel ? (
            <View style={styles.scheduleSection}>
              <View style={styles.scheduleRow}>
                <Ionicons
                  name="calendar-outline"
                  size={16}
                  color={colors.textSecondary}
                />
                <Text style={styles.scheduleText}>{scheduleLabel}</Text>
              </View>
            </View>
          ) : null}

      <View style={styles.inviteCard}>
        <Text style={styles.inviteTitle}>Invita a tu público</Text>

        <View style={styles.codigoBlock}>
          <Text style={styles.codigoLabel}>Código de acceso</Text>
          <Text style={styles.codigoValue}>{roomSafe.codigo}</Text>
        </View>

        <View style={styles.qrFrame}>
          <QRCode
            value={roomSafe.inviteUrl}
            size={120}
            color="#000000"
            backgroundColor="#ffffff"
          />
        </View>

        <AppButton
          title="Compartir enlace"
          appearance="neon"
          onPress={handleShare}
          iconName="share-social-outline"
          loading={inviteAction === "share"}
          disabled={inviteAction !== null}
          style={styles.shareButton}
        />
        {Platform.OS === "web" ? (
          <AppButton
            title="Copiar enlace"
            variant="secondary"
            onPress={handleCopyInvite}
            iconName="copy-outline"
            loading={inviteAction === "copy"}
            disabled={inviteAction !== null}
            style={styles.copyInviteButton}
          />
        ) : null}
        {shareMessage ? (
          <Text style={styles.webNote} accessibilityLiveRegion="polite">
            {shareMessage}
          </Text>
        ) : null}
        {showManualLink ? (
          <Text style={styles.inviteUrl} selectable>
            {roomSafe.inviteUrl}
          </Text>
        ) : null}

        {!confirmClose && (
          <View style={styles.actions}>
            {roomSafe.estado === "abierta" && (
              <>
                <AppButton
                  title={isSaving ? "Guardando…" : "Pausar"}
                  appearance="neon"
                  neonTone="warning"
                  neonIntensity="subtle"
                  onPress={() => handleStateChange("pausada")}
                  disabled={!canModify}
                  style={styles.stateActionButton}
                />
                <AppButton
                  title="Cerrar"
                  appearance="neon"
                  neonTone="danger"
                  neonIntensity="subtle"
                  onPress={handleClose}
                  variant="danger"
                  disabled={!canModify}
                  style={styles.stateActionButton}
                />
              </>
            )}

            {roomSafe.estado === "pausada" && (
              <>
                <AppButton
                  title={isSaving ? "Guardando…" : "Reabrir"}
                  appearance="neon"
                  neonTone="success"
                  neonIntensity="subtle"
                  onPress={() => handleStateChange("abierta")}
                  disabled={!canModify}
                  style={styles.stateActionButton}
                />
                <AppButton
                  title="Cerrar"
                  appearance="neon"
                  neonTone="danger"
                  neonIntensity="subtle"
                  onPress={handleClose}
                  variant="danger"
                  disabled={!canModify}
                  style={styles.stateActionButton}
                />
              </>
            )}

            {roomSafe.estado === "cerrada" && (
              <AppButton
                title={isSaving ? "Guardando…" : "Reactivar"}
                appearance="neon"
                neonTone="success"
                neonIntensity="subtle"
                onPress={() => handleStateChange("abierta")}
                disabled={!canModify}
                style={styles.stateActionButton}
              />
            )}
          </View>
        )}

        {confirmClose && (
          <View style={styles.confirmBox}>
            <Text style={styles.confirmText}>
              ¿Seguro que quieres cerrar esta sala? Los invitados ya no podrán enviar peticiones.
            </Text>
            <View style={styles.confirmActions}>
              <AppButton
                title="Confirmar cierre"
                appearance="neon"
                neonTone="danger"
                neonIntensity="subtle"
                onPress={() => handleStateChange("cerrada")}
                variant="danger"
                disabled={isSaving}
                style={styles.stateActionButton}
              />
              <AppButton
                title="Cancelar"
                onPress={() => setConfirmClose(false)}
                disabled={isSaving}
                style={styles.stateActionButton}
              />
            </View>
          </View>
        )}
      </View>

      <View style={styles.djMessageCard}>
        <Text style={styles.djMessageTitle}>Mensaje del DJ</Text>
        <Text style={styles.djMessageSubtitle}>
          Visible para los invitados de esta sala.
        </Text>

        {isEditingDjMessage ? (
          <View style={styles.djMessageForm}>
            <AppTextField
              label="Mensaje para los invitados"
              labelPosition="hidden"
              value={djMessageDraft}
              onChangeText={setDjMessageDraft}
              placeholder="Escribe un mensaje para tus invitados"
              multiline
              numberOfLines={4}
              maxLength={300}
              helpText={`${djMessageDraft.length}/300 caracteres`}
              errorText={djMessageError}
              hasError={Boolean(djMessageError)}
            />
            <View style={styles.djMessageActions}>
              <AppButton
                title={isSavingDjMessage ? "Guardando…" : "Guardar mensaje"}
                appearance="neon"
                onPress={() => handleSaveDjMessage(djMessageDraft)}
                disabled={
                  isSavingDjMessage || djMessageDraft.trim().length === 0
                }
                style={styles.djMessageActionButton}
              />
              <AppButton
                title="Cancelar"
                variant="secondary"
                onPress={handleCancelDjMessage}
                disabled={isSavingDjMessage}
                style={styles.djMessageActionButton}
              />
            </View>

            {roomSafe.djMessage ? (
              confirmRemoveDjMessage ? (
                <View style={styles.djMessageConfirm}>
                  <Text style={styles.djMessageConfirmText}>
                    ¿Quitar el mensaje? Los invitados dejarán de verlo.
                  </Text>
                  <View style={styles.djMessageActions}>
                    <AppButton
                      title={isSavingDjMessage ? "Quitando…" : "Confirmar"}
                      appearance="neon"
                      neonTone="danger"
                      neonIntensity="subtle"
                      variant="danger"
                      onPress={() => handleSaveDjMessage(null)}
                      disabled={isSavingDjMessage}
                      style={styles.djMessageActionButton}
                    />
                    <AppButton
                      title="Cancelar"
                      variant="secondary"
                      onPress={() => setConfirmRemoveDjMessage(false)}
                      disabled={isSavingDjMessage}
                      style={styles.djMessageActionButton}
                    />
                  </View>
                </View>
              ) : (
                <AppButton
                  title="Quitar mensaje"
                  variant="danger"
                  onPress={() => setConfirmRemoveDjMessage(true)}
                  disabled={isSavingDjMessage}
                  style={styles.djMessageRemoveButton}
                />
              )
            ) : null}
          </View>
        ) : (
          <View style={styles.djMessageForm}>
            <View style={styles.djMessageBody}>
              <Text
                style={
                  roomSafe.djMessage
                    ? styles.djMessageText
                    : styles.djMessageEmptyText
                }
                selectable={Boolean(roomSafe.djMessage)}
              >
                {roomSafe.djMessage ??
                  "Aún no has añadido un mensaje para tus invitados."}
              </Text>
            </View>
            <AppButton
              title={roomSafe.djMessage ? "Editar mensaje" : "Añadir mensaje"}
              variant="secondary"
              onPress={handleStartEditDjMessage}
              style={styles.djMessageRemoveButton}
            />
          </View>
        )}
      </View>

      <RoomGenreInsightsCard
        data={genreInsights.data}
        isLoading={genreInsights.isLoading}
        isRefreshing={genreInsights.isRefreshing}
        error={genreInsights.error}
        onRetry={() => {
          void genreInsights.retry();
        }}
      />

      {/* Selector de pestañas: Solicitudes / Playlists */}
      {realtime.hasAttemptedConnection && realtime.status !== "connected" ? (
        <View
          style={styles.realtimeStatus}
          accessible
          accessibilityLiveRegion="polite"
        >
          <Ionicons
            name="cloud-offline-outline"
            size={16}
            color={colors.textSecondary}
          />
          <Text style={styles.realtimeStatusText}>
            {realtime.status === "reconnecting" || realtime.status === "connecting"
              ? "Reconectando…"
              : "Sin conexión en tiempo real"}
          </Text>
          {realtime.status === "disconnected" ? (
            <Pressable
              onPress={realtime.retry}
              accessibilityRole="button"
              accessibilityLabel="Reintentar conexión en tiempo real"
              style={({ pressed }) => [
                styles.realtimeRetry,
                pressed && styles.requestFilterButtonPressed,
              ]}
            >
              <Text style={styles.realtimeRetryText}>Reintentar</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}

      {realtime.newRequestCount > 0 ? (
        <View
          style={styles.realtimeNotice}
          accessible
          accessibilityLiveRegion="polite"
        >
          <Text style={styles.realtimeNoticeText}>
            {realtime.newRequestCount === 1
              ? "Nueva solicitud recibida"
              : `${realtime.newRequestCount} solicitudes nuevas`}
          </Text>
          {roomRequests.hasActiveCriteria ? (
            <Pressable
              onPress={handleViewAllRequests}
              accessibilityRole="button"
              style={({ pressed }) => [
                styles.realtimeViewAll,
                pressed && styles.requestFilterButtonPressed,
              ]}
            >
              <Text style={styles.realtimeViewAllText}>Ver todas</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}

      <View style={styles.tabsBar} accessibilityRole="tablist" accessibilityLabel="Secciones de la sala">
        <Pressable
          onPress={() => setActiveTab("solicitudes")}
          accessibilityRole="tab"
          accessibilityLabel="Solicitudes"
          accessibilityState={{ selected: activeTab === "solicitudes" }}
          style={({ pressed }) => [
            styles.tabButton,
            activeTab === "solicitudes" && styles.tabButtonActive,
            pressed && styles.tabButtonPressed,
          ]}
        >
          <Ionicons
            name="musical-notes-outline"
            size={18}
            color={activeTab === "solicitudes" ? colors.onPrimary : colors.textSecondary}
          />
          <Text
            style={[styles.tabLabel, activeTab === "solicitudes" && styles.tabLabelActive]}
          >
            Solicitudes
          </Text>
        </Pressable>

        <Pressable
          onPress={() => setActiveTab("playlists")}
          accessibilityRole="tab"
          accessibilityLabel="Playlists"
          accessibilityState={{ selected: activeTab === "playlists" }}
          style={({ pressed }) => [
            styles.tabButton,
            activeTab === "playlists" && styles.tabButtonActive,
            pressed && styles.tabButtonPressed,
          ]}
        >
          <Ionicons
            name="list-outline"
            size={18}
            color={activeTab === "playlists" ? colors.onPrimary : colors.textSecondary}
          />
          <Text style={[styles.tabLabel, activeTab === "playlists" && styles.tabLabelActive]}>
            Playlists
          </Text>
        </Pressable>
      </View>

      {/* Sección de solicitudes */}
      {activeTab === "solicitudes" && (
      <View style={styles.solicitudesSection}>
        <View style={styles.solicitudesHeader}>
          <Text style={styles.solicitudesTitle}>Solicitudes</Text>
          <Pressable
            onPress={handleRefreshSolicitudes}
            disabled={roomRequests.isLoadingInitial || roomRequests.isRefreshing}
            accessibilityRole="button"
            accessibilityLabel="Actualizar solicitudes"
            accessibilityState={{
              disabled: roomRequests.isLoadingInitial || roomRequests.isRefreshing,
            }}
            style={({ pressed }) => [
              styles.refreshButton,
              pressed && styles.refreshButtonPressed,
            ]}
          >
            {roomRequests.isLoadingInitial || roomRequests.isRefreshing ? (
              <ActivityIndicator size="small" color={colors.primary} />
            ) : (
              <Ionicons
                name="refresh-outline"
                size={20}
                color={colors.textSecondary}
              />
            )}
          </Pressable>
        </View>

        <View style={styles.requestControls}>
          <AppTextField
            label="Buscar solicitudes"
            labelPosition="hidden"
            placeholder="Buscar canción o artista"
            value={roomRequests.searchText}
            onChangeText={roomRequests.setSearchText}
            onClear={() => roomRequests.setSearchText("")}
            clearAccessibilityLabel="Limpiar búsqueda"
            leadingIconName="search-outline"
            maxLength={100}
            autoCapitalize="none"
            autoCorrect={false}
            style={styles.requestSearchInput}
          />

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.requestFiltersContent}
            style={styles.requestFiltersScroll}
            accessibilityLabel="Filtrar solicitudes por estado"
          >
            {REQUEST_FILTERS.map((filter) => {
              const selected = roomRequests.statusFilter === filter.value;
              return (
                <Pressable
                  key={filter.value}
                  onPress={() => roomRequests.setStatusFilter(filter.value)}
                  accessibilityRole="button"
                  accessibilityLabel={filter.label}
                  accessibilityState={{ selected }}
                  style={({ pressed }) => [
                    styles.requestFilterButton,
                    selected && styles.requestFilterButtonSelected,
                    pressed && styles.requestFilterButtonPressed,
                  ]}
                >
                  <Text
                    style={[
                      styles.requestFilterLabel,
                      selected && styles.requestFilterLabelSelected,
                    ]}
                  >
                    {filter.label}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

          <Pressable
            onPress={() => roomRequests.setHighlightedOnly(!roomRequests.highlightedOnly)}
            accessibilityRole="switch"
            accessibilityLabel="Solo solicitudes destacadas"
            accessibilityState={{ checked: roomRequests.highlightedOnly }}
            style={({ pressed }) => [
              styles.highlightFilterButton,
              roomRequests.highlightedOnly && styles.highlightFilterButtonSelected,
              pressed && styles.requestFilterButtonPressed,
            ]}
          >
            <Ionicons
              name={roomRequests.highlightedOnly ? "star" : "star-outline"}
              size={16}
              color={
                roomRequests.highlightedOnly ? colors.primary : colors.textSecondary
              }
            />
            <Text
              style={[
                styles.requestFilterLabel,
                roomRequests.highlightedOnly && styles.requestFilterLabelSelected,
              ]}
            >
              Solo destacadas
            </Text>
          </Pressable>
        </View>

        {(roomRequests.error || solicitudActionError) && (
          <View style={styles.solicitudesErrorBanner}>
            <Text style={styles.solicitudesErrorText}>
              {solicitudActionError ?? roomRequests.error}
            </Text>
            {roomRequests.error ? (
              <AppButton
                title="Reintentar"
                variant="secondary"
                onPress={() => {
                  void roomRequests.synchronize();
                }}
                style={styles.requestRetryButton}
              />
            ) : null}
          </View>
        )}

        {roomRequests.isLoadingInitial && roomRequests.items.length === 0 ? (
          <View style={styles.solicitudesCentered}>
            <ActivityIndicator size="small" color={colors.primary} />
          </View>
        ) : roomRequests.items.length === 0 && !roomRequests.error ? (
          <View style={styles.solicitudesCentered}>
            <Ionicons
              name={roomRequests.hasOnlyHighlightFilter ? "star-outline" : "musical-notes-outline"}
              size={32}
              color={colors.neutral}
            />
            <Text style={styles.solicitudesEmptyText}>
              {roomRequests.hasOnlyHighlightFilter
                ? "Aún no tienes solicitudes destacadas"
                : roomRequests.hasActiveCriteria
                  ? "No hay solicitudes que coincidan"
                  : "No hay solicitudes todavía."}
            </Text>
            {roomRequests.hasOnlyHighlightFilter ? (
              <Text style={styles.solicitudesEmptyHelpText}>
                Toca la estrella de una solicitud para tenerla a la mano
              </Text>
            ) : null}
            {roomRequests.hasActiveCriteria ? (
              <AppButton
                title="Limpiar búsqueda y filtros"
                variant="secondary"
                onPress={roomRequests.clearCriteria}
                style={styles.clearRequestFiltersButton}
              />
            ) : null}
          </View>
        ) : (
          <>
            {roomRequests.items.map(s => {
              const enlace = s.enlace;
              const enlaceValido = enlace ? isAbsoluteHttpUrl(enlace) : false;

              return (
                <View key={s.id} style={styles.solicitudCard}>
                  <View style={styles.solicitudTopRow}>
                    <Text style={styles.solicitudNombre}>{s.nombre}</Text>
                    <View style={styles.solicitudTopActions}>
                      <Pressable
                        onPress={() => handleToggleHighlight(s)}
                        onFocus={() => setFocusedHighlightId(s.id)}
                        onBlur={() => {
                          setFocusedHighlightId((current) =>
                            current === s.id ? null : current
                          );
                        }}
                        disabled={
                          actionLoadingId === s.id ||
                          highlightLoadingIds.includes(s.id)
                        }
                        accessibilityRole="button"
                        accessibilityLabel={
                          s.isHighlighted ? "Quitar destacado" : "Destacar solicitud"
                        }
                        accessibilityState={{
                          selected: s.isHighlighted,
                          disabled:
                            actionLoadingId === s.id ||
                            highlightLoadingIds.includes(s.id),
                        }}
                        style={({ pressed }) => [
                          styles.highlightButton,
                          s.isHighlighted && styles.highlightButtonSelected,
                          focusedHighlightId === s.id && styles.highlightButtonFocused,
                          pressed && styles.highlightButtonPressed,
                        ]}
                      >
                        <Ionicons
                          name={s.isHighlighted ? "star" : "star-outline"}
                          size={22}
                          color={s.isHighlighted ? colors.primary : colors.textSecondary}
                        />
                      </Pressable>
                      <SolicitudBadge estado={s.estado} />
                    </View>
                  </View>

                  {s.artista ? (
                    <Text style={styles.solicitudMeta}>{s.artista}</Text>
                  ) : null}

                  <SolicitudGenreText
                    generoId={s.generoId}
                    generoNombre={s.generoNombre}
                  />

                  {enlaceValido ? (
                    <View style={styles.linkSection}>
                      {Platform.OS === "web" ? (
                        <a
                          href={enlace!}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`Abrir canción: ${enlace}`}
                          style={linkAnchorStyle}
                        >
                          <Ionicons
                            name="link-outline"
                            size={16}
                            color={colors.primary}
                          />
                          <Text style={styles.linkText}>Abrir canción</Text>
                        </a>
                      ) : (
                        <Pressable
                          onPress={() => handleOpenEnlace(s.id, enlace!)}
                          accessibilityRole="link"
                          accessibilityLabel={`Abrir canción: ${enlace}`}
                          style={({ pressed }) => [
                            styles.linkPressable,
                            pressed && styles.linkPressablePressed,
                          ]}
                        >
                          <Ionicons
                            name="link-outline"
                            size={16}
                            color={colors.primary}
                          />
                          <Text style={styles.linkText}>Abrir canción</Text>
                        </Pressable>
                      )}
                      {linkError?.id === s.id ? (
                        <Text style={styles.linkErrorText}>
                          {linkError.message}
                        </Text>
                      ) : null}
                    </View>
                  ) : null}

                  <View style={styles.solicitudActions}>
                    {s.estado === "pendiente" && (
                      <>
                        <AppButton
                          title="Aceptar"
                          appearance="neon"
                          neonTone="success"
                          neonIntensity="subtle"
                          onPress={() => handleSolicitudAction(s, "aceptada")}
                          disabled={
                            actionLoadingId !== null ||
                            highlightLoadingIds.includes(s.id)
                          }
                          loading={actionLoadingId === s.id}
                          style={styles.solicitudActionBtn}
                        />
                        <AppButton
                          title="Rechazar"
                          appearance="neon"
                          neonTone="danger"
                          neonIntensity="subtle"
                          onPress={() => handleSolicitudAction(s, "rechazada")}
                          variant="danger"
                          disabled={
                            actionLoadingId !== null ||
                            highlightLoadingIds.includes(s.id)
                          }
                          style={styles.solicitudActionBtn}
                        />
                      </>
                    )}

                    {s.estado === "aceptada" && (
                      <>
                        <AppButton
                          title="Marcar reproducida"
                          appearance="neon"
                          neonIntensity="subtle"
                          onPress={() => handleSolicitudAction(s, "reproducida")}
                          variant="primary"
                          disabled={
                            actionLoadingId !== null ||
                            highlightLoadingIds.includes(s.id)
                          }
                          loading={actionLoadingId === s.id}
                          style={styles.solicitudActionBtn}
                        />
                        <AppButton
                          title="Rechazar"
                          appearance="neon"
                          neonTone="danger"
                          neonIntensity="subtle"
                          onPress={() => handleSolicitudAction(s, "rechazada")}
                          variant="danger"
                          disabled={
                            actionLoadingId !== null ||
                            highlightLoadingIds.includes(s.id)
                          }
                          style={styles.solicitudActionBtn}
                        />
                      </>
                    )}

                    {(s.estado === "reproducida" || s.estado === "rechazada") && (
                      <Text style={styles.solicitudNoActions}>Sin acciones disponibles</Text>
                    )}
                  </View>
                </View>
              );
            })}

            {roomRequests.isLoadingMore && (
              <View style={styles.solicitudesCentered}>
                <ActivityIndicator size="small" color={colors.primary} />
              </View>
            )}

            {roomRequests.hasMore && !roomRequests.isLoadingMore && (
              <AppButton
                title="Cargar más"
                onPress={handleLoadMoreSolicitudes}
                variant="secondary"
                style={styles.loadMoreButton}
              />
            )}
          </>
        )}
      </View>
      )}

      {/* Sección de playlists (solo el DJ) */}
      {activeTab === "playlists" && (
        <View style={styles.solicitudesSection}>
          <View style={styles.solicitudesHeader}>
            <Text style={styles.solicitudesTitle}>Playlists</Text>
            <Pressable
              onPress={handleRefreshPlaylists}
              disabled={playlistsLoading}
              accessibilityRole="button"
              accessibilityLabel="Actualizar playlists"
              accessibilityState={{ disabled: playlistsLoading }}
              style={({ pressed }) => [
                styles.refreshButton,
                pressed && styles.refreshButtonPressed,
              ]}
            >
              {playlistsLoading ? (
                <ActivityIndicator size="small" color={colors.primary} />
              ) : (
                <Ionicons
                  name="refresh-outline"
                  size={20}
                  color={colors.textSecondary}
                />
              )}
            </Pressable>
          </View>

          <Text style={styles.playlistsHint}>
            Los invitados comparten playlists desde su sala; aquí aparecen todas las de tu
            sesión.
          </Text>

          {playlistsError && (
            <View style={styles.solicitudesErrorBanner}>
              <Text style={styles.solicitudesErrorText}>{playlistsError}</Text>
              <AppButton
                title="Reintentar"
                variant="secondary"
                onPress={handleRefreshPlaylists}
                style={styles.playlistRetryButton}
              />
            </View>
          )}

          {playlistsLoading && playlists.length === 0 ? (
            <View style={styles.solicitudesCentered}>
              <ActivityIndicator size="small" color={colors.primary} />
            </View>
          ) : playlists.length === 0 && !playlistsError ? (
            <View style={styles.solicitudesCentered}>
              <Ionicons name="list-outline" size={32} color={colors.neutral} />
              <Text style={styles.solicitudesEmptyText}>Todavía no hay playlists.</Text>
            </View>
          ) : (
            <>
              {playlists.map(p => {
                const sentLabel = formatSentAt(p.createdAt, roomSafe.timezone);
                const nombre = p.nombre && p.nombre.trim() !== "" ? p.nombre : null;
                const enlaceValido = isAbsoluteHttpUrl(p.enlace);

                return (
                  <View key={p.id} style={styles.solicitudCard}>
                    <View style={styles.solicitudTopRow}>
                      <Text style={styles.solicitudNombre}>{nombre ?? "Playlist sin nombre"}</Text>
                    </View>

                    {sentLabel ? (
                      <Text style={styles.solicitudMeta}>Enviada el {sentLabel}</Text>
                    ) : null}

                    {enlaceValido ? (
                      <View style={styles.linkSection}>
                        {Platform.OS === "web" ? (
                          <a
                            href={p.enlace}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label={`Abrir playlist: ${p.enlace}`}
                            style={linkAnchorStyle}
                          >
                            <Ionicons
                              name="link-outline"
                              size={16}
                              color={colors.primary}
                            />
                            <Text style={styles.linkText}>Abrir playlist</Text>
                          </a>
                        ) : (
                          <Pressable
                            onPress={() => handleOpenPlaylistEnlace(p.id, p.enlace)}
                            accessibilityRole="link"
                            accessibilityLabel={`Abrir playlist: ${p.enlace}`}
                            style={({ pressed }) => [
                              styles.linkPressable,
                              pressed && styles.linkPressablePressed,
                            ]}
                          >
                            <Ionicons
                              name="link-outline"
                              size={16}
                              color={colors.primary}
                            />
                            <Text style={styles.linkText}>Abrir playlist</Text>
                          </Pressable>
                        )}
                        {playlistLinkError?.id === p.id ? (
                          <Text style={styles.linkErrorText}>{playlistLinkError.message}</Text>
                        ) : null}
                      </View>
                    ) : null}
                  </View>
                );
              })}

              {playlistsLoading && (
                <View style={styles.solicitudesCentered}>
                  <ActivityIndicator size="small" color={colors.primary} />
                </View>
              )}

              {playlistsHasMore && !playlistsLoading && (
                <AppButton
                  title="Cargar más"
                  onPress={handleLoadMorePlaylists}
                  variant="secondary"
                  style={styles.loadMoreButton}
                />
              )}
            </>
          )}
        </View>
      )}
        </ScrollView>
      </FadeInView>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  fade: {
    flex: 1,
  },
  container: {
    flexGrow: 1,
    padding: spacing.lg,
    backgroundColor: colors.surface,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    paddingTop: spacing.sm,
    paddingBottom: spacing.xxl,
  },
  centered: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: spacing.xl,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: spacing.lg,
    paddingBottom: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  title: {
    ...typography.title,
    color: colors.textPrimary,
  },
  code: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  info: {
    marginBottom: spacing.lg,
  },
  schedule: {
    gap: spacing.xs,
  },
  scheduleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  scheduleText: {
    ...typography.caption,
    color: colors.textSecondary,
    flexShrink: 1,
  },
  timeZone: {
    fontSize: 12,
    color: colors.textSecondary,
    marginTop: spacing.sm,
  },
  errorBanner: {
    padding: 12,
    backgroundColor: colors.danger,
    borderRadius: radius.control,
    marginBottom: spacing.lg,
  },
  errorBannerText: {
    color: colors.textPrimary,
    fontSize: 14,
  },
  endedBanner: {
    padding: 12,
    backgroundColor: colors.surfaceRaised,
    borderRadius: radius.control,
    marginBottom: spacing.lg,
  },
  endedBannerText: {
    color: colors.textSecondary,
    fontSize: 14,
  },
  actions: {
    width: "100%",
    flexDirection: "row",
    alignItems: "stretch",
    gap: spacing.sm,
    marginTop: spacing.lg,
    flexWrap: "wrap",
  },
  stateActionButton: {
    flexGrow: 1,
    flexBasis: 120,
  },
  confirmBox: {
    width: "100%",
    marginTop: spacing.lg,
    padding: spacing.lg,
    backgroundColor: colors.surfaceRaised,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.control,
  },
  confirmText: {
    ...typography.caption,
    color: colors.textSecondary,
    marginBottom: spacing.md,
  },
  confirmActions: {
    flexDirection: "row",
    gap: spacing.sm,
    flexWrap: "wrap",
  },
  qrSection: {
    marginTop: spacing.lg,
    padding: spacing.lg,
    backgroundColor: colors.background,
    borderRadius: radius.control,
  },
  qrTitle: {
    ...typography.caption,
    color: colors.textSecondary,
    fontSize: 14,
    fontWeight: "bold",
    marginBottom: spacing.sm,
    textAlign: "center",
  },
  inviteUrl: {
    fontSize: 12,
    lineHeight: 18,
    color: colors.textSecondary,
    textAlign: "center",
    marginTop: spacing.md,
  },
  webNote: {
    marginTop: spacing.sm,
    fontSize: 12,
    color: colors.textSecondary,
    textAlign: "center",
  },
  errorText: {
    fontSize: 16,
    marginBottom: 12,
    textAlign: "center",
    color: colors.danger,
  },
  stateBox: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: spacing.xl,
  },
  nombreRow: {
    flexDirection: "column",
    alignItems: "flex-start",
    marginBottom: spacing.md,
  },
  nombreText: {
    fontSize: 26,
    lineHeight: 32,
    fontWeight: "700",
    color: colors.textPrimary,
    flexShrink: 1,
    minWidth: 0,
  },
  estadoRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  codigoBlock: {
    width: "100%",
    backgroundColor: colors.surfaceRaised,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.control,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
    marginTop: spacing.lg,
    alignItems: "center",
  },
  codigoLabel: {
    fontSize: 12,
    color: colors.textSecondary,
    marginBottom: spacing.xs,
  },
  codigoValue: {
    fontSize: 24,
    lineHeight: 30,
    fontWeight: "700",
    letterSpacing: 2,
    color: colors.textPrimary,
  },
  scheduleSection: {
    marginBottom: spacing.xl,
  },
  inviteCard: {
    alignItems: "center",
    marginTop: spacing.sm,
    padding: spacing.lg,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.card,
  },
  inviteTitle: {
    alignSelf: "flex-start",
    ...typography.cardTitle,
    color: colors.textPrimary,
  },
  qrFrame: {
    marginTop: spacing.md,
    padding: spacing.sm,
    backgroundColor: "#FFFFFF",
    borderRadius: radius.control,
  },
  shareButton: {
    width: "100%",
    marginTop: spacing.lg,
  },
  copyInviteButton: {
    width: "100%",
    marginTop: spacing.sm,
  },
  shareSection: {
    flexDirection: "column",
    alignItems: "center",
    marginTop: spacing.lg,
    padding: spacing.lg,
    backgroundColor: colors.background,
    borderRadius: radius.control,
  },
  djMessageCard: {
    marginTop: spacing.xl,
    padding: spacing.lg,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.card,
  },
  djMessageTitle: {
    ...typography.cardTitle,
    color: colors.textPrimary,
  },
  djMessageSubtitle: {
    ...typography.small,
    color: colors.textSecondary,
    marginTop: spacing.xs,
  },
  djMessageForm: {
    marginTop: spacing.md,
  },
  djMessageBody: {
    padding: spacing.md,
    backgroundColor: colors.surfaceRaised,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.control,
  },
  djMessageText: {
    ...typography.body,
    color: colors.textPrimary,
    lineHeight: 24,
  },
  djMessageEmptyText: {
    ...typography.caption,
    color: colors.textSecondary,
    fontStyle: "italic",
  },
  djMessageActions: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  djMessageActionButton: {
    flex: 1,
    minWidth: 140,
  },
  djMessageConfirm: {
    marginTop: spacing.md,
    padding: spacing.md,
    backgroundColor: colors.surfaceRaised,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.control,
  },
  djMessageConfirmText: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  djMessageRemoveButton: {
    width: "100%",
    marginTop: spacing.sm,
  },
  solicitudesSection: {
    marginTop: spacing.xl,
    padding: spacing.lg,
    backgroundColor: colors.surface,
    borderRadius: radius.card,
  },
  realtimeStatus: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: spacing.sm,
    marginTop: spacing.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.control,
    backgroundColor: colors.surface,
  },
  realtimeStatusText: {
    ...typography.small,
    flex: 1,
    color: colors.textSecondary,
  },
  realtimeRetry: {
    minHeight: layout.minTouchTarget,
    justifyContent: "center",
    paddingHorizontal: spacing.sm,
  },
  realtimeRetryText: {
    ...typography.small,
    color: colors.primary,
    fontWeight: "600",
  },
  realtimeNotice: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: spacing.sm,
    marginTop: spacing.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderWidth: 1,
    borderColor: colors.primary,
    borderRadius: radius.control,
    backgroundColor: "rgba(139, 92, 246, 0.12)",
  },
  realtimeNoticeText: {
    ...typography.small,
    flex: 1,
    color: colors.textPrimary,
  },
  realtimeViewAll: {
    minHeight: layout.minTouchTarget,
    justifyContent: "center",
    paddingHorizontal: spacing.sm,
  },
  realtimeViewAllText: {
    ...typography.small,
    color: colors.primary,
    fontWeight: "600",
  },
  tabsBar: {
    flexDirection: "row",
    gap: spacing.sm,
    marginTop: spacing.xl,
  },
  tabButton: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
    minHeight: layout.minTouchTarget,
    paddingHorizontal: spacing.md,
    borderRadius: radius.control,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceRaised,
  },
  tabButtonActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  tabButtonPressed: {
    opacity: 0.85,
  },
  tabLabel: {
    fontSize: 15,
    fontWeight: "600",
    color: colors.textSecondary,
  },
  tabLabelActive: {
    color: colors.onPrimary,
  },
  playlistsHint: {
    ...typography.caption,
    color: colors.textSecondary,
    marginBottom: spacing.md,
  },
  playlistRetryButton: {
    marginTop: spacing.md,
    width: "100%",
  },
  solicitudesHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: spacing.lg,
  },
  solicitudesTitle: {
    ...typography.cardTitle,
    color: colors.textPrimary,
  },
  requestControls: {
    marginBottom: spacing.lg,
  },
  requestSearchInput: {
    color: colors.textPrimary,
  },
  requestFiltersScroll: {
    marginHorizontal: -spacing.lg,
  },
  requestFiltersContent: {
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
  },
  requestFilterButton: {
    minHeight: layout.minTouchTarget,
    justifyContent: "center",
    paddingHorizontal: spacing.lg,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.control,
    backgroundColor: colors.surfaceRaised,
  },
  requestFilterButtonSelected: {
    borderColor: colors.primary,
    backgroundColor: "rgba(139, 92, 246, 0.18)",
  },
  requestFilterButtonPressed: {
    opacity: 0.82,
  },
  requestFilterLabel: {
    ...typography.caption,
    color: colors.textSecondary,
    fontWeight: "600",
  },
  requestFilterLabelSelected: {
    color: colors.textPrimary,
  },
  highlightFilterButton: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    minHeight: layout.minTouchTarget,
    marginTop: spacing.sm,
    paddingHorizontal: spacing.lg,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.control,
    backgroundColor: colors.surfaceRaised,
  },
  highlightFilterButtonSelected: {
    borderColor: colors.primary,
    backgroundColor: "rgba(139, 92, 246, 0.18)",
  },
  refreshButton: {
    width: layout.minTouchTarget,
    height: layout.minTouchTarget,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.control,
  },
  refreshButtonPressed: {
    backgroundColor: colors.surfaceRaised,
  },
  solicitudesErrorBanner: {
    padding: spacing.md,
    backgroundColor: "rgba(248, 113, 113, 0.12)",
    borderColor: colors.danger,
    borderWidth: 1,
    borderRadius: radius.control,
    marginBottom: spacing.md,
  },
  solicitudesErrorText: {
    color: colors.danger,
    fontSize: 13,
    textAlign: "center",
  },
  requestRetryButton: {
    marginTop: spacing.md,
  },
  solicitudesCentered: {
    alignItems: "center",
    padding: spacing.xl,
    gap: spacing.sm,
  },
  solicitudesEmptyText: {
    color: colors.textSecondary,
    fontSize: 14,
    textAlign: "center",
  },
  solicitudesEmptyHelpText: {
    ...typography.small,
    color: colors.textSecondary,
    textAlign: "center",
  },
  clearRequestFiltersButton: {
    marginTop: spacing.md,
    width: "100%",
  },
  solicitudCard: {
    backgroundColor: colors.surfaceRaised,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.control,
    padding: spacing.lg,
    marginBottom: spacing.md,
  },
  solicitudTopRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: spacing.sm,
    marginBottom: spacing.xs,
  },
  solicitudNombre: {
    ...typography.body,
    color: colors.textPrimary,
    fontWeight: "600",
    flex: 1,
    minWidth: 0,
    flexWrap: "wrap",
  },
  solicitudTopActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    flexShrink: 0,
  },
  highlightButton: {
    width: layout.minTouchTarget,
    height: layout.minTouchTarget,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "transparent",
    borderRadius: radius.control,
  },
  highlightButtonSelected: {
    backgroundColor: "rgba(139, 92, 246, 0.12)",
  },
  highlightButtonFocused: {
    borderColor: colors.primary,
  },
  highlightButtonPressed: {
    backgroundColor: colors.surface,
  },
  solicitudBadge: {
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: 8,
    minWidth: 80,
    alignItems: "center",
    flexShrink: 0,
  },
  solicitudBadgeText: {
    fontSize: 11,
    fontWeight: "600",
  },
  solicitudMetaRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    marginBottom: spacing.xs,
  },
  solicitudMeta: {
    fontSize: 14,
    lineHeight: 20,
    color: colors.textSecondary,
    marginTop: spacing.xs,
  },
  solicitudGenreText: {
    alignSelf: "flex-start",
    maxWidth: "100%",
    flexShrink: 1,
    marginTop: spacing.xs,
    ...typography.small,
    lineHeight: 18,
    color: colors.textSecondary,
  },
  solicitudMetaDot: {
    fontSize: 13,
    color: colors.neutral,
  },
  linkSection: {
    marginTop: spacing.md,
  },
  linkPressable: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
    minHeight: layout.minTouchTarget,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderRadius: radius.control,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  linkPressablePressed: {
    borderColor: colors.primary,
  },
  linkPressableDisabled: {
    opacity: 0.6,
  },
  linkText: {
    fontSize: 16,
    fontWeight: "600",
    color: colors.primary,
  },
  linkTextDisabled: {
    fontSize: 16,
    fontWeight: "600",
    color: colors.textSecondary,
  },
  linkErrorText: {
    marginTop: spacing.xs,
    fontSize: 12,
    color: colors.danger,
    textAlign: "center",
  },
  solicitudEnlace: {
    marginTop: spacing.xs,
    fontSize: 12,
    color: colors.textSecondary,
    textAlign: "center",
  },
  solicitudActions: {
    flexDirection: "column",
    gap: spacing.md,
    marginTop: spacing.lg,
    alignItems: "stretch",
  },
  solicitudActionBtn: {
    width: "100%",
  },
  solicitudNoActions: {
    fontSize: 12,
    color: colors.neutral,
    fontStyle: "italic",
  },
  loadMoreButton: {
    marginTop: spacing.md,
  },
});
