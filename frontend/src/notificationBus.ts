export type Notice = {
  id: number;
  key: string;
  message: string;
  actionLabel?: string;
  action?: () => unknown | Promise<unknown>;
  duration: number;
};
export class NotificationBus {
  items: Notice[] = [];
  next = 0;
  listeners = new Set<() => void>();
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };
  snapshot = () => this.items;
  emit() {
    this.listeners.forEach((fn) => fn());
  }
  publish(
    message: string,
    options: Partial<Omit<Notice, "message" | "id">> = {},
  ) {
    const key = options.key ?? message,
      existing = this.items.find((n) => n.key === key);
    if (existing) return existing.id;
    const item = {
      id: ++this.next,
      key,
      message,
      duration: options.action ? 0 : 4500,
      ...options,
    };
    this.items = [...this.items.slice(-2), item];
    this.emit();
    return item.id;
  }
  dismiss = (id: number) => {
    this.items = this.items.filter((n) => n.id !== id);
    this.emit();
  };
}
