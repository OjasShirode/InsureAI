import { Component, HostListener } from '@angular/core';
import { RouterOutlet } from '@angular/router';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [RouterOutlet],
  template: `<router-outlet></router-outlet>`,
})
export class AppComponent {
  @HostListener('document:contextmenu', ['$event'])
  onContextMenu(event: MouseEvent) {
    event.preventDefault();
  }

  @HostListener('document:dragstart', ['$event'])
  onDragStart(event: DragEvent) {
    const target = event.target as HTMLElement | null;
    if (target && (target.tagName === 'IMG' || target.tagName === 'A')) {
      event.preventDefault();
    }
  }
}
