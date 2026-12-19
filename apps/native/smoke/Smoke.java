package app.bodycache.smoke;

import android.app.Instrumentation;
import android.app.UiAutomation;
import android.os.Bundle;
import android.os.SystemClock;
import android.view.accessibility.AccessibilityNodeInfo;
import java.util.ArrayList;
import java.util.List;

// Android instrumented black-box test. Only use a fresh emulator with synthetic data.
public final class Smoke extends Instrumentation {
    private String steps;
    private UiAutomation ui;

    @Override public void onCreate(Bundle args) {
        super.onCreate(args);
        steps = args.getString("steps");
        start();
    }

    private AccessibilityNodeInfo find(AccessibilityNodeInfo node, String label, List<String> seen) {
        if (node == null) return null;
        for (CharSequence field : new CharSequence[]{node.getContentDescription(),node.getText()}) {
            if (field == null || field.length()==0) continue;
            String value = field.toString();
            seen.add(value);
            if (label.equals(value) || (label.startsWith("~") && value.contains(label.substring(1))))
                return node;
        }
        for (int i=0; i<node.getChildCount(); i++) {
            AccessibilityNodeInfo match = find(node.getChild(i),label,seen);
            if (match!=null) return match;
        }
        return null;
    }

    private void runStep(String step) {
        String[] parts = step.split("=",2);
        String label = parts[0].replaceFirst("^\\?", "");
        List<String> seen = new ArrayList<>();
        long until = SystemClock.uptimeMillis() + 7000;
        while (SystemClock.uptimeMillis()<until) {
            seen.clear();
            AccessibilityNodeInfo n = find(ui.getRootInActiveWindow(),label,seen);
            if (n!=null) {
                if (step.startsWith("?")) return;
                if (parts.length==2) {
                    Bundle b = new Bundle();
                    b.putCharSequence(AccessibilityNodeInfo.ACTION_ARGUMENT_SET_TEXT_CHARSEQUENCE,parts[1]);
                    if (n.performAction(AccessibilityNodeInfo.ACTION_SET_TEXT,b)) return;
                } else {
                    while (n!=null && !n.isClickable()) n = n.getParent();
                    if (n!=null && n.isEnabled() && n.performAction(AccessibilityNodeInfo.ACTION_CLICK)) return;
                }
            }
            SystemClock.sleep(150);
        }
        throw new AssertionError(step+" unavailable: "+seen);
    }

    @Override public void onStart() {
        Bundle result = new Bundle();
        try {
            ui = getUiAutomation();
            for(String step: steps.split("[|]")) {
                runStep(step);
                SystemClock.sleep(330);
            }
            result.putString("result","PASS");
            finish(-1,result);
        } catch(Throwable failure) {
            result.putString("failure",failure.toString());
            finish(0,result);
        }
    }
}
