// Phone push (Android app only). The app registers its Firebase token in the online database (push_devices) together with who you
// follow and your account character; the game server's push job then sends the notifications, even when the app is closed.
// In a normal browser none of this is available (the Account page says so).
import * as soc from './social.js?v=3';
import { addInbox } from './alerts.js?v=2';

const PN = () => { try { return window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform() ? window.Capacitor.Plugins.PushNotifications || null : null; } catch { return null; } };
export const available = () => !!PN();
export const status = { token: '', error: '', registered: false };
let ctxRef = null, wired = false;

export async function sync(ctx = ctxRef) {
  const st = soc.alertSettings(); if (!ctx || !st.on || !st.push || !status.token) return false;
  try {
    await ctx.rpc('register_push', { p_token: status.token, p_slug: st.passed ? soc.slugOf(soc.getAccount()) : '', p_follows: st.followLevels ? soc.follows().map((f) => f.slug) : [] });
    status.registered = true; status.error = ''; window.__pushOn = true; return true;
  } catch (e) { status.error = String(e.message || e).slice(0, 120); return false; }
}
export async function enable(ctx) {
  ctxRef = ctx; const p = PN(); if (!p) return 'unavailable';
  try {
    const r = await p.requestPermissions(); if (r.receive !== 'granted') { status.error = 'Notifications are blocked for this app (Android Settings > Apps > Runetism > Notifications).'; return 'denied'; }
    if (!wired) {
      wired = true;
      p.addListener('registration', (t) => { status.token = t.value; sync(); });
      p.addListener('registrationError', (e) => { status.error = 'Push setup failed: ' + (e && e.error ? e.error : 'unknown') + '. The app needs its Firebase file (google-services.json).'; });
      p.addListener('pushNotificationReceived', (n) => { if (n && n.body) addInbox(n.body); }); // app open: shown in the Account list
      soc.onChange(() => sync());
    }
    await p.register(); return 'ok';
  } catch (e) { status.error = String(e.message || e).slice(0, 120); return 'error'; }
}
export async function disable(ctx = ctxRef) {
  window.__pushOn = false; const t = status.token; status.registered = false;
  try { if (t && ctx) await ctx.rpc('unregister_push', { p_token: t }); } catch {}
  try { const p = PN(); if (p && p.unregister) await p.unregister(); } catch {}
}
export function init(ctx) { ctxRef = ctx; const st = soc.alertSettings(); if (available() && st.on && st.push) enable(ctx); }
