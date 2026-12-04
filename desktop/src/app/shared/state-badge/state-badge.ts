import { Component, computed, input } from '@angular/core';
import type { DjEstado } from '../../core/models';

@Component({
  selector: 'app-state-badge',
  template: `
    <span
      class="badge"
      [class.badge--activo]="estado() === 'activo'"
      [class.badge--suspendido]="estado() === 'suspendido'"
    >
      {{ label() }}
    </span>
  `,
})
export class StateBadge {
  readonly estado = input.required<DjEstado>();
  readonly label = computed(() => (this.estado() === 'activo' ? 'Activo' : 'Suspendido'));
}
