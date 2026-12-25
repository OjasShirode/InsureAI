import { Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ApiService } from '../../core/api.service';
import { RealtimeService } from '../../core/realtime.service';
import { ToastService } from '../../core/toast.service';
import { NotificationItem } from '../../core/models';
import { IconComponent } from '../../shared/icon.component';

@Component({
  selector: 'app-notifications',
  standalone: true,
  imports: [CommonModule, IconComponent],
  template: `
    <div class="page-head">
      <div>
        <h1 class="page-title">Notifications</h1>
        <p class="page-sub">Real-time claim confirmations, status updates, document requests, and policy reminders.</p>
      </div>
      <button class="btn btn-outline btn-sm" (click)="markAll()" [disabled]="items().length === 0">
        <app-icon name="check-circle" [size]="14"></app-icon>
        <span>Mark all read</span>
      </button>
    </div>

    <div class="card">
      <div *ngIf="items().length === 0" class="empty-state" style="padding:48px 20px">
        <div class="n-empty-ico"><app-icon name="bell" [size]="24"></app-icon></div>
        <div style="font-weight:700; color:var(--navy); margin-top:10px">You're all caught up</div>
        <div style="font-size:12.5px; margin-top:3px">Real-time alerts appear here instantly when claims or policies change.</div>
      </div>

      <div class="n-row" *ngFor="let n of items(); trackBy: trackNotif" [class.unread]="!n.read">
        <div class="n-ico" [ngClass]="n.type.toLowerCase()">
          <app-icon [name]="iconFor(n.type)" [size]="17"></app-icon>
        </div>
        <div style="flex:1">
          <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap">
            <strong style="color:var(--navy)">{{ n.title }}</strong>
            <span class="badge badge-slate">{{ formatType(n.type) }}</span>
            <span *ngIf="n.relatedClaimId" class="mono badge badge-blue">{{ n.relatedClaimId }}</span>
          </div>
          <div class="n-msg">{{ n.message }}</div>
          <div class="n-time">{{ n.createdAt | date:'medium' }}</div>
        </div>
        <button *ngIf="!n.read" class="btn btn-outline btn-sm" (click)="readOne(n)">Mark read</button>
      </div>
    </div>
  `,
  styles: [`
    .n-empty-ico { width: 52px; height: 52px; border-radius: 14px; background: var(--surface-subtle); color: var(--text-muted); display: inline-flex; align-items: center; justify-content: center; }
    .n-row { display: flex; gap: 14px; align-items: center; padding: 14px 16px; border-bottom: 1px solid var(--border); transition: background 0.14s; }
    .n-row:last-child { border-bottom: none; }
    .n-row.unread { background: var(--primary-soft); border-radius: 11px; margin-bottom: 7px; border: 1px solid #bfdbfe; }
    .n-ico { width: 38px; height: 38px; border-radius: 10px; background: var(--surface-subtle); color: var(--primary); display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
    .n-ico.decision { background: var(--emerald-soft); color: var(--emerald); }
    .n-ico.doc_request, .n-ico.policy_expiry { background: var(--amber-soft); color: var(--amber); }
    .n-msg { font-size: 13px; color: var(--text-secondary); margin-top: 3px; }
    .n-time { font-size: 11px; color: var(--text-muted); margin-top: 4px; }
  `],
})
export class NotificationsComponent implements OnInit {
  private api = inject(ApiService);
  private realtime = inject(RealtimeService);
  private toast = inject(ToastService);
  private destroyRef = inject(DestroyRef);
  items = signal<NotificationItem[]>([]);

  trackNotif(_: number, n: NotificationItem) { return n.id; }
  formatType(s: string) { return (s || '').split('_').join(' '); }

  iconFor(type: string): string {
    if (type === 'DECISION') return 'check-circle';
    if (type === 'DOC_REQUEST' || type === 'POLICY_EXPIRY') return 'alert-triangle';
    return 'bell';
  }

  ngOnInit() {
    this.load();
    this.realtime.events$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((ev) => {
      if (ev.eventType === 'notification' && ev.data?.notification) {
        this.items.update((arr) => [ev.data.notification, ...arr]);
      }
    });
  }

  load() { this.api.getNotifications().subscribe({ next: (d) => this.items.set(d) }); }
  readOne(n: NotificationItem) { this.api.markNotificationRead(n.id).subscribe({ next: () => this.load() }); }
  markAll() {
    this.api.markAllNotificationsRead().subscribe({
      next: () => { this.toast.success('All notifications marked read.'); this.load(); },
    });
  }
}
