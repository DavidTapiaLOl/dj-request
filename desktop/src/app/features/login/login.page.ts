import { Component, ElementRef, computed, inject, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { BrandLogo } from '../../shared/brand-logo/brand-logo';
import { SessionService } from '../../core/session.service';
import { toUiError, withRetryAfter } from '../../core/ui-error';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

@Component({
  selector: 'app-login-page',
  imports: [FormsModule, BrandLogo],
  templateUrl: './login.page.html',
  styleUrl: './login.page.scss',
})
export class LoginPage {
  private readonly session = inject(SessionService);
  private readonly router = inject(Router);
  private readonly emailInput = viewChild<ElementRef<HTMLInputElement>>('emailInput');
  private readonly passwordInput = viewChild<ElementRef<HTMLInputElement>>('passwordInput');

  readonly notice = this.session.notice;
  readonly email = signal('');
  readonly password = signal('');
  readonly showPassword = signal(false);
  readonly emailBlurred = signal(false);
  readonly passwordBlurred = signal(false);
  readonly submitted = signal(false);
  readonly pending = signal(false);
  readonly errorMessage = signal<string | null>(null);

  readonly emailError = computed(() => {
    if (!this.emailBlurred() && !this.submitted()) {
      return '';
    }

    const email = this.email().trim();
    if (email.length === 0) {
      return 'El correo es obligatorio.';
    }

    return EMAIL_PATTERN.test(email) ? '' : 'Introduce un correo válido.';
  });

  readonly passwordError = computed(() => {
    if (!this.passwordBlurred() && !this.submitted()) {
      return '';
    }

    return this.password().length === 0 ? 'La contraseña es obligatoria.' : '';
  });

  setEmail(value: string): void {
    this.email.set(value);
    this.errorMessage.set(null);
  }

  setPassword(value: string): void {
    this.password.set(value);
    this.errorMessage.set(null);
  }

  togglePassword(): void {
    this.showPassword.update((visible) => !visible);
  }

  async submit(): Promise<void> {
    if (this.pending()) {
      return;
    }

    this.submitted.set(true);
    this.errorMessage.set(null);

    if (this.emailError().length > 0) {
      this.emailInput()?.nativeElement.focus();
      return;
    }

    if (this.passwordError().length > 0) {
      this.passwordInput()?.nativeElement.focus();
      return;
    }

    this.pending.set(true);
    this.session.dismissNotice();

    try {
      await this.session.login({
        email: this.email().trim(),
        password: this.password(),
      });
      await this.router.navigateByUrl('/djs');
    } catch (error) {
      this.errorMessage.set(this.describeError(error));
    } finally {
      this.pending.set(false);
    }
  }

  private describeError(error: unknown): string {
    const uiError = toUiError(error);

    if (uiError.code === 'invalidCredentials') {
      return 'Correo o contraseña incorrectos.';
    }

    if (uiError.code === 'network') {
      return 'No se pudo conectar con el servidor. Comprueba que la API esté disponible.';
    }

    if (uiError.code === 'rateLimited') {
      return withRetryAfter(
        'Demasiados intentos. Vuelve a intentarlo más tarde.',
        uiError.retryAfterSeconds,
      );
    }

    return uiError.message;
  }
}
