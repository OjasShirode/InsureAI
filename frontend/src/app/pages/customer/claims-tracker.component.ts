import { Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { ApiService } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { RealtimeService } from '../../core/realtime.service';
import { ToastService } from '../../core/toast.service';
import { Claim } from '../../core/models';
import { RiskRingComponent, StatusPillComponent } from '../../shared/badges.component';
import { IconComponent } from '../../shared/icon.component';

@Component({
  selector: 'app-claims-tracker',
  standalone: true,
  imports: [CommonModule, RouterLink, StatusPillComponent, RiskRingComponent, IconComponent],
  template: `
    <div class="page-head">
      <div>
        <h1 class="page-title">Track My Claims</h1>
        <p class="page-sub">Live status updates from submission and AI document verification to investigator decision.</p>
      </div>
      <a routerLink="/customer/submit-claim" class="btn btn-primary btn-sm">
        <app-icon name="plus-circle" [size]="15"></app-icon>
        <span>Submit New Claim</span>
      </a>
    </div>

    <div class="tracker-grid">
      <div class="card">
        <div class="card-title" style="margin-bottom:12px">Your Claims ({{ claims().length }})</div>
        <div class="claim-list" *ngIf="claims().length > 0; else empty">
          <div class="claim-item" *ngFor="let c of claims(); trackBy: trackClaim" [class.active]="selected()?.claimId === c.claimId" (click)="selected.set(c)">
            <div class="ci-top">
              <strong class="mono">{{ c.claimId }}</strong>
              <app-status-pill [status]="c.status"></app-status-pill>
            </div>
            <div class="ci-mid">{{ c.claimType }} &bull; <span class="num">₹{{ c.claimAmount | number:'1.0-0' }}</span></div>
            <div class="ci-bot">{{ c.incidentDate }} &bull; {{ c.policyNumber }}</div>
          </div>
        </div>
        <ng-template #empty>
          <div class="empty-state" style="padding:30px 10px">
            <app-icon name="clock" [size]="24"></app-icon>
            <div style="font-weight:700; color:var(--navy); margin-top:8px">No claims yet</div>
            <div style="font-size:12.5px; margin-top:3px">Once you submit a claim, its live workflow timeline appears here.</div>
          </div>
        </ng-template>
      </div>

      <div class="card" *ngIf="selected() as c; else pickOne">
        <div class="card-header">
          <div>
            <h2 class="mono" style="font-size:20px">{{ c.claimId }} &mdash; {{ c.policyName }}</h2>
            <div class="card-subtitle">{{ c.incidentDate }} &bull; {{ c.incidentLocation }}</div>
          </div>
          <app-status-pill [status]="c.status"></app-status-pill>
        </div>

        <!-- 5-stage workflow stepper -->
        <div class="stepper">
          <div class="step" *ngFor="let st of stages; let i = index" [class.done]="stageIndex(c.status) >= i" [class.current]="stageIndex(c.status) === i">
            <div class="s-circle">
              <app-icon *ngIf="stageIndex(c.status) > i" name="check-circle" [size]="15"></app-icon>
              <span *ngIf="stageIndex(c.status) <= i">{{ i + 1 }}</span>
            </div>
            <div class="s-lbl">{{ st.label }}</div>
          </div>
        </div>

        <div *ngIf="c.status === 'ADDITIONAL_DOCS_REQUESTED'" class="alert alert-warn" style="margin:16px 0">
          <app-icon name="alert-triangle" [size]="17"></app-icon>
          <div style="flex:1">
            <strong>Action Required — Additional Documents Requested</strong>
            <div style="margin-top:2px">{{ c.additionalDocsRequest }}</div>
            <label class="btn btn-amber btn-sm" style="margin-top:10px; cursor:pointer">
              <app-icon name="upload" [size]="14"></app-icon>
              <span>Upload Requested Document (PDF/TXT)</span>
              <input type="file" hidden accept=".pdf,.txt" (change)="uploadExtraDoc($event, c.claimId)">
            </label>
          </div>
        </div>

        <div *ngIf="c.decisionReason" class="alert" [ngClass]="c.status === 'APPROVED' ? 'alert-success' : 'alert-error'" style="margin:16px 0">
          <app-icon [name]="c.status === 'APPROVED' ? 'check-circle' : 'x-circle'" [size]="17"></app-icon>
          <div><strong>Decision Reason:</strong> {{ c.decisionReason }}</div>
        </div>

        <div class="detail-box">
          <div class="db-main">
            <div class="detail-row"><span>Submitted Amount</span><strong class="num" style="font-size:16px">₹{{ c.claimAmount | number:'1.0-0' }}</strong></div>
            <div class="detail-row"><span>Policy Number</span><strong class="mono">{{ c.policyNumber }}</strong></div>
            <div class="detail-row"><span>Assigned Investigator</span><strong>{{ c.assignedEmployeeName || 'Pending assignment' }}</strong></div>
            <div class="detail-row" style="grid-column: 1 / -1"><span>Incident Description</span><strong>{{ c.description }}</strong></div>
          </div>
          <div class="db-risk">
            <app-risk-ring [score]="c.riskScore" [size]="92"></app-risk-ring>
            <div style="margin-top:6px"><app-status-pill [status]="c.riskLevel"></app-status-pill></div>
          </div>
        </div>

        <div style="margin-top:20px" *ngIf="c.documents?.length">
          <div class="card-title" style="margin-bottom:10px">Uploaded Documents &amp; OCR Verification</div>
          <div class="doc-card" *ngFor="let d of c.documents">
            <div style="display:flex; justify-content:space-between; align-items:center; gap:8px">
              <div style="display:flex; align-items:center; gap:8px">
                <app-icon name="file-text" [size]="16"></app-icon>
                <strong>{{ d.fileName }}</strong>
              </div>
              <app-status-pill [status]="d.aiAnalysis?.comparison?.verificationStatus || 'NEEDS_MANUAL_REVIEW'"></app-status-pill>
            </div>
            <div class="doc-meta">
              Detected Amount: <strong class="num">{{ d.aiAnalysis?.extractedFields?.detectedAmount ? ('₹' + (d.aiAnalysis.extractedFields.detectedAmount | number:'1.0-0')) : '—' }}</strong>
              &bull; Stored in Encrypted Document Vault
            </div>
            <div *ngFor="let inc of d.aiAnalysis?.comparison?.inconsistencies || []" class="alert alert-warn" style="margin-top:8px; padding:8px 11px; font-size:12.5px">
              <app-icon name="alert-triangle" [size]="14"></app-icon>
              <span>{{ inc.message }}</span>
            </div>
            <a *ngIf="d.downloadUrl" [href]="api.documentDownloadUrl(d.downloadUrl, auth.token())" target="_blank" class="btn btn-outline btn-sm" style="margin-top:9px">
              <app-icon name="download" [size]="13"></app-icon>
              <span>Open Document</span>
            </a>
          </div>
        </div>

        <div style="margin-top:22px">
          <div class="card-title" style="margin-bottom:12px">Real-Time Audit Timeline</div>
          <div class="tl-item" *ngFor="let ev of c.timeline">
            <div class="tl-dot"></div>
            <div>
              <div class="tl-head"><strong>{{ formatStatus(ev.status) }}</strong> &bull; <span>{{ ev.actorName }}</span></div>
              <div class="tl-note">{{ ev.note }}</div>
              <div class="tl-time">{{ ev.timestamp | date:'medium' }}</div>
            </div>
          </div>
        </div>
      </div>

      <ng-template #pickOne>
        <div class="card empty-state" style="padding:56px 24px">
          <div class="pick-ico"><app-icon name="shield" [size]="26"></app-icon></div>
          <div style="font-weight:700; color:var(--navy); margin-top:10px; font-size:15px">Claim Timeline &amp; AI Status</div>
          <div style="font-size:13px; margin-top:4px">Select a claim from the left to inspect its live workflow, documents, and investigator updates.</div>
        </div>
      </ng-template>
    </div>
  `,
  styles: [`
    .tracker-grid { display: grid; grid-template-columns: 330px 1fr; gap: 20px; align-items: start; }
    .claim-list { display: flex; flex-direction: column; gap: 9px; }
    .claim-item { padding: 13px; border: 1px solid var(--border); border-radius: 11px; cursor: pointer; transition: all 0.14s ease; }
    .claim-item:hover { background: var(--surface-muted); border-color: var(--border-strong); }
    .claim-item.active { border-color: var(--primary); background: var(--primary-soft); box-shadow: 0 0 0 2px rgba(37,99,235,0.08); }
    .ci-top { display: flex; justify-content: space-between; align-items: center; gap: 6px; margin-bottom: 5px; }
    .ci-mid { font-size: 13px; font-weight: 600; color: var(--navy); }
    .ci-bot { font-size: 11.5px; color: var(--text-muted); margin-top: 2px; }

    .stepper { display: grid; grid-template-columns: repeat(5, 1fr); gap: 8px; margin: 16px 0; padding: 16px; background: var(--surface-muted); border: 1px solid var(--border); border-radius: 12px; }
    .step { display: flex; flex-direction: column; align-items: center; text-align: center; gap: 6px; opacity: 0.45; }
    .step.done { opacity: 1; }
    .s-circle { width: 30px; height: 30px; border-radius: 50%; background: #cbd5e1; color: #fff; font-weight: 700; font-size: 12px; display: flex; align-items: center; justify-content: center; }
    .step.done .s-circle { background: var(--primary); }
    .step.current .s-circle { box-shadow: 0 0 0 4px rgba(37,99,235,0.18); }
    .s-lbl { font-size: 11.5px; font-weight: 600; color: var(--navy); }

    .detail-box { display: flex; gap: 20px; padding: 16px; border: 1px solid var(--border); border-radius: 12px; background: #fff; }
    .db-main { flex: 1; display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
    .detail-row { display: flex; flex-direction: column; font-size: 13px; }
    .detail-row span { font-size: 11px; color: var(--text-muted); font-weight: 600; text-transform: uppercase; letter-spacing: 0.04em; margin-bottom: 2px; }
    .detail-row strong { color: var(--navy); }
    .db-risk { display: flex; flex-direction: column; align-items: center; justify-content: center; padding-left: 20px; border-left: 1px solid var(--border); }

    .doc-card { padding: 14px; border: 1px solid var(--border); border-radius: 11px; margin-bottom: 9px; background: var(--surface-muted); }
    .doc-meta { font-size: 12px; color: var(--text-muted); margin-top: 5px; }

    .tl-item { display: flex; gap: 10px; padding: 9px 0 9px 16px; border-left: 2px solid var(--border); margin-left: 7px; position: relative; }
    .tl-dot { width: 10px; height: 10px; border-radius: 50%; background: var(--primary); border: 2px solid #fff; box-shadow: 0 0 0 2px var(--primary-soft); position: absolute; left: -6px; top: 13px; }
    .tl-head { font-size: 12.5px; color: var(--navy); }
    .tl-note { font-size: 12.5px; color: var(--text-secondary); margin-top: 2px; }
    .tl-time { font-size: 11px; color: var(--text-muted); margin-top: 2px; }
    .pick-ico { width: 52px; height: 52px; border-radius: 14px; background: var(--primary-soft); color: var(--primary); display: inline-flex; align-items: center; justify-content: center; }

    @media (max-width: 900px) { .tracker-grid { grid-template-columns: 1fr; } .stepper { grid-template-columns: repeat(3, 1fr); } .detail-box { flex-direction: column; } .db-risk { border-left: none; border-top: 1px solid var(--border); padding: 14px 0 0; } }
  `],
})
export class ClaimsTrackerComponent implements OnInit {
  api = inject(ApiService);
  auth = inject(AuthService);
  private realtime = inject(RealtimeService);
  private toast = inject(ToastService);
  private destroyRef = inject(DestroyRef);

  claims = signal<Claim[]>([]);
  selected = signal<Claim | null>(null);

  stages = [
    { key: 'SUBMITTED', label: 'Submitted' },
    { key: 'DOCUMENT_VERIFICATION', label: 'Doc Verify' },
    { key: 'AI_RISK_ASSESSMENT', label: 'AI Risk' },
    { key: 'EMPLOYEE_INVESTIGATION', label: 'Investigation' },
    { key: 'DECISION', label: 'Decision' },
  ];

  trackClaim(_: number, c: Claim) { return c.claimId; }
  formatStatus(s: string) { return (s || '').split('_').join(' '); }

  stageIndex(status: string): number {
    if (status === 'APPROVED' || status === 'REJECTED') return 4;
    if (status === 'EMPLOYEE_INVESTIGATION' || status === 'ADDITIONAL_DOCS_REQUESTED') return 3;
    if (status === 'AI_RISK_ASSESSMENT') return 2;
    if (status === 'DOCUMENT_VERIFICATION') return 1;
    return 0;
  }

  ngOnInit() {
    this.load();
    this.realtime.events$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((ev) => {
      if (ev.eventType === 'claim') this.load();
    });
  }

  load() {
    const activeId = this.selected()?.claimId;
    this.api.getClaims().subscribe({
      next: (list) => {
        this.claims.set(list);
        if (activeId) {
          this.selected.set(list.find((c) => c.claimId === activeId) || list[0] || null);
        } else if (list.length > 0) {
          this.selected.set(list[0]);
        }
      },
    });
  }

  uploadExtraDoc(ev: Event, claimId: string) {
    const input = ev.target as HTMLInputElement;
    if (!input.files || !input.files.length) return;
    this.api.uploadClaimDocument(claimId, input.files[0], 'ADDITIONAL_DOCUMENT').subscribe({
      next: (res) => {
        const updated = res.claim;
        this.claims.update((arr) => arr.map((x) => (x.claimId === updated.claimId ? updated : x)));
        this.selected.set(updated);
        this.toast.success('Document uploaded & scanned by AI OCR.');
      },
      error: () => this.toast.error('Failed to upload document.'),
    });
  }
}
