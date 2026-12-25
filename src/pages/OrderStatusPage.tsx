import { useCallback, useEffect, useRef } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import axios from 'axios';
import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import CircularProgress from '@mui/material/CircularProgress';
import CheckCircleRoundedIcon from '@mui/icons-material/CheckCircleRounded';
import CancelRoundedIcon from '@mui/icons-material/CancelRounded';
import { useRestaurant } from '@/context/RestaurantContext';
import { getOrderReceipt } from '@/api/orders';
import { OrderTotals } from '@/components/OrderTotals';
import { playReadyChime, useLiveOrderStatus, type OrderStatusUpdate } from '@/lib/liveOrderStatus';
import type { OrderReceipt, OrderStatus } from '@/types/order';

const STEPS: { status: OrderStatus; label: string }[] = [
  { status: 0, label: 'Received' },
  { status: 1, label: 'Confirmed' },
  { status: 2, label: 'Preparing' },
  { status: 3, label: 'Ready' },
  { status: 4, label: 'Completed' },
];

function headline(o: OrderReceipt): { title: string; text: string } {
  const pickup = o.orderType === 0;
  switch (o.status) {
    case 0:
      return { title: 'Order received', text: 'The restaurant will confirm it shortly.' };
    case 1:
      return { title: 'Order confirmed', text: 'The restaurant has your order.' };
    case 2:
      return { title: 'Being prepared', text: 'Your food is being made.' };
    case 3:
      return pickup
        ? { title: 'Ready for pickup', text: 'Your order is ready at the counter.' }
        : { title: 'On its way to your table', text: 'Your order is ready.' };
    case 4:
      return { title: 'Completed', text: 'Enjoy your meal!' };
    default:
      return { title: 'Order cancelled', text: o.cancelReason ? `The restaurant said: ${o.cancelReason}` : 'The restaurant cancelled this order.' };
  }
}

const isFinished = (status: OrderStatus) => status >= 4;

/**
 * The customer's order after placing it: number, live status, items and totals. Status changes arrive over a live
 * connection; the page also checks every 15 seconds while that is down (every minute while it is up, as a safety net).
 */
