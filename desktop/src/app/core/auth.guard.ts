import { inject } from '@angular/core';
import { Router, type CanActivateFn } from '@angular/router';
import { SessionService } from './session.service';

export const requireAdminGuard: CanActivateFn = async () => {
  const session = inject(SessionService);
  const router = inject(Router);

  await session.ensureLoaded();
  return session.authenticated() ? true : router.createUrlTree(['/login']);
};

export const redirectIfAuthenticatedGuard: CanActivateFn = async () => {
  const session = inject(SessionService);
  const router = inject(Router);

  await session.ensureLoaded();
  return session.authenticated() ? router.createUrlTree(['/djs']) : true;
};
