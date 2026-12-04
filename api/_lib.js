// Shared helpers for the book checkout (Vercel serverless, Node 18+)
// Env vars: STRIPE_SECRET_KEY, STRIPE_PRICE_BOOK, STRIPE_PRICE_ALGORITHM,
//           STRIPE_WEBHOOK_SECRET, MAILERLITE_API_KEY, ML_GROUP_BUYER_BOOK, ML_GROUP_BUYER_ALGORITHM,
//           ML_GROUP_CHAIN_B (optional), META_PIXEL_ID + META_CAPI_TOKEN (optional)

// PDFs live under an unguessable folder; buyers only ever get /api/download links.
// If you change the folder name, change it here too.
const FILES = {
  book: "/files/xExCxQhu2rcE79VKLXZr82Jx/Dont-Text-That.pdf",
  algorithm: "/files/xExCxQhu2rcE79VKLXZr82Jx/The-Algorithm.pdf",
};
const SITE = "https://victoriadatecoach.com";

async function stripe(path) {
  const r = await fetch("https://api.stripe.com/v1/" + path, {
    headers: { Authorization: "Bearer " + process.env.STRIPE_SECRET_KEY },
  });
  const j = await r.json();
  if (!r.ok) throw new Error("stripe " + r.status + " " + (j.error && j.error.message));
  return j;
}

function validSessionId(id) {
  return typeof id === "string" && /^cs_(test|live)_[A-Za-z0-9]{10,200}$/.test(id);
}

// Returns { session, hasBook, hasAlgorithm }
async function getOrder(sessionId) {
  const s = await stripe("checkout/sessions/" + encodeURIComponent(sessionId) + "?expand[]=line_items.data.price.product");
  const items = (s.line_items && s.line_items.data) || [];
  const isAlgo = (li) =>
    (process.env.STRIPE_PRICE_ALGORITHM && li.price && li.price.id === process.env.STRIPE_PRICE_ALGORITHM) ||
    /algorithm/i.test((li.description || "") + " " + ((li.price && li.price.product && li.price.product.name) || ""));
  const hasAlgorithm = items.some(isAlgo);
  const hasBook = items.some((li) => !isAlgo(li));
  return { session: s, hasBook, hasAlgorithm };
}

function links(sessionId, hasAlgorithm) {
  const q = (f) => SITE + "/api/download?file=" + f + "&session_id=" + encodeURIComponent(sessionId);
  return { book: q("book"), algorithm: hasAlgorithm ? q("algorithm") : null };
}

function firstName(s) {
  const n = (s.customer_details && s.customer_details.name) || "";
  return n.trim().split(/\s+/)[0] || "";
}

module.exports = { FILES, SITE, stripe, validSessionId, getOrder, links, firstName };
