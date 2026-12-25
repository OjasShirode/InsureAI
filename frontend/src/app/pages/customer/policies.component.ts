import { Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ApiService } from '../../core/api.service';
import { RealtimeService } from '../../core/realtime.service';
import { Policy } from '../../core/models';
import { StatusPillComponent } from '../../shared/badges.component';
import { IconComponent } from '../../shared/icon.component';

@Component({
  selector: 'app-policies',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, StatusPillComponent, IconComponent],
  template: `
    <div class="page-head">
      <div>
        <h1 class="page-title">Insurance Policies</h1>
        <p class="page-sub">Inspect active and expired Motor, Health, and Home coverage limits, terms, and exclusions.</p>
      </div>
      <div class="tabs">
        <button class="tab-btn" [class.active]="typeFilter() === 'ALL'" (click)="typeFilter.set('ALL')">All ({{ policies().length }})</button>
        <button class="tab-btn" [class.active]="typeFilter() === 'MOTOR'" (click)="typeFilter.set('MOTOR')">Motor</button>
        <button class="tab-btn" [class.active]="typeFilter() === 'HEALTH'" (click)="typeFilter.set('HEALTH')">Health</button>
        <button class="tab-btn" [class.active]="typeFilter() === 'HOME'" (click)="typeFilter.set('HOME')">Home</button>
      </div>
    </div>

    <!-- Live Policy Validity Checker -->
    <div class="card val-card">
      <div class="val-bar">
        <div class="val-lead">
          <div class="val-ico"><app-icon name="shield" [size]="18"></app-icon></div>
          <div>
            <div class="val-title">Instant Policy Validity Checker</div>
            <div class="val-sub">Verify real-time claim eligibility, remaining term days, and active coverage limits.</div>
          </div>
        </div>
        <div class="val-controls">
          <input class="input mono" [(ngModel)]="checkNumber" placeholder="Enter policy number (e.g. POL-MTR-2026-1001)" (keyup.enter)="checkValidity()">
          <button class="btn btn-navy" (click)="checkValidity()">
            <app-icon name="check-circle" [size]="15"></app-icon>
            <span>Verify</span>
          </button>
        </div>
      </div>
      <div *ngIf="checkResult() as r" class="alert" [ngClass]="r.valid ? 'alert-success' : 'alert-error'" style="margin-top:14px">
        <app-icon [name]="r.valid ? 'check-circle' : 'x-circle'" [size]="16"></app-icon>
        <div>
          <strong>{{ r.valid ? 'ELIGIBLE FOR CLAIMS' : 'NOT ELIGIBLE' }}:</strong>
          <span> {{ r.reason }}<span *ngIf="r.policy"> &mdash; Coverage Limit <strong class="num">₹{{ r.policy.coverageLimit | number:'1.0-0' }}</strong></span></span>
        </div>
      </div>
    </div>

    <div class="grid-3">
      <div class="card card-hover pol-card" *ngFor="let p of filtered(); trackBy: trackPolicy">
        <div class="pol-top">
          <div class="pol-type-chip" [ngClass]="p.policyType.toLowerCase()">
            <app-icon [name]="iconForType(p.policyType)" [size]="14"></app-icon>
            <span>{{ p.policyType }}</span>
          </div>
          <app-status-pill [status]="p.status"></app-status-pill>
        </div>

        <div>
          <h3 class="pol-name">{{ p.policyName }}</h3>
          <div class="mono pol-num">{{ p.policyNumber }}</div>
        </div>

        <p class="pol-desc">{{ p.description }}</p>

        <div class="pol-limit-bar">
          <span>Maximum Coverage Limit</span>
          <strong class="num">₹{{ p.coverageLimit | number:'1.0-0' }}</strong>
        </div>

        <div class="pol-dates">
          <div><span>Premium</span><strong class="num">₹{{ p.annualPremium | number:'1.0-0' }}/yr</strong></div>
          <div><span>Start</span><strong>{{ p.startDate }}</strong></div>
          <div><span>Expiry</span><strong>{{ p.expiryDate }}</strong></div>
        </div>

        <div class="term-wrap" *ngIf="p.status === 'ACTIVE'">
          <div class="term-meta">
            <span>Term remaining</span>
            <strong class="num" [style.color]="daysLeft(p) <= 30 ? 'var(--amber)' : 'var(--emerald)'">{{ daysLeft(p) }} days</strong>
          </div>
          <div class="term-track">
            <div class="term-fill" [style.width.%]="termPct(p)" [class.warn]="daysLeft(p) <= 30"></div>
          </div>
        </div>

        <div class="pol-actions">
          <button class="btn btn-outline btn-sm" style="flex:1" (click)="selected.set(p)">
            <app-icon name="file-text" [size]="14"></app-icon>
            <span>Coverage Details</span>
          </button>
          <a *ngIf="p.status === 'ACTIVE'" routerLink="/customer/submit-claim" [queryParams]="{ policy: p.policyNumber }" class="btn btn-primary btn-sm" style="flex:1">
            <span>File Claim</span>
            <app-icon name="arrow-right" [size]="13"></app-icon>
          </a>
        </div>
      </div>
    </div>

    <div *ngIf="filtered().length === 0" class="card empty-state">
      <app-icon name="file-text" [size]="28"></app-icon>
      <div style="margin-top:8px; font-weight:700; color:var(--navy)">No policies match this category</div>
    </div>

    <!-- Detail Modal -->
    <div class="modal-backdrop" *ngIf="selected() as p" (click)="selected.set(null)">
      <div class="modal-box" (click)="$event.stopPropagation()">
        <div class="card-header" style="padding-bottom:14px; border-bottom:1px solid var(--border)">
          <div style="display:flex; align-items:center; gap:12px">
            <div class="pol-modal-ico" [ngClass]="p.policyType.toLowerCase()">
              <app-icon [name]="iconForType(p.policyType)" [size]="20"></app-icon>
            </div>
            <div>
              <h3 style="font-size:18px">{{ p.policyName }}</h3>
              <div class="mono card-subtitle">{{ p.policyNumber }} &bull; {{ p.policyType }}</div>
            </div>
          </div>
          <app-status-pill [status]="p.status"></app-status-pill>
        </div>

        <div class="modal-stats">
          <div><span>Coverage Limit</span><strong class="num">₹{{ p.coverageLimit | number:'1.0-0' }}</strong></div>
          <div><span>Deductible</span><strong class="num">₹{{ p.deductible | number:'1.0-0' }}</strong></div>
          <div><span>Valid From</span><strong>{{ p.startDate }}</strong></div>
          <div><span>Valid Until</span><strong>{{ p.expiryDate }}</strong></div>
        </div>

        <div class="sec">
          <h4 class="sec-h ok"><app-icon name="check-circle" [size]="14"></app-icon><span>Covered Benefits</span></h4>
          <ul><li *ngFor="let c of p.coverageDetails">{{ c }}</li></ul>
        </div>
        <div class="sec">
          <h4 class="sec-h bad"><app-icon name="alert-triangle" [size]="14"></app-icon><span>Key Exclusions</span></h4>
          <ul class="excl"><li *ngFor="let e of p.exclusions">{{ e }}</li></ul>
        </div>
        <div class="sec">
          <h4 class="sec-h"><app-icon name="file-text" [size]="14"></app-icon><span>Required Claim Documents</span></h4>
          <div class="tag-row"><span class="badge badge-slate" *ngFor="let d of p.requiredDocuments">{{ d }}</span></div>
        </div>

        <div style="display:flex; justify-content:flex-end; gap:10px; margin-top:22px; padding-top:14px; border-top:1px solid var(--border)">
          <a routerLink="/customer/assistant" class="btn btn-outline btn-sm">
            <app-icon name="sparkles" [size]="14"></app-icon>
            <span>Ask AI About Policy</span>
          </a>
          <button class="btn btn-navy btn-sm" (click)="selected.set(null)">Close</button>
        </div>
      </div>
    </div>
  `,
  styles: [`
    .val-card { margin-bottom: 22px; padding: 18px 22px; }
    .val-bar { display: flex; align-items: center; justify-content: space-between; gap: 18px; flex-wrap: wrap; }
    .val-lead { display: flex; align-items: center; gap: 12px; flex: 1; min-width: 240px; }
    .val-ico { width: 40px; height: 40px; border-radius: 10px; background: var(--primary-soft); color: var(--primary); display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
    .val-title { font-family: var(--font-display); font-size: 14.5px; font-weight: 700; color: var(--navy); }
    .val-sub { font-size: 12.5px; color: var(--text-muted); }
    .val-controls { display: flex; gap: 8px; flex: 1.15; min-width: 280px; }

    .pol-card { display: flex; flex-direction: column; gap: 13px; }
    .pol-top { display: flex; justify-content: space-between; align-items: center; }
    .pol-type-chip { display: inline-flex; align-items: center; gap: 6px; padding: 4px 10px; border-radius: 8px; font-size: 11px; font-weight: 700; letter-spacing: 0.04em; }
    .pol-type-chip.motor { background: #eff6ff; color: #1d4ed8; }
    .pol-type-chip.health { background: #ecfdf5; color: #047857; }
    .pol-type-chip.home { background: #f5f3ff; color: #6d28d9; }
    .pol-name { font-size: 17px; color: var(--navy); line-height: 1.25; }
    .pol-num { font-size: 12px; color: var(--text-muted); font-weight: 600; margin-top: 2px; }
    .pol-desc { font-size: 13px; color: var(--text-secondary); margin: 0; line-height: 1.5; }
    .pol-limit-bar {
      display: flex; justify-content: space-between; align-items: center;
      padding: 11px 13px; background: linear-gradient(135deg, #f8fafc 0%, #eff6ff 100%);
      border: 1px solid #dbeafe; border-radius: 10px; font-size: 12px; color: var(--text-secondary);
    }
    .pol-limit-bar strong { font-family: var(--font-display); font-size: 17px; color: var(--navy); }
    .pol-dates { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; font-size: 12px; }
    .pol-dates span { display: block; color: var(--text-muted); font-size: 11px; font-weight: 600; }
    .pol-dates strong { color: var(--navy); }
    .term-wrap { font-size: 11.5px; }
    .term-meta { display: flex; justify-content: space-between; color: var(--text-muted); margin-bottom: 5px; }
    .term-track { height: 6px; border-radius: 999px; background: #e9eef5; overflow: hidden; }
    .term-fill { height: 100%; background: var(--emerald); border-radius: 999px; transition: width 0.3s ease; }
    .term-fill.warn { background: var(--amber); }
    .pol-actions { display: flex; gap: 8px; margin-top: auto; padding-top: 4px; }

    .pol-modal-ico { width: 42px; height: 42px; border-radius: 11px; display: flex; align-items: center; justify-content: center; }
    .pol-modal-ico.motor { background: #eff6ff; color: #1d4ed8; }
    .pol-modal-ico.health { background: #ecfdf5; color: #047857; }
    .pol-modal-ico.home { background: #f5f3ff; color: #6d28d9; }
    .modal-stats { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; padding: 14px; background: var(--surface-muted); border: 1px solid var(--border); border-radius: 10px; margin-bottom: 18px; font-size: 12.5px; }
    .modal-stats span { display: block; font-size: 11px; color: var(--text-muted); font-weight: 600; }
    .modal-stats strong { color: var(--navy); }
    .sec { margin-bottom: 16px; }
    .sec-h { display: flex; align-items: center; gap: 6px; font-size: 13px; margin-bottom: 7px; color: var(--navy); }
    .sec-h.ok { color: #047857; }
    .sec-h.bad { color: #b91c1c; }
    .sec ul { margin: 0; padding-left: 18px; font-size: 13px; color: var(--text-secondary); line-height: 1.55; }
    .sec ul.excl li { color: #991b1b; }
    @media (max-width: 640px) { .modal-stats { grid-template-columns: 1fr 1fr; } }
  `],
})
export class PoliciesComponent implements OnInit {
  private api = inject(ApiService);
  private realtime = inject(RealtimeService);
  private destroyRef = inject(DestroyRef);

