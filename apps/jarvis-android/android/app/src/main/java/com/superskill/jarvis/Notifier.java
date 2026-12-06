package com.superskill.jarvis;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.graphics.drawable.Icon;
import android.service.notification.StatusBarNotification;
import java.util.HashSet;
import java.util.Set;

/** Every notification the shell posts. Tags carry the approval / task id. */
final class Notifier {
    private Notifier() {}

    static final String CH_APPROVALS = "approvals";
    static final String CH_TASKS = "tasks";
    static final String CH_CONNECTION = "connection";
    static final String CH_ACCOUNT = "account";

    static final int ID_SERVICE = 1;
    static final int ID_UNPAIRED = 2;
    static final int ID_APPROVAL = 100;
    static final int ID_TASK = 200;

    static final String EXTRA_ROUTE = "com.superskill.jarvis.ROUTE";
    static final String ACTION_OPEN_SCREEN = "com.superskill.jarvis.OPEN_SCREEN";

    private static final int BODY_MAX_CHARS = 600;

    private static NotificationManager nm(Context c) {
        return c.getSystemService(NotificationManager.class);
    }

    static void ensureChannels(Context c) {
        NotificationManager nm = nm(c);
        NotificationChannel approvals = new NotificationChannel(CH_APPROVALS, c.getString(R.string.channel_approvals), NotificationManager.IMPORTANCE_HIGH);
        approvals.setDescription(c.getString(R.string.channel_approvals_desc));
        approvals.enableVibration(true);
        NotificationChannel tasks = new NotificationChannel(CH_TASKS, c.getString(R.string.channel_tasks), NotificationManager.IMPORTANCE_DEFAULT);
        tasks.setDescription(c.getString(R.string.channel_tasks_desc));
        NotificationChannel connection = new NotificationChannel(CH_CONNECTION, c.getString(R.string.channel_connection), NotificationManager.IMPORTANCE_MIN);
        connection.setDescription(c.getString(R.string.channel_connection_desc));
        connection.setShowBadge(false);
        NotificationChannel account = new NotificationChannel(CH_ACCOUNT, c.getString(R.string.channel_account), NotificationManager.IMPORTANCE_DEFAULT);
        nm.createNotificationChannel(approvals);
        nm.createNotificationChannel(tasks);
        nm.createNotificationChannel(connection);
        nm.createNotificationChannel(account);
    }

