import { Component, Input } from '@angular/core';
import { CommonModule } from '@angular/common';

@Component({
  selector: 'app-status-pill',
  standalone: true,
  imports: [CommonModule],
  template: `<span class="badge" [ngClass]="cls">{{ label }}</span>`,
})
export class StatusPillComponent {
  @Input() status = '';

  get cls(): string {
    switch ((this.status || '').toUpperCase()) {
      case 'APPROVED':
      case 'ACTIVE':
      case 'VERIFIED_MATCH':
      case 'CLEAR':
        return 'badge-green';
      case 'REJECTED':
      case 'HIGH':
      case 'FLAGGED':
      case 'MISMATCH_FLAGGED':
      case 'EXPIRED':
        return 'badge-red';
      case 'ADDITIONAL_DOCS_REQUESTED':
      case 'MEDIUM':
      case 'WARNING':
      case 'NEEDS_MANUAL_REVIEW':
        return 'badge-amber';
      case 'EMPLOYEE_INVESTIGATION':
      case 'DOCUMENT_VERIFICATION':
        return 'badge-blue';
      case 'AI_RISK_ASSESSMENT':
        return 'badge-violet';
      default:
        return 'badge-slate';
    }
  }

  get label(): string {
    return (this.status || '').replace(/_/g, ' ');
  }
}

@Component({
  selector: 'app-risk-ring',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="ring-wrap" [style.width.px]="size" [style.height.px]="size">
      <svg [attr.width]="size" [attr.height]="size" viewBox="0 0 120 120">
        <circle cx="60" cy="60" r="50" fill="none" stroke="#e9eef5" stroke-width="11"/>
        <circle cx="60" cy="60" r="50" fill="none" [attr.stroke]="color" stroke-width="11"
          stroke-linecap="round"
          [attr.stroke-dasharray]="circumference"
          [attr.stroke-dashoffset]="dashOffset"
          transform="rotate(-90 60 60)"/>
      </svg>
      <div class="ring-center">
        <span class="ring-num" [style.color]="color" [style.fontSize.px]="size * 0.24">{{ score }}</span>
        <span class="ring-sub">/ 100</span>
      </div>
    </div>
  `,
  styles: [`
    .ring-wrap { position: relative; display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0; }
    .ring-center { position: absolute; display: flex; flex-direction: column; align-items: center; line-height: 1; }
    .ring-num { font-family: var(--font-display); font-weight: 800; font-variant-numeric: tabular-nums; }
    .ring-sub { font-size: 10px; font-weight: 600; color: var(--text-muted); margin-top: 3px; }
  `],
})
export class RiskRingComponent {
  @Input() score = 0;
  @Input() size = 104;
  readonly circumference = 2 * Math.PI * 50;

  get dashOffset(): number {
    const pct = Math.max(0, Math.min(100, this.score)) / 100;
    return this.circumference * (1 - pct);
  }

  get color(): string {
    if (this.score >= 65) return '#dc2626';
    if (this.score >= 35) return '#d97706';
    return '#059669';
  }
}
