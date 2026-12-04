import * as React from "react";
import {
  View,
  TextInput,
  StyleSheet,
  Text,
  KeyboardTypeOptions,
  Platform,
  Pressable,
  StyleProp,
  TextStyle,
  ViewStyle,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import {
  colors,
  inputTypography,
  layout,
  radius,
  spacing,
  typography,
} from "../theme/theme";

interface WebTextInputStyle extends TextStyle {
  WebkitTextFillColor?: string;
  WebkitBoxShadow?: string;
  outlineStyle?: "none";
  outlineWidth?: number;
}

interface WebInputShellFocusStyle extends ViewStyle {
  boxShadow?: string;
}

const webTextInputStyle: WebTextInputStyle | undefined =
  Platform.OS === "web"
    ? {
        WebkitTextFillColor: colors.textPrimary,
        WebkitBoxShadow: `0 0 0 1000px ${colors.surfaceRaised} inset`,
        outlineStyle: "none",
        outlineWidth: 0,
      }
    : undefined;

const webInputShellFocusStyle: WebInputShellFocusStyle | undefined =
  Platform.OS === "web"
    ? {
        boxShadow: `0 0 0 1px ${colors.primary}`,
      }
    : undefined;

interface AppTextFieldProps {
  label: string;
  value: string;
  onChange?: (next: string) => void;
  onChangeText?: (next: string) => void;
  onBlur?: () => void;
  onFocus?: () => void;
  secureTextEntry?: boolean;
  showPasswordToggle?: boolean;
  keyboardType?: KeyboardTypeOptions;
  autoComplete?: TextInput["props"]["autoComplete"];
  autoCapitalize?: TextInput["props"]["autoCapitalize"];
  autoCorrect?: boolean;
  textContentType?: TextInput["props"]["textContentType"];
  placeholder?: string;
  placeholderTextColor?: string;
  helpText?: string;
  errorText?: string | null;
  hasError?: boolean;
  labelPosition?: "above" | "hidden";
  multiline?: boolean;
  numberOfLines?: number;
  maxLength?: number;
  leadingIconName?: React.ComponentProps<typeof Ionicons>["name"];
  onClear?: () => void;
  clearAccessibilityLabel?: string;
  style?: StyleProp<TextStyle>;
}

export function AppTextField({
  label,
  value,
  onChange,
  onChangeText,
  onBlur,
  onFocus,
  secureTextEntry = false,
  showPasswordToggle = false,
  keyboardType,
  autoComplete,
  autoCapitalize,
  autoCorrect,
  textContentType,
  placeholder,
  placeholderTextColor,
  helpText,
  errorText,
  hasError = false,
  labelPosition = "above",
  multiline = false,
  numberOfLines,
  maxLength,
  leadingIconName,
  onClear,
  clearAccessibilityLabel = "Limpiar campo",
  style,
}: AppTextFieldProps) {
  const [focused, setFocused] = React.useState(false);
  const [passwordVisible, setPasswordVisible] = React.useState(false);
  const inputRef = React.useRef<TextInput>(null);
  const showError = hasError || Boolean(errorText);

  const handleFocus = React.useCallback(() => {
    setFocused(true);
    if (onFocus) onFocus();
  }, [onFocus]);

  const handleBlur = React.useCallback(() => {
    setFocused(false);
    if (onBlur) onBlur();
  }, [onBlur]);

  const showLabel = labelPosition === "above";

  return (
    <View style={styles.field}>
      {showLabel ? (
        <Text style={[styles.label, focused && styles.labelFocus]}>
          {label}
        </Text>
      ) : null}
      <View
        style={[
          styles.inputShell,
          multiline && styles.inputShellMultiline,
          showError && styles.inputError,
          focused && styles.inputFocused,
          focused && webInputShellFocusStyle,
        ]}
      >
        {leadingIconName ? (
          <Ionicons
            name={leadingIconName}
            size={20}
            color={focused ? colors.primary : colors.textSecondary}
            style={styles.leadingIcon}
          />
        ) : null}
        <TextInput
          ref={inputRef}
          value={value}
          onChangeText={onChangeText || onChange}
          onFocus={handleFocus}
          onBlur={handleBlur}
          secureTextEntry={secureTextEntry && !passwordVisible}
          placeholder={placeholder || label}
          placeholderTextColor={placeholderTextColor ?? colors.textSecondary}
          style={[
            styles.input,
            leadingIconName && styles.inputWithLeadingIcon,
            showPasswordToggle && styles.inputWithPasswordToggle,
            multiline && styles.inputMultiline,
            style,
            styles.inputTextColor,
            webTextInputStyle,
          ]}
          autoComplete={autoComplete}
          autoCapitalize={autoCapitalize}
          autoCorrect={autoCorrect}
          textContentType={textContentType}
          keyboardType={keyboardType}
          multiline={multiline}
          numberOfLines={numberOfLines}
          maxLength={maxLength}
          accessibilityLabel={label}
        />
        {onClear && value.length > 0 ? (
          <Pressable
            onPress={() => {
              onClear();
              inputRef.current?.focus();
            }}
            accessibilityRole="button"
            accessibilityLabel={clearAccessibilityLabel}
            hitSlop={4}
            style={({ pressed }) => [
              styles.trailingAction,
              pressed && styles.passwordTogglePressed,
            ]}
          >
            <Ionicons name="close-circle" size={20} color={colors.textSecondary} />
          </Pressable>
        ) : null}
        {showPasswordToggle ? (
          <Pressable
            onPress={() => setPasswordVisible((visible) => !visible)}
            accessibilityRole="button"
            accessibilityLabel={
              passwordVisible ? "Ocultar contraseña" : "Mostrar contraseña"
            }
            hitSlop={4}
            style={({ pressed }) => [
              styles.passwordToggle,
              pressed && styles.passwordTogglePressed,
            ]}
          >
            <Ionicons
              name={passwordVisible ? "eye-off-outline" : "eye-outline"}
              size={20}
              color={colors.textSecondary}
            />
          </Pressable>
        ) : null}
      </View>
      {errorText ? (
        <Text style={styles.errorText}>{errorText}</Text>
      ) : helpText ? (
        <Text style={[styles.helpText, hasError && styles.helpTextError]}>
          {helpText}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  field: { marginBottom: spacing.lg },
  label: {
    ...typography.caption,
    color: colors.textSecondary,
    marginBottom: spacing.sm,
  },
  labelFocus: {
    ...typography.caption,
    color: colors.primary,
  },
  inputShell: {
    width: "100%",
    minHeight: 54,
    flexDirection: "row",
    alignItems: "center",
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.control,
    backgroundColor: colors.surfaceRaised,
    overflow: "hidden",
  },
  inputShellMultiline: {
    alignItems: "flex-start",
  },
  inputError: {
    borderColor: colors.danger,
  },
  inputFocused: {
    borderColor: colors.primary,
  },
  input: {
    flex: 1,
    minHeight: 52,
    paddingHorizontal: spacing.lg,
    paddingVertical: Platform.OS === "web" ? 12 : 0,
    backgroundColor: "transparent",
    borderRadius: radius.control,
    ...inputTypography,
  },
  inputWithPasswordToggle: {
    borderTopRightRadius: 0,
    borderBottomRightRadius: 0,
  },
  inputWithLeadingIcon: {
    paddingLeft: spacing.xs,
  },
  leadingIcon: {
    marginLeft: spacing.lg,
  },
  inputMultiline: {
    minHeight: 120,
    paddingTop: spacing.md,
    paddingBottom: spacing.md,
    textAlignVertical: "top",
  },
  inputTextColor: {
    color: colors.textPrimary,
  },
  passwordToggle: {
    width: layout.minTouchTarget,
    height: layout.minTouchTarget,
    alignItems: "center",
    justifyContent: "center",
    marginRight: spacing.xs,
    borderRadius: radius.control,
  },
  trailingAction: {
    width: layout.minTouchTarget,
    height: layout.minTouchTarget,
    alignItems: "center",
    justifyContent: "center",
    marginRight: spacing.xs,
    borderRadius: radius.control,
  },
  passwordTogglePressed: {
    backgroundColor: colors.surface,
  },
  helpText: {
    ...typography.small,
    color: colors.textSecondary,
    marginTop: spacing.sm,
  },
  helpTextError: {
    color: colors.danger,
  },
  errorText: {
    ...typography.small,
    color: colors.danger,
    marginTop: spacing.sm,
  },
});
