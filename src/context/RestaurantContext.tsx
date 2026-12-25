import { createContext, useCallback, useContext, useMemo, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { getRestaurantBySlug } from '@/api/restaurant';
import { createApiClient } from '@/api/client';
import { formatMoney } from '@/lib/menu';
import type { Restaurant } from '@/types/api';

interface RestaurantContextValue {
  slug: string;
  restaurant: Restaurant | undefined;
  restaurantId: string | null;
  isLoading: boolean;
  isError: boolean;
  error: Error | null;
  refetch: () => void;
  api: ReturnType<typeof createApiClient>;
  /** Formats a price in the restaurant's currency. */
  money: (amount: number) => string;
}

const RestaurantContext = createContext<RestaurantContextValue | null>(null);

export function RestaurantProvider({
  slug,
  children,
}: {
  slug: string;
  children: ReactNode;
}) {
  const {
    data: restaurantData,
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: ['restaurant', slug],
    queryFn: () => getRestaurantBySlug(slug),
    enabled: !!slug,
  });
  const restaurant = restaurantData ?? undefined;

  const api = useMemo(
    () => createApiClient(restaurant?.id ?? null),
    [restaurant?.id]
  );

  const country = restaurant?.address?.country;
  const money = useCallback((amount: number) => formatMoney(amount, country), [country]);

  const value = useMemo<RestaurantContextValue>(
    () => ({
      slug,
      restaurant,
      restaurantId: restaurant?.id ?? null,
      isLoading,
      isError,
      error: error ?? null,
      refetch,
      api,
      money,
    }),
    [slug, restaurant, isLoading, isError, error, refetch, api, money]
  );

  return (
    <RestaurantContext.Provider value={value}>
      {children}
    </RestaurantContext.Provider>
  );
}

export function useRestaurant(): RestaurantContextValue {
  const ctx = useContext(RestaurantContext);
  if (!ctx) throw new Error('useRestaurant must be used within RestaurantProvider');
  return ctx;
}
