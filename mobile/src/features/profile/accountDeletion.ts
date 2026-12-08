export type AccountDeletionErrors = {
  password?: string;
  confirmed?: string;
};

type ApiErrorLike = {
  status?: number;
  errors?: Record<string, string[]>;
  retryAfter?: string;
  message?: string;
};

export function validateAccountDeletion(
  password: string,
  confirmed: boolean
): AccountDeletionErrors {
  const errors: AccountDeletionErrors = {};

  if (!password.trim()) {
    errors.password = "Introduce tu contraseña actual.";
  }

  if (!confirmed) {
    errors.confirmed = "Debes confirmar que entiendes las consecuencias.";
  }

  return errors;
}

export function accountDeletionErrorMessage(error: unknown): string {
  if (error instanceof Error && error.name === "NetworkError") {
    return "Sin conexión con el servidor. Revisa tu red e inténtalo de nuevo.";
  }

  const apiError = asApiError(error);

  if (apiError?.status === 400) {
    const passwordError = apiError.errors?.Password?.[0];
    return passwordError || "Revisa tu contraseña e inténtalo de nuevo.";
  }

  if (apiError?.status === 401) {
    return "Tu sesión expiró o la cuenta está bloqueada. Inicia sesión de nuevo.";
  }

  if (apiError?.status === 403) {
    return "La cuenta no está activa. Contacta con soporte.";
  }

  if (apiError?.status === 429) {
    return apiError.retryAfter
      ? `Demasiados intentos. Espera ${apiError.retryAfter} e inténtalo de nuevo.`
      : "Demasiados intentos. Espera un momento e inténtalo de nuevo.";
  }

  return "No pudimos eliminar la cuenta. Inténtalo de nuevo.";
}

function asApiError(error: unknown): ApiErrorLike | null {
  if (!error || typeof error !== "object") return null;
  const candidate = error as ApiErrorLike;
  return typeof candidate.status === "number" ? candidate : null;
}
