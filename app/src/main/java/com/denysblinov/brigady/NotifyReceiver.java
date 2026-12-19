package com.denysblinov.brigady;

import android.app.AlarmManager;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** Shows due reminders, and sets the alarm again after a restart, an update or a change of the exact-alarm permission. */
public class NotifyReceiver extends BroadcastReceiver {
    static final String ACTION_FIRE = "com.denysblinov.brigady.FIRE";

    @Override
    public void onReceive(Context ctx, Intent intent) {
        String a = intent.getAction();
        if (ACTION_FIRE.equals(a)) {
            Notifier.fire(ctx);
        } else if (Intent.ACTION_BOOT_COMPLETED.equals(a)
                || Intent.ACTION_MY_PACKAGE_REPLACED.equals(a)
                || Intent.ACTION_TIME_CHANGED.equals(a)
                || Intent.ACTION_TIMEZONE_CHANGED.equals(a)
                || AlarmManager.ACTION_SCHEDULE_EXACT_ALARM_PERMISSION_STATE_CHANGED.equals(a)) {
            Notifier.fire(ctx);
        }
    }
}
