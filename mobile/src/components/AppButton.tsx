import * as React from "react";
import {
  ActivityIndicator,
  Animated,
  Platform,
  Pressable,
  StyleProp,
  StyleSheet,
  Text,
  ViewStyle,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { colors, layout, motion, neon, radius, spacing } from "../theme/theme";
import { useReducedMotion } from "../theme/useReducedMotion";

const statusToneColors = {
  primary: colors.primary,
  success: colors.success,
  warning: colors.warning,
  danger: colors.danger,
} as const;

export type AppButtonVariant = "primary" | "secondary" | "outline" | "danger";
export type AppButtonAppearance = "default" | "neon";
export type AppButtonNeonTone = "primary" | "success" | "warning" | "danger";
export type AppButtonNeonIntensity = "strong" | "subtle";

export interface AppButtonProps {
  title: string;
  onPress: () => void;
  variant?: AppButtonVariant;
  appearance?: AppButtonAppearance;
  neonTone?: AppButtonNeonTone;
  neonIntensity?: AppButtonNeonIntensity;
  disabled?: boolean;
  loading?: boolean;
  iconName?: keyof typeof Ionicons.glyphMap;
  style?: StyleProp<ViewStyle>;
}

type WebViewStyle = ViewStyle & {
  boxShadow?: string;
  outlineStyle?: "none";
};

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export function AppButton({
  title,
  onPress,
  variant = "primary",
  appearance = "default",
  neonTone = "primary",
  neonIntensity = "strong",
  disabled = false,
  loading = false,
  iconName,
  style,
}: AppButtonProps) {
  const isBlocked = disabled || loading;
  const isNeon = appearance === "neon";
  const neonTheme = neon.tones[neonTone];
  const neonIntensityTheme = neon.intensity[neonIntensity];
  const reduceMotion = useReducedMotion();
  const scale = React.useRef(new Animated.Value(1)).current;
  const [isPressed, setIsPressed] = React.useState(false);
  const [isHovered, setIsHovered] = React.useState(false);
  const [isFocused, setIsFocused] = React.useState(false);
  const neonState = isPressed
    ? neonIntensityTheme.pressed
    : isHovered
      ? neonIntensityTheme.hover
      : neonIntensityTheme.normal;

  const contentColor = isNeon
    ? neonTone === "primary"
      ? colors.onPrimary
      : statusToneColors[neonTone]
    : variant === "primary"
      ? colors.onPrimary
      : variant === "secondary"
        ? colors.textPrimary
        : variant === "outline"
          ? colors.primary
          : colors.danger;

  const animateScale = React.useCallback(
    (toValue: number) => {
      if (reduceMotion !== false) {
        scale.setValue(1);
        return;
      }

      Animated.timing(scale, {
        toValue,
        duration: motion.durationFast,
        useNativeDriver: Platform.OS !== "web",
      }).start();
    },
    [reduceMotion, scale]
  );

  const neonGlow = `0 0 ${neonState.inner}px rgba(${neonTheme.glow}, ${neonState.innerOpacity}), 0 0 ${neonState.outer}px rgba(${neonTheme.glow}, ${neonState.outerOpacity})`;
  const neonShadow =
    isFocused && !isBlocked
      ? `0 0 0 2px ${neonTheme.border}, ${neonGlow}`
      : neonGlow;

  const nativeNeonStyle: ViewStyle | null =
    Platform.OS !== "web" && isNeon && !isBlocked
      ? {
          shadowColor: statusToneColors[neonTone],
          shadowOffset: { width: 0, height: 2 },
          shadowOpacity: neonState.innerOpacity,
          shadowRadius: neonState.inner,
          elevation: isFocused || isPressed ? 4 : 2,
        }
      : null;

  const webNeonStyle: WebViewStyle | null =
    Platform.OS === "web" && isNeon
      ? {
          boxShadow: isBlocked ? "none" : neonShadow,
          outlineStyle: "none",
        }
      : null;

  const baseStyle = isNeon
    ? neonTone === "primary"
      ? styles.neonPrimary
      : neonTone === "success"
        ? styles.neonSuccess
        : neonTone === "warning"
          ? styles.neonWarning
          : styles.neonDanger
    : variant === "primary"
      ? styles.primary
      : variant === "secondary"
        ? styles.secondary
        : variant === "outline"
          ? styles.outline
          : styles.danger;

  const pressedStyle =
    isPressed && !isBlocked
      ? isNeon
        ? neonTone === "primary"
          ? styles.neonPrimaryPressed
          : neonTone === "success"
            ? styles.neonSuccessPressed
            : neonTone === "warning"
              ? styles.neonWarningPressed
              : styles.neonDangerPressed
        : variant === "primary"
          ? styles.primaryPressed
          : variant === "secondary"
            ? styles.secondaryPressed
            : variant === "outline"
              ? styles.outlinePressed
              : styles.dangerPressed
      : null;

  return (
    <AnimatedPressable
      onPress={onPress}
      onPressIn={() => {
        setIsPressed(true);
        animateScale(motion.pressScale);
      }}
      onPressOut={() => {
        setIsPressed(false);
        animateScale(1);
      }}
      onHoverIn={() => setIsHovered(true)}
      onHoverOut={() => setIsHovered(false)}
      onFocus={() => setIsFocused(true)}
      onBlur={() => setIsFocused(false)}
      disabled={isBlocked}
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityState={{ disabled, busy: loading }}
      style={[
        styles.base,
        baseStyle,
        pressedStyle,
        isBlocked && styles.blocked,
        isBlocked && isNeon ? styles.neonBlocked : null,
        nativeNeonStyle,
        webNeonStyle,
        { transform: [{ scale }] },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator size="small" color={contentColor} />
      ) : (
        <>
          {iconName ? (
            <Ionicons name={iconName} size={18} color={contentColor} />
          ) : null}
          <Text style={[styles.label, { color: contentColor }]}>{title}</Text>
        </>
      )}
    </AnimatedPressable>
  );
}

const styles = StyleSheet.create({
  base: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
    minHeight: layout.minTouchTarget,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.control,
    borderWidth: 1,
  },
  primary: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  primaryPressed: {
    backgroundColor: colors.primaryPressed,
    borderColor: colors.primaryPressed,
  },
  neonPrimary: {
    backgroundColor: colors.primary,
    borderColor: neon.tones.primary.border,
  },
  neonPrimaryPressed: {
    backgroundColor: colors.primaryPressed,
    borderColor: neon.tones.primary.border,
  },
  neonSuccess: {
    backgroundColor: colors.surfaceRaised,
    borderColor: neon.tones.success.border,
  },
  neonSuccessPressed: {
    backgroundColor: colors.surface,
    borderColor: neon.tones.success.border,
  },
  neonWarning: {
    backgroundColor: colors.surfaceRaised,
    borderColor: neon.tones.warning.border,
  },
  neonWarningPressed: {
    backgroundColor: colors.surface,
    borderColor: neon.tones.warning.border,
  },
  neonDanger: {
    backgroundColor: colors.surfaceRaised,
    borderColor: neon.tones.danger.border,
  },
  neonDangerPressed: {
    backgroundColor: colors.background,
    borderColor: neon.tones.danger.border,
  },
  secondary: {
    backgroundColor: colors.surfaceRaised,
    borderColor: colors.border,
  },
  secondaryPressed: {
    backgroundColor: colors.surface,
    borderColor: colors.primary,
  },
  outline: {
    backgroundColor: "transparent",
    borderColor: colors.primary,
  },
  outlinePressed: {
    backgroundColor: colors.surfaceRaised,
    borderColor: colors.primary,
  },
  danger: {
    backgroundColor: colors.surfaceRaised,
    borderColor: colors.danger,
  },
  dangerPressed: {
    backgroundColor: colors.background,
    borderColor: colors.danger,
  },
  blocked: {
    opacity: 0.6,
  },
  neonBlocked: {
    borderColor: colors.border,
  },
  label: {
    fontSize: 16,
    fontWeight: "600",
    textAlign: "center",
  },
});
