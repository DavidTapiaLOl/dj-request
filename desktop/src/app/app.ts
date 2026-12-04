import { Component, DestroyRef, inject } from '@angular/core';
import { Router, RouterOutlet } from '@angular/router';
import { DesktopBridgeService } from './core/desktop-bridge.service';
import { SessionService } from './core/session.service';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet],
  templateUrl: './app.html',
  styleUrl: './app.scss',
})
export class App {
  private readonly bridge = inject(DesktopBridgeService);
  private readonly session = inject(SessionService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  constructor() {
    const unsubscribe = this.bridge.onSessionExpired((event) => {
      this.session.expire(event.message);
      void this.router.navigate(['/login'], { replaceUrl: true });
    });

    this.destroyRef.onDestroy(unsubscribe);
  }
}
