import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Storage } from '@ionic/storage-angular';
import { BehaviorSubject, Observable, firstValueFrom, from, map, switchMap } from 'rxjs';
import { jwtDecode, JwtPayload } from 'jwt-decode';
import { environment } from '../../environments/environment';
import { AuthResponse, AuthState, AuthUser } from './auth.models';

interface DecodedToken extends JwtPayload {
  id: string;
  name: string;
  email: string;
}

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly tokenKey = 'auth-token';
  private readonly userKey = 'auth-user';
  private readonly state$ = new BehaviorSubject<AuthState>({ status: 'checking' });
  private storageInit: Promise<void>;

  constructor(private readonly http: HttpClient, private readonly storage: Storage) {
    this.storageInit = this.storage.create().then(() => undefined);
  }

  get authState$(): Observable<AuthState> {
    return this.state$.asObservable();
  }

  get currentUser$(): Observable<AuthUser | null> {
    return this.state$.pipe(map((state) => state.user ?? null));
  }

  get isAuthenticated$(): Observable<boolean> {
    return this.state$.pipe(map((state) => state.status === 'authenticated'));
  }

  async init(): Promise<void> {
    await this.storageInit;
    const token = await this.storage.get(this.tokenKey);
    if (token && this.isTokenValid(token)) {
      try {
        const response = await firstValueFrom(
          this.http.get<{ user: AuthUser }>(`${environment.apiBaseUrl}/auth/profile`)
        );
        await this.storage.set(this.userKey, response.user);
        this.state$.next({ status: 'authenticated', token, user: response.user });
        return;
      } catch (error) {
        await this.clearSession();
      }
    } else {
      await this.clearSession();
    }

    const autoLogin = environment.autoLogin;
    if (autoLogin?.enabled) {
      try {
        await firstValueFrom(
          this.login({ email: autoLogin.email, password: autoLogin.password })
        );
        return;
      } catch (error) {
        console.error('Auto login failed', error);
      }
    }

    this.state$.next({ status: 'unauthenticated' });
  }

  login(credentials: { email: string; password: string }): Observable<AuthUser> {
    return this.http
      .post<AuthResponse>(`${environment.apiBaseUrl}/auth/login`, credentials)
      .pipe(switchMap((response) => from(this.persistSession(response)).pipe(map(() => response.user))));
  }

  register(payload: { name: string; email: string; password: string }): Observable<AuthUser> {
    return this.http
      .post<AuthResponse>(`${environment.apiBaseUrl}/auth/register`, payload)
      .pipe(switchMap((response) => from(this.persistSession(response)).pipe(map(() => response.user))));
  }

  async logout(): Promise<void> {
    await this.clearSession();
    this.state$.next({ status: 'unauthenticated' });
  }

  async getToken(): Promise<string | null> {
    await this.storageInit;
    const token = await this.storage.get(this.tokenKey);
    if (token && !this.isTokenValid(token)) {
      await this.clearSession();
      this.state$.next({ status: 'unauthenticated' });
      return null;
    }
    return token ?? null;
  }

  private async persistSession(response: AuthResponse): Promise<void> {
    await this.storageInit;
    await this.storage.set(this.tokenKey, response.token);
    await this.storage.set(this.userKey, response.user);
    this.state$.next({ status: 'authenticated', token: response.token, user: response.user });
  }

  private async clearSession(): Promise<void> {
    await this.storageInit;
    await this.storage.remove(this.tokenKey);
    await this.storage.remove(this.userKey);
  }

  private isTokenValid(token: string): boolean {
    try {
      const decoded = jwtDecode<DecodedToken>(token);
      if (!decoded.exp) {
        return true;
      }
      const currentSeconds = Date.now() / 1000;
      return decoded.exp > currentSeconds;
    } catch (error) {
      return false;
    }
  }
}
