import * as React from "react";
import {
  ActivityIndicator,
  DimensionValue,
  StyleSheet,
  Text,
  View,
} from "react-native";
import type { GenreInsightsResponse } from "@/api/dto";
import { AppButton } from "@/components/AppButton";
import { FadeInView } from "@/components/FadeInView";
import { colors, radius, spacing, typography } from "@/theme/theme";

export type RoomGenreInsightsCardProps = {
  data: GenreInsightsResponse | null;
  isLoading: boolean;
  isRefreshing: boolean;
  error: string | null;
  onRetry: () => void;
};

function formatRequestCount(count: number): string {
  return count === 1 ? "1 solicitud" : `${count} solicitudes`;
}

export function RoomGenreInsightsCard({
  data,
  isLoading,
  isRefreshing,
  error,
  onRetry,
}: RoomGenreInsightsCardProps) {
  const topGenres = data?.topGenres ?? [];
  const maxRequestCount = topGenres.reduce(
    (max, genre) => Math.max(max, genre.requestCount),
    0
  );

  const showInitialLoading = isLoading && !data;
  const showErrorOnly = Boolean(error) && !data;
  const showEmptyRoom = Boolean(data) && data?.totalRequests === 0;
  const showWithoutGenre =
    Boolean(data) && (data?.totalRequests ?? 0) > 0 && topGenres.length === 0;

  return (
    <View style={styles.card}>
      <View style={styles.headerRow}>
        <Text accessibilityRole="header" style={styles.title}>
          Preferencias del público
        </Text>
        {isRefreshing ? (
          <ActivityIndicator
            size="small"
            color={colors.primary}
            accessibilityLabel="Actualizando preferencias"
          />
        ) : null}
      </View>

      <Text style={styles.subtitle}>
        Según los géneros indicados en las solicitudes
      </Text>

      {error && data ? (
        <View style={styles.inlineError}>
          <Text style={styles.errorText}>{error}</Text>
          <AppButton
            title="Reintentar"
            variant="secondary"
            onPress={onRetry}
            style={styles.retryButton}
          />
        </View>
      ) : null}

      {showInitialLoading ? (
        <View style={styles.stateBox}>
          <ActivityIndicator size="small" color={colors.primary} />
          <Text style={styles.stateText}>Cargando preferencias…</Text>
        </View>
      ) : null}

      {showErrorOnly ? (
        <View style={styles.stateBox}>
          <Text style={styles.errorText}>{error}</Text>
          <AppButton
            title="Reintentar"
            variant="secondary"
            onPress={onRetry}
            style={styles.retryButton}
          />
        </View>
      ) : null}

      {showEmptyRoom ? (
        <Text style={styles.emptyText}>
          Aún no hay solicitudes para mostrar preferencias
        </Text>
      ) : null}

      {showWithoutGenre ? (
        <Text style={styles.emptyText}>
          Las solicitudes todavía no incluyen un género
        </Text>
      ) : null}

      {data && topGenres.length > 0 ? (
        <FadeInView>
          <View style={styles.rows}>
            {topGenres.map((genre) => {
              const ratio =
                maxRequestCount > 0
                  ? genre.requestCount / maxRequestCount
                  : 0;
              const fillWidth: DimensionValue = `${Math.max(
                0,
                Math.min(100, ratio * 100)
              )}%`;
              const countLabel = formatRequestCount(genre.requestCount);

              return (
                <View
                  key={genre.genreId}
                  accessible
                  accessibilityRole="text"
                  accessibilityLabel={`${genre.name}: ${countLabel}`}
                  style={styles.row}
                >
                  <View
                    accessible={false}
                    importantForAccessibility="no-hide-descendants"
                    accessibilityElementsHidden
                  >
                    <View style={styles.rowHeader}>
                      <Text style={styles.genreName}>{genre.name}</Text>
                      <Text style={styles.genreCount}>{countLabel}</Text>
                    </View>
                    <View style={styles.track}>
                      <View style={[styles.fill, { width: fillWidth }]} />
                    </View>
                  </View>
                </View>
              );
            })}
          </View>
        </FadeInView>
      ) : null}

      {data ? (
        <Text style={styles.note}>
          Solicitudes sin género: {data.requestsWithoutGenre}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    marginTop: spacing.lg,
    padding: spacing.lg,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.card,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  title: {
    ...typography.cardTitle,
    color: colors.textPrimary,
    flexShrink: 1,
  },
  subtitle: {
    ...typography.caption,
    color: colors.textSecondary,
    marginTop: spacing.xs,
  },
  stateBox: {
    alignItems: "center",
    gap: spacing.sm,
    paddingVertical: spacing.lg,
  },
  stateText: {
    ...typography.caption,
    color: colors.textSecondary,
    textAlign: "center",
  },
  emptyText: {
    ...typography.caption,
    lineHeight: 20,
    color: colors.textSecondary,
    textAlign: "center",
    paddingVertical: spacing.lg,
  },
  inlineError: {
    marginTop: spacing.md,
    padding: spacing.md,
    backgroundColor: "rgba(248, 113, 113, 0.12)",
    borderWidth: 1,
    borderColor: colors.danger,
    borderRadius: radius.control,
  },
  errorText: {
    ...typography.small,
    color: colors.danger,
    textAlign: "center",
  },
  retryButton: {
    width: "100%",
    marginTop: spacing.sm,
  },
  rows: {
    marginTop: spacing.md,
    gap: spacing.md,
  },
  row: {
    width: "100%",
  },
  rowHeader: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  genreName: {
    ...typography.caption,
    fontWeight: "600",
    color: colors.textPrimary,
    flex: 1,
    minWidth: 0,
  },
  genreCount: {
    ...typography.small,
    color: colors.textSecondary,
    flexShrink: 0,
  },
  track: {
    height: 6,
    marginTop: spacing.xs,
    borderRadius: 3,
    backgroundColor: colors.background,
    overflow: "hidden",
  },
  fill: {
    height: "100%",
    borderRadius: 3,
    backgroundColor: colors.primary,
    opacity: 0.85,
  },
  note: {
    fontSize: 12,
    lineHeight: 18,
    color: colors.textSecondary,
    marginTop: spacing.md,
  },
});
