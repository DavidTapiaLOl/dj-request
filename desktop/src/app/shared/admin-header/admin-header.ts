import { Component, inject, input, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { SessionService } from '../../core/session.service';
import { BrandLogo } from '../brand-logo/brand-logo';

@Component({
  selector: 'app-admin-header',
  imports: [RouterLink, BrandLogo],
  templateUrl: './admin-header.html',
  styleUrl: './admin-header.scss',
})
export class AdminHeader {
  private readonly session = inject(SessionService);
  private readonly router = inject(Router);

  readonly section = input.required<string>();
  readonly admin = this.session.admin;
  readonly signingOut = signal(false);

  async signOut(): Promise<void> {
    if (this.signingOut()) {
      return;
    }

    this.signingOut.set(true);
    try {
      await this.session.logout();
    } finally {
      this.signingOut.set(false);
      await this.router.navigate(['/login'], { replaceUrl: true });
    }
  }
}