export function OrderStatusPage() {
  const { orderId } = useParams<{ orderId: string }>();
  const { slug, restaurant, money } = useRestaurant();
  const queryClient = useQueryClient();
  const liveRef = useRef(false);
  const query = useQuery({
    queryKey: ['receipt', orderId],
    queryFn: () => getOrderReceipt(orderId!),
    enabled: !!orderId,
    retry: (n, err) => !(axios.isAxiosError(err) && err.response?.status === 404) && n < 2,
    refetchInterval: (q) => (q.state.data && isFinished(q.state.data.status) ? false : liveRef.current ? 60_000 : 15_000),
  });
  const order = query.data;
  const knownOrder = !!order && order.restaurantId === restaurant?.id;

  const onUpdate = useCallback(
    (u: OrderStatusUpdate) => {
      queryClient.setQueryData<OrderReceipt>(['receipt', orderId], (old) =>
        old && u.status !== old.status ? { ...old, status: u.status, cancelReason: u.cancelReason ?? old.cancelReason } : old,
      );
      // Reload the rest (e.g. updatedAt) in the background.
      queryClient.invalidateQueries({ queryKey: ['receipt', orderId] });
    },
    [queryClient, orderId],
  );
  const live = useLiveOrderStatus(orderId, knownOrder && !isFinished(order.status), onUpdate);
  useEffect(() => {
    liveRef.current = live;
  }, [live]);

  // Tell the customer when the food is ready, even if they are looking at another tab.
  const previousStatus = useRef<OrderStatus | undefined>(undefined);
  const status = knownOrder ? order.status : undefined;
  useEffect(() => {
    if (status === undefined) return;
    const before = previousStatus.current;
    previousStatus.current = status;
    if (before !== undefined && before < 3 && status === 3) {
      playReadyChime();
      navigator.vibrate?.([200, 100, 200]);
    }
  }, [status]);
  useEffect(() => {
    if (!knownOrder) return;
    const original = document.title;
    if (order.status === 3) document.title = `Ready! Order #${order.orderNumber}`;
    return () => {
      document.title = original;
    };
  }, [knownOrder, order?.status, order?.orderNumber]);

  if (query.isLoading) {
    return (
      <div className="flex justify-center py-20">
        <CircularProgress />
      </div>
    );
  }
  if (!knownOrder) {
    const notFound = !order || (axios.isAxiosError(query.error) && query.error.response?.status === 404);
    return (
      <div className="mx-auto max-w-md py-16 text-center">
        <h1 className="m-0 text-xl font-bold text-gray-800">{notFound ? 'We couldn\u2019t find this order' : 'We couldn\u2019t load your order'}</h1>
        <p className="text-gray-600">{notFound ? 'The link may be incomplete.' : 'Please check your connection.'}</p>
        {!notFound && <Button onClick={() => query.refetch()}>Try again</Button>}
        <Button component={Link} to={`/${slug}`} sx={{ textTransform: 'none' }}>
          Back to the menu
        </Button>
      </div>
    );
  }

  const h = headline(order);
  const cancelled = order.status === 5;
  const placedAt = new Date(order.createdAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

  return (
    <div className="mx-auto max-w-2xl py-6">
      <section className="rounded-2xl border border-gray-200 bg-white p-5 text-center">
        {cancelled ? (
          <CancelRoundedIcon sx={{ fontSize: 48, color: '#dc2626' }} />
        ) : (
          <CheckCircleRoundedIcon sx={{ fontSize: 48, color: '#16a34a' }} />
        )}
        <div className="mt-1 text-sm font-semibold uppercase tracking-wide text-gray-500">Order #{order.orderNumber}</div>
        <h1 className="m-0 mt-1 text-2xl font-bold text-gray-900">{h.title}</h1>
        <p className="m-0 mt-1 text-gray-600">{h.text}</p>
        <p className="m-0 mt-2 text-sm text-gray-500">
          {order.orderType === 0 ? 'Pickup' : `Dine-in · Table ${order.tableNumber}`}
          {order.customerName ? ` · ${order.customerName}` : ''} · Placed {placedAt}
        </p>

        {!cancelled && (
          <ol className="m-0 mt-5 flex list-none justify-between gap-1 p-0" aria-label="Order progress">
            {STEPS.map((s, i) => {
              const done = order.status >= s.status;
              return (
                <li key={s.status} className="flex flex-1 flex-col items-center gap-1 text-xs">
                  <div className="flex w-full items-center">
                    <div className={`h-1 flex-1 ${i === 0 ? 'invisible' : done ? 'bg-green-500' : 'bg-gray-200'}`} />
                    <div
                      className={`h-3 w-3 shrink-0 rounded-full ${done ? 'bg-green-500' : 'bg-gray-300'} ${order.status === s.status ? 'ring-4 ring-green-100' : ''}`}
                      aria-current={order.status === s.status ? 'step' : undefined}
                    />
                    <div className={`h-1 flex-1 ${i === STEPS.length - 1 ? 'invisible' : order.status > s.status ? 'bg-green-500' : 'bg-gray-200'}`} />
                  </div>
                  <span className={done ? 'font-semibold text-gray-800' : 'text-gray-400'}>{s.label}</span>
                </li>
              );
            })}
          </ol>
        )}
        {order.status < 4 && (
          <p className="m-0 mt-4 flex items-center justify-center gap-1.5 text-xs text-gray-400">
            {live && <span className="inline-block h-2 w-2 rounded-full bg-green-500" aria-hidden />}
            {live ? 'Live: this page updates as the restaurant works on your order.' : 'This page updates on its own.'}
          </p>
        )}
      </section>

      {order.orderType === 0 && order.status < 3 && (
        <Alert severity="info" sx={{ mt: 2, borderRadius: 3 }}>
          Keep this page open or bookmark it to follow your order. Show order #{order.orderNumber} at the counter.
        </Alert>
      )}

      <section className="mt-4 rounded-2xl border border-gray-200 bg-white p-4">
        <h2 className="m-0 mb-3 text-base font-bold text-gray-900">Your order</h2>
        <ul className="m-0 mb-3 list-none space-y-2 p-0 text-sm">
          {order.items.map((i) => {
            const options = [...i.variants.map((v) => v.variantName), ...i.modifiers.map((m) => m.modifierName)];
            return (
              <li key={i.id} className="flex justify-between gap-3">
                <span className="text-gray-800">
                  {i.quantity} × {i.menuItemName}
                  {options.length > 0 && <span className="block text-xs text-gray-500">{options.join(' · ')}</span>}
                  {i.specialInstructions && <span className="block text-xs italic text-gray-500">“{i.specialInstructions}”</span>}
                </span>
                <span className="shrink-0 text-gray-800">{money(i.lineSubtotal)}</span>
              </li>
            );
          })}
        </ul>
        {order.customerNotes && <p className="m-0 mb-3 text-sm text-gray-600">Notes: {order.customerNotes}</p>}
        <OrderTotals subtotal={order.subTotal} taxes={order.taxes} total={order.totalAmount} money={money} />
        <p className="m-0 mt-2 text-xs text-gray-500">You pay at the restaurant.</p>
      </section>

      <div className="mt-4 text-center">
        <Button component={Link} to={`/${slug}`} variant="outlined" sx={{ borderRadius: 999, textTransform: 'none' }}>
          Back to the menu
        </Button>
      </div>
    </div>
  );
}
