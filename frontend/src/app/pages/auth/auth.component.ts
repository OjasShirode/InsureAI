import { Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth.service';
import { IconComponent } from '../../shared/icon.component';

@Component({
  selector: 'app-auth',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, IconComponent],
  template: `
    <div class="auth-split">
      <!-- Left executive brand showcase -->
      <aside class="auth-side">
        <a routerLink="/" class="as-brand">
          <img src="logo.png" alt="InsureAI logo" class="brand-logo-img">
          <span>InsureAI</span>
        </a>

        <div class="as-copy">
          <h1>{{ roleTab === 'ADMIN' ? 'Manage policies, teams & analytics.' : (roleTab === 'EMPLOYEE' ? 'Investigate claims with precision.' : 'Claims verification, elevated with AI.') }}</h1>
          <p>{{ sideDescription }}</p>
          <div class="as-points">
            <div class="as-pt"><app-icon name="scan" [size]="16"></app-icon><span>Automated document extraction &amp; discrepancy flags</span></div>
            <div class="as-pt"><app-icon name="sparkles" [size]="16"></app-icon><span>Citation-backed policy assistant</span></div>
            <div class="as-pt"><app-icon name="shield" [size]="16"></app-icon><span>Role-protected portals with live status updates</span></div>
          </div>
        </div>

        <div class="as-foot">Secure Claims Management</div>
      </aside>

      <!-- Right auth card -->
      <main class="auth-main">
        <div class="auth-card">
          <a routerLink="/" class="back-link">&larr; Back to home</a>
          <div class="auth-head">
            <h2>{{ title }}</h2>
            <p class="card-subtitle">{{ subtitle }}</p>
          </div>

          <!-- Role selector for BOTH Sign In and Sign Up -->
          <div *ngIf="mode === 'login' || mode === 'register'" class="tabs" style="width:100%; margin-bottom:20px; display:grid; grid-template-columns:repeat(3,1fr);">
            <button type="button" class="tab-btn" [class.active]="roleTab === 'CUSTOMER'" (click)="selectRole('CUSTOMER')">Customer</button>
            <button type="button" class="tab-btn" [class.active]="roleTab === 'EMPLOYEE'" (click)="selectRole('EMPLOYEE')">Investigator</button>
            <button type="button" class="tab-btn" [class.active]="roleTab === 'ADMIN'" (click)="selectRole('ADMIN')">Admin</button>
          </div>

          <div *ngIf="error" class="alert alert-error" style="margin-bottom:14px">
            <app-icon name="x-circle" [size]="16"></app-icon>
            <span>{{ error }}</span>
          </div>
          <div *ngIf="success" class="alert alert-success" style="margin-bottom:14px">
            <app-icon name="check-circle" [size]="16"></app-icon>
            <span>{{ success }}</span>
          </div>

          <!-- Login Form -->
          <form *ngIf="mode === 'login'" (ngSubmit)="submitLogin()">
            <div class="field">
              <label>Email address</label>
              <input class="input" type="email" name="email" [(ngModel)]="email" required placeholder="name@example.com">
            </div>
            <div class="field">
              <label>Password</label>
              <input class="input" type="password" name="password" [(ngModel)]="password" required placeholder="Enter your password">
            </div>
            <div class="row-between">
              <a class="link-sm" (click)="mode = 'forgot'; error = ''; success = ''">Forgot password?</a>
            </div>
            <button class="btn btn-primary" style="width:100%; margin-top:18px; padding:11px" [disabled]="loading">
              {{ loading ? 'Signing in...' : 'Sign in as ' + roleLabel }}
            </button>
            <p class="foot-text">
              Need a {{ roleLabel.toLowerCase() }} account?
              <a routerLink="/auth/register" [queryParams]="{ role: roleTab }">Sign up as {{ roleLabel }}</a>
            </p>
          </form>

          <!-- Role-Specific Registration Form -->
          <form *ngIf="mode === 'register'" (ngSubmit)="submitRegister()">
            <div class="role-hint" [ngClass]="roleTab.toLowerCase()">
              <app-icon [name]="roleTab === 'ADMIN' ? 'bar-chart' : (roleTab === 'EMPLOYEE' ? 'search' : 'home')" [size]="15"></app-icon>
              <span>Creating a <strong>{{ roleLabel }}</strong> account</span>
            </div>

            <div class="field">
              <label>Full name *</label>
              <input class="input" name="name" [(ngModel)]="name" required placeholder="Full name">
            </div>
            <div class="field">
              <label>Email address *</label>
              <input class="input" type="email" name="email" [(ngModel)]="email" required placeholder="name@example.com">
            </div>
            <div class="grid-2">
              <div class="field">
                <label>Phone</label>
                <input class="input" name="phone" [(ngModel)]="phone" placeholder="+91">
              </div>
              <div class="field">
                <label>Password *</label>
                <input class="input" type="password" name="password" [(ngModel)]="password" required placeholder="Min 6 characters">
              </div>
            </div>

            <div class="field" *ngIf="roleTab === 'CUSTOMER'">
              <label>Address</label>
              <input class="input" name="address" [(ngModel)]="address" placeholder="City, State">
            </div>

            <div class="field" *ngIf="roleTab === 'EMPLOYEE' || roleTab === 'ADMIN'">
              <label>Department</label>
              <input class="input" name="department" [(ngModel)]="department"
                [placeholder]="roleTab === 'EMPLOYEE' ? 'e.g. Motor & Property Claims' : 'e.g. Operations'">
            </div>

            <button class="btn btn-primary" style="width:100%; margin-top:8px; padding:11px" [disabled]="loading">
              {{ loading ? 'Creating account...' : 'Create ' + roleLabel + ' Account' }}
            </button>
            <p class="foot-text">
              Already registered?
              <a routerLink="/auth/login" [queryParams]="{ role: roleTab }">Sign in as {{ roleLabel }}</a>
            </p>
          </form>

          <!-- Forgot Password -->
          <form *ngIf="mode === 'forgot'" (ngSubmit)="submitForgot()">
            <div class="field"><label>Registered email address</label><input class="input" type="email" name="email" [(ngModel)]="email" required placeholder="name@example.com"></div>
            <button class="btn btn-primary" style="width:100%; padding:11px" [disabled]="loading">Request Reset Code</button>
            <div *ngIf="resetCode" class="alert alert-info" style="margin-top:14px">
              Reset code: <strong class="mono">{{ resetCode }}</strong>
            </div>
            <p class="foot-text">
              <a (click)="mode = 'reset'; error = ''" style="cursor:pointer">Have a reset code? Set new password</a> &bull;
              <a (click)="mode = 'login'; error = ''" style="cursor:pointer">Back to sign in</a>
            </p>
          </form>

          <!-- Reset Password -->
          <form *ngIf="mode === 'reset'" (ngSubmit)="submitReset()">
            <div class="field"><label>Email address</label><input class="input" type="email" name="email" [(ngModel)]="email" required></div>
            <div class="field"><label>Reset code</label><input class="input mono" name="resetToken" [(ngModel)]="resetToken" required placeholder="8-character code"></div>
            <div class="field"><label>New password</label><input class="input" type="password" name="newPassword" [(ngModel)]="newPassword" required placeholder="Min 6 characters"></div>
            <button class="btn btn-primary" style="width:100%; padding:11px" [disabled]="loading">Update Password</button>
            <p class="foot-text"><a (click)="mode = 'login'" style="cursor:pointer">Back to sign in</a></p>
          </form>
        </div>
      </main>
    </div>
  `,
  styles: [`
    .auth-split { display: grid; grid-template-columns: 0.95fr 1.05fr; min-height: 100vh; }
    .auth-side {
      background: radial-gradient(circle at 20% 20%, rgba(20,184,166,0.28) 0%, transparent 45%), linear-gradient(160deg, #0b191c 0%, #102a2f 55%, #081315 100%);
      color: #dcebe8; padding: 40px 48px; display: flex; flex-direction: column; justify-content: space-between;
    }
    .as-brand { display: flex; align-items: center; gap: 11px; color: #fff; font-family: var(--font-display); font-weight: 800; font-size: 20px; }
    .as-mark { width: 36px; height: 36px; border-radius: 10px; background: linear-gradient(135deg, #3b82f6 0%, #1d4ed8 100%); display: flex; align-items: center; justify-content: center; box-shadow: 0 6px 16px rgba(37,99,235,0.4); }
    .as-copy { max-width: 440px; }
    .as-copy h1 { color: #fff; font-size: 34px; line-height: 1.15; letter-spacing: -0.03em; margin-bottom: 14px; }
    .as-copy p { color: #94a3b8; font-size: 15px; line-height: 1.6; margin: 0 0 28px; }
    .as-points { display: flex; flex-direction: column; gap: 13px; }
    .as-pt { display: flex; align-items: center; gap: 11px; font-size: 13.5px; color: #cbd5e1; font-weight: 500; }
    .as-foot { font-size: 12px; color: #64748b; }
    .auth-main { display: flex; align-items: center; justify-content: center; padding: 36px 28px; background: var(--bg); }
    .auth-card { width: 100%; max-width: 450px; background: #fff; border: 1px solid var(--border); border-radius: 18px; padding: 32px; box-shadow: var(--shadow); }
    .back-link { font-size: 12.5px; font-weight: 600; color: var(--text-muted); display: inline-block; margin-bottom: 18px; }
    .back-link:hover { color: var(--navy); }
    .auth-head { margin-bottom: 20px; }
    .auth-head h2 { font-size: 23px; font-weight: 800; color: var(--navy); }
    .role-hint {
      display: flex; align-items: center; gap: 8px; padding: 9px 12px; border-radius: 9px;
      font-size: 12.5px; margin-bottom: 15px; border: 1px solid transparent;
    }
    .role-hint.customer { background: var(--emerald-soft); color: #065f46; border-color: #a7f3d0; }
    .role-hint.employee { background: var(--amber-soft); color: #92400e; border-color: #fde68a; }
    .role-hint.admin { background: var(--violet-soft); color: #5b21b6; border-color: #ddd6fe; }
    .row-between { display: flex; justify-content: flex-end; align-items: center; margin-top: -2px; }
    .link-sm { font-size: 12.5px; font-weight: 600; color: var(--primary); cursor: pointer; }
    .foot-text { text-align: center; font-size: 13px; color: var(--text-secondary); margin: 18px 0 0; }
    @media (max-width: 900px) { .auth-split { grid-template-columns: 1fr; } .auth-side { display: none; } }
  `],
})
export class AuthComponent {
  private auth = inject(AuthService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);

