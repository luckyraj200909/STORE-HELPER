importScripts("https://www.gstatic.com/firebasejs/10.12.2/firebase-app-compat.js");
importScripts("https://www.gstatic.com/firebasejs/10.12.2/firebase-messaging-compat.js");

firebase.initializeApp({
  apiKey: "AIzaSyBYU_XJ0d5WviNN1w81o24SGPEDHGtZtyI",
  projectId: "shopledger-2ce4d",
  messagingSenderId: "354486065944",
  appId: "1:354486065944:web:4228413a94d789245edc6d"
});

const messaging = firebase.messaging();

messaging.onBackgroundMessage((payload) => {
  const title = payload.notification?.title || "Store Helper";
  const body = payload.notification?.body || "Reminder alert";
  self.registration.showNotification(title, {
    body,
    icon: "./icon-192.png"
  });
});