    /** Opens the app on one of its screens (Routes.SCREEN_*). */
    static PendingIntent openScreen(Context c, String route, int requestCode) {
        Intent i = new Intent(c, MainActivity.class)
                .setAction(ACTION_OPEN_SCREEN)
                .putExtra(EXTRA_ROUTE, route)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        return PendingIntent.getActivity(c, requestCode, i, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    private static Notification.Builder base(Context c, String channel) {
        return new Notification.Builder(c, channel)
                .setSmallIcon(R.drawable.ic_notification)
                .setColor(c.getColor(R.color.jarvis_accent))
                .setShowWhen(true);
    }

    static Notification connection(Context c, int stateRes) {
        return base(c, CH_CONNECTION)
                .setContentTitle(c.getString(stateRes, Prefs.computerName(c)))
                .setContentText(c.getString(R.string.conn_text))
                .setContentIntent(openScreen(c, "/", ID_SERVICE))
                .setOngoing(true)
                .setShowWhen(false)
                .setCategory(Notification.CATEGORY_SERVICE)
                .build();
    }

    private static String riskLabel(Context c, String risk) {
        if ("high".equals(risk)) return c.getString(R.string.risk_high);
        if ("medium".equals(risk)) return c.getString(R.string.risk_medium);
        return c.getString(R.string.risk_low);
    }

    /** `note` replaces the action hint (e.g. "Sending…" or a failure); null for the request itself. */
    static void approval(Context c, String id, String risk, String summary, String tool, long expiresAtMs, String note) {
        String title = c.getString(R.string.approval_title, riskLabel(c, risk));
        StringBuilder body = new StringBuilder(Text.clip(summary, BODY_MAX_CHARS));
        if (note != null) body.append("\n").append(note);
        else if (!EventRules.canAllowFromNotification(risk)) body.append("\n").append(c.getString(R.string.approval_high_hint));
        int code = (id.hashCode() & 0x0fffffff);
        Notification publicVersion = base(c, CH_APPROVALS).setContentTitle(title).build();
        Notification.Builder b = base(c, CH_APPROVALS)
                .setContentTitle(title)
                .setContentText(Text.clip(summary, 140))
                .setSubText(tool)
                .setStyle(new Notification.BigTextStyle().bigText(body.toString()))
                .setContentIntent(openScreen(c, Routes.SCREEN_APPROVALS, code))
                .setCategory(Notification.CATEGORY_REMINDER)
                .setVisibility(Notification.VISIBILITY_PRIVATE)
                .setPublicVersion(publicVersion)
                .setOnlyAlertOnce(true)
                .setAutoCancel(true);
        long left = expiresAtMs - System.currentTimeMillis();
        if (left > 0) b.setTimeoutAfter(left);
        if (note == null || !note.equals(c.getString(R.string.approval_sending))) {
            b.addAction(new Notification.Action.Builder(Icon.createWithResource(c, R.drawable.ic_close),
                    c.getString(R.string.action_deny), ApprovalActionReceiver.intent(c, id, "deny")).build());
            if (EventRules.canAllowFromNotification(risk)) {
                b.addAction(new Notification.Action.Builder(Icon.createWithResource(c, R.drawable.ic_check),
                        c.getString(R.string.action_allow), ApprovalActionReceiver.intent(c, id, "allow")).build());
            }
        }
        b.setExtras(approvalExtras(id, risk, summary, tool, expiresAtMs));
        nm(c).notify(id, ID_APPROVAL, b.build());
    }

    private static android.os.Bundle approvalExtras(String id, String risk, String summary, String tool, long expiresAtMs) {
        android.os.Bundle x = new android.os.Bundle();
        x.putString("jarvis.approvalId", id);
        x.putString("jarvis.risk", risk);
        x.putString("jarvis.summary", summary);
        x.putString("jarvis.tool", tool);
        x.putLong("jarvis.expiresAt", expiresAtMs);
        return x;
    }

    /** Re-post an active approval notification with a note (keeps its text from the extras). */
    static boolean annotateApproval(Context c, String id, String note) {
        for (StatusBarNotification s : nm(c).getActiveNotifications()) {
            if (s.getId() != ID_APPROVAL || !id.equals(s.getTag())) continue;
            android.os.Bundle x = s.getNotification().extras;
            approval(c, id, x.getString("jarvis.risk"), x.getString("jarvis.summary", ""), x.getString("jarvis.tool", ""),
                    x.getLong("jarvis.expiresAt"), note);
            return true;
        }
        return false;
    }

    /** A task deleted for good: its "done" notification would open a chat that no longer exists. */
    static void cancelTask(Context c, String id) {
        nm(c).cancel(id, ID_TASK);
    }

    static void cancelApproval(Context c, String id) {
        nm(c).cancel(id, ID_APPROVAL);
    }

    static Set<String> activeApprovalIds(Context c) {
        Set<String> ids = new HashSet<>();
        for (StatusBarNotification s : nm(c).getActiveNotifications()) {
            if (s.getId() == ID_APPROVAL && s.getTag() != null) ids.add(s.getTag());
        }
        return ids;
    }

    static void task(Context c, String id, String status, String title, String result, String error) {
        int titleRes = "succeeded".equals(status) ? R.string.task_succeeded
                : "failed".equals(status) ? R.string.task_failed : R.string.task_cancelled;
        String body = result != null && !result.isEmpty() ? Text.speakable(result) : (error == null ? "" : error);
        body = Text.clip(body, BODY_MAX_CHARS);
        Notification.Builder b = base(c, CH_TASKS)
                .setContentTitle(c.getString(titleRes, title))
                .setContentIntent(openScreen(c, Routes.taskScreen(id), id.hashCode() & 0x0fffffff | 0x10000000))
                .setVisibility(Notification.VISIBILITY_PRIVATE)
                .setCategory(Notification.CATEGORY_STATUS)
                .setAutoCancel(true);
        if (!body.isEmpty()) b.setContentText(body).setStyle(new Notification.BigTextStyle().bigText(body));
        nm(c).notify(id, ID_TASK, b.build());
    }

    static void unpaired(Context c) {
        nm(c).notify(ID_UNPAIRED, base(c, CH_ACCOUNT)
                .setContentTitle(c.getString(R.string.paired_lost_title))
                .setContentText(c.getString(R.string.paired_lost_body))
                .setContentIntent(openScreen(c, "/", ID_UNPAIRED))
                .setAutoCancel(true)
                .build());
    }

    /** After unpairing: nothing from the old pairing stays actionable. */
    static void cancelContent(Context c) {
        for (StatusBarNotification s : nm(c).getActiveNotifications()) {
            if (s.getId() == ID_APPROVAL || s.getId() == ID_TASK) nm(c).cancel(s.getTag(), s.getId());
        }
    }
}
