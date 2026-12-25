import { Injectable, signal } from '@angular/core';

export interface ToastMsg {
  id: number;
  text: string;
  type: 'success' | 'error' | 'info' | 'warn';
}

@Injectable({ providedIn: 'root' })
export class ToastService {
  private seq = 1;
  toasts = signal<ToastMsg[]>([]);

  show(text: string, type: ToastMsg['type'] = 'info', durationMs = 3600) {
    const id = this.seq++;
    this.toasts.update((arr) => [...arr, { id, text, type }]);
    setTimeout(() => this.dismiss(id), durationMs);
  }

  success(text: string) { this.show(text, 'success'); }
  error(text: string) { this.show(text, 'error', 4800); }
  info(text: string) { this.show(text, 'info'); }
  warn(text: string) { this.show(text, 'warn', 4200); }

  dismiss(id: number) {
    this.toasts.update((arr) => arr.filter((t) => t.id !== id));
  }
}
