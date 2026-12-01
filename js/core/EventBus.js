// Petit bus d'événements pour découpler les systèmes et l'interface.
export class EventBus {
  constructor() { this.map = new Map(); }
  on(name, fn) {
    if (!this.map.has(name)) this.map.set(name, new Set());
    this.map.get(name).add(fn);
    return () => this.map.get(name).delete(fn);
  }
  emit(name, data) {
    const set = this.map.get(name);
    if (set) for (const fn of set) fn(data);
  }
}
