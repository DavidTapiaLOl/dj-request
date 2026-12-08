import assert from "node:assert/strict";
import test from "node:test";
import {
  accountDeletionErrorMessage,
  validateAccountDeletion,
} from "../src/features/profile/accountDeletion.ts";

test("exige contraseña y confirmación explícita", () => {
  const errors = validateAccountDeletion("", false);

  assert.equal(errors.password, "Introduce tu contraseña actual.");
  assert.equal(errors.confirmed, "Debes confirmar que entiendes las consecuencias.");
});

test("acepta la eliminación con contraseña y confirmación", () => {
  assert.deepEqual(validateAccountDeletion("validpassphrase123", true), {});
});

test("mapea un fallo de red a un mensaje claro", () => {
  const error = new Error("Sin conexión");
  error.name = "NetworkError";

  assert.match(accountDeletionErrorMessage(error), /Sin conexión con el servidor/);
});

test("muestra el error de contraseña que devuelve el backend", () => {
  assert.equal(
    accountDeletionErrorMessage({
      status: 400,
      errors: { Password: ["La contrasena no es correcta."] },
    }),
    "La contrasena no es correcta."
  );
});

test("explica sesión inválida o cuenta bloqueada", () => {
  assert.match(
    accountDeletionErrorMessage({ status: 401 }),
    /sesión expiró o la cuenta está bloqueada/
  );
});

test("explica una cuenta no activa", () => {
  assert.match(accountDeletionErrorMessage({ status: 403 }), /no está activa/);
});

test("incluye el tiempo de espera cuando hay rate limiting", () => {
  assert.match(
    accountDeletionErrorMessage({ status: 429, retryAfter: "30" }),
    /Espera 30/
  );
  assert.match(
    accountDeletionErrorMessage({ status: 429 }),
    /Espera un momento/
  );
});

test("usa un mensaje genérico para errores inesperados", () => {
  assert.match(
    accountDeletionErrorMessage(new Error("boom")),
    /No pudimos eliminar la cuenta/
  );
});
