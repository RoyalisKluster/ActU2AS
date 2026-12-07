import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, tap } from 'rxjs';
import { AuthUser, LoginResponse } from '../models';

const TOKEN_STORAGE_KEY = 'actu2as_jwt_token';
const USER_STORAGE_KEY = 'actu2as_auth_user';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly authUrl = '/api/auth';

  constructor(private readonly http: HttpClient) {}

  login(username: string, password: string): Observable<LoginResponse> {
    return this.http
      .post<LoginResponse>(`${this.authUrl}/login`, { username, password })
      .pipe(
        tap((response) => {
          sessionStorage.setItem(TOKEN_STORAGE_KEY, response.accessToken);
          sessionStorage.setItem(USER_STORAGE_KEY, JSON.stringify(response.user));
        }),
      );
  }

  me(): Observable<AuthUser> {
    return this.http.get<AuthUser>(`${this.authUrl}/me`);
  }

  logout(): void {
    sessionStorage.removeItem(TOKEN_STORAGE_KEY);
    sessionStorage.removeItem(USER_STORAGE_KEY);
  }

  getToken(): string | null {
    return sessionStorage.getItem(TOKEN_STORAGE_KEY);
  }

  getUser(): AuthUser | null {
    const raw = sessionStorage.getItem(USER_STORAGE_KEY);
    if (!raw) return null;
    try {
      const parsed = JSON.parse(raw) as AuthUser;
      return parsed?.username && parsed?.role ? parsed : null;
    } catch {
      this.logout();
      return null;
    }
  }

  isAuthenticated(): boolean {
    return Boolean(this.getToken() && this.getUser());
  }

  isAdmin(): boolean {
    return this.getUser()?.role === 'ADMINISTRADOR';
  }
}
