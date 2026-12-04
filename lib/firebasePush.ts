"use client";

import { initializeApp, getApps, FirebaseApp } from "firebase/app";
import { getMessaging, getToken, onMessage, Messaging } from "firebase/messaging";
import api from "./api";

const FCM_TOKEN_STORAGE_KEY = "pc_fcm_token";

function getFirebaseConfig() {
  return {
    apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY || "AIzaSyBhEgY7vMhZftiUpZ0nRU7nZUOsjvbqWeA",
    authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN || "xovaar-8f806.firebaseapp.com",
    projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || "xovaar-8f806",
    storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET || "xovaar-8f806.firebasestorage.app",
    messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID || "759233479062",
    appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID || "1:759233479062:web:4102608d710757ee4eddb7",
  };
}

export function isFirebaseConfigured(): boolean {
  const cfg = getFirebaseConfig();
  const vapidKey =
    process.env.NEXT_PUBLIC_FIREBASE_VAPID_KEY ||
    "BPTnqhSrjWI_hVOwW1byFL7wn_559EuRir147jk5iZbgRxKMYgMdoY9N2WEuJeVxQ5CQlU6Z7bfOGZt-CgvmoGs";
  return Boolean(cfg.apiKey && cfg.projectId && cfg.messagingSenderId && cfg.appId && vapidKey);
}

export function isPushSupported(): boolean {
  return (
    typeof window !== "undefined" &&
    "Notification" in window &&
    "serviceWorker" in navigator
  );
}

export function getSavedFcmToken(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return localStorage.getItem(FCM_TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

/**
 * Update the PWA app icon notification badge count (App Badging API).
 */
export function setPwaAppBadge(count: number): void {
  if (typeof navigator === "undefined") return;
  try {
    const nav = navigator as Navigator & {
      setAppBadge?: (contents?: number) => Promise<void>;
      clearAppBadge?: () => Promise<void>;
    };
    if (count > 0 && typeof nav.setAppBadge === "function") {
      void nav.setAppBadge(count).catch(() => {});
    } else if (count <= 0 && typeof nav.clearAppBadge === "function") {
      void nav.clearAppBadge().catch(() => {});
    }
  } catch {
    // Unsupported browser/context
  }
}

function getFirebaseClientApp(): FirebaseApp {
  const existing = getApps();
  if (existing.length > 0) return existing[0];
  return initializeApp(getFirebaseConfig());
}

function getFirebaseMessaging(): Messaging | null {
  if (!isPushSupported() || !isFirebaseConfigured()) return null;
  const app = getFirebaseClientApp();
  return getMessaging(app);
}

/**
 * Request notification permission, register the Firebase Service Worker,
 * get an FCM token, and save it to the backend for this admin device.
 */
export async function enableAdminPushNotifications(): Promise<{
  ok: boolean;
  token?: string;
  reason?: string;
}> {
  if (!isPushSupported()) {
    return { ok: false, reason: "এই ব্রাউজারটি Push Notification সাপোর্ট করে না।" };
  }
  if (!isFirebaseConfigured()) {
    return { ok: false, reason: "Firebase কনফিগারেশন (.env) এখনো সেট করা হয়নি।" };
  }

  try {
    const permission = await Notification.requestPermission();
    if (permission !== "granted") {
      return { ok: false, reason: "ব্রাউজার থেকে Notification Permission অনুমোদন করা হয়নি।" };
    }

    const cfg = getFirebaseConfig();
    const params = new URLSearchParams({
      apiKey: cfg.apiKey,
      authDomain: cfg.authDomain,
      projectId: cfg.projectId,
      storageBucket: cfg.storageBucket,
      messagingSenderId: cfg.messagingSenderId,
      appId: cfg.appId,
    });

    const swRegistration = await navigator.serviceWorker.register(
      `/firebase-messaging-sw.js?${params.toString()}`
    );
    await navigator.serviceWorker.ready;

    const messaging = getFirebaseMessaging();
    if (!messaging) {
      return { ok: false, reason: "Firebase Messaging চালু করা যায়নি।" };
    }

    const vapidKey =
      process.env.NEXT_PUBLIC_FIREBASE_VAPID_KEY ||
      "BPTnqhSrjWI_hVOwW1byFL7wn_559EuRir147jk5iZbgRxKMYgMdoY9N2WEuJeVxQ5CQlU6Z7bfOGZt-CgvmoGs";
    const token = await getToken(messaging, {
      vapidKey,
      serviceWorkerRegistration: swRegistration,
    });

    if (!token) {
      return { ok: false, reason: "FCM Token পাওয়া যায়নি।" };
    }

    await api.post("/push/register", {
      token,
      deviceInfo: navigator.userAgent,
    });

    localStorage.setItem(FCM_TOKEN_STORAGE_KEY, token);
    return { ok: true, token };
  } catch (err: any) {
    console.error("[Firebase Push Enable Error]", err);
    return {
      ok: false,
      reason: err?.message || "Push Notification চালু করতে সমস্যা হয়েছে।",
    };
  }
}

/**
 * Unregister this device's FCM token from the backend.
 */
export async function disableAdminPushNotifications(): Promise<void> {
  const token = getSavedFcmToken();
  try {
    if (token) {
      await api.post("/push/unregister", { token });
    }
  } catch {
    // Ignore network errors on cleanup
  } finally {
    try {
      localStorage.removeItem(FCM_TOKEN_STORAGE_KEY);
    } catch {}
  }
}

/**
 * Clear PWA app icon badge and reset unread count on the backend.
 */
export async function resetPwaAppBadge(): Promise<void> {
  setPwaAppBadge(0);
  const token = getSavedFcmToken();
  try {
    await api.post("/push/reset-badge", { token });
  } catch {
    // Non-critical
  }
}

/**
 * Listen for foreground FCM messages (e.g. to sync app badge when socket isn't open).
 */
export function subscribeForegroundPush(
  onPayload: (payload: { badgeCount?: number; orderId?: string }) => void
): (() => void) | null {
  try {
    const messaging = getFirebaseMessaging();
    if (!messaging) return null;
    return onMessage(messaging, (payload) => {
      const data = payload.data || {};
      const badgeCount = data.badgeCount ? parseInt(data.badgeCount, 10) : undefined;
      if (typeof badgeCount === "number" && !isNaN(badgeCount)) {
        setPwaAppBadge(badgeCount);
      }
      if (
        typeof document !== "undefined" &&
        document.visibilityState !== "visible" &&
        Notification.permission === "granted" &&
        "serviceWorker" in navigator
      ) {
        const title = data.title || payload.notification?.title || "🛒 নতুন অর্ডার এসেছে!";
        const body = data.body || payload.notification?.body || "অর্ডারটি দেখতে ক্লিক করুন।";
        void navigator.serviceWorker.ready.then((reg) =>
          reg.showNotification(title, {
            body,
            icon: "/icon.png",
            badge: "/icon.png",
            tag: data.orderId ? `order-${data.orderId}` : "new-order",
            data: { url: data.url || "/admin/orders" },
          })
        );
      }
      onPayload({ badgeCount, orderId: data.orderId });
    });
  } catch {
    return null;
  }
}
