const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const INFINITEPAY_API_KEY = process.env.INFINITEPAY_API_KEY;
const INFINITEPAY_HANDLE = process.env.INFINITEPAY_HANDLE;

function configReady() {
  return Boolean(SUPABASE_URL && SUPABASE_SERVICE_ROLE_KEY && INFINITEPAY_API_KEY && INFINITEPAY_HANDLE);
}

function send(res, status, body) {
  res.status(status).setHeader("Cache-Control", "no-store").json(body);
}

async function sb(path, options = {}) {
  // Accept either the Supabase project URL or a URL ending in /rest/v1.
  // API paths below already include /rest/v1, so normalize to the project root.
  const supabaseBaseUrl = String(SUPABASE_URL || "")
    .replace(/\\/rest\\/v1\\/?$/i, "")
    .replace(/\\/+$/, "");
  const normalizedPath = "/" + String(path || "").replace(/^\\/+/, "");
  const response = await fetch(supabaseBaseUrl + normalizedPath, {
    ...options,
    headers: {
      apikey: SUPABASE_SERVICE_ROLE_KEY,
      ...(SUPABASE_SERVICE_ROLE_KEY.startsWith("sb_secret_") ? {} : {Authorization: "Bearer " + SUPABASE_SERVICE_ROLE_KEY}),
      "Content-Type": "application/json",
      ...(options.headers || {})
    }
  });
  const text = await response.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  if (!response.ok) {
    const error = new Error("Supabase request failed");
    error.status = response.status;
    error.details = data;
    throw error;
  }
  return data;
}

async function checkPayment({order_nsu, transaction_nsu, slug}) {
  const response = await fetch("https://api.checkout.infinitepay.io/payment_check", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Api-Key": INFINITEPAY_API_KEY
    },
    body: JSON.stringify({
      handle: INFINITEPAY_HANDLE,
      order_nsu,
      transaction_nsu,
      slug
    })
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error("InfinitePay payment verification failed");
  return data;
}

module.exports = {
  SUPABASE_URL,
  SUPABASE_SERVICE_ROLE_KEY,
  INFINITEPAY_API_KEY,
  INFINITEPAY_HANDLE,
  configReady,
  send,
  sb,
  checkPayment
};
