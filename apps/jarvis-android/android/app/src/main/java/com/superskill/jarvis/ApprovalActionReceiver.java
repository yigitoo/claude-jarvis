package com.superskill.jarvis;

import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import org.json.JSONException;
import org.json.JSONObject;

/** Allow / Deny on an approval notification: POST /v1/approvals/:id with this device's token. */
public final class ApprovalActionReceiver extends BroadcastReceiver {
    private static final String ACTION = "com.superskill.jarvis.RESOLVE_APPROVAL";
    private static final String EXTRA_ID = "approvalId";
    private static final String EXTRA_DECISION = "decision";

    static PendingIntent intent(Context c, String approvalId, String decision) {
        Intent i = new Intent(c, ApprovalActionReceiver.class)
                .setAction(ACTION)
                .putExtra(EXTRA_ID, approvalId)
                .putExtra(EXTRA_DECISION, decision);
        int code = (approvalId + "|" + decision).hashCode();
        return PendingIntent.getBroadcast(c, code, i, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        if (!ACTION.equals(intent.getAction())) return;
        String id = intent.getStringExtra(EXTRA_ID);
        String decision = intent.getStringExtra(EXTRA_DECISION);
        if (id == null || !("allow".equals(decision) || "deny".equals(decision))) return;
        Context c = context.getApplicationContext();
        Notifier.annotateApproval(c, id, c.getString(R.string.approval_sending));
        PendingResult pending = goAsync();
        new Thread(() -> {
            try {
                resolve(c, id, decision);
            } finally {
                pending.finish();
            }
        }, "jarvis-approval").start();
    }

    private static void resolve(Context c, String id, String decision) {
        String failure;
        try {
            JSONObject body = new JSONObject().put("decision", decision);
            Api.Response r = Api.postJson(c, Routes.approval(id), body.toString());
            // 404: gone; 409: already answered elsewhere (or expired). Either way nothing to do here.
            if (r.ok() || r.status == 404 || r.status == 409) {
                Notifier.cancelApproval(c, id);
                return;
            }
            if (r.status == 401) {
                Notifier.cancelApproval(c, id);
                EventStreamService.onUnauthorized(c);
                return;
            }
            failure = "HTTP " + r.status;
        } catch (JSONException e) {
            failure = e.getMessage();
        } catch (java.io.IOException e) {
            failure = e.getMessage() == null ? e.getClass().getSimpleName() : e.getMessage();
        }
        Notifier.annotateApproval(c, id, c.getString(R.string.approval_failed, failure));
    }
}
