import { Injectable, NgZone, signal } from '@angular/core';
import { Subject } from 'rxjs';
import { environment } from '../../environments/environment';

export interface LiveEvent {
  eventType: 'connected' | 'claim' | 'policy' | 'notification' | 'refresh';
  data: any;
  receivedAt: string;
}

@Injectable({ providedIn: 'root' })
export class RealtimeService {
  private source: EventSource | null = null;
  private activeToken: string | null = null;
  private refreshTimer: any = null;
  private visibilityHandler = () => {
    if (!document.hidden && this.activeToken) {
      this.triggerSoftRefresh('visibility');
    }
  };
  private onlineHandler = () => {
    if (this.activeToken) {
      this.triggerSoftRefresh('online');
    }
  };

  connected = signal(false);
  lastRefreshedAt = signal<string>(new Date().toISOString());
  recentEvents = signal<LiveEvent[]>([]);
  events$ = new Subject<LiveEvent>();

  constructor(private zone: NgZone) {}

  connect(token: string | null) {
    if (!token) {
      this.disconnect();
      return;
    }
    if (this.source && this.activeToken === token) {
      return;
    }
    this.disconnect();
    this.activeToken = token;

    const url = `${environment.apiUrl}/events/stream?token=${encodeURIComponent(token)}`;
    const es = new EventSource(url);
    this.source = es;

    es.onopen = () => {
      this.zone.run(() => this.connected.set(true));
    };

    es.addEventListener('connected', (ev: MessageEvent) => {
      this.emit('connected', ev.data);
      this.zone.run(() => this.connected.set(true));
    });

    es.addEventListener('claim', (ev: MessageEvent) => {
      this.emit('claim', ev.data);
    });

    es.addEventListener('policy', (ev: MessageEvent) => {
      this.emit('policy', ev.data);
    });

    es.addEventListener('notification', (ev: MessageEvent) => {
      this.emit('notification', ev.data);
    });

    es.onerror = () => {
      this.zone.run(() => this.connected.set(false));
    };

    // Automatic silent background refresh every 30s (pauses when tab is hidden)
    this.refreshTimer = setInterval(() => {
      if (!document.hidden) {
        this.triggerSoftRefresh('interval');
      }
    }, 30000);
    document.addEventListener('visibilitychange', this.visibilityHandler);
    window.addEventListener('online', this.onlineHandler);
  }

  triggerSoftRefresh(source: string) {
    this.zone.run(() => {
      const ts = new Date().toISOString();
      this.lastRefreshedAt.set(ts);
      this.events$.next({ eventType: 'claim', data: { silentRefresh: true, source }, receivedAt: ts });
      this.events$.next({ eventType: 'policy', data: { silentRefresh: true, source }, receivedAt: ts });
    });
  }

  disconnect() {
    if (this.source) {
      this.source.close();
      this.source = null;
    }
    if (this.refreshTimer) {
      clearInterval(this.refreshTimer);
      this.refreshTimer = null;
    }
    document.removeEventListener('visibilitychange', this.visibilityHandler);
    window.removeEventListener('online', this.onlineHandler);
    this.activeToken = null;
    this.connected.set(false);
  }

  private emit(eventType: LiveEvent['eventType'], raw: string) {
    let parsed: any = {};
    try {
      parsed = JSON.parse(raw);
    } catch {
      parsed = { raw };
    }
    const item: LiveEvent = {
      eventType,
      data: parsed,
      receivedAt: new Date().toISOString(),
    };
    this.zone.run(() => {
      if (eventType !== 'connected') {
        this.recentEvents.update((arr) => [item, ...arr].slice(0, 12));
      }
      this.events$.next(item);
    });
  }
}
