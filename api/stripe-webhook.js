// POST /api/stripe-webhook  (Stripe → Developers → Webhooks, event: checkout.session.completed)
// Verifies the Stripe signature, then puts the buyer into MailerLite:
//   fields book_link / algorithm_link / instagram / order_source,
//   group "Buyers · Algorithm" (if the bump was taken), then group "Buyers · Book" (starts the delivery email),
//   removed from email chain B.
const crypto = require("crypto");
const { getOrder, links, firstName } = require("./_lib");
const ML = "https://connect.mailerlite.com/api";

async function rawBody(req) {
  const chunks = [];
  for await (const c of req) chunks.push(typeof c === "string" ? Buffer.from(c) : c);
  return Buffer.concat(chunks).toString("utf8");
}

function verify(raw, header, secret) {
  if (!header || !secret) return false;
  const parts = Object.fromEntries(header.split(",").map((p) => p.split("=")).map(([k, ...v]) => [k, v.join("=")]));
  const t = parts.t, sigs = header.split(",").filter((p) => p.startsWith("v1=")).map((p) => p.slice(3));
  if (!t || !sigs.length || Math.abs(Date.now() / 1000 - Number(t)) > 300) return false;
  const expected = crypto.createHmac("sha256", secret).update(t + "." + raw).digest("hex");
  return sigs.some((s) => s.length === expected.length && crypto.timingSafeEqual(Buffer.from(s), Buffer.from(expected)));
}

async function ml(path, method, body) {
  const r = await fetch(ML + path, {
    method,
    headers: { Authorization: "Bearer " + process.env.MAILERLITE_API_KEY, "Content-Type": "application/json", Accept: "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!r.ok && r.status !== 404) throw new Error("mailerlite " + method + " " + path + " " + r.status + " " + (await r.text()));
  return r.status === 204 ? {} : r.json().catch(() => ({}));
}

async function metaPurchase(s, hasAlgorithm) {
  const pixel = process.env.META_PIXEL_ID, token = process.env.META_CAPI_TOKEN;
  if (!pixel || !token) return;
  const email = (s.customer_details && s.customer_details.email || "").trim().toLowerCase();
  const body = {
    data: [{
      event_name: "Purchase", event_time: Math.floor(Date.now() / 1000), event_id: s.id, action_source: "website",
      event_source_url: "https://victoriadatecoach.com/book/thanks/",
      user_data: { em: email ? [crypto.createHash("sha256").update(email).digest("hex")] : [] },
      custom_data: { currency: "USD", value: (s.amount_total || 0) / 100, content_type: "product",
        content_ids: hasAlgorithm ? ["dont-text-that", "the-algorithm"] : ["dont-text-that"] },
    }],
  };
  await fetch("https://graph.facebook.com/v19.0/" + pixel + "/events?access_token=" + encodeURIComponent(token), {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
  }).catch((e) => console.error("capi", e));
}

module.exports = async (req, res) => {
  if (req.method !== "POST") return res.status(405).end();
  const raw = await rawBody(req);
  if (!verify(raw, req.headers["stripe-signature"], process.env.STRIPE_WEBHOOK_SECRET)) return res.status(400).send("bad signature");
  const event = JSON.parse(raw);
  if (!["checkout.session.completed", "checkout.session.async_payment_succeeded"].includes(event.type)) return res.status(200).json({ ignored: event.type });

  try {
    const { session: s, hasAlgorithm } = await getOrder(event.data.object.id);
    if (s.payment_status !== "paid") return res.status(200).json({ waiting: s.payment_status });

    const email = s.customer_details && s.customer_details.email;
    if (!email) return res.status(200).json({ skipped: "no email" });
    const full = ((s.customer_details && s.customer_details.name) || "").trim();
    const ig = ((s.custom_fields || []).find((f) => /insta/i.test(f.key)) || {}).text;
    const L = links(s.id, hasAlgorithm);

    const up = await ml("/subscribers", "POST", {
      email,
      fields: {
        name: firstName(s),
        last_name: full.split(/\s+/).slice(1).join(" "),
        instagram: (ig && ig.value) || "",
        book_link: L.book,
        algorithm_link: L.algorithm || "",
        order_source: s.client_reference_id || "",
      },
    });
    const id = up.data && up.data.id;
    if (!id) throw new Error("no subscriber id");

    if (hasAlgorithm && process.env.ML_GROUP_BUYER_ALGORITHM) await ml("/subscribers/" + id + "/groups/" + process.env.ML_GROUP_BUYER_ALGORITHM, "POST");
    await ml("/subscribers/" + id + "/groups/" + process.env.ML_GROUP_BUYER_BOOK, "POST"); // starts the delivery email
    if (process.env.ML_GROUP_CHAIN_B) await ml("/subscribers/" + id + "/groups/" + process.env.ML_GROUP_CHAIN_B, "DELETE");

    await metaPurchase(s, hasAlgorithm);
    return res.status(200).json({ ok: true });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ error: "processing failed" }); // Stripe will retry
  }
};
