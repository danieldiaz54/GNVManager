export function isCanceledError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const e = err as { code?: string; name?: string };
  return e.code === 'ERR_CANCELED' || e.name === 'CanceledError' || e.name === 'AbortError';
}

export function extractApiError(err: unknown, fallback: string): string {
  if (err && typeof err === 'object') {
    const e = err as {
      response?: { data?: { error?: string | { message?: string }; message?: string } };
      message?: string;
    };
    const apiErr = e.response?.data?.error;
    if (typeof apiErr === 'string' && apiErr.trim().length > 0) {
      return apiErr;
    }
    if (apiErr && typeof apiErr === 'object' && typeof apiErr.message === 'string') {
      return apiErr.message;
    }
    if (typeof e.response?.data?.message === 'string' && e.response.data.message.trim().length > 0) {
      return e.response.data.message;
    }
  }
  return fallback;
}
