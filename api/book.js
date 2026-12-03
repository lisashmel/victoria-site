// api/book.js — Vercel serverless function
// Called by the site after someone books in the Calendly widget.
// Looks the booking up in Calendly, then adds the person to the MailerLite
// group "Booked a call", which starts the 5-email post-booking sequence
// and the morning-of-call reminder.
//
// Env vars (Vercel → Project → Settings → Environment Variables):
//   CALENDLY_TOKEN      Calendly personal access token
//   MAILERLITE_API_KEY  MailerLite API key

const GROUP_ID = "205328623516780089"; // MailerLite group "Booked a call"
const ML = "https://connect.mailerlite.com/api";

module.exports = async (req, res) => {
  if (req.method !== "POST") return res.status(405).json({ error: "POST only" });

  try {
    const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : req.body || {};
    const { event_uri, invitee_uri, app = {} } = body;

    // Only accept real Calendly API links
    const isCalendly = (u) => typeof u === "string" && u.startsWith("https://api.calendly.com/");
    if (!isCalendly(event_uri) || !isCalendly(invitee_uri)) {
      return res.status(400).json({ error: "bad calendly uri" });
    }

    // 1. Read the booking from Calendly
    const ch = { Authorization: `Bearer ${process.env.CALENDLY_TOKEN}` };
    const [evR, invR] = await Promise.all([
      fetch(event_uri, { headers: ch }),
      fetch(invitee_uri, { headers: ch }),
    ]);
    if (!evR.ok || !invR.ok) return res.status(502).json({ error: "calendly lookup failed" });
    const ev = (await evR.json()).resource;
    const inv = (await invR.json()).resource;

    // 2. Date and time of the call in the client's own timezone
    const tz = inv.timezone || "America/Los_Angeles";
    const start = new Date(ev.start_time);
    const p = Object.fromEntries(
      new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" })
        .formatToParts(start)
        .map((x) => [x.type, x.value])
    );
    const appointment_date = `${p.year}-${p.month}-${p.day}`; // MailerLite date field
    const appointment_time = start.toLocaleTimeString("en-US", {
      timeZone: tz, hour: "numeric", minute: "2-digit", timeZoneName: "short",
    }); // e.g. "3:30 PM PST"
    const when =
      start.toLocaleDateString("en-US", { timeZone: tz, weekday: "long", month: "long", day: "numeric" }) +
      " · " + appointment_time;

    // 3. MailerLite
    const mh = {
      Authorization: `Bearer ${process.env.MAILERLITE_API_KEY}`,
      "Content-Type": "application/json",
      Accept: "application/json",
    };
    const email = inv.email;
    const firstName = (inv.first_name || (inv.name || "").split(" ")[0] || "").trim();
    const lastName = (inv.last_name || (inv.name || "").split(" ").slice(1).join(" ") || "").trim();

    // Rebooking: if he is already in the group, take him out first so the sequence starts again
    const ex = await fetch(`${ML}/subscribers/${encodeURIComponent(email)}`, { headers: mh });
    if (ex.ok) {
      const s = (await ex.json()).data;
      if (s && (s.groups || []).some((g) => String(g.id) === GROUP_ID)) {
        await fetch(`${ML}/subscribers/${s.id}/groups/${GROUP_ID}`, { method: "DELETE", headers: mh });
      }
    }

    // Save the fields first, then add to the group (adding to the group starts the emails)
    const up = await fetch(`${ML}/subscribers`, {
      method: "POST",
      headers: mh,
      body: JSON.stringify({
        email,
        fields: {
          name: firstName,
          last_name: lastName,
          phone: String(app.phone || ""),
          appointment_date,
          appointment_time,
        },
      }),
    });
    if (!up.ok) return res.status(502).json({ error: "mailerlite upsert failed", when });
    const sub = (await up.json()).data;

    const add = await fetch(`${ML}/subscribers/${sub.id}/groups/${GROUP_ID}`, { method: "POST", headers: mh });
    if (!add.ok) return res.status(502).json({ error: "mailerlite group add failed", when });

    return res.status(200).json({ ok: true, when });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ error: "server error" });
  }
};
