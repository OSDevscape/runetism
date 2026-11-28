package com.osdevscape.runetism;

import android.content.Context;
import android.webkit.JavascriptInterface;

/** The website code (inside the app) tells the widget which character to show: window.RunetismWidget.save(slug, name, url, key, skillsJson). */
public class WidgetBridge {
    private final Context context;

    public WidgetBridge(Context context) {
        this.context = context.getApplicationContext();
    }

    @JavascriptInterface
    public void save(String slug, String name, String url, String key, String skillsJson) {
        context.getSharedPreferences(SkillsWidget.PREFS, Context.MODE_PRIVATE).edit()
                .putString("slug", slug == null ? "" : slug)
                .putString("name", name == null ? "" : name)
                .putString("url", url == null ? "" : url)
                .putString("key", key == null ? "" : key)
                .putString("meta", skillsJson == null || skillsJson.length() == 0 ? "[]" : skillsJson)
                .apply();
        SkillsWidget.refresh(context);
    }
}
