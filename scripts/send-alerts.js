import admin from "firebase-admin";

const rawCreds = process.env.FIREBASE_SERVICE_ACCOUNT;
if (!rawCreds) {
  throw new Error("Missing FIREBASE_SERVICE_ACCOUNT secret");
}

const serviceAccount = JSON.parse(rawCreds);
if (!admin.apps.length) {
  admin.initializeApp({ credential: admin.credential.cert(serviceAccount) });
}
const db = admin.firestore();

const DAY_MS = 86400000;
const today = new Date().toISOString().slice(0, 10);
const tomorrow = new Date(Date.now() + DAY_MS).toISOString().slice(0, 10);

const snap = await db.collection("store_helper_data").get();

for (const docSnap of snap.docs) {
  const data = docSnap.data() || {};
  const tokens = Array.isArray(data.fcmTokens)
    ? [...new Set(data.fcmTokens.filter(Boolean))]
    : [];
  if (!tokens.length) continue;

  const messages = [];
  const lowStocks = (data.stocks || []).filter(
    (s) => Number(s.qty) <= 0 || Number(s.qty) <= Number(s.minQty ?? 2)
  );
  if (lowStocks.length) {
    messages.push(
      "Stock alert: " +
        lowStocks
          .map((s) => `${s.name} (${Number(s.qty) <= 0 ? "Out" : "Low: " + s.qty})`)
          .join(", ")
    );
  }

  for (const o of data.orders || []) {
    if (o.status === "Pending" && o.deliveryDate === tomorrow) {
      messages.push(`Delivery tomorrow: ${o.customer}`);
    }
    if (o.status === "Delivered" && Number(o.nextOrderGapDays) > 0 && o.deliveredAt) {
      const nextTime =
        new Date(`${o.deliveredAt}T00:00:00Z`).getTime() +
        Number(o.nextOrderGapDays) * DAY_MS;
      const nextIso = new Date(nextTime).toISOString().slice(0, 10);
      const todayTime = new Date(`${today}T00:00:00Z`).getTime();
      const daysLeft = Math.ceil((nextTime - todayTime) / DAY_MS);
      if (daysLeft > 0) {
        messages.push(`Next order ${daysLeft} day to go (${o.customer})`);
      }
      if (nextIso === tomorrow) {
        messages.push(`Reminder: ${o.customer} ka next order kal hai.`);
      }
    }
  }

  if (!messages.length) continue;

  const body = messages.join(" | ").slice(0, 240);
  for (let i = 0; i < tokens.length; i += 500) {
    const chunk = tokens.slice(i, i + 500);
    const res = await admin.messaging().sendEachForMulticast({
      tokens: chunk,
      notification: { title: "Store Helper Alert", body }
    });

    const invalidTokens = [];
    res.responses.forEach((r, idx) => {
      if (
        !r.success &&
        (r.error?.code === "messaging/registration-token-not-registered" ||
          r.error?.code === "messaging/invalid-registration-token")
      ) {
        invalidTokens.push(chunk[idx]);
      }
    });

    if (invalidTokens.length) {
      const cleaned = tokens.filter((t) => !invalidTokens.includes(t));
      await docSnap.ref.update({ fcmTokens: cleaned });
    }
  }
}
