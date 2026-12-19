package com.denysblinov.brigady;

import android.Manifest;
import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.os.Build;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Reminders. The page sends the full list of upcoming reminders as JSON; it is kept in
 * SharedPreferences and only the earliest one is set with AlarmManager. When it fires,
 * {@link NotifyReceiver} shows everything that is due and sets the next one.
 */
final class Notifier {
    static final String CHANNEL = "reminders";
    private static final String PREFS = "notifications";
    private static final String KEY_LIST = "list";
    /** A reminder missed by more than this (phone off) is dropped instead of shown late. */
    private static final long MAX_LATE = 3 * 60 * 60 * 1000L;

    private Notifier() {}

    static void store(Context ctx, String json) {
        ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString(KEY_LIST, json == null ? "[]" : json).apply();
        scheduleNext(ctx);
    }

    static void clear(Context ctx) {
        ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().clear().apply();
        AlarmManager am = ctx.getSystemService(AlarmManager.class);
        if (am != null) am.cancel(alarmIntent(ctx));
    }

    private static JSONArray list(SharedPreferences p) {
        try {
            return new JSONArray(p.getString(KEY_LIST, "[]"));
        } catch (JSONException e) {
            return new JSONArray();
        }
    }

    /** Shows reminders that are due, forgets old ones, and sets the alarm for the next one. */
    static synchronized void fire(Context ctx) {
        SharedPreferences p = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        JSONArray all = list(p), rest = new JSONArray();
        long now = System.currentTimeMillis();
        for (int i = 0; i < all.length(); i++) {
            JSONObject o = all.optJSONObject(i);
            if (o == null) continue;
            long at = o.optLong("at");
            if (at <= now + 30_000L) {
                if (now - at <= MAX_LATE) show(ctx, o.optString("id"), o.optString("title"), o.optString("text"));
            } else {
                rest.put(o);
            }
        }
        p.edit().putString(KEY_LIST, rest.toString()).apply();
        scheduleNext(ctx);
    }

    static synchronized void scheduleNext(Context ctx) {
        AlarmManager am = ctx.getSystemService(AlarmManager.class);
        if (am == null) return;
        PendingIntent pi = alarmIntent(ctx);
        am.cancel(pi);
        JSONArray all = list(ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE));
        long next = Long.MAX_VALUE;
        for (int i = 0; i < all.length(); i++) {
            JSONObject o = all.optJSONObject(i);
            if (o != null) next = Math.min(next, o.optLong("at", Long.MAX_VALUE));
        }
        if (next == Long.MAX_VALUE) return;
        next = Math.max(next, System.currentTimeMillis() + 1000L);
        try {
            if (canExact(ctx)) am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, next, pi);
            else am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, next, pi);
        } catch (SecurityException e) {
            am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, next, pi);
        }
    }

    static boolean canExact(Context ctx) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) return true;
        AlarmManager am = ctx.getSystemService(AlarmManager.class);
        return am != null && am.canScheduleExactAlarms();
    }

    private static PendingIntent alarmIntent(Context ctx) {
        Intent i = new Intent(ctx, NotifyReceiver.class).setAction(NotifyReceiver.ACTION_FIRE);
        return PendingIntent.getBroadcast(ctx, 1, i, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    static boolean allowed(Context ctx) {
        NotificationManager nm = ctx.getSystemService(NotificationManager.class);
        if (nm == null || !nm.areNotificationsEnabled()) return false;
        return Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU
                || ctx.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED;
    }

    static void ensureChannel(Context ctx) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager nm = ctx.getSystemService(NotificationManager.class);
        if (nm == null) return;
        NotificationChannel ch = new NotificationChannel(CHANNEL, ctx.getString(R.string.notif_channel), NotificationManager.IMPORTANCE_DEFAULT);
        ch.setDescription(ctx.getString(R.string.notif_channel_desc));
        nm.createNotificationChannel(ch);
    }

    @SuppressWarnings("deprecation")
    static void show(Context ctx, String id, String title, String text) {
        if (!allowed(ctx)) return;
        ensureChannel(ctx);
        NotificationManager nm = ctx.getSystemService(NotificationManager.class);
        if (nm == null) return;
        Intent open = new Intent(ctx, MainActivity.class).setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent pi = PendingIntent.getActivity(ctx, 0, open, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        Notification.Builder b = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                ? new Notification.Builder(ctx, CHANNEL)
                : new Notification.Builder(ctx).setPriority(Notification.PRIORITY_DEFAULT).setDefaults(Notification.DEFAULT_ALL);
        b.setSmallIcon(R.drawable.ic_stat_notify)
                .setColor(0xFF2F62F0)
                .setContentTitle(title)
                .setContentText(text)
                .setStyle(new Notification.BigTextStyle().bigText(text))
                .setContentIntent(pi)
                .setAutoCancel(true)
                .setCategory(Notification.CATEGORY_REMINDER);
        try {
            nm.notify(id == null ? 0 : id.hashCode(), b.build());
        } catch (SecurityException ignored) {
            // Permission was withdrawn between the check and the call.
        }
    }
}
