import type { ReactNode } from 'react';
import { Link, Outlet, useParams } from 'react-router-dom';
import Button from '@mui/material/Button';
import CircularProgress from '@mui/material/CircularProgress';
import StorefrontOutlinedIcon from '@mui/icons-material/StorefrontOutlined';
import { RestaurantProvider, useRestaurant } from '@/context/RestaurantContext';
import { RestaurantHeader } from '@/components/RestaurantHeader';

export function RestaurantLayout() {
  const { restaurantSlug } = useParams<{ restaurantSlug: string }>();
  return (
    <RestaurantProvider slug={restaurantSlug ?? ''}>
      <RestaurantShell />
    </RestaurantProvider>
  );
}

function RestaurantShell() {
  const { restaurant, isLoading, isError, refetch } = useRestaurant();

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#faf8f5]">
        <CircularProgress />
      </div>
    );
  }

  if (isError) {
    return (
      <Notice title="We couldn't load this restaurant" text="Please check your connection and try again.">
        <Button variant="contained" disableElevation onClick={() => refetch()} sx={{ borderRadius: 999, textTransform: 'none' }}>
          Try again
        </Button>
      </Notice>
    );
  }

  if (!restaurant) {
    return (
      <Notice
        title="This restaurant isn't available"
        text="The link may be wrong, or the restaurant isn't taking orders online right now."
      >
        <Button component={Link} to="/" sx={{ textTransform: 'none' }}>
          Go to home page
        </Button>
      </Notice>
    );
  }

  return (
    <div className="min-h-screen bg-[#faf8f5]">
      <RestaurantHeader />
      <main className="mx-auto max-w-5xl px-4 pb-28">
        <Outlet />
      </main>
    </div>
  );
}

export function Notice({ title, text, children }: { title: string; text: string; children?: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-[#faf8f5] p-8 text-center">
      <StorefrontOutlinedIcon sx={{ fontSize: 56, color: '#fdba74' }} />
      <h1 className="m-0 text-xl font-bold text-gray-800">{title}</h1>
      <p className="m-0 max-w-sm text-gray-600">{text}</p>
      {children}
    </div>
  );
}
