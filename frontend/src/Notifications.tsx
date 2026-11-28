import React, {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { NotificationBus, Notice } from "./notificationBus";
import { createPortal } from "react-dom";
const Context = createContext<NotificationBus | null>(null);
export function useNotifications() {
  const bus = useContext(Context);
  if (!bus) throw new Error("Notificações indisponíveis");
  return useMemo(
    () => ({
      notify: (
        message: string,
        options?: Partial<Omit<Notice, "message" | "id">>,
      ) => bus.publish(message, options),
    }),
    [bus],
  );
}
function NoticeCard({ notice, bus }: { notice: Notice; bus: NotificationBus }) {
  const [hover, setHover] = useState(false),
    [focus, setFocus] = useState(false),
    [busy, setBusy] = useState(false),
    remaining = useRef(notice.duration);
  useEffect(() => {
    if (!notice.duration || hover || focus || busy) return;
    const began = Date.now();
    const timer = setTimeout(() => bus.dismiss(notice.id), remaining.current);
    return () => {
      clearTimeout(timer);
      remaining.current = Math.max(0, remaining.current - (Date.now() - began));
    };
  }, [hover, focus, busy, notice.id]);
  return (
    <div
      className={`notice-card ${notice.action ? "snackbar" : "toast"}`}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      onFocusCapture={() => setFocus(true)}
      onBlurCapture={(ev) => {
        if (!ev.currentTarget.contains(ev.relatedTarget as Node))
          setFocus(false);
      }}
    >
      <p>{notice.message}</p>
      {notice.action && (
        <button
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            try {
              const result = await notice.action!();
              if (result !== false) bus.dismiss(notice.id);
            } catch (e) {
              bus.publish((e as Error).message, {
                key: "notice-action-error",
                duration: 0,
              });
            } finally {
              setBusy(false);
            }
          }}
        >
          {notice.actionLabel ?? "Abrir"}
        </button>
      )}
      <button
        aria-label="Dispensar notificação"
        onClick={() => bus.dismiss(notice.id)}
      >
        ×
      </button>
    </div>
  );
}
export function NotificationsProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [bus] = useState(() => new NotificationBus());
  const [layer, setLayer] = useState<Element>(document.body);
  useEffect(() => {
    const update = () =>
      setLayer(document.querySelector("dialog[open]") ?? document.body);
    const observer = new MutationObserver(update);
    observer.observe(document.body, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ["open"],
    });
    update();
    return () => observer.disconnect();
  }, []);
  const items = useSyncExternalStore(bus.subscribe, bus.snapshot);
  return (
    <Context.Provider value={bus}>
      {children}
      {createPortal(
        <aside
          className="notification-rail"
          aria-label="Notificações"
          aria-live="polite"
          aria-relevant="additions text"
        >
          {items.map((notice) => (
            <NoticeCard key={notice.id} notice={notice} bus={bus} />
          ))}
        </aside>,
        layer,
      )}
    </Context.Provider>
  );
}

export { TaskCenter } from "./TaskCenter";
