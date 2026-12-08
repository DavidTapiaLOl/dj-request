import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { AccountDeletionService } from '../../core/account-deletion.service';
import { mapHttpError } from '../../core/api-error';
import { BrandLogo } from '../../shared/brand-logo/brand-logo';

@Component({
  selector: 'app-delete-account',
  imports: [ReactiveFormsModule, RouterLink, BrandLogo],
  templateUrl: './delete-account.page.html',
  styleUrl: './delete-account.page.scss',
})
export class DeleteAccountPage {
  private readonly formBuilder = inject(FormBuilder);
  private readonly accountDeletion = inject(AccountDeletionService);

  readonly form = this.formBuilder.nonNullable.group({
    email: ['', [Validators.required, Validators.email, Validators.maxLength(256)]],
    password: ['', [Validators.required]],
    confirmed: [false, [Validators.requiredTrue]],
  });

  readonly submitted = signal(false);
  readonly submitting = signal(false);
  readonly deleted = signal(false);
  readonly errorMessage = signal<string | null>(null);

  async onSubmit(): Promise<void> {
    if (this.submitting()) return;

    this.submitted.set(true);
    this.errorMessage.set(null);

    if (this.form.invalid) return;

    this.submitting.set(true);

    try {
      const { email, password } = this.form.getRawValue();
      const accessToken = await firstValueFrom(
        this.accountDeletion.authenticate(email.trim(), password),
      );
      await firstValueFrom(this.accountDeletion.deleteAccount(accessToken, password));
      this.form.reset();
      this.deleted.set(true);
    } catch (error) {
      this.errorMessage.set(errorMessageFor(error));
    } finally {
      this.submitting.set(false);
    }
  }

  showEmailError(): boolean {
    const control = this.form.controls.email;
    return control.invalid && (control.touched || this.submitted());
  }

  emailErrorMessage(): string {
    const control = this.form.controls.email;
    if (control.hasError('required')) return 'Introduce el correo de tu cuenta.';
    if (control.hasError('maxlength')) return 'El correo no puede superar los 256 caracteres.';
    return 'Introduce un correo electrónico válido.';
  }

  showPasswordError(): boolean {
    const control = this.form.controls.password;
    return control.invalid && (control.touched || this.submitted());
  }

  showConfirmationError(): boolean {
    const control = this.form.controls.confirmed;
    return control.invalid && (control.touched || this.submitted());
  }
}

export function errorMessageFor(error: unknown): string {
  if (!(error instanceof HttpErrorResponse)) {
    return 'No pudimos eliminar la cuenta. Inténtalo de nuevo.';
  }

  const mapped = mapHttpError(error);

  if (mapped.kind === 'network') {
    return 'No pudimos conectar con el servidor. Revisa tu conexión e inténtalo de nuevo.';
  }

  if (error.status === 401) {
    return 'El correo o la contraseña no son correctos, o la cuenta está bloqueada temporalmente.';
  }

  if (error.status === 403) {
    return 'La cuenta no está activa. Contacta con soporte desde el correo indicado en la política de privacidad.';
  }

  if (error.status === 400) {
    return mapped.fieldErrors['Password'] ?? mapped.message;
  }

  if (error.status === 429) {
    return mapped.retryAfterSeconds === null
      ? 'Demasiados intentos. Espera un momento e inténtalo de nuevo.'
      : `Demasiados intentos. Espera ${mapped.retryAfterSeconds} segundos e inténtalo de nuevo.`;
  }

  return mapped.message;
}