  mode: 'login' | 'register' | 'forgot' | 'reset' = 'login';
  roleTab: 'CUSTOMER' | 'EMPLOYEE' | 'ADMIN' = 'CUSTOMER';
  name = '';
  email = '';
  password = '';
  phone = '';
  address = '';
  department = '';
  resetToken = '';
  newPassword = '';
  resetCode = '';
  error = '';
  success = '';
  loading = false;

  constructor() {
    this.route.data.subscribe((d) => { if (d['mode']) this.mode = d['mode']; });
    this.route.queryParamMap.subscribe((qp) => {
      const r = qp.get('role');
      if (r === 'CUSTOMER' || r === 'EMPLOYEE' || r === 'ADMIN') this.roleTab = r;
    });
  }

  get roleLabel(): string {
    return this.roleTab === 'EMPLOYEE' ? 'Investigator' : (this.roleTab === 'ADMIN' ? 'Admin' : 'Customer');
  }

  get sideDescription(): string {
    if (this.roleTab === 'ADMIN') return 'Create and manage insurance policies, oversee investigator workload, and track live analytics.';
    if (this.roleTab === 'EMPLOYEE') return 'Review uploaded claim documents, inspect automated risk checks, and communicate decisions in real time.';
    return 'Access your policies, submit verified claims, ask the policy assistant, and track live updates.';
  }

