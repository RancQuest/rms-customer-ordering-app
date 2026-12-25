import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import axios from 'axios';
import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import CircularProgress from '@mui/material/CircularProgress';
import IconButton from '@mui/material/IconButton';
import Typography from '@mui/material/Typography';
import AddIcon from '@mui/icons-material/Add';
import RemoveIcon from '@mui/icons-material/Remove';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import ShoppingBagOutlinedIcon from '@mui/icons-material/ShoppingBagOutlined';
import { lineTotal, lineUnitPrice, useCartStore, useRestaurantCart } from '@/store/cartStore';
import { useRestaurant } from '@/context/RestaurantContext';
import { useCartCheck } from '@/lib/cartCheck';
import { createOrder } from '@/api/orders';
import type { CreateOrderDto } from '@/types/order';

/** The server's reason, from a ProblemDetails or plain error body. */
function errorMessage(err: unknown): string {
  if (axios.isAxiosError(err)) {
    const data = err.response?.data as { detail?: string; message?: string; title?: string } | undefined;
    if (err.response?.status === 503) return data?.detail ?? 'We couldn\u2019t check the menu right now. Please try again in a moment.';
    return data?.detail ?? data?.message ?? `Something went wrong (${err.response?.status ?? 'network error'}). Please try again.`;
  }
  return err instanceof Error ? err.message : 'Something went wrong. Please try again.';
}

