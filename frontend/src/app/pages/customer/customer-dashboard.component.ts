import { Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { ApiService } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { RealtimeService } from '../../core/realtime.service';
import { Claim, NotificationItem, Policy } from '../../core/models';
import { StatusPillComponent } from '../../shared/badges.component';
import { IconComponent } from '../../shared/icon.component';

@Component({
  selector: 'app-customer-dashboard',
  standalone: true,
  imports: [CommonModule, RouterLink, StatusPillComponent, IconComponent],
  template: `
    <div class="page-head">
      <div>
        <h1 class="page-title">Welcome back, {{ firstName() }}</h1>
        <p class="page-sub">Manage your policies, submit AI-verified claims, and track decisions in real time.</p>
      </div>
      <div style="display:flex; gap:10px">
        <a routerLink="/customer/assistant" class="btn btn-outline"><app-icon name="sparkles" [size]="15"></app-icon><span>AI Policy Assistant</span></a>
        <a routerLink="/customer/submit-claim" class="btn btn-primary"><app-icon name="plus-circle" [size]="15"></app-icon><span>Submit New Claim</span></a>
      </div>
    </div>

    <div *ngIf="loadError()" class="alert alert-error" style="margin-bottom:18px; justify-content:space-between; align-items:center">
      <span><strong>Connection issue:</strong> {{ loadError() }}</span>
      <button class="btn btn-outline btn-sm" (click)="loadAll()">Retry</button>
    </div>

    <div class="grid-4" style="margin-bottom:20px">
      <div class="kpi-card">
        <div class="kpi-top"><span>Active Policies</span><span class="kpi-icon" style="background:var(--primary-soft);color:var(--primary)"><app-icon name="file-text" [size]="17"></app-icon></span></div>
        <div class="kpi-value">{{ activePolicies().length }}</div>
        <div class="kpi-meta">{{ policies().length }} total policies on file</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-top"><span>Open Claims</span><span class="kpi-icon" style="background:var(--amber-soft);color:var(--amber)"><app-icon name="clock" [size]="17"></app-icon></span></div>
        <div class="kpi-value">{{ openClaimsCount() }}</div>
        <div class="kpi-meta">Currently in review or verification</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-top"><span>Approved Claims</span><span class="kpi-icon" style="background:var(--emerald-soft);color:var(--emerald)"><app-icon name="check-circle" [size]="17"></app-icon></span></div>
        <div class="kpi-value">{{ approvedCount() }}</div>
        <div class="kpi-meta">Verified &amp; settled</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-top"><span>Total Claimed</span><span class="kpi-icon" style="background:var(--violet-soft);color:var(--violet)"><app-icon name="wallet" [size]="17"></app-icon></span></div>
        <div class="kpi-value">₹{{ totalClaimed() | number:'1.0-0' }}</div>
        <div class="kpi-meta">Across {{ claims().length }} submitted claims</div>
      </div>
    </div>

    <div *ngIf="expiringSoon().length > 0" class="alert alert-warn" style="margin-bottom:20px">
      <strong>Policy Expiry Reminder:</strong>
      <span>{{ expiringSoon()[0].policyName }} (<span class="mono">{{ expiringSoon()[0].policyNumber }}</span>) expires on {{ expiringSoon()[0].expiryDate }}.</span>
    </div>

    <div class="card card-hover" style="margin-bottom:20px; background: radial-gradient(circle at 90% 20%, rgba(20,184,166,0.32) 0%, transparent 45%), linear-gradient(135deg, #0b191c 0%, #123136 100%); color:#fff; border:none; padding:22px 24px">
      <div style="display:flex; align-items:center; justify-content:space-between; gap:16px; flex-wrap:wrap">
        <div>
          <div style="font-size:11px; font-weight:700; letter-spacing:0.08em; text-transform:uppercase; color:#5eead4">Fast-Track Claim Verification</div>
          <div style="font-family:var(--font-display); font-size:18px; font-weight:800; margin-top:3px">Need to file a Motor, Health, or Home claim?</div>
          <div style="font-size:13px; color:#cbd5e1; margin-top:3px">Upload your invoice or bill for instant AI OCR extraction and policy checks before submitting.</div>
        </div>
        <div style="display:flex; gap:10px; flex-wrap:wrap">
          <a routerLink="/customer/policies" class="btn btn-outline btn-sm" style="background:rgba(255,255,255,0.1); border-color:rgba(255,255,255,0.25); color:#fff">Check Policy Validity</a>
          <a routerLink="/customer/submit-claim" class="btn btn-primary btn-sm">Start New Claim &rarr;</a>
        </div>
      </div>
    </div>

    <div class="grid-2" style="grid-template-columns: 1.45fr 1fr">
      <div class="card">
        <div class="card-header">
          <div>
            <div class="card-title">Recent Claims</div>
            <div class="card-subtitle">Live status across verification and investigation</div>
          </div>
          <a routerLink="/customer/claims" class="btn btn-outline btn-sm">View all</a>
        </div>
        <div class="table-wrap" *ngIf="claims().length > 0; else noClaims">
          <table class="data-table">
            <thead>
              <tr><th>Claim ID</th><th>Type</th><th>Amount</th><th>Status</th><th>Risk</th></tr>
            </thead>
            <tbody>
              <tr *ngFor="let c of recentClaims(); trackBy: trackClaim">
                <td><a routerLink="/customer/claims" class="mono" style="font-weight:700">{{ c.claimId }}</a></td>
                <td>{{ c.claimType }}</td>
                <td class="num">₹{{ c.claimAmount | number:'1.0-0' }}</td>
                <td><app-status-pill [status]="c.status"></app-status-pill></td>
                <td><app-status-pill [status]="c.riskLevel"></app-status-pill></td>
              </tr>
            </tbody>
          </table>
        </div>
        <ng-template #noClaims>
          <div class="empty-state">
            <div style="font-weight:700; color:var(--navy); margin-bottom:4px">No claims submitted yet</div>
            <div style="font-size:12.5px; margin-bottom:14px">Submit a real claim and track AI verification &amp; investigator decisions here live.</div>
            <a routerLink="/customer/submit-claim" class="btn btn-primary btn-sm">+ Submit Your First Claim</a>
          </div>
        </ng-template>
      </div>

      <div class="card">
        <div class="card-header">
          <div>
            <div class="card-title">Recent Updates</div>
            <div class="card-subtitle">Claim confirmations &amp; alerts</div>
          </div>
          <a routerLink="/notifications" class="btn btn-outline btn-sm">All alerts</a>
        </div>
        <div class="notif-list" *ngIf="notifications().length > 0; else noNotif">
          <div class="notif-item" *ngFor="let n of recentNotifications(); trackBy: trackNotif" [class.unread]="!n.read">
            <div class="notif-title">{{ n.title }}</div>
            <div class="notif-msg">{{ n.message }}</div>
          </div>
        </div>
        <ng-template #noNotif><div class="empty-state">You're all caught up.</div></ng-template>
      </div>
    </div>

    <!-- Real-Time Relationship Activity Feed -->
    <div class="card" style="margin-top:18px" *ngIf="realtime.recentEvents().length > 0">
      <div class="card-header" style="margin-bottom:10px">
        <div style="display:flex; align-items:center; gap:8px">
          <span class="live-dot"></span>
          <div class="card-title">Live Updates Stream</div>
        </div>
        <span class="badge badge-green">Real-time sync active</span>
      </div>
      <div class="live-feed">
        <div class="lf-item" *ngFor="let ev of realtime.recentEvents()">
          <span class="badge" [ngClass]="ev.eventType === 'claim' ? 'badge-blue' : (ev.eventType === 'policy' ? 'badge-violet' : 'badge-amber')">{{ ev.eventType | uppercase }}</span>
          <span class="lf-text">{{ ev.data?.summary || ev.data?.notification?.message || 'Status updated' }}</span>
          <span class="lf-time">{{ ev.receivedAt | date:'shortTime' }}</span>
        </div>
      </div>
    </div>
  `,
  styles: [`
    .notif-list { display: flex; flex-direction: column; gap: 10px; }
    .notif-item { padding: 11px 13px; border-radius: 9px; background: var(--surface-muted); border: 1px solid var(--border); }
    .notif-item.unread { background: var(--primary-soft); border-color: #bfdbfe; }
    .notif-title { font-size: 13px; font-weight: 700; color: var(--navy); }
    .notif-msg { font-size: 12.5px; color: var(--text-secondary); margin-top: 2px; }
    .live-dot { width: 8px; height: 8px; border-radius: 50%; background: var(--emerald); box-shadow: 0 0 0 3px rgba(16,185,129,0.2); }
    .live-feed { display: flex; flex-direction: column; gap: 8px; }
    .lf-item { display: flex; align-items: center; gap: 10px; font-size: 13px; padding: 8px 10px; background: var(--surface-muted); border-radius: 8px; }
    .lf-text { flex: 1; color: var(--navy); }
    .lf-time { font-size: 11.5px; color: var(--text-muted); }
  `],
})
export class CustomerDashboardComponent implements OnInit {
  private api = inject(ApiService);
  private auth = inject(AuthService);
  private destroyRef = inject(DestroyRef);
  realtime = inject(RealtimeService);

  policies = signal<Policy[]>([]);
  claims = signal<Claim[]>([]);
  notifications = signal<NotificationItem[]>([]);
  loadError = signal('');

  firstName = computed(() => (this.auth.currentUser()?.name || 'Customer').split(' ')[0]);
  activePolicies = computed(() => this.policies().filter((p) => p.status === 'ACTIVE'));
  recentClaims = computed(() => this.claims().slice(0, 5));
  recentNotifications = computed(() => this.notifications().slice(0, 4));
  openClaimsCount = computed(() => this.claims().filter((c) => c.status !== 'APPROVED' && c.status !== 'REJECTED').length);
  approvedCount = computed(() => this.claims().filter((c) => c.status === 'APPROVED').length);
  totalClaimed = computed(() => this.claims().reduce((s, c) => s + (c.claimAmount || 0), 0));
  expiringSoon = computed(() => {
    const now = Date.now();
    return this.activePolicies().filter((p) => {
      const diff = (new Date(p.expiryDate).getTime() - now) / (1000 * 3600 * 24);
      return diff >= 0 && diff <= 30;
    });
  });

  trackClaim(_: number, c: Claim) { return c.claimId; }
  trackNotif(_: number, n: NotificationItem) { return n.id; }

  ngOnInit() {
    this.loadAll();
    this.realtime.events$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((ev) => {
      if (ev.eventType === 'claim' || ev.eventType === 'policy' || ev.eventType === 'notification') {
        this.loadAll();
      }
    });
  }

  loadAll() {
    this.loadError.set('');
    this.api.getPolicies().subscribe({
      next: (d) => this.policies.set(d),
      error: () => this.loadError.set('Could not load policies right now. Please try again.'),
    });
    this.api.getClaims().subscribe({
      next: (d) => this.claims.set(d),
      error: () => this.loadError.set('Could not load claims right now. Please try again.'),
    });
    this.api.getNotifications().subscribe({ next: (d) => this.notifications.set(d), error: () => {} });
  }
}
