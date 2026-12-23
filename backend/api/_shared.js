export const FREE_LIMIT = 40;
export const MAX_TOKENS = 600;

const ALLOWED_CLIENT_IDS = [
  "119118116783-dktvg2s4k413d9cujp8e2080vh6lubp1.apps.googleusercontent.com", // Chrome Web Store build
  "119118116783-0jbnn1vavi0jn6pvjqmkih4vmiqlulqt.apps.googleusercontent.com", // local dev build
];

// TODO: add plan lookup from Supabase when Stripe billing is added
export async function validateToken(req) {
  const authHeader = req.headers.get("Authorization") ?? "";
  if (!authHeader.startsWith("Bearer ")) {
    return { error: "unauthorized", status: 401 };
  }
  const token = authHeader.slice(7);

  let res, info;
  try {
    res = await fetch(
      `https://www.googleapis.com/oauth2/v3/tokeninfo?access_token=${encodeURIComponent(token)}`
    );
    info = await res.json();
  } catch (_e) {
    return { error: "service_unavailable", status: 503 };
  }
  if (res.status >= 500) return { error: "service_unavailable", status: 503 };
  if (!res.ok || info.error) return { error: "unauthorized", status: 401 };

  if (!ALLOWED_CLIENT_IDS.includes(info.aud)) return { error: "unauthorized", status: 401 };

  return { userId: info.sub };
}

export async function incrementAndGetUsage(userId, yearMonth) {
  const res = await fetch(`${process.env.SUPABASE_URL}/rest/v1/rpc/increment_and_get_usage`, {
    method: "POST",
    headers: {
      apikey: process.env.SUPABASE_SERVICE_ROLE_KEY,
      Authorization: `Bearer ${process.env.SUPABASE_SERVICE_ROLE_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ p_user_id: userId, p_year_month: yearMonth }),
  });
  if (!res.ok) throw new Error("db_error");
  return res.json();
}

export async function refundUsage(userId, yearMonth) {
  await fetch(`${process.env.SUPABASE_URL}/rest/v1/rpc/decrement_usage`, {
    method: "POST",
    headers: {
      apikey: process.env.SUPABASE_SERVICE_ROLE_KEY,
      Authorization: `Bearer ${process.env.SUPABASE_SERVICE_ROLE_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ p_user_id: userId, p_year_month: yearMonth }),
  }).catch(() => {});
}

// Store build and local unpacked build have different extension IDs
const ALLOWED_ORIGINS = [
  "chrome-extension://kjhhdmbbhefgphgjdakopdknbbcnahck", // Chrome Web Store
  "chrome-extension://kcohmemfpajjnekbcjkiingoamngjcpk", // local dev (manifest key)
];

export function cors(req) {
  const origin = req?.headers.get("Origin");
  return {
    "Access-Control-Allow-Origin": ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0],
    "Vary": "Origin",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
    "Access-Control-Max-Age": "86400",
  };
}
