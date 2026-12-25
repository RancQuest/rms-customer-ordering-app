import { useEffect, useRef, useState } from 'react';
import { HubConnectionBuilder, HubConnectionState, LogLevel } from '@microsoft/signalr';
import type { OrderStatus } from '@/types/order';

/** What the server sends when the restaurant moves the order ("orderStatusChanged"). */
export interface OrderStatusUpdate {
  orderId: string;
  restaurantId: string;
  orderNumber: number;
  status: OrderStatus;
  cancelReason?: string | null;
  changedAt: string;
}

const RETRY_AFTER_FAILURE_MS = 15_000;

/**
 * Follows one order over the live connection (/hubs/order-status, no sign-in) and calls onUpdate for each status
 * change. Returns whether the connection is up, so the page can poll less while it is. Stops when `follow` is false.
 */
export function useLiveOrderStatus(orderId: string | undefined, follow: boolean, onUpdate: (u: OrderStatusUpdate) => void) {
  const [live, setLive] = useState(false);
  const onUpdateRef = useRef(onUpdate);
  useEffect(() => {
    onUpdateRef.current = onUpdate;
  }, [onUpdate]);

  useEffect(() => {
    if (!orderId || !follow) return;
    let stopped = false;
    let retryTimer: ReturnType<typeof setTimeout> | undefined;
    const connection = new HubConnectionBuilder()
      .withUrl('/hubs/order-status')
      .withAutomaticReconnect([0, 2000, 5000, 10000, 30000])
      .configureLogging(LogLevel.Warning)
      .build();

    connection.on('orderStatusChanged', (u: OrderStatusUpdate) => {
      if (u.orderId === orderId) onUpdateRef.current(u);
    });
    const followOrder = async () => {
      await connection.invoke('FollowOrder', orderId);
      if (!stopped) setLive(true);
    };
    const start = async () => {
      try {
        await connection.start();
        await followOrder();
      } catch {
        setLive(false);
        if (!stopped) retryTimer = setTimeout(start, RETRY_AFTER_FAILURE_MS);
      }
    };
    connection.onreconnecting(() => setLive(false));
    // A new connection has no groups: follow the order again (and the page refetches what it missed).
    connection.onreconnected(() => {
      followOrder().catch(() => setLive(false));
    });
    connection.onclose(() => {
      setLive(false);
      if (!stopped) retryTimer = setTimeout(start, RETRY_AFTER_FAILURE_MS);
    });
    start();

    return () => {
      stopped = true;
      clearTimeout(retryTimer);
      setLive(false);
      if (connection.state !== HubConnectionState.Disconnected) connection.stop();
    };
  }, [orderId, follow]);

  return live;
}

/** A short two-note chime for "ready" (Web Audio; silent if the browser blocks sound). */
export function playReadyChime() {
  try {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Ctx();
    [660, 990].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.frequency.value = freq;
      const t = ctx.currentTime + i * 0.18;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.25, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.4);
    });
    setTimeout(() => ctx.close(), 1000);
  } catch {
    // no sound available
  }
}