export function CartPage() {
  const navigate = useNavigate();
  const { slug, restaurant, restaurantId, money } = useRestaurant();
  const base = `/${slug}`;
  const { lines, count, total } = useRestaurantCart(restaurantId);
  const { updateQuantity, removeLine, clearCart } = useCartStore();
  const check = useCartCheck(restaurantId, lines);
  const [placing, setPlacing] = useState(false);
  const [placeError, setPlaceError] = useState<string | null>(null);

  const blockedLines = lines.filter((l) => check.checks[l.id]?.problem);
  const priceChanges = lines.filter((l) => check.checks[l.id]?.oldUnitPrice !== undefined);
  const canPlace = check.canOrder && !check.checking && !placing;

  const placeOrder = async () => {
    if (!restaurant) return;
    setPlaceError(null);
    setPlacing(true);
    try {
      // Only the choices matter: the server prices every line from the live menu.
      const order: CreateOrderDto = {
        tenantId: restaurant.tenantId,
        restaurantId: restaurant.id,
        items: lines.map((line) => ({
          menuItemId: line.menuItem.id,
          menuItemName: line.menuItem.name,
          basePrice: line.menuItem.basePrice,
          quantity: line.quantity,
          selectedVariants: line.selectedVariants.map((v) => ({ variantId: v.id, variantName: v.name, priceDelta: v.priceDelta })),
          selectedModifiers: line.selectedModifiers.map((m) => ({ modifierId: m.id, modifierName: m.name, priceDelta: m.priceDelta })),
          specialInstructions: line.specialInstructions,
        })),
      };
      const response = await createOrder({ order });
      clearCart();
      navigate(`${base}?orderPlaced=${response.id}`, { replace: true });
    } catch (err) {
      setPlaceError(errorMessage(err));
      check.recheck(); // show which lines changed
    } finally {
      setPlacing(false);
    }
  };

  if (count === 0) {
    return (
      <div className="flex flex-col items-center gap-3 py-20 text-center">
        <ShoppingBagOutlinedIcon sx={{ fontSize: 56, color: '#fdba74' }} />
        <h1 className="m-0 text-xl font-bold text-gray-800">Your order is empty</h1>
        <p className="m-0 text-gray-600">Add something from the menu to get started.</p>
        <Button component={Link} to={base} variant="contained" disableElevation sx={{ borderRadius: 999, textTransform: 'none', fontWeight: 700, mt: 1 }}>
          Browse the menu
        </Button>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl py-6">
      <h1 className="m-0 mb-4 text-2xl font-bold text-gray-900">Your order</h1>

      {check.problem && (
        <Alert severity="error" sx={{ mb: 2, borderRadius: 3 }}>
          {check.problem}
        </Alert>
      )}
      {check.failed && (
        <Alert
          severity="warning"
          sx={{ mb: 2, borderRadius: 3 }}
          action={<Button color="inherit" size="small" onClick={() => check.recheck()}>Retry</Button>}
        >
          We couldn't check your order against the menu. Please try again.
        </Alert>
      )}
      {blockedLines.length > 0 && (
        <Alert severity="warning" sx={{ mb: 2, borderRadius: 3 }}>
          {blockedLines.length === 1 ? 'One item needs' : `${blockedLines.length} items need`} your attention before you can order.
        </Alert>
      )}
      {priceChanges.length > 0 && (
        <Alert severity="info" onClose={check.dismissPriceNotes} sx={{ mb: 2, borderRadius: 3 }}>
          {priceChanges.length === 1 ? 'A price has' : 'Some prices have'} changed since you added {priceChanges.length === 1 ? 'it' : 'them'}. Your order shows the current prices.
        </Alert>
      )}
      {placeError && (
        <Alert severity="error" onClose={() => setPlaceError(null)} sx={{ mb: 2, borderRadius: 3 }} role="alert">
          {placeError}
        </Alert>
      )}

      <div className="space-y-3">
        {lines.map((line) => {
          const lc = check.checks[line.id];
          const options = [...line.selectedVariants.map((v) => v.name), ...line.selectedModifiers.map((m) => m.name)];
          return (
            <div
              key={line.id}
              className={`rounded-2xl border bg-white p-4 shadow-sm ${lc?.problem ? 'border-amber-300 bg-amber-50/40' : 'border-gray-200'}`}
            >
              <div className="flex items-start gap-3">
                <div className="min-w-0 flex-1">
                  <div className={`font-semibold ${lc?.problem ? 'text-gray-500 line-through' : 'text-gray-900'}`}>{line.menuItem.name}</div>
                  {options.length > 0 && <div className="text-sm text-gray-600">{options.join(' · ')}</div>}
                  {line.specialInstructions && <div className="text-sm italic text-gray-500">“{line.specialInstructions}”</div>}
                  {lc?.problem ? (
                    <Typography variant="body2" sx={{ color: '#92400e', fontWeight: 600, mt: 0.5 }}>
                      {lc.problem}
                    </Typography>
                  ) : (
                    <div className="mt-1 text-sm">
                      <span className="font-semibold text-gray-900">{money(lineTotal(line))}</span>
                      {line.quantity > 1 && <span className="ml-1 text-gray-500">({money(lineUnitPrice(line))} each)</span>}
                      {lc?.oldUnitPrice !== undefined && (
                        <span className="ml-2 text-xs text-blue-700">was {money(lc.oldUnitPrice)} each</span>
                      )}
                    </div>
                  )}
                </div>
                {lc?.problem ? (
                  <Button size="small" color="warning" startIcon={<DeleteOutlineIcon />} onClick={() => removeLine(line.id)} sx={{ textTransform: 'none' }}>
                    Remove
                  </Button>
                ) : (
                  <div className="flex items-center gap-1">
                    <div className="flex items-center rounded-full border border-gray-300">
                      <IconButton size="small" aria-label={`Fewer ${line.menuItem.name}`} onClick={() => updateQuantity(line.id, line.quantity - 1)}>
                        <RemoveIcon fontSize="small" />
                      </IconButton>
                      <span className="min-w-[1.75rem] text-center text-sm font-semibold">{line.quantity}</span>
                      <IconButton
                        size="small"
                        aria-label={`More ${line.menuItem.name}`}
                        disabled={line.quantity >= 99}
                        onClick={() => updateQuantity(line.id, line.quantity + 1)}
                      >
                        <AddIcon fontSize="small" />
                      </IconButton>
                    </div>
                    <IconButton size="small" aria-label={`Remove ${line.menuItem.name}`} onClick={() => removeLine(line.id)}>
                      <DeleteOutlineIcon fontSize="small" />
                    </IconButton>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      <div className="mt-6 rounded-2xl border border-gray-200 bg-white p-4">
        <div className="flex items-baseline justify-between">
          <span className="text-gray-600">Subtotal</span>
          <span className="text-lg font-bold text-gray-900">
            {money(lines.filter((l) => !check.checks[l.id]?.problem).reduce((s, l) => s + lineTotal(l), 0))}
          </span>
        </div>
        <p className="m-0 mt-1 text-xs text-gray-500">Taxes, if any, are added by the restaurant.</p>
        <div className="mt-4 flex flex-col gap-2 sm:flex-row-reverse">
          <Button
            variant="contained"
            size="large"
            disableElevation
            fullWidth
            disabled={!canPlace}
            onClick={placeOrder}
            startIcon={placing || check.checking ? <CircularProgress size={18} color="inherit" /> : null}
            sx={{ borderRadius: 999, textTransform: 'none', fontWeight: 700 }}
          >
            {placing ? 'Placing order…' : check.checking ? 'Checking your order…' : `Place order · ${money(total)}`}
          </Button>
          <Button component={Link} to={base} variant="outlined" size="large" fullWidth sx={{ borderRadius: 999, textTransform: 'none' }}>
            Add more items
          </Button>
        </div>
      </div>
    </div>
  );
}
