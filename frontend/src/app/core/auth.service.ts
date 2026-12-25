import { Injectable, signal, computed } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';
import { Observable, tap } from 'rxjs';
import { environment } from '../../environments/environment';
import { User } from './models';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly tokenKey = 'insureai_token';
  private readonly userKey = 'insureai_user';

  currentUser = signal<User | null>(this.loadStoredUser());
  token = signal<string | null>(localStorage.getItem(this.tokenKey));
  isLoggedIn = computed(() => !!this.token() && !!this.currentUser());

  constructor(private http: HttpClient, private router: Router) {}

  login(email: string, password: string, role = 'ANY'): Observable<{ token: string; user: User }> {
    return this.http.post<{ token: string; user: User }>(`${environment.apiUrl}/auth/login`, { email, password, role }).pipe(
      tap((res) => this.saveSession(res.token, res.user))
    );
  }

  register(payload: {
    name: string;
    email: string;
    password: string;
    role?: 'CUSTOMER' | 'EMPLOYEE' | 'ADMIN';
    department?: string;
    phone?: string;
    address?: string;
  }): Observable<{ token: string; user: User }> {
    return this.http.post<{ token: string; user: User }>(`${environment.apiUrl}/auth/register`, payload).pipe(
      tap((res) => this.saveSession(res.token, res.user))
    );
  }

  forgotPassword(email: string): Observable<{ message: string; resetCode?: string }> {
    return this.http.post<{ message: string; resetCode?: string }>(`${environment.apiUrl}/auth/forgot-password`, { email });
  }

  resetPassword(email: string, resetToken: string, newPassword: string): Observable<{ message: string }> {
    return this.http.post<{ message: string }>(`${environment.apiUrl}/auth/reset-password`, { email, resetToken, newPassword });
  }

  updateStoredUser(user: User) {
    this.currentUser.set(user);
    localStorage.setItem(this.userKey, JSON.stringify(user));
  }

  homeRouteForRole(role?: string): string {
    switch (role) {
      case 'ADMIN': return '/admin/dashboard';
      case 'EMPLOYEE': return '/employee/dashboard';
      default: return '/customer/dashboard';
    }
  }

  logout() {
    localStorage.removeItem(this.tokenKey);
    localStorage.removeItem(this.userKey);
    this.token.set(null);
    this.currentUser.set(null);
    this.router.navigate(['/']);
  }

  private saveSession(token: string, user: User) {
    localStorage.setItem(this.tokenKey, token);
    localStorage.setItem(this.userKey, JSON.stringify(user));
    this.token.set(token);
    this.currentUser.set(user);
  }

  private loadStoredUser(): User | null {
    try {
      const raw = localStorage.getItem(this.userKey);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }
}
