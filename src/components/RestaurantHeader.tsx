import { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import Button from '@mui/material/Button';
import Badge from '@mui/material/Badge';
import ShoppingBagOutlinedIcon from '@mui/icons-material/ShoppingBagOutlined';
import PlaceOutlinedIcon from '@mui/icons-material/PlaceOutlined';
import PhoneOutlinedIcon from '@mui/icons-material/PhoneOutlined';
import { useRestaurant } from '@/context/RestaurantContext';
import { useRestaurantCart } from '@/store/cartStore';

/** Restaurant name, where it is and how to call it, and the order button with item count and total. */
export function RestaurantHeader() {
  const { slug, restaurant, restaurantId, money } = useRestaurant();
  const { count, total } = useRestaurantCart(restaurantId);
  const ref = useRef<HTMLElement>(null);

  // Lets sticky bars below the header (menu tabs, category chips) sit right under it.
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = () => document.documentElement.style.setProperty('--header-h', `${el.offsetHeight}px`);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, [restaurant]);

  if (!restaurant) return null;
  const a = restaurant.address;
  const place = a ? [a.street, a.city, a.state].filter(Boolean).join(', ') : '';

  return (
    <header ref={ref} className="sticky top-0 z-30 border-b border-orange-100 bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-5xl items-center gap-3 px-4 py-3">
        <Link to={`/${slug}`} className="min-w-0 flex-1 no-underline">
          <h1 className="m-0 truncate text-lg font-bold leading-tight text-gray-900 sm:text-xl">{restaurant.name}</h1>
          <div className="mt-0.5 flex flex-wrap items-center gap-x-3 text-xs text-gray-500 sm:text-sm">
            {place && (
              <span className="inline-flex items-center gap-0.5 truncate">
                <PlaceOutlinedIcon sx={{ fontSize: 15 }} />
                {place}
              </span>
            )}
          </div>
        </Link>
        {restaurant.contactPhone && (
          <a
            href={`tel:${restaurant.contactPhone}`}
            className="hidden items-center gap-1 text-sm text-gray-600 no-underline hover:text-orange-700 sm:inline-flex"
          >
            <PhoneOutlinedIcon sx={{ fontSize: 17 }} />
            {restaurant.contactPhone}
          </a>
        )}
        <Button
          component={Link}
          to={`/${slug}/cart`}
          variant={count ? 'contained' : 'outlined'}
          disableElevation
          aria-label={`Your order, ${count} item${count === 1 ? '' : 's'}`}
          startIcon={
            <Badge badgeContent={count} color="secondary" max={99}>
              <ShoppingBagOutlinedIcon />
            </Badge>
          }
          sx={{ borderRadius: 999, textTransform: 'none', fontWeight: 700, whiteSpace: 'nowrap', px: 2 }}
        >
          {count ? money(total) : 'Order'}
        </Button>
      </div>
    </header>
  );
}
