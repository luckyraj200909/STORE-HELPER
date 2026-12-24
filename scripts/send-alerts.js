import admin from "firebase-admin";

const serviceAccount = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT);
admin.initializeApp({ credential: admin.credential.cert(serviceAccount) });
const db = admin.firestore();

const today = new Date().toISOString().slice(0, 10);
const tomorrow = new Date(Date.now() + 86400000).toISOString().slice(0, 10);

const snap = await db.collection("store_helper_data").get();

for (const doc of snap.docs) {
  const data = doc.data();
  const tokens = Array.isArray(data.fcmTokens) ? data.fcmTokens : [];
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
        new Date(o.deliveredAt + "T00:00:00").getTime() +
        Number(o.nextOrderGapDays) * 86400000;
      const nextIso = new Date(nextTime).toISOString().slice(0, 10);
      const daysLeft = Math.ceil(
        (nextTime - new Date(today + "T00:00:00").getTime()) / 86400000
      );
      if (daysLeft > 0) {
        messages.push(`Next order ${daysLeft} day to go — get ready for next order (${o.customer})`);
      }
      if (nextIso === tomorrow) {
        messages.push(`Reminder: ${o.customer} ka next order kal hai.`);
      }
    }
  }

  if (messages.length) {
    await admin.messaging().sendEachForMulticast({
      tokens,
      notification: {
        title: "Store Helper Alert",
        body: messages.join(" | ").slice(0, 240)
      }
    });
  }
}
