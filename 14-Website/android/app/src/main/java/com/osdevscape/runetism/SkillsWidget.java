package com.osdevscape.runetism;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.RectF;
import android.graphics.Typeface;
import android.os.Bundle;
import android.util.Base64;
import android.widget.RemoteViews;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.HashMap;
import java.util.TimeZone;
import java.util.Locale;
import java.util.Map;

/**
 * Home-screen widget: your character's skills as tiles, the same look as the website profile
 * (coloured top edge, pixel icon, skill name, big level, rank). Reads the public Hiscores database.
 * The grid is drawn into one picture sized to the widget, so resizing the widget shows more or fewer tiles.
 */
public class SkillsWidget extends AppWidgetProvider {
    static final String PREFS = "RunetismWidget";
    static final int COLS = 3;
    static final String ACTION_REFRESH = "com.osdevscape.runetism.WIDGET_REFRESH";
    private static final Object LOCK = new Object();

    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        refresh(context);
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        super.onReceive(context, intent);
        if (intent != null && ACTION_REFRESH.equals(intent.getAction())) refresh(context); // the refresh button: look for newer data
    }

    @Override
    public void onAppWidgetOptionsChanged(Context context, AppWidgetManager manager, int id, Bundle options) {
        refresh(context);
    }

    /** Redraw every widget instance (does the network work on a background thread). */
    public static void refresh(final Context context) {
        final Context app = context.getApplicationContext();
        new Thread(new Runnable() {
            @Override
            public void run() {
              synchronized (LOCK) { // one redraw at a time, so quick resizing can't pile up network calls
                AppWidgetManager mgr = AppWidgetManager.getInstance(app);
                int[] ids = mgr.getAppWidgetIds(new ComponentName(app, SkillsWidget.class));
                if (ids == null || ids.length == 0) return;
                SharedPreferences sp = app.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
                String slug = sp.getString("slug", "");
                String name = sp.getString("name", "");
                String url = sp.getString("url", "");
                String key = sp.getString("key", "");
                String metaJson = sp.getString("meta", "[]");
                String message = app.getString(R.string.widget_empty);
                JSONArray meta = new JSONArray();
                Map<String, int[]> mine = new HashMap<String, int[]>(); // skill -> {level, rank}
                Map<String, Long> xps = new HashMap<String, Long>();
                int total = 0;
                if (slug.length() > 0 && url.length() > 0 && key.length() > 0) {
                    try {
                        meta = new JSONArray(metaJson);
                        JSONArray rows;
                        try {
                            rows = fetch(url, key, "player_skills?player=eq." + URLEncoder.encode(slug, "UTF-8") + "&select=skill,level,xp");
                            sp.edit().putString("rows:" + slug, rows.toString()).apply();
                        } catch (Exception net) { // offline or a hiccup: show the last good data instead of an error
                            String old = sp.getString("rows:" + slug, "");
                            if (old.length() == 0) throw net;
                            rows = new JSONArray(old);
                        }
                        for (int i = 0; i < rows.length(); i++) {
                            JSONObject o = rows.getJSONObject(i);
                            int lv = o.optInt("level", 1);
                            total += lv;
                            long xpv = o.optLong("xp", 0);
                            mine.put(o.optString("skill"), new int[]{lv, 0, progress(lv, xpv)});
                            xps.put(o.optString("skill"), xpv);
                        }
                        try {
                            JSONArray pj = fetch(url, key, "players?slug=eq." + URLEncoder.encode(slug, "UTF-8") + "&select=updated_at");
                            if (pj.length() > 0) sp.edit().putString("upd:" + slug, pj.getJSONObject(0).optString("updated_at")).apply();
                        } catch (Exception ignore3) { }
                        if (rows.length() == 0) message = "No public skills found for " + slug + ".";
                        else message = null;
                    } catch (Exception e) {
                        message = "Could not load. Check your connection.";
                    }
                }
                String timeText = message == null ? niceTime(sp.getString("upd:" + slug, "")) : "";
                Intent again = new Intent(app, SkillsWidget.class);
                again.setAction(ACTION_REFRESH);
                PendingIntent refreshPi = PendingIntent.getBroadcast(app, 1, again, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
                Intent open = new Intent(app, MainActivity.class);
                PendingIntent pi = PendingIntent.getActivity(app, 0, open, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
                float density0 = app.getResources().getDisplayMetrics().density;
                float density = density0;
                for (int id : ids) {
                    Bundle opt = mgr.getAppWidgetOptions(id);
                    int wdp = opt != null ? opt.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 250) : 250;
                    int hdp = opt != null ? opt.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, 320) : 320;
                    float dn = density0;
                    while ((wdp * dn) * (hdp * dn) > 3000000f && dn > 1f) dn -= 0.25f; // keep the picture small enough for the launcher
                    int w = Math.max(200, Math.round(wdp * dn));
                    int h = Math.max(120, Math.round(hdp * dn));
                    density = dn;
                    // only as many tiles as fit, so rank lookups stay small
                    float pad = 8 * density, headH = 24 * density, gap = 6 * density;
                    float tileW = (w - pad * 2 - gap * (COLS - 1)) / COLS;
                    float tileH = Math.max(tileW * 0.62f, 56 * density);
                    int rowsFit = Math.max(1, (int) ((h - pad * 2 - headH + gap) / (tileH + gap)));
                    int shown = Math.min(meta.length(), rowsFit * COLS);
                    if (message == null) {
                        for (int i = 0; i < shown; i++) {
                            try {
                                String sid = meta.getJSONObject(i).optString("id");
                                int[] m = mine.get(sid);
                                Long xp = xps.get(sid);
                                if (m == null) { m = new int[]{1, 0, 0}; mine.put(sid, m); xp = 0L; }
                                if (m[1] == 0 && xp != null) {
                                    String ck = "rank:" + slug + ":" + sid + ":" + xp;
                                    int cached = sp.getInt(ck, 0);
                                    if (cached > 0) m[1] = cached;
                                    else {
                                        try {
                                            m[1] = 1 + count(url, key, "player_skills?skill=eq." + URLEncoder.encode(sid, "UTF-8") + "&xp=gt." + xp + "&select=player&limit=1");
                                            sp.edit().putInt(ck, m[1]).apply();
                                        } catch (Exception ignore2) { }
                                    }
                                }
                            } catch (Exception ignore) { }
                        }
                    }
                    String title = (name.length() > 0 ? name : slug.length() > 0 ? slug : app.getString(R.string.widget_title)) + (message == null ? "  ·  total " + total : "");
                    Bitmap bmp = draw(w, h, density, title, message, meta, mine, shown);
                    RemoteViews v = new RemoteViews(app.getPackageName(), R.layout.widget_skills);
                    v.setImageViewBitmap(R.id.widget_img, bmp);
                    v.setTextViewText(R.id.widget_time, timeText);
                    v.setOnClickPendingIntent(R.id.widget_refresh, refreshPi);
                    v.setOnClickPendingIntent(R.id.widget_root, pi);
                    mgr.updateAppWidget(id, v);
                }
              }
            }
        }).start();
    }

    private static Bitmap draw(int w, int h, float d, String title, String message, JSONArray meta, Map<String, int[]> mine, int shown) {
        Bitmap bmp = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888);
        Canvas c = new Canvas(bmp);
        Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        float pad = 8 * d, headH = 24 * d, gap = 6 * d;
        p.setColor(Color.parseColor("#E3B341"));
        p.setTypeface(Typeface.DEFAULT_BOLD);
        p.setTextSize(14 * d);
        c.drawText(ellipsize(title, p, w - pad * 2 - 118 * d), pad, pad + 14 * d, p);
        if (message != null) {
            p.setTypeface(Typeface.DEFAULT);
            p.setColor(Color.parseColor("#EADFC8"));
            p.setTextSize(12 * d);
            c.drawText(ellipsize(message, p, w - pad * 2), pad, pad + headH + 14 * d, p);
            return bmp;
        }
        float tileW = (w - pad * 2 - gap * (COLS - 1)) / COLS;
        int rows = Math.max(1, (shown + COLS - 1) / COLS);
        float tileH = (h - pad * 2 - headH - gap * (rows - 1)) / rows; // stretch the rows so the tiles fill the whole widget
        tileH = Math.max(tileH, 20 * d);
        Paint ico = new Paint();
        ico.setFilterBitmap(false); // crisp pixel art
        for (int i = 0; i < shown; i++) {
            try {
                JSONObject s = meta.getJSONObject(i);
                int[] m = mine.get(s.optString("id"));
                int lv = m != null ? m[0] : 1, rk = m != null ? m[1] : 0;
                int col = parseColor(s.optString("color"), "#c9a04a");
                float x = pad + (i % COLS) * (tileW + gap), y = pad + headH + (i / COLS) * (tileH + gap);
                RectF r = new RectF(x, y, x + tileW, y + tileH);
                p.setStyle(Paint.Style.FILL);
                p.setColor(Color.parseColor("#18130E"));
                c.drawRoundRect(r, 6 * d, 6 * d, p);
                p.setStyle(Paint.Style.STROKE);
                p.setStrokeWidth(d);
                p.setColor(Color.parseColor("#3A2E1E"));
                c.drawRoundRect(r, 6 * d, 6 * d, p);
                // the coloured bar along the bottom is progress to the next level
                int prog = m != null && m.length > 2 ? m[2] : 0;
                float barH = 5 * d;
                c.save();
                Path clip = new Path();
                clip.addRoundRect(r, 6 * d, 6 * d, Path.Direction.CW);
                c.clipPath(clip);
                p.setStyle(Paint.Style.FILL);
                p.setColor(Color.parseColor("#3A2E1E"));
                c.drawRect(x, y + tileH - barH, x + tileW, y + tileH, p);
                p.setColor(col);
                c.drawRect(x, y + tileH - barH, x + tileW * prog / 1000f, y + tileH, p);
                c.restore();
                Bitmap ib = icon(s.optString("icon"));
                float isz = Math.min(tileH * 0.34f, Math.min(tileW * 0.34f, 34 * d));
                if (ib != null) c.drawBitmap(ib, null, new RectF(x + (tileW - isz) / 2, y + 7 * d, x + (tileW + isz) / 2, y + 7 * d + isz), ico);
                p.setTextAlign(Paint.Align.CENTER);
                p.setTypeface(Typeface.DEFAULT_BOLD);
                p.setColor(Color.parseColor("#9A8B70"));
                p.setTextSize(8.5f * d);
                float cx = x + tileW / 2;
                c.drawText(ellipsize(s.optString("name").toUpperCase(Locale.ROOT), p, tileW - 6 * d), cx, y + 7 * d + isz + 10 * d, p);
                p.setColor(col);
                float lvSize = Math.min(tileH * 0.3f, 28 * d), rkSize = lvSize / 2; // rank is half the size of the level
                p.setTextSize(lvSize);
                c.drawText(String.valueOf(lv), cx, y + tileH - 8 * d - (rk > 0 ? rkSize + 2 * d : -2 * d), p);
                if (rk > 0) {
                    p.setTypeface(Typeface.DEFAULT_BOLD);
                    p.setColor(Color.parseColor("#9A8B70"));
                    p.setTextSize(rkSize);
                    c.drawText("#" + rk, cx, y + tileH - 8 * d, p);
                }
                p.setTextAlign(Paint.Align.LEFT);
            } catch (Exception ignore) { }
        }
        return bmp;
    }

    /** XP needed to reach a level (same table the game and website use). */
    private static long xpFor(int level) {
        double sum = 0;
        for (int l = 1; l < level; l++) sum += Math.floor(l + 300 * Math.pow(2, l / 7.0));
        return (long) Math.floor(sum / 4);
    }

    /** Progress through the current level, 0..1000 (1000 at level 99). */
    private static int progress(int level, long xp) {
        if (level >= 99) return 1000;
        long lo = xpFor(level), hi = xpFor(level + 1);
        if (hi <= lo) return 0;
        return (int) Math.max(0, Math.min(1000, (xp - lo) * 1000 / (hi - lo)));
    }

    /** "2026-11-25T22:00:00+00:00" -> "11:21 PM" (today) or "Nov 25 11:21 PM", in the phone's time zone. */
    private static String niceTime(String iso) {
        try {
            SimpleDateFormat in = new SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss", Locale.US);
            in.setTimeZone(TimeZone.getTimeZone("UTC"));
            Date t = in.parse(iso.substring(0, 19));
            SimpleDateFormat day = new SimpleDateFormat("yyyyMMdd", Locale.US);
            boolean today = day.format(t).equals(day.format(new Date()));
            return new SimpleDateFormat(today ? "h:mm a" : "MMM d h:mm a", Locale.getDefault()).format(t);
        } catch (Exception e) {
            return "";
        }
    }

    private static Bitmap icon(String dataUrl) {
        try {
            int i = dataUrl.indexOf("base64,");
            if (i < 0) return null;
            byte[] b = Base64.decode(dataUrl.substring(i + 7), Base64.DEFAULT);
            return BitmapFactory.decodeByteArray(b, 0, b.length);
        } catch (Exception e) {
            return null;
        }
    }

    private static int parseColor(String s, String fallback) {
        try { return Color.parseColor(s); } catch (Exception e) { return Color.parseColor(fallback); }
    }

    private static String ellipsize(String s, Paint p, float max) {
        if (p.measureText(s) <= max) return s;
        while (s.length() > 1 && p.measureText(s + "…") > max) s = s.substring(0, s.length() - 1);
        return s + "…";
    }

    private static String base(String base) {
        return base.replaceAll("/+$", "").replaceAll("/rest/v1$", "");
    }

    private static HttpURLConnection open(String b, String key, String path) throws Exception {
        HttpURLConnection c = (HttpURLConnection) new URL(base(b) + "/rest/v1/" + path).openConnection();
        c.setConnectTimeout(8000);
        c.setReadTimeout(8000);
        c.setRequestProperty("apikey", key);
        if (key.startsWith("eyJ")) c.setRequestProperty("Authorization", "Bearer " + key);
        return c;
    }

    private static JSONArray fetch(String b, String key, String path) throws Exception {
        HttpURLConnection c = open(b, key, path);
        BufferedReader in = new BufferedReader(new InputStreamReader(c.getInputStream(), "UTF-8"));
        StringBuilder sb = new StringBuilder();
        String line;
        while ((line = in.readLine()) != null) sb.append(line);
        in.close();
        c.disconnect();
        return new JSONArray(sb.toString());
    }

    /** How many rows match, read from the Content-Range header (for example 0-0 then a slash and the total). */
    private static int count(String b, String key, String path) throws Exception {
        HttpURLConnection c = open(b, key, path);
        c.setRequestProperty("Prefer", "count=exact");
        c.getResponseCode();
        String range = c.getHeaderField("Content-Range");
        c.disconnect();
        if (range == null || range.indexOf('/') < 0) return 0;
        try { return Integer.parseInt(range.substring(range.indexOf('/') + 1)); } catch (Exception e) { return 0; }
    }
}
