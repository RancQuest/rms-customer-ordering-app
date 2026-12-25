import axios from 'axios';

/** The server's reason, from a ProblemDetails (validation messages listed plainly) or plain error body. */
export function errorMessage(err: unknown): string {
  if (axios.isAxiosError(err)) {
    const data = err.response?.data as
      | { detail?: string; message?: string; validationErrors?: { errorMessage?: string }[] }
      | undefined;
    const validation = data?.validationErrors?.map((e) => e.errorMessage).filter(Boolean);
    if (validation?.length) return [...new Set(validation)].join(' ');
    if (err.response?.status === 503) return data?.detail ?? 'We couldn\u2019t check the menu right now. Please try again in a moment.';
    if (data?.detail) return data.detail;
    if (data?.message) return data.message;
    return err.response ? `Something went wrong (${err.response.status}). Please try again.` : 'We couldn\u2019t reach the restaurant. Check your connection and try again.';
  }
  return err instanceof Error ? err.message : 'Something went wrong. Please try again.';
}
