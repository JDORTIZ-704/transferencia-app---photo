import { inject } from '@angular/core';
import { CanActivateFn, Router, UrlTree } from '@angular/router';
import { filter, map, take } from 'rxjs/operators';
import { Observable } from 'rxjs';
import { AuthService } from '../auth.service';

export const authGuard: CanActivateFn = (): Observable<boolean | UrlTree> => {
  const authService = inject(AuthService);
  const router = inject(Router);

  return authService.authState$
    .pipe(
      filter((state) => state.status !== 'checking'),
      take(1),
      map((state) => (state.status === 'authenticated' ? true : router.createUrlTree(['/login'])))
    );
};
