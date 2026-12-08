import * as React from "react";
import {
  View,
  Text,
  TouchableOpacity,
  Modal,
  Pressable,
  StyleSheet,
  Platform,
} from "react-native";
import DateTimePicker from "@expo/ui/community/datetime-picker";
import { Ionicons } from "@expo/vector-icons";
import type { DateTimeFieldProps } from "./types";
import { colors, radius, spacing } from "../../theme/theme";

export type { DateTimeFieldProps };

function pad(n: number): string {
  return n < 10 ? `0${n}` : String(n);
}

function formatLocal(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function parseValue(value: string): Date | null {
  if (!value) return null;
  const m = value.match(/^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2})$/);
  if (!m) return null;
  return new Date(
    parseInt(m[1], 10),
    parseInt(m[2], 10) - 1,
    parseInt(m[3], 10),
    parseInt(m[4], 10),
    parseInt(m[5], 10),
    0,
    0
  );
}

function initialDate(value: string): Date {
  const parsed = parseValue(value);
  if (parsed) return parsed;
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
}

function mergeDateAndTime(datePart: Date, timePart: Date): Date {
  return new Date(
    datePart.getFullYear(),
    datePart.getMonth(),
    datePart.getDate(),
    timePart.getHours(),
    timePart.getMinutes(),
    0,
    0
  );
}

export default function DateTimeField({
  label,
  value,
  onChange,
  hasError,
  labelPosition = "above",
}: DateTimeFieldProps) {
  const [iosVisible, setIosVisible] = React.useState(false);
  const [iosDate, setIosDate] = React.useState<Date>(() => initialDate(value));
  const [androidStep, setAndroidStep] = React.useState<"date" | "time" | null>(null);
  const [androidDate, setAndroidDate] = React.useState<Date>(() => initialDate(value));

  const openAndroid = React.useCallback(() => {
    setAndroidDate(initialDate(value));
    setAndroidStep("date");
  }, [value]);

  const handleAndroidValueChange = React.useCallback(
    (_event: unknown, selected: Date) => {
      if (androidStep === "date") {
        setAndroidDate(selected);
        setAndroidStep("time");
        return;
      }

      onChange(formatLocal(mergeDateAndTime(androidDate, selected)));
      setAndroidStep(null);
    },
    [androidDate, androidStep, onChange]
  );

  const openIos = React.useCallback(() => {
    setIosDate(initialDate(value));
    setIosVisible(true);
  }, [value]);

  const handleIosConfirm = React.useCallback(() => {
    onChange(formatLocal(iosDate));
    setIosVisible(false);
  }, [iosDate, onChange]);

  const handleIosCancel = React.useCallback(() => {
    setIosVisible(false);
  }, []);

  const open = Platform.OS === "android" ? openAndroid : openIos;

  return (
    <View style={styles.field}>
      {labelPosition === "above" ? (
        <Text style={styles.label}>{label}</Text>
      ) : null}

      <TouchableOpacity
        style={[
          styles.picker,
          labelPosition === "inside" && styles.pickerInside,
          hasError && styles.pickerError,
        ]}
        onPress={open}
        activeOpacity={0.7}
        accessibilityRole="button"
        accessibilityLabel={`${label}${value ? `: ${value}` : ""}`}
      >
        {labelPosition === "inside" ? (
          <View style={styles.innerText}>
            <Text style={styles.innerLabel}>{label}</Text>
            <Text style={[styles.valueText, !value && styles.placeholder]}>
              {value || "Selecciona fecha y hora"}
            </Text>
          </View>
        ) : (
          <Text style={[styles.valueText, !value && styles.placeholder]}>
            {value || "Selecciona fecha y hora"}
          </Text>
        )}
        <Ionicons
          name="calendar-outline"
          size={20}
          color={colors.textSecondary}
        />
      </TouchableOpacity>

      {Platform.OS === "android" && androidStep ? (
        <DateTimePicker
          key={androidStep}
          value={androidDate}
          mode={androidStep}
          display={androidStep === "date" ? "calendar" : "clock"}
          presentation="dialog"
          is24Hour
          onValueChange={handleAndroidValueChange}
          onDismiss={() => setAndroidStep(null)}
        />
      ) : null}

      {Platform.OS === "ios" && (
        <Modal visible={iosVisible} transparent animationType="slide">
          <View style={styles.modalOverlay}>
            <View style={styles.modalContent}>
              <View style={styles.modalHeader}>
                <Pressable onPress={handleIosCancel} hitSlop={8}>
                  <Text style={styles.modalCancel}>Cancelar</Text>
                </Pressable>
                <Text style={styles.modalTitle}>{label}</Text>
                <Pressable onPress={handleIosConfirm} hitSlop={8}>
                  <Text style={styles.modalConfirm}>Listo</Text>
                </Pressable>
              </View>
              <DateTimePicker
                value={iosDate}
                mode="datetime"
                display="spinner"
                onValueChange={(_, date) => setIosDate(date)}
              />
            </View>
          </View>
        </Modal>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  field: { marginBottom: spacing.lg },
  label: {
    fontSize: 14,
    fontWeight: "500",
    color: colors.textSecondary,
    marginBottom: spacing.sm,
  },
  picker: {
    width: "100%",
    minHeight: 54,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
    borderWidth: 1,
    borderRadius: radius.control,
    paddingHorizontal: spacing.lg,
    backgroundColor: colors.surfaceRaised,
    borderColor: colors.border,
  },
  pickerInside: {
    minHeight: 62,
    alignItems: "center",
    paddingVertical: spacing.sm,
  },
  pickerError: {
    borderColor: colors.danger,
  },
  innerText: {
    flex: 1,
    minWidth: 0,
  },
  innerLabel: {
    fontSize: 12,
    fontWeight: "400",
    color: colors.textSecondary,
    marginBottom: 2,
  },
  valueText: {
    flexShrink: 1,
    fontSize: 16,
    fontWeight: "400",
    color: colors.textPrimary,
  },
  placeholder: {
    color: colors.textSecondary,
  },
  modalOverlay: {
    flex: 1,
    justifyContent: "flex-end",
    backgroundColor: "rgba(0,0,0,0.6)",
  },
  modalContent: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.card,
    borderTopRightRadius: radius.card,
    paddingBottom: spacing.xl,
  },
  modalHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    padding: spacing.lg,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  modalTitle: {
    fontSize: 16,
    fontWeight: "600",
    color: colors.textPrimary,
  },
  modalCancel: {
    fontSize: 16,
    color: colors.textSecondary,
  },
  modalConfirm: {
    fontSize: 16,
    fontWeight: "600",
    color: colors.primary,
  },
});
