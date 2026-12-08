import * as React from "react";
import {
  KeyboardAvoidingView,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { deleteAccountApi } from "@/api/client";
import {
  accountDeletionErrorMessage,
  validateAccountDeletion,
  type AccountDeletionErrors,
} from "@/features/profile/accountDeletion";
import { PRIVACY_URL } from "@/config/publicUrls";
import { useAuth } from "@/auth/provider";
import { ScreenContainer } from "@/components/ScreenContainer";
import { ScreenHeader } from "@/components/ScreenHeader";
import { AppButton } from "@/components/AppButton";
import { AppTextField } from "@/components/AppTextField";
import { FadeInView } from "@/components/FadeInView";
import { colors, radius, spacing, typography } from "@/theme/theme";

export default function DeleteAccountScreen() {
  const router = useRouter();
  const { completeAccountDeletion } = useAuth();

  const [password, setPassword] = React.useState("");
  const [confirmed, setConfirmed] = React.useState(false);
  const [errors, setErrors] = React.useState<AccountDeletionErrors>({});
  const [touched, setTouched] = React.useState(false);
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const handleDelete = async () => {
    setTouched(true);
    setError(null);

    const validation = validateAccountDeletion(password, confirmed);
    setErrors(validation);
    if (Object.keys(validation).length > 0) {
      return;
    }

    setIsSubmitting(true);

    try {
      await deleteAccountApi(password);
      await completeAccountDeletion();
      router.replace("/(auth)/login");
    } catch (err) {
      setError(accountDeletionErrorMessage(err));
    } finally {
      setIsSubmitting(false);
    }
  };

  const openPrivacy = async () => {
    try {
      await Linking.openURL(PRIVACY_URL);
    } catch {
      setError("No pudimos abrir la política de privacidad en este dispositivo.");
    }
  };

  return (
    <ScreenContainer>
      <ScreenHeader showBack />

      <KeyboardAvoidingView
        style={styles.keyboardAvoiding}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView
          style={styles.scrollView}
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <FadeInView style={styles.fade}>
            <Text style={styles.title}>Eliminar mi cuenta</Text>
            <Text style={styles.subtitle}>
              Esta acción es permanente y no se puede deshacer.
            </Text>

            <View style={styles.warning}>
              <View style={styles.warningHeader}>
                <Ionicons
                  name="warning-outline"
                  size={22}
                  color={colors.danger}
                />
                <Text style={styles.warningTitle}>Se eliminará</Text>
              </View>
              <Text style={styles.warningText}>
                Tu cuenta, correo y credenciales de acceso. Tu perfil, foto y enlaces
                sociales. Todas tus salas, mensajes, solicitudes y playlists compartidas.
              </Text>
            </View>

            <AppTextField
              label="Contraseña actual"
              value={password}
              onChangeText={(value) => {
                setPassword(value);
                if (errors.password) {
                  setErrors((current) => ({ ...current, password: undefined }));
                }
                setError(null);
              }}
              secureTextEntry
              showPasswordToggle
              autoComplete="current-password"
              autoCapitalize="none"
              placeholder="Contraseña"
              hasError={Boolean(errors.password)}
              errorText={touched ? errors.password : null}
            />

            <Pressable
              onPress={() => {
                setConfirmed((current) => !current);
                if (errors.confirmed) {
                  setErrors((current) => ({ ...current, confirmed: undefined }));
                }
                setError(null);
              }}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: confirmed }}
              accessibilityLabel="Confirmo que entiendo que la eliminación es permanente"
              style={({ pressed }) => [
                styles.confirmation,
                pressed && styles.confirmationPressed,
              ]}
            >
              <Ionicons
                name={confirmed ? "checkbox" : "square-outline"}
                size={24}
                color={confirmed ? colors.danger : colors.textSecondary}
              />
              <Text style={styles.confirmationText}>
                Entiendo que se eliminarán mi cuenta y todo su contenido de forma
                permanente e irreversible.
              </Text>
            </Pressable>

            {touched && errors.confirmed ? (
              <Text style={styles.fieldError}>{errors.confirmed}</Text>
            ) : null}

            {error ? (
              <View style={styles.errorBox}>
                <Text style={styles.errorBoxText}>{error}</Text>
              </View>
            ) : null}

            <AppButton
              title="Eliminar cuenta definitivamente"
              variant="danger"
              onPress={handleDelete}
              loading={isSubmitting}
              disabled={isSubmitting}
              style={styles.deleteButton}
            />

            <Pressable
              onPress={openPrivacy}
              accessibilityRole="link"
              accessibilityLabel="Abrir política de privacidad"
              style={({ pressed }) => [
                styles.privacyLink,
                pressed && styles.privacyLinkPressed,
              ]}
            >
              <Text style={styles.privacyText}>Política de privacidad</Text>
            </Pressable>
          </FadeInView>
        </ScrollView>
      </KeyboardAvoidingView>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  keyboardAvoiding: {
    flex: 1,
  },
  scrollView: {
    flex: 1,
    marginHorizontal: -spacing.lg,
  },
  scrollContent: {
    flexGrow: 1,
    alignItems: "center",
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    paddingBottom: spacing.xxl,
  },
  fade: {
    width: "100%",
    maxWidth: 440,
  },
  title: {
    ...typography.title,
    color: colors.textPrimary,
    textAlign: "center",
  },
  subtitle: {
    ...typography.body,
    color: colors.textSecondary,
    textAlign: "center",
    marginTop: spacing.sm,
    marginBottom: spacing.xl,
  },
  warning: {
    backgroundColor: colors.surface,
    borderColor: colors.danger,
    borderWidth: 1,
    borderRadius: radius.card,
    padding: spacing.lg,
    marginBottom: spacing.xl,
  },
  warningHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    marginBottom: spacing.sm,
  },
  warningTitle: {
    ...typography.cardTitle,
    color: colors.danger,
  },
  warningText: {
    ...typography.body,
    color: colors.textSecondary,
    lineHeight: 22,
  },
  confirmation: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: spacing.md,
    minHeight: 48,
    paddingVertical: spacing.sm,
    marginBottom: spacing.md,
  },
  confirmationPressed: {
    opacity: 0.8,
  },
  confirmationText: {
    ...typography.body,
    flex: 1,
    color: colors.textSecondary,
    lineHeight: 22,
  },
  fieldError: {
    ...typography.small,
    color: colors.danger,
    marginTop: -spacing.sm,
    marginBottom: spacing.md,
  },
  errorBox: {
    padding: spacing.md,
    backgroundColor: colors.surfaceRaised,
    borderColor: colors.danger,
    borderWidth: 1,
    borderRadius: radius.control,
    marginBottom: spacing.md,
  },
  errorBoxText: {
    color: colors.danger,
    fontSize: 13,
    textAlign: "center",
  },
  deleteButton: {
    width: "100%",
  },
  privacyLink: {
    minHeight: 48,
    justifyContent: "center",
    alignItems: "center",
    marginTop: spacing.md,
  },
  privacyLinkPressed: {
    opacity: 0.8,
  },
  privacyText: {
    ...typography.caption,
    color: colors.textSecondary,
    textDecorationLine: "underline",
  },
});
