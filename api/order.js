// GET /api/order?session_id=cs_...  → used by /book/thanks to show the right download buttons
const { validSessionId, getOrder, links, firstName } = require("./_lib");

module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  const sid = req.query.session_id;
  if (!validSessionId(sid)) return res.status(400).json({ error: "bad session" });
  try {
    const { session: s, hasAlgorithm } = await getOrder(sid);
    const paid = s.payment_status === "paid" || s.payment_status === "no_payment_required";
    if (!paid) return res.status(402).json({ paid: false });
    return res.status(200).json({
      paid: true,
      order_id: s.id,
      first_name: firstName(s),
      value: (s.amount_total || 0) / 100,
      currency: (s.currency || "usd").toUpperCase(),
      links: links(s.id, hasAlgorithm),
    });
  } catch (e) {
    console.error(e);
    return res.status(502).json({ error: "lookup failed" });
  }
};
