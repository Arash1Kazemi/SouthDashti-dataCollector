// Browser-side API client. Everything goes to same-origin /api/*, which
// next.config.ts rewrites to the Nest API.

const TOKEN_KEY = "dashti.contributorToken";
const ADMIN_KEY = "dashti.adminKey";

function safeGet(storage: () => Storage, key: string): string | null {
  try {
    return storage().getItem(key);
  } catch {
    return null;
  }
}
function safeSet(storage: () => Storage, key: string, value: string | null) {
  try {
    if (value === null) storage().removeItem(key);
    else storage().setItem(key, value);
  } catch {
    // Private mode / blocked storage: the session still works until reload.
  }
}

export const tokenStore = {
  get: () => safeGet(() => localStorage, TOKEN_KEY),
  set: (t: string | null) => safeSet(() => localStorage, TOKEN_KEY, t),
};

// Admin key lives only for the browser tab.
export const adminKeyStore = {
  get: () => safeGet(() => sessionStorage, ADMIN_KEY),
  set: (k: string | null) => safeSet(() => sessionStorage, ADMIN_KEY, k),
};

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

/** Friendly Persian message for an API failure. */
export function errorMessage(err: unknown): string {
  if (err instanceof ApiError) {
    switch (err.status) {
      case 0:
        return "به سرور وصل نشدیم. اینترنت‌تان را بررسی کنید و دوباره امتحان کنید.";
      case 401:
        return "دسترسی ندارید یا نشست‌تان تمام شده است.";
      case 403:
        return "اجازهٔ این کار را ندارید.";
      case 404:
        return "پیدا نشد؛ شاید حذف شده باشد.";
      case 409:
        return "این مورد را قبلاً انجام داده‌اید.";
      case 429:
        return "کمی آهسته‌تر! چند ثانیه صبر کنید و دوباره امتحان کنید.";
      case 400:
        return "چیزی درست پر نشده است. دوباره نگاه کنید.";
      default:
        return "مشکلی پیش آمد. چند لحظهٔ دیگر دوباره امتحان کنید.";
    }
  }
  return "مشکلی پیش آمد.";
}

type Auth = { contributor?: boolean; admin?: boolean };

export async function api<T>(
  path: string,
  init: RequestInit & { auth?: Auth } = {},
): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body && !headers.has("content-type")) headers.set("content-type", "application/json");
  if (init.auth?.contributor) {
    const t = tokenStore.get();
    if (t) headers.set("x-contributor-token", t);
  }
  if (init.auth?.admin) {
    const k = adminKeyStore.get();
    if (k) headers.set("x-admin-key", k);
  }

  let res: Response;
  try {
    res = await fetch(`/api${path}`, { ...init, headers, cache: "no-store" });
  } catch {
    throw new ApiError(0, "network");
  }
  if (!res.ok) {
    let message = res.statusText;
    try {
      const body = (await res.json()) as { message?: string | string[] };
      message = Array.isArray(body.message) ? body.message.join(", ") : (body.message ?? message);
    } catch {
      // non-JSON error body
    }
    throw new ApiError(res.status, message);
  }
  const type = res.headers.get("content-type") ?? "";
  return (type.includes("application/json") ? res.json() : res.text()) as Promise<T>;
}

export const post = <T>(path: string, body: unknown, auth?: Auth) =>
  api<T>(path, { method: "POST", body: JSON.stringify(body), auth });