  get title(): string {
    if (this.mode === 'register') return `Create ${this.roleLabel} Account`;
    if (this.mode === 'forgot') return 'Forgot Password';
    if (this.mode === 'reset') return 'Reset Password';
    return 'Welcome back';
  }

  get subtitle(): string {
    if (this.mode === 'register') {
      if (this.roleTab === 'EMPLOYEE') return 'Register to investigate claims and review verification reports';
      if (this.roleTab === 'ADMIN') return 'Register to manage policies, accounts, and platform analytics';
      return 'Register to manage policies, submit claims, and track updates';
    }
    if (this.mode === 'forgot' || this.mode === 'reset') return 'Recover access to your InsureAI account';
    return 'Sign in securely to your InsureAI portal';
  }

  selectRole(r: 'CUSTOMER' | 'EMPLOYEE' | 'ADMIN') {
    this.roleTab = r;
    this.error = '';
  }

  submitLogin() {
    this.error = '';
    this.loading = true;
    this.auth.login(this.email, this.password, this.roleTab).subscribe({
      next: (res) => { this.loading = false; this.router.navigate([this.auth.homeRouteForRole(res.user.role)]); },
      error: (err) => { this.loading = false; this.error = err?.error?.error || 'Unable to sign in. Please check your credentials.'; },
    });
  }

  submitRegister() {
    this.error = '';
    this.loading = true;
    this.auth.register({
      name: this.name,
      email: this.email,
      password: this.password,
      role: this.roleTab,
      department: this.department,
      phone: this.phone,
      address: this.address,
    }).subscribe({
      next: (res) => {
        this.loading = false;
        this.router.navigate([this.auth.homeRouteForRole(res.user.role)]);
      },
      error: (err) => { this.loading = false; this.error = err?.error?.error || 'Registration failed.'; },
    });
  }

  submitForgot() {
    this.error = '';
    this.success = '';
    this.loading = true;
    this.auth.forgotPassword(this.email).subscribe({
      next: (res) => {
        this.loading = false;
        this.success = res.message;
        if (res.resetCode) { this.resetCode = res.resetCode; this.resetToken = res.resetCode; }
      },
      error: (err) => { this.loading = false; this.error = err?.error?.error || 'Request failed.'; },
    });
  }

  submitReset() {
    this.error = '';
    this.success = '';
    this.loading = true;
    this.auth.resetPassword(this.email, this.resetToken, this.newPassword).subscribe({
      next: (res) => { this.loading = false; this.success = res.message; this.mode = 'login'; },
      error: (err) => { this.loading = false; this.error = err?.error?.error || 'Reset failed.'; },
    });
  }
}
