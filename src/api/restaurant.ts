import axios from 'axios';
import { publicApi } from './client';
import type { Restaurant } from '@/types/api';

/** Null when there is no such restaurant or it isn't open to the public (the API answers 404 for both). */
async function getOrNull(url: string): Promise<Restaurant | null> {
  try {
    const { data } = await publicApi.get<Restaurant>(url);
    return data;
  } catch (err) {
    if (axios.isAxiosError(err) && err.response?.status === 404) return null;
    throw err;
  }
}

export function getRestaurantBySlug(slug: string): Promise<Restaurant | null> {
  return getOrNull(`/api/restaurants/by-slug/${encodeURIComponent(slug)}`);
}

export function getRestaurantById(id: string): Promise<Restaurant | null> {
  return getOrNull(`/api/restaurants/${id}`);
}