  policies = signal<Policy[]>([]);
  selected = signal<Policy | null>(null);
  typeFilter = signal('ALL');
  checkNumber = '';
  checkResult = signal<any>(null);

  filtered = computed(() => {
    const f = this.typeFilter();
    return this.policies().filter((p) => f === 'ALL' || p.policyType === f);
  });

  trackPolicy(_: number, p: Policy) { return p.id; }

  iconForType(type: string): string {
    if (type === 'MOTOR') return 'car';
    if (type === 'HEALTH') return 'heart';
    return 'home';
  }

  daysLeft(p: Policy): number {
    return Math.max(0, Math.ceil((new Date(p.expiryDate).getTime() - Date.now()) / 86400000));
  }

  termPct(p: Policy): number {
    const start = new Date(p.startDate).getTime();
    const end = new Date(p.expiryDate).getTime();
    const total = Math.max(1, end - start);
    const rem = Math.max(0, end - Date.now());
    return Math.min(100, Math.round((rem / total) * 100));
  }

  checkValidity() {
    const num = (this.checkNumber || '').trim();
    if (!num) return;
    this.api.validatePolicy(num).subscribe({
      next: (res) => this.checkResult.set(res),
      error: (err) => this.checkResult.set({ valid: false, reason: err?.error?.reason || 'Policy not found or inaccessible.' }),
    });
  }

  ngOnInit() {
    this.api.getPolicies().subscribe({ next: (d) => this.policies.set(d) });
    this.realtime.events$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((ev) => {
      if (ev.eventType === 'policy') {
        this.api.getPolicies().subscribe({ next: (d) => this.policies.set(d) });
      }
    });
  }
}
