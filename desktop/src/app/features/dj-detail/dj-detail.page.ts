import { Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { DesktopBridgeService } from '../../core/desktop-bridge.service';
import { formatDate } from '../../core/date-format';
import type { DjDetailDto, SocialLinksDto, UiError } from '../../core/models';
import { toUiError } from '../../core/ui-error';
import { AdminHeader } from '../../shared/admin-header/admin-header';
import { StateBadge } from '../../shared/state-badge/state-badge';

const SOCIAL_LABELS: Record<keyof SocialLinksDto, string> = {
  instagram: 'Instagram',
  facebook: 'Facebook',
  tiktok: 'TikTok',
  youtube: 'YouTube',
  soundcloud: 'SoundCloud',
};

interface SocialEntry {
  label: string;
  url: string;
}

@Component({
  selector: 'app-dj-detail-page',
  imports: [RouterLink, AdminHeader, StateBadge],
  templateUrl: './dj-detail.page.html',
  styleUrl: './dj-detail.page.scss',
})
export class DjDetailPage {
  private readonly bridge = inject(DesktopBridgeService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly djId = this.route.snapshot.paramMap.get('id') ?? '';

  readonly dj = signal<DjDetailDto | null>(null);
  readonly loading = signal(true);
  readonly error = signal<UiError | null>(null);
  readonly photoFailed = signal(false);
  readonly externalError = signal<string | null>(null);
  readonly openingUrl = signal<string | null>(null);

  readonly photoSrc = computed(() => {
    if (this.photoFailed()) {
      return null;
    }

    return this.dj()?.photoUrl ?? null;
  });

  readonly initial = computed(() => {
    const name = this.dj()?.artistName.trim() ?? '';
    return name.length > 0 ? name.slice(0, 1).toUpperCase() : '?';
  });

  readonly socials = computed<SocialEntry[]>(() => {
    const links = this.dj()?.socialLinks;
    if (!links) {
      return [];
    }

    return (Object.keys(SOCIAL_LABELS) as (keyof SocialLinksDto)[])
      .map((key) => ({ label: SOCIAL_LABELS[key], url: links[key] }))
      .filter((entry): entry is SocialEntry => entry.url !== null && entry.url.length > 0);
  });

  constructor() {
    if (this.djId.length === 0) {
      void this.router.navigateByUrl('/djs');
      return;
    }

    void this.load();
  }

  async load(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    this.photoFailed.set(false);

    try {
      this.dj.set(await this.bridge.getDj(this.djId));
    } catch (error) {
      this.error.set(toUiError(error));
      this.dj.set(null);
    } finally {
      this.loading.set(false);
    }
  }

  async openExternal(url: string): Promise<void> {
    if (this.openingUrl() !== null) {
      return;
    }

    this.openingUrl.set(url);
    this.externalError.set(null);

    try {
      await this.bridge.openExternal(url);
    } catch (error) {
      this.externalError.set(
        toUiError(error).code === 'validation'
          ? 'El enlace no es válido o no está permitido.'
          : 'No se pudo abrir el enlace en el navegador.',
      );
    } finally {
      this.openingUrl.set(null);
    }
  }

  formatDate(value: string): string {
    return formatDate(value);
  }
}
