// GET /api/download?file=book|algorithm&session_id=cs_...
// Checks the Stripe order is paid and not refunded, then sends the buyer to the PDF.
const { FILES, validSessionId, getOrder, stripe } = require("./_lib");

module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  const { file, session_id: sid } = req.query;
  if (!FILES[file] || !validSessionId(sid)) return res.status(400).send("Invalid link");
  try {
    const { session: s, hasBook, hasAlgorithm } = await getOrder(sid);
    if (s.payment_status !== "paid") return res.status(402).send("Payment not completed");
    if ((file === "book" && !hasBook) || (file === "algorithm" && !hasAlgorithm)) return res.status(403).send("Not part of this order");
    if (s.payment_intent) {
      const pi = await stripe("payment_intents/" + s.payment_intent + "?expand[]=latest_charge");
      if (pi.latest_charge && pi.latest_charge.refunded) return res.status(410).send("This order was refunded");
    }
    res.setHeader("Location", FILES[file]);
    return res.status(302).end();
  } catch (e) {
    console.error(e);
    return res.status(502).send("Something went wrong. Please reply to your order email and we'll send the file");
  }
};
