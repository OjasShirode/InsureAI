import { Component, DestroyRef, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';
import { AuthService } from '../core/auth.service';
import { ApiService } from '../core/api.service';
import { ToastService } from '../core/toast.service';
import { RealtimeService } from '../core/realtime.service';
import { IconComponent } from './icon.component';

interface NavGroup {
  label: string;
  items: { label: string; path: string; icon: string }[];
}

@Component({
  selector: 'app-shell',
  standalone: true,
  imports: [CommonModule, RouterOutlet, RouterLink, RouterLinkActive, IconComponent],
  template: `
    <div class="layout" [class.drawer-open]="mobileMenuOpen()">
      <div class="mobile-backdrop no-print" *ngIf="mobileMenuOpen()" (click)="mobileMenuOpen.set(false)"></div>
      <aside class="sidebar no-print" [class.open]="mobileMenuOpen()">
        <a class="brand" [routerLink]="auth.homeRouteForRole(user()?.role)" (click)="mobileMenuOpen.set(false)">
          <img src="logo.png" alt="InsureAI logo" class="brand-logo-img">
          <div>
            <div class="brand-name">InsureAI</div>
            <div class="brand-tag">Claims Intelligence</div>
          </div>
        </a>

        <div class="role-chip">
          <span class="dot" [class]="user()?.role?.toLowerCase()"></span>
          <span>{{ user()?.role === 'EMPLOYEE' ? 'INVESTIGATOR PORTAL' : (user()?.role + ' PORTAL') }}</span>
        </div>

        <nav class="nav">
          <div class="nav-group" *ngFor="let g of navGroups(); trackBy: trackGroup">
            <div class="nav-group-label">{{ g.label }}</div>
            <a *ngFor="let item of g.items; trackBy: trackItem" [routerLink]="item.path" routerLinkActive="active" class="nav-item" (click)="mobileMenuOpen.set(false)">
              <app-icon [name]="item.icon" [size]="16.5" [stroke]="1.9"></app-icon>
              <span class="nav-text">{{ item.label }}</span>
              <span *ngIf="item.path === '/notifications' && unreadCount() > 0" class="nav-badge">{{ unreadCount() }}</span>
            </a>
          </div>
        </nav>

        <div class="sidebar-footer">
          <div class="stack-card">
            <div class="stack-row">
              <span class="s-dot" [class.ok]="aiUp()"></span>
              <span>AI Assistant {{ aiUp() ? 'Online' : 'Standby' }}</span>
            </div>
            <div class="stack-sub">{{ stackLabel() }}</div>
          </div>
          <button class="signout-btn" (click)="auth.logout()">
            <app-icon name="logout" [size]="15"></app-icon>
            <span>Sign out</span>
          </button>
        </div>
      </aside>

      <div class="main">
        <header class="topbar no-print">
          <div class="topbar-left">
            <button type="button" class="menu-toggle" (click)="mobileMenuOpen.set(!mobileMenuOpen())" aria-label="Toggle navigation">
              <span></span><span></span><span></span>
            </button>
            <div class="crumb-root">InsureAI</div>
            <span class="crumb-sep">/</span>
            <div class="crumb-current">{{ currentSection() }}</div>
          </div>
          <div class="topbar-right">
            <span class="live-pill" [class.on]="realtime.connected()" [title]="realtime.connected() ? 'Connected to live real-time updates' : 'Reconnecting live stream...'">
              <span class="lp-dot"></span>
              {{ realtime.connected() ? 'LIVE' : 'SYNCING' }}
            </span>
            <span class="session-pill">
              <span class="sp-dot"></span>
              Encrypted Session
            </span>
            <a routerLink="/notifications" class="icon-btn" title="Notifications">
              <app-icon name="bell" [size]="17"></app-icon>
              <span *ngIf="unreadCount() > 0" class="bell-count">{{ unreadCount() }}</span>
            </a>
            <a routerLink="/profile" class="user-pill">
              <div class="avatar">{{ initials() }}</div>
              <div class="user-meta">
                <div class="user-name">{{ user()?.name }}</div>
                <div class="user-role">{{ user()?.role === 'EMPLOYEE' ? 'Investigator' : (user()?.role | titlecase) }}</div>
              </div>
            </a>
          </div>
        </header>

        <main class="content">
          <router-outlet></router-outlet>
        </main>
      </div>

      <div class="toast-stack no-print">
        <div *ngFor="let t of toast.toasts(); trackBy: trackToast" class="toast-item" [ngClass]="t.type" (click)="toast.dismiss(t.id)">
          <app-icon [name]="t.type === 'success' ? 'check-circle' : (t.type === 'error' || t.type === 'warn' ? 'alert-triangle' : 'bell')" [size]="16"></app-icon>
          <span>{{ t.text }}</span>
        </div>
      </div>
    </div>
  `,
  styles: [`
    .layout { display: flex; min-height: 100vh; background: var(--bg); }
    .sidebar {
      width: 262px; flex-shrink: 0;
      background: linear-gradient(180deg, #0b191c 0%, #0f2428 55%, #091518 100%);
      color: #d7e7e4; display: flex; flex-direction: column;
      padding: 20px 14px 16px; position: sticky; top: 0; height: 100vh;
      border-right: 1px solid rgba(255,255,255,0.06);
    }
    .brand { display: flex; align-items: center; gap: 11px; padding: 2px 8px 18px; color: #fff; }
    .brand-mark {
      width: 36px; height: 36px; border-radius: 10px;
      background: linear-gradient(135deg, #3b82f6 0%, #1d4ed8 100%);
      display: flex; align-items: center; justify-content: center;
      box-shadow: 0 6px 16px rgba(37, 99, 235, 0.42);
    }
    .brand-name { font-family: var(--font-display); font-weight: 800; font-size: 17.5px; letter-spacing: -0.025em; line-height: 1.1; }
    .brand-tag { font-size: 11px; color: #8399b8; font-weight: 500; margin-top: 2px; }
    .role-chip {
      display: flex; align-items: center; gap: 7px; font-size: 10px; font-weight: 700;
      letter-spacing: 0.09em; color: #a7bcd8; background: rgba(255,255,255,0.055);
      border: 1px solid rgba(255,255,255,0.07);
      padding: 6.5px 10px; border-radius: 8px; margin: 0 4px 18px;
    }
    .dot { width: 6.5px; height: 6.5px; border-radius: 50%; background: #60a5fa; }
    .dot.admin { background: #a78bfa; box-shadow: 0 0 0 3px rgba(167,139,250,0.2); }
    .dot.employee { background: #fbbf24; box-shadow: 0 0 0 3px rgba(251,191,36,0.2); }
    .dot.customer { background: #34d399; box-shadow: 0 0 0 3px rgba(52,211,153,0.2); }
    .nav { display: flex; flex-direction: column; gap: 16px; flex: 1; overflow-y: auto; padding-right: 2px; }
    .nav-group { display: flex; flex-direction: column; gap: 3px; }
    .nav-group-label {
      font-size: 10px; font-weight: 700; letter-spacing: 0.09em; text-transform: uppercase;
      color: #607897; padding: 0 11px 5px;
    }
    .nav-item {
      position: relative; display: flex; align-items: center; gap: 10px;
      padding: 9px 11px; border-radius: 9px; color: #b4c6de;
      font-size: 13.5px; font-weight: 500; transition: all 0.14s ease;
    }
    .nav-item:hover { background: rgba(255,255,255,0.065); color: #f1f5f9; }
    .nav-item.active {
      background: rgba(20, 184, 166, 0.2); color: #ffffff; font-weight: 600;
      border: 1px solid rgba(94, 234, 212, 0.28);
    }
    .nav-item.active::before {
      content: ''; position: absolute; left: -14px; top: 7px; bottom: 7px;
      width: 3.5px; border-radius: 0 3px 3px 0; background: #2dd4bf;
    }
    .nav-badge {
      margin-left: auto; background: #ef4444; color: #fff;
      font-size: 10.5px; font-weight: 700; padding: 1px 7px; border-radius: 999px;
    }
    .sidebar-footer {
      margin-top: 12px; display: flex; flex-direction: column; gap: 9px;
      padding-top: 14px; border-top: 1px solid rgba(255,255,255,0.08);
    }
    .stack-card {
      background: rgba(255,255,255,0.05); border: 1px solid rgba(255,255,255,0.07);
      border-radius: 10px; padding: 10px 12px;
    }
    .stack-row { display: flex; align-items: center; gap: 7px; font-size: 12px; font-weight: 600; color: #e2ecf9; }
    .stack-sub { font-size: 10.5px; color: #7e95b5; margin-top: 3px; }
    .s-dot { width: 7.5px; height: 7.5px; border-radius: 50%; background: #f59e0b; }
    .s-dot.ok { background: #10b981; box-shadow: 0 0 0 3px rgba(16,185,129,0.22); }
    .signout-btn {
      width: 100%; display: flex; justify-content: center; align-items: center; gap: 8px;
      padding: 8.5px 11px; border-radius: 9px; border: 1px solid rgba(255,255,255,0.12);
      background: rgba(255,255,255,0.03); color: #cbd5e1; font-size: 13px; font-weight: 600; cursor: pointer;
      transition: all 0.14s ease;
    }
    .signout-btn:hover { background: rgba(255,255,255,0.1); color: #fff; }
    .main { flex: 1; display: flex; flex-direction: column; min-width: 0; }
    .topbar {
      height: 64px; background: rgba(255,255,255,0.86); backdrop-filter: blur(10px);
      border-bottom: 1px solid var(--border);
      display: flex; align-items: center; justify-content: space-between;
      padding: 0 30px; position: sticky; top: 0; z-index: 20;
    }
    .topbar-left { display: flex; align-items: center; gap: 8px; font-size: 13.5px; }
    .crumb-root { font-weight: 600; color: var(--text-muted); }
    .crumb-sep { color: var(--border-strong); }
    .crumb-current { font-family: var(--font-display); font-weight: 700; color: var(--navy); }
    .topbar-right { display: flex; align-items: center; gap: 12px; }
    .session-pill {
      display: inline-flex; align-items: center; gap: 6px; padding: 5px 10px;
      border-radius: 999px; font-size: 11.5px; font-weight: 600;
      background: var(--emerald-soft); color: #047857; border: 1px solid #d1fae5;
    }
    .sp-dot { width: 6px; height: 6px; border-radius: 50%; background: var(--emerald); }
    .live-pill {
      display: inline-flex; align-items: center; gap: 6px; padding: 5px 10px;
      border-radius: 999px; font-size: 11px; font-weight: 800; letter-spacing: 0.06em;
      background: var(--amber-soft); color: #b45309; border: 1px solid #fde68a;
    }
    .live-pill.on { background: #ecfdf5; color: #047857; border-color: #a7f3d0; }
    .lp-dot { width: 7px; height: 7px; border-radius: 50%; background: #d97706; }
    .live-pill.on .lp-dot { background: #10b981; animation: livePulse 1.8s infinite; }
    @keyframes livePulse {
      0%, 100% { box-shadow: 0 0 0 0 rgba(16,185,129,0.55); }
      50% { box-shadow: 0 0 0 5px rgba(16,185,129,0); }
    }
    .icon-btn {
      position: relative; width: 38px; height: 38px; border-radius: 10px;
      border: 1px solid var(--border); display: flex; align-items: center; justify-content: center;
      color: var(--text-secondary); background: #fff; transition: all 0.14s ease;
    }
    .icon-btn:hover { background: var(--surface-muted); color: var(--navy); border-color: var(--border-strong); }
    .bell-count {
      position: absolute; top: -4px; right: -4px; background: var(--red); color: #fff;
      font-size: 10px; font-weight: 700; min-width: 17px; height: 17px; padding: 0 4px;
      border-radius: 999px; display: flex; align-items: center; justify-content: center;
      border: 2px solid #fff;
    }
    .user-pill {
      display: flex; align-items: center; gap: 10px; padding: 4px 12px 4px 4px;
      border-radius: 999px; border: 1px solid var(--border); background: #fff;
      transition: all 0.14s ease;
    }
    .user-pill:hover { border-color: var(--border-strong); box-shadow: var(--shadow-xs); }
    .avatar {
      width: 32px; height: 32px; border-radius: 50%;
      background: linear-gradient(135deg, #14b8a6 0%, #0f766e 100%);
      color: #fff; display: flex; align-items: center; justify-content: center;
      font-weight: 700; font-size: 11.5px; letter-spacing: 0.02em;
    }
    .user-name { font-size: 12.5px; font-weight: 700; color: var(--navy); line-height: 1.2; }
    .user-role { font-size: 11px; color: var(--text-muted); line-height: 1.2; }
    .content { padding: 28px 30px 44px; max-width: 1360px; width: 100%; margin: 0 auto; }
    .toast-stack { position: fixed; bottom: 22px; right: 24px; display: flex; flex-direction: column; gap: 9px; z-index: 2000; max-width: 380px; }
    .toast-item {
      display: flex; align-items: center; gap: 10px; padding: 12px 16px; border-radius: 11px;
      background: var(--navy); color: #fff; font-size: 13px; font-weight: 500;
      box-shadow: var(--shadow-lg); cursor: pointer; animation: slideInRight 0.25s cubic-bezier(0.22, 1, 0.36, 1);
      border: 1px solid rgba(255,255,255,0.1);
    }
    .toast-item.success { background: #065f46; }
    .toast-item.error { background: #991b1b; }
    .toast-item.warn { background: #92400e; }
    .menu-toggle {
      display: none; width: 36px; height: 36px; border-radius: 9px;
      border: 1px solid var(--border); background: #fff; cursor: pointer;
      flex-direction: column; align-items: center; justify-content: center; gap: 4.5px; padding: 0;
    }
    .menu-toggle span { width: 17px; height: 2px; border-radius: 2px; background: var(--navy); display: block; }
    .mobile-backdrop { display: none; }
    @media (max-width: 920px) {
      .menu-toggle { display: inline-flex; }
      .mobile-backdrop { display: block; position: fixed; inset: 0; background: rgba(11,25,28,0.5); backdrop-filter: blur(2px); z-index: 90; }
      .sidebar {
        position: fixed; left: 0; top: 0; bottom: 0; z-index: 100;
        width: 262px; transform: translateX(-105%);
        transition: transform 0.28s cubic-bezier(0.22, 1, 0.36, 1);
        box-shadow: var(--shadow-lg);
      }
      .sidebar.open { transform: translateX(0); }
      .user-meta, .session-pill, .crumb-root, .crumb-sep { display: none; }
      .content { padding: 18px 14px 36px; }
      .topbar { padding: 0 14px; }
    }
  `],
})
export class ShellComponent implements OnInit, OnDestroy {
  auth = inject(AuthService);
  toast = inject(ToastService);
  realtime = inject(RealtimeService);
  private api = inject(ApiService);
  private router = inject(Router);
  private destroyRef = inject(DestroyRef);

  user = this.auth.currentUser;
  mobileMenuOpen = signal(false);
  unreadCount = signal(0);
  aiUp = signal(false);
  stackLabel = signal('Real-time sync active');
  currentSection = signal('Dashboard');

  initials = computed(() => {
    const name = this.user()?.name || 'U';
    return name.split(' ').map((s) => s[0]).join('').slice(0, 2).toUpperCase();
  });

  navGroups = computed<NavGroup[]>(() => {
    const role = this.user()?.role;
    const account: NavGroup = {
      label: 'Account',
      items: [
        { label: 'Notifications', path: '/notifications', icon: 'bell' },
        { label: 'Account & Security', path: '/profile', icon: 'settings' },
      ],
    };
    if (role === 'ADMIN') {
      return [
        { label: 'Overview', items: [{ label: 'Analytics Dashboard', path: '/admin/dashboard', icon: 'bar-chart' }] },
        {
          label: 'Governance',
          items: [
            { label: 'Manage Policies', path: '/admin/policies', icon: 'file-text' },
            { label: 'Users & Employees', path: '/admin/users', icon: 'users' },
          ],
        },
        {
          label: 'Operations',
          items: [
            { label: 'Claims Queue', path: '/employee/dashboard', icon: 'search' },
            { label: 'AI Policy Assistant', path: '/customer/assistant', icon: 'sparkles' },
          ],
        },
        account,
      ];
    }
    if (role === 'EMPLOYEE') {
      return [
        { label: 'Workspace', items: [{ label: 'Investigation Queue', path: '/employee/dashboard', icon: 'search' }] },
        {
          label: 'Reference & AI',
          items: [
            { label: 'Policies Directory', path: '/customer/policies', icon: 'file-text' },
            { label: 'AI Policy Assistant', path: '/customer/assistant', icon: 'sparkles' },
          ],
        },
        account,
      ];
    }
    return [
      {
        label: 'Overview',
        items: [
          { label: 'Dashboard', path: '/customer/dashboard', icon: 'home' },
          { label: 'My Policies', path: '/customer/policies', icon: 'file-text' },
        ],
      },
      {
        label: 'Claims & AI',
        items: [
          { label: 'Submit Claim', path: '/customer/submit-claim', icon: 'plus-circle' },
          { label: 'Track Claims', path: '/customer/claims', icon: 'clock' },
          { label: 'AI Policy Assistant', path: '/customer/assistant', icon: 'sparkles' },
        ],
      },
      account,
    ];
  });

  trackGroup(_: number, g: NavGroup) { return g.label; }
  trackItem(_: number, item: { path: string }) { return item.path; }
  trackToast(_: number, t: { id: number }) { return t.id; }

  private updateCrumb(url: string) {
    const map: [string, string][] = [
      ['/admin/dashboard', 'Analytics Dashboard'],
      ['/admin/policies', 'Manage Policies'],
      ['/admin/users', 'Users & Employees'],
      ['/employee/claims/', 'Claim Investigation'],
      ['/employee/dashboard', 'Investigation Queue'],
      ['/customer/submit-claim', 'Submit Claim'],
      ['/customer/claims', 'Track Claims'],
      ['/customer/policies', 'Policies'],
      ['/customer/assistant', 'AI Policy Assistant'],
      ['/customer/dashboard', 'Dashboard'],
      ['/notifications', 'Notifications'],
      ['/profile', 'Account & Security'],
    ];
    const hit = map.find(([prefix]) => url.startsWith(prefix));
    this.currentSection.set(hit ? hit[1] : 'Workspace');
  }

  ngOnInit() {
    this.updateCrumb(this.router.url);
    this.router.events
      .pipe(filter((e) => e instanceof NavigationEnd), takeUntilDestroyed(this.destroyRef))
      .subscribe((e: any) => {
        this.updateCrumb(e.urlAfterRedirects || e.url);
      });

    // Open live relationship-scoped SSE stream immediately on entering the portal
    this.realtime.connect(this.auth.token());
    this.realtime.events$
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((ev) => {
        if (ev.eventType === 'notification') {
          this.unreadCount.update((n) => n + 1);
        } else if (ev.eventType === 'claim' && ev.data?.summary) {
          this.toast.info(ev.data.summary);
        } else if (ev.eventType === 'policy' && ev.data?.summary) {
          this.toast.info(ev.data.summary);
        }
      });

    this.api.getNotifications().subscribe({
      next: (list) => this.unreadCount.set(list.filter((n) => !n.read).length),
      error: () => {},
    });
    this.api.getHealth().subscribe({
      next: (h) => {
        this.aiUp.set(!!h?.pythonAi?.connected);
        this.stackLabel.set(this.realtime.connected() ? 'Real-time updates active' : 'Secure cloud sync');
      },
      error: () => {},
    });
  }

  ngOnDestroy() {
    this.realtime.disconnect();
  }
}
