import { Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { ApiService } from '../../core/api.service';
import { RealtimeService } from '../../core/realtime.service';
import { IconComponent } from '../../shared/icon.component';

@Component({
  selector: 'app-admin-dashboard',
  standalone: true,
  imports: [CommonModule, RouterLink, IconComponent],
  template: `
    <div class="page-head">
      <div>
        <h1 class="page-title">Admin Analytics &amp; Overview</h1>
        <p class="page-sub">Platform-wide metrics across customers, policies, claims, fraud risk signals, and investigator workload.</p>
      </div>
      <div style="display:flex; gap:10px">
        <a routerLink="/admin/policies" class="btn btn-outline"><app-icon name="file-text" [size]="15"></app-icon><span>Manage Policies</span></a>
        <a routerLink="/admin/users" class="btn btn-primary"><app-icon name="users" [size]="15"></app-icon><span>Users &amp; Employees</span></a>
      </div>
    </div>

    <div *ngIf="data() as a">
      <div class="grid-4" style="margin-bottom:20px">
        <div class="kpi-card">
          <div class="kpi-top"><span>Registered Customers</span><span class="kpi-icon" style="background:var(--primary-soft);color:var(--primary)"><app-icon name="users" [size]="17"></app-icon></span></div>
          <div class="kpi-value">{{ a.totalCustomers }}</div>
          <div class="kpi-meta">{{ a.totalEmployees }} active investigators</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-top"><span>Total Policies</span><span class="kpi-icon" style="background:var(--emerald-soft);color:var(--emerald)"><app-icon name="shield" [size]="17"></app-icon></span></div>
          <div class="kpi-value">{{ a.totalPolicies }}</div>
          <div class="kpi-meta">{{ a.activePolicies }} currently active</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-top"><span>Submitted Claims</span><span class="kpi-icon" style="background:var(--violet-soft);color:var(--violet)"><app-icon name="wallet" [size]="17"></app-icon></span></div>
          <div class="kpi-value">{{ a.totalClaims }}</div>
          <div class="kpi-meta">₹{{ a.totalClaimedAmount | number:'1.0-0' }} total claimed</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-top"><span>High-Risk Claims</span><span class="kpi-icon" style="background:var(--red-soft);color:var(--red)"><app-icon name="alert-triangle" [size]="17"></app-icon></span></div>
          <div class="kpi-value" style="color:var(--red)">{{ a.highRiskClaims }}</div>
          <div class="kpi-meta">{{ a.pendingClaims }} pending review</div>
        </div>
      </div>

      <div class="grid-3" style="margin-bottom:20px">
        <div class="card">
          <div class="card-subtitle">Approved Claims</div>
          <div style="font-size:26px; font-weight:800; color:var(--emerald)" class="num">{{ a.approvedClaims }}</div>
        </div>
        <div class="card">
          <div class="card-subtitle">Pending Claims</div>
          <div style="font-size:26px; font-weight:800; color:var(--amber)" class="num">{{ a.pendingClaims }}</div>
        </div>
        <div class="card">
          <div class="card-subtitle">Rejected Claims</div>
          <div style="font-size:26px; font-weight:800; color:var(--red)" class="num">{{ a.rejectedClaims }}</div>
        </div>
      </div>

      <div class="grid-2" style="grid-template-columns: 1.35fr 1fr; margin-bottom:20px">
        <!-- SVG Monthly Claim Trend Chart -->
        <div class="card">
          <div class="card-header">
            <div>
              <div class="card-title">Monthly Claim Trends</div>
              <div class="card-subtitle">Real submissions over the last 6 months (updates live)</div>
            </div>
          </div>
          <div class="bar-chart" *ngIf="a.totalClaims > 0; else noTrend">
            <div class="bar-col" *ngFor="let m of a.monthlyTrends">
              <div class="bar-val num">{{ m.claims }}</div>
              <div class="bar-track">
                <div class="bar-fill" [style.height.%]="barPct(m.claims, a.monthlyTrends)"></div>
              </div>
              <div class="bar-lbl">{{ m.month }}</div>
            </div>
          </div>
          <ng-template #noTrend>
            <div class="empty-state" style="padding:52px 16px">
              <div style="font-weight:700; color:var(--navy); margin-bottom:4px">No claim trends yet</div>
              <div style="font-size:12.5px">Real monthly counts will plot automatically as customers submit claims.</div>
            </div>
          </ng-template>
        </div>

        <!-- Risk Distribution -->
        <div class="card">
          <div class="card-title" style="margin-bottom:14px">Risk Distribution</div>
          <div class="dist-item">
            <div class="dist-head"><span>High Risk (65–100)</span><strong class="num">{{ a.highRiskClaims }}</strong></div>
            <div class="dist-bar"><div class="dist-fill red" [style.width.%]="pct(a.highRiskClaims, a.totalClaims)"></div></div>
          </div>
          <div class="dist-item">
            <div class="dist-head"><span>Medium Risk (35–64)</span><strong class="num">{{ a.mediumRiskClaims }}</strong></div>
            <div class="dist-bar"><div class="dist-fill amber" [style.width.%]="pct(a.mediumRiskClaims, a.totalClaims)"></div></div>
          </div>
          <div class="dist-item">
            <div class="dist-head"><span>Low Risk (0–34)</span><strong class="num">{{ a.lowRiskClaims }}</strong></div>
            <div class="dist-bar"><div class="dist-fill green" [style.width.%]="pct(a.lowRiskClaims, a.totalClaims)"></div></div>
          </div>

          <div style="margin-top:20px; padding-top:14px; border-top:1px solid var(--border); display:flex; align-items:center; justify-content:space-between; gap:14px">
            <div>
              <div class="card-title" style="margin-bottom:8px">Claim Status Mix</div>
              <div style="display:flex; flex-direction:column; gap:5px; font-size:12.5px">
                <span><span class="leg-dot" style="background:var(--emerald)"></span> Approved: <strong class="num">{{ a.approvedClaims }}</strong></span>
                <span><span class="leg-dot" style="background:var(--amber)"></span> Pending: <strong class="num">{{ a.pendingClaims }}</strong></span>
                <span><span class="leg-dot" style="background:var(--red)"></span> Rejected: <strong class="num">{{ a.rejectedClaims }}</strong></span>
              </div>
              <div style="display:flex; gap:6px; margin-top:10px; flex-wrap:wrap">
                <span class="badge badge-blue">Motor: {{ a.claimsByType?.MOTOR || 0 }}</span>
                <span class="badge badge-green">Health: {{ a.claimsByType?.HEALTH || 0 }}</span>
                <span class="badge badge-violet">Home: {{ a.claimsByType?.HOME || 0 }}</span>
              </div>
            </div>
            <svg width="96" height="96" viewBox="0 0 100 100" style="flex-shrink:0">
              <circle cx="50" cy="50" r="38" fill="none" stroke="#edf1f6" stroke-width="14"/>
              <circle cx="50" cy="50" r="38" fill="none" stroke="#059669" stroke-width="14"
                [attr.stroke-dasharray]="donutSeg(a.approvedClaims, a.totalClaims)"
                stroke-dashoffset="0" transform="rotate(-90 50 50)"/>
              <circle cx="50" cy="50" r="38" fill="none" stroke="#d97706" stroke-width="14"
                [attr.stroke-dasharray]="donutSeg(a.pendingClaims, a.totalClaims)"
                [attr.stroke-dashoffset]="-donutLen(a.approvedClaims, a.totalClaims)" transform="rotate(-90 50 50)"/>
              <circle cx="50" cy="50" r="38" fill="none" stroke="#dc2626" stroke-width="14"
                [attr.stroke-dasharray]="donutSeg(a.rejectedClaims, a.totalClaims)"
                [attr.stroke-dashoffset]="-(donutLen(a.approvedClaims, a.totalClaims) + donutLen(a.pendingClaims, a.totalClaims))" transform="rotate(-90 50 50)"/>
              <text x="50" y="54" text-anchor="middle" font-size="16" font-weight="800" fill="#0f1e36">{{ a.totalClaims }}</text>
            </svg>
          </div>
        </div>
      </div>

      <!-- Employee Investigation Workload -->
      <div class="card">
        <div class="card-header">
          <div>
            <div class="card-title">Employee Investigation Workload</div>
            <div class="card-subtitle">Active and completed claim assignments</div>
          </div>
        </div>
        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr><th>Investigator</th><th>Department</th><th>Assigned</th><th>Open Cases</th><th>Resolved</th></tr>
            </thead>
            <tbody>
              <tr *ngFor="let w of a.employeeWorkload">
                <td style="font-weight:700">{{ w.name }}</td>
                <td>{{ w.department }}</td>
                <td class="num">{{ w.assigned }}</td>
                <td class="num"><span class="badge badge-amber">{{ w.open }}</span></td>
                <td class="num"><span class="badge badge-green">{{ w.closed }}</span></td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `,
  styles: [`
    .bar-chart { display: grid; grid-template-columns: repeat(6, 1fr); gap: 14px; align-items: end; height: 210px; padding-top: 12px; }
    .bar-col { display: flex; flex-direction: column; align-items: center; height: 100%; }
    .bar-val { font-size: 12px; font-weight: 700; color: var(--navy); margin-bottom: 6px; }
    .bar-track { flex: 1; width: 100%; max-width: 44px; background: #edf1f6; border-radius: 8px; display: flex; align-items: flex-end; overflow: hidden; }
    .bar-fill { width: 100%; background: linear-gradient(180deg, #14b8a6 0%, #0f766e 100%); border-radius: 8px; transition: height 0.4s ease; }
    .bar-lbl { font-size: 12px; color: var(--text-muted); font-weight: 600; margin-top: 7px; }
    .dist-item { margin-bottom: 14px; }
    .dist-head { display: flex; justify-content: space-between; font-size: 13px; margin-bottom: 5px; }
    .dist-bar { height: 10px; background: #edf1f6; border-radius: 999px; overflow: hidden; }
    .dist-fill { height: 100%; border-radius: 999px; }
    .dist-fill.red { background: var(--red); }
    .dist-fill.amber { background: var(--amber); }
    .dist-fill.green { background: var(--emerald); }
    .leg-dot { display: inline-block; width: 9px; height: 9px; border-radius: 50%; margin-right: 6px; }
  `],
})
export class AdminDashboardComponent implements OnInit {
  private api = inject(ApiService);
  private realtime = inject(RealtimeService);
  private destroyRef = inject(DestroyRef);
  data = signal<any>(null);
  private readonly c = 2 * Math.PI * 38;

  donutLen(val: number, total: number): number {
    return total > 0 ? (val / total) * this.c : 0;
  }
  donutSeg(val: number, total: number): string {
    const len = this.donutLen(val, total);
    return `${len} ${this.c - len}`;
  }

  barPct(val: number, arr: any[]): number {
    const max = Math.max(1, ...arr.map((x) => x.claims));
    return Math.round((val / max) * 100);
  }
  pct(val: number, total: number): number {
    return total > 0 ? Math.round((val / total) * 100) : 0;
  }

  ngOnInit() {
    this.api.getAnalytics().subscribe({ next: (d) => this.data.set(d) });
    this.realtime.events$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((ev) => {
      if (ev.eventType === 'claim' || ev.eventType === 'policy') {
        this.api.getAnalytics().subscribe({ next: (d) => this.data.set(d) });
      }
    });
  }
}
