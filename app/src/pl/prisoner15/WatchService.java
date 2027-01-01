package pl.prisoner15;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.IBinder;
import java.io.IOException;
import java.util.Map;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Answers Calm Strength and Calm Run on the Garmin watch, only while "Garmin watch" is on in Setup. It gives out the plan the page left here
 * and keeps what the watch did until the page enters it: the rules live only in engine.js.
 */
public class WatchService extends Service {
    static final int PORT = 8918, ID = 18;
    private static final String CH = "watch";
    private static final Object LOCK = new Object();
    private WatchLink link;

    static SharedPreferences prefs(Context c) { return c.getSharedPreferences("watch", Context.MODE_PRIVATE); }
    static boolean on(Context c) { return prefs(c).getBoolean("on", false); }

    /** Starts or stops it as chosen in Setup. Allowed from the open app, after a restart of the phone and after an update. */
    static void apply(Context c) {
        Intent i = new Intent(c, WatchService.class);
        if (!on(c)) { c.stopService(i); return; }
        try { c.startForegroundService(i); } catch (RuntimeException e) { /* not now: the next opening of the app starts it */ }
    }

    static JSONArray inbox(Context c) { try { return new JSONArray(prefs(c).getString("inbox", "[]")); } catch (JSONException e) { return new JSONArray(); } }

    /** The page has entered the first n. */
    static void taken(Context c, int n) {
        synchronized (LOCK) {
            JSONArray a = inbox(c), b = new JSONArray();
            for (int i = n; i < a.length(); i++) b.put(a.opt(i));
            prefs(c).edit().putString("inbox", b.toString()).commit();
        }
    }

    private String done(Map<String, String> q) {
        synchronized (LOCK) {
            JSONArray a = inbox(this); String id = q.get("id");
            if (id == null || a.length() >= 200) return WatchLink.REFUSED;
            for (int i = 0; i < a.length(); i++) if (id.equals(a.optJSONObject(i).optString("id"))) return "{\"ok\":true}"; // asked again: the first answer was lost
            a.put(new JSONObject(q));
            if (!prefs(this).edit().putString("inbox", a.toString()).commit()) throw new RuntimeException("not saved");
        }
        if ("strength".equals(q.get("kind"))) try { // the evening reminder keeps quiet
            String d = java.time.LocalDate.ofEpochDay(Long.parseLong(q.get("day"))).toString(), last = Reminder.prefs(this).getString("last", "");
            if (d.compareTo(last) > 0) Reminder.prefs(this).edit().putString("last", d).apply();
        } catch (RuntimeException e) { /* no usable day */ }
        return "{\"ok\":true}";
    }

    private String plan() {
        try { return new JSONObject(prefs(this).getString("plan", "{}")).put("waiting", inbox(this).length()).toString(); } catch (JSONException e) { return "{}"; }
    }

    @Override public IBinder onBind(Intent i) { return null; }

    @Override public int onStartCommand(Intent in, int flags, int id) {
        NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        nm.createNotificationChannel(new NotificationChannel(CH, "Garmin watch", NotificationManager.IMPORTANCE_MIN));
        PendingIntent open = PendingIntent.getActivity(this, 8, new Intent(this, MainActivity.class), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        Notification n = new Notification.Builder(this, CH).setSmallIcon(R.drawable.ic_stat).setContentTitle("Ready for the watch").setContentIntent(open).setOngoing(true).build();
        if (Build.VERSION.SDK_INT >= 34) startForeground(ID, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE); else startForeground(ID, n);
        if (!on(this)) { stopSelf(); return START_NOT_STICKY; }
        if (link == null) try {
            link = new WatchLink(PORT) {
                @Override String answer(String path, Map<String, String> q, String key) { return path.equals("/plan") ? plan() : path.equals("/done") ? done(q) : null; }
            };
        } catch (IOException e) { stopSelf(); return START_NOT_STICKY; }
        return START_STICKY;
    }

    @Override public void onDestroy() { if (link != null) link.close(); super.onDestroy(); }
}
