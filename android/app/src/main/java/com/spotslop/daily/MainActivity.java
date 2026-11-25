package com.spotslop.daily;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.view.Gravity;
import android.view.View;
import android.widget.Button;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import org.json.JSONArray;
import org.json.JSONObject;
import java.time.Instant;
import java.time.LocalDate;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public class MainActivity extends Activity {
    private static final int INK = Color.rgb(35, 37, 34);
    private static final int PAPER = Color.rgb(245, 242, 234);
    private static final int RUST = Color.rgb(164, 72, 50);
    private final ExecutorService worker = Executors.newFixedThreadPool(3);
    private final Handler handler = new Handler(Looper.getMainLooper());
    private final GameApi api = new GameApi();
    private SharedPreferences prefs;
    private LinearLayout page;
    private JSONObject attempt;
    private boolean busy;
    private boolean playing;
    private int reviewed;
    private int generation;
    private String error;
    private long serverMillis;
    private long receivedAt;
    private TextView countdown;

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        String originKey = android.util.Base64.encodeToString(BuildConfig.GAME_ORIGIN.getBytes(java.nio.charset.StandardCharsets.UTF_8), android.util.Base64.URL_SAFE | android.util.Base64.NO_WRAP);
        prefs = getSharedPreferences("daily-" + originKey, MODE_PRIVATE);
        if (!prefs.contains("player")) prefs.edit().putString("player", UUID.randomUUID().toString()).commit();
        if (state != null) {
            playing = state.getBoolean("playing");
            try {
                attempt = new JSONObject(state.getString("attempt", "{}"));
                if (!attempt.has("attemptId")) attempt = null;
                reviewed = state.getInt("reviewed");
                serverMillis = state.getLong("serverMillis");
                receivedAt = state.getLong("receivedAt");
            } catch (Exception ignored) { attempt = null; }
        }
        if (attempt == null) load(); else render();
        handler.post(tick);
    }

    @Override protected void onSaveInstanceState(Bundle state) {
        super.onSaveInstanceState(state);
        state.putBoolean("playing", playing);
        state.putInt("reviewed", reviewed);
        state.putLong("serverMillis", serverMillis);
        state.putLong("receivedAt", receivedAt);
        if (attempt != null) state.putString("attempt", attempt.toString());
    }

    @Override protected void onDestroy() {
        handler.removeCallbacksAndMessages(null);
        worker.shutdownNow();
        super.onDestroy();
    }

    private final Runnable tick = new Runnable() {
        @Override public void run() {
            if (countdown != null && attempt != null) {
                long seconds = Math.max(0, (Instant.parse(attempt.optString("resetsAt")).toEpochMilli()
                        - serverMillis - (SystemClock.elapsedRealtime() - receivedAt)) / 1000);
                countdown.setText(seconds == 0 ? "A new daily is ready. Tap below to play." : String.format(java.util.Locale.US,
                        "Next puzzle in %02d:%02d:%02d · midnight UTC", seconds / 3600, seconds / 60 % 60, seconds % 60));
            }
            handler.postDelayed(this, 1000);
        }
    };

    private void load() {
        request("/api/daily/start", new JSONObject(Map.of("playerId", prefs.getString("player", ""))), true);
    }

    private void request(String path, JSONObject body, boolean loading) {
        if (busy) return;
        busy = true;
        error = null;
        render();
        worker.execute(() -> {
            try {
                JSONObject next = api.post(path, body);
                runOnUiThread(() -> {
                    if (isDestroyed()) return;
                    attempt = next;
                    serverMillis = Instant.parse(next.optString("serverTime")).toEpochMilli();
                    receivedAt = SystemClock.elapsedRealtime();
                    int count = answers().length();
                    if (loading) reviewed = next.optBoolean("completed") ? count : Math.max(count - 1,
                            Math.min(count, prefs.getInt("reviewed:" + next.optString("attemptId"), 0)));
                    saveHistory();
                    busy = false;
                    render();
                });
            } catch (Exception failure) {
                runOnUiThread(() -> {
                    if (isDestroyed()) return;
                    busy = false;
                    error = "Couldn't connect to your puzzle. Check your connection and try again. Your recorded answers are safe.";
                    render();
                });
            }
        });
    }

    private JSONArray answers() { return attempt.optJSONArray("answers"); }

    private void saveHistory() {
        Map<String, Integer> history = history();
        String date = attempt.optString("date");
        if (attempt.optBoolean("completed")) history.put(date, attempt.optInt("correctCount"));
        else history.remove(date);
        String cutoff = LocalDate.parse(date).minusDays(365).toString();
        history.keySet().removeIf(day -> day.compareTo(cutoff) < 0);
        prefs.edit().putString("history", new JSONObject(history).toString()).apply();
    }

    private Map<String, Integer> history() {
        Map<String, Integer> history = new HashMap<>();
        try {
            JSONObject saved = new JSONObject(prefs.getString("history", "{}"));
            var keys = saved.keys();
            while (keys.hasNext()) {
                String date = keys.next();
                LocalDate.parse(date);
                int score = saved.getInt(date);
                if (score >= 0 && score <= 5) history.put(date, score);
            }
        } catch (Exception ignored) { /* Invalid local history never prevents play. */ }
        return history;
    }

    private void render() {
        generation++;
        countdown = null;
        ScrollView scroll = new ScrollView(this);
        scroll.setFillViewport(true);
        scroll.setBackgroundColor(PAPER);
        page = new LinearLayout(this);
        page.setOrientation(LinearLayout.VERTICAL);
        page.setPadding(dp(24), dp(20), dp(24), dp(28));
        scroll.addView(page);
        scroll.setOnApplyWindowInsetsListener((view, insets) -> {
            view.setPadding(insets.getSystemWindowInsetLeft(), insets.getSystemWindowInsetTop(),
                    insets.getSystemWindowInsetRight(), insets.getSystemWindowInsetBottom());
            return insets;
        });
        setContentView(scroll);
        text("SPOTSLOP   /   DAILY FIVE", 14, true);
        space(22);
        if (error != null) {
            text(error, 16, false);
            button(attempt == null ? "Try again" : "Refresh saved progress", () -> load());
            space(16);
        }
        if (attempt == null) {
            text("Trust your eyes?", 38, true);
            text("Five photos. Real or AI. A fresh puzzle every day.", 19, false);
            if (busy) text("Loading today's puzzle…", 16, false);
            return;
        }
        text(attempt.optString("date") + "  ·  One shared daily puzzle", 13, false);
        space(14);
        if (!playing) home();
        else if (answers().length() > reviewed) review(answers().optJSONObject(answers().length() - 1), true);
        else if (attempt.optBoolean("completed")) results();
        else puzzle();
        if (busy) text("Saving progress…", 14, false);
    }

    private void home() {
        text("Trust your\neyes?", 44, true);
        space(12);
        text("Five photos. Some real. Some AI.\nCan you tell the difference?", 21, false);
        space(20);
        text("01   Inspect each photo\n02   Make your call: real or AI\n03   See the evidence, then share your score", 16, false);
        space(20);
        button(attempt.optBoolean("completed") ? "See today's results" : answers().length() > 0 ? "Continue today's puzzle" : "Play today's puzzle",
                () -> { playing = true; render(); });
        text("No timer. No sign-up. Your first answer counts.", 14, false);
        space(24);
        stats();
        countdown = text("New puzzle at midnight UTC", 13, false);
        button("Check for a new daily", () -> load());
    }

    private void progress() {
        StringBuilder marks = new StringBuilder();
        for (int i = 0; i < attempt.optInt("totalRounds", 5); i++) {
            JSONObject answer = answers().optJSONObject(i);
            marks.append(answer == null ? "□ " : answer.optBoolean("correct") ? "■ " : "× ");
        }
        TextView row = text(marks.toString(), 28, true);
        row.setContentDescription(answers().length() + " of 5 photos answered, " + attempt.optInt("correctCount") + " correct");
    }

    private void puzzle() {
        JSONObject current = attempt.optJSONObject("current");
        if (current == null) return;
        progress();
        text("Photo " + (current.optInt("index") + 1) + " of 5", 28, true);
        text("Real moment or artificial image?", 16, false);
        Button real = new Button(this);
        Button ai = new Button(this);
        photo(current.optString("imageUrl"), "Today's mystery photo", () -> {
            real.setEnabled(!busy);
            ai.setEnabled(!busy);
        });
        configureButton(real, "Real photo", () -> answer(false));
        configureButton(ai, "AI-generated", () -> answer(true));
        real.setEnabled(false);
        ai.setEnabled(false);
        text("Tap the photo to inspect it. Choose below when ready.", 13, false);
    }

    private void answer(boolean guessedAi) {
        if (busy || answers().length() > reviewed) return;
        JSONObject current = attempt.optJSONObject("current");
        if (current == null) return;
        request("/api/daily/attempt/" + attempt.optString("attemptId") + "/answer",
                new JSONObject(Map.of("index", current.optInt("index"), "guessedAi", guessedAi)), false);
    }

    private void review(JSONObject reveal, boolean advancing) {
        text(reveal.optBoolean("correct") ? "Good eye." : "A convincing one.", 34, true);
        text("Photo " + (reveal.optInt("index") + 1) + " was " + (reveal.optBoolean("isAi") ? "AI-generated." : "a real photograph."), 18, false);
        text("You chose " + (reveal.optBoolean("guessedAi") ? "AI-generated" : "real photo") + ".", 14, false);
        photo(reveal.optString("realImageUrl"), "Real photograph", null);
        photo(reveal.optString("aiImageUrl"), "AI-generated comparison", null);
        text(reveal.optString("explanation"), 16, false);
        JSONObject note = reveal.optJSONObject("comparisonNote");
        if (note != null) {
            text(note.optString("title"), 20, true);
            JSONArray details = note.optJSONArray("details");
            if (details != null) for (int i = 0; i < details.length(); i++) text("• " + details.optString(i), 16, false);
        }
        String photographer = reveal.optString("photographer");
        if (!photographer.isEmpty()) text("Photo: " + photographer, 13, false);
        String source = reveal.optString("sourceUrl");
        if (source.startsWith("https://")) {
            TextView credit = text(source, 12, false);
            credit.setTextIsSelectable(true);
        }
        button(advancing ? attempt.optBoolean("completed") ? "See my results" : "Next photo" : "Back to results", () -> {
            reviewed = answers().length();
            prefs.edit().putInt("reviewed:" + attempt.optString("attemptId"), reviewed).apply();
            render();
        });
    }

    private void results() {
        text("Today's eye test.", 36, true);
        text(attempt.optInt("correctCount") + " / 5", 64, true);
        progress();
        text("Five calls made. Come back tomorrow for a fresh set.", 17, false);
        space(16);
        stats();
        button("Share my score", () -> {
            boolean[] correct = new boolean[answers().length()];
            for (int i = 0; i < correct.length; i++) correct[i] = answers().optJSONObject(i).optBoolean("correct");
            Intent share = new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT,
                    DailyStats.share(attempt.optString("date"), attempt.optInt("correctCount"), correct, BuildConfig.GAME_ORIGIN));
            startActivity(Intent.createChooser(share, "Share your daily result"));
        });
        countdown = text("Next puzzle at midnight UTC", 14, false);
        button("Check for a new daily", () -> load());
        space(18);
        text("Look again", 22, true);
        for (int i = 0; i < answers().length(); i++) {
            JSONObject reveal = answers().optJSONObject(i);
            button("Photo " + (i + 1) + (reveal.optBoolean("correct") ? " · Correct" : " · Missed"), () -> {
                generation++;
                countdown = null;
                page.removeAllViews();
                review(reveal, false);
                ((ScrollView) page.getParent()).smoothScrollTo(0, 0);
            });
        }
    }

    private void stats() {
        Map<String, Integer> history = history();
        text(DailyStats.streak(history, attempt.optString("date")) + " day streak    ·    " + history.size() + " played", 20, true);
        text("Completion streak · saved on this device · last 366 days", 12, false);
    }

    private void photo(String path, String label, Runnable ready) {
        text(label, 13, true);
        ImageView image = new ImageView(this);
        image.setAdjustViewBounds(true);
        image.setScaleType(ImageView.ScaleType.FIT_CENTER);
        image.setMinimumHeight(dp(180));
        image.setContentDescription(label + ". Tap to enlarge.");
        page.addView(image, new LinearLayout.LayoutParams(-1, dp(300)));
        TextView status = text("Loading photo…", 13, false);
        Button retry = button("Retry photo", () -> render());
        retry.setVisibility(View.GONE);
        int version = generation;
        worker.execute(() -> {
            try {
                var bitmap = api.image(path);
                runOnUiThread(() -> {
                    if (isDestroyed() || version != generation) return;
                    image.setImageBitmap(bitmap);
                    status.setVisibility(View.GONE);
                    image.setOnClickListener(view -> {
                        ImageView enlarged = new ImageView(this);
                        enlarged.setImageBitmap(bitmap);
                        enlarged.setAdjustViewBounds(true);
                        enlarged.setContentDescription(label);
                        ScrollView zoom = new ScrollView(this);
                        zoom.addView(enlarged);
                        new AlertDialog.Builder(this).setTitle(label).setView(zoom).setPositiveButton("Close", null).show();
                    });
                    if (ready != null) ready.run();
                });
            } catch (Exception failure) {
                runOnUiThread(() -> {
                    if (isDestroyed() || version != generation) return;
                    status.setText("Photo couldn't load. Check your connection, then retry.");
                    retry.setVisibility(View.VISIBLE);
                });
            }
        });
    }

    private TextView text(String value, int size, boolean bold) {
        TextView view = new TextView(this);
        view.setText(value);
        view.setTextSize(size);
        view.setTextColor(INK);
        view.setLineSpacing(dp(3), 1);
        if (bold) view.setTypeface(Typeface.DEFAULT, Typeface.BOLD);
        view.setPadding(0, dp(5), 0, dp(7));
        page.addView(view);
        return view;
    }

    private Button button(String label, Runnable action) {
        Button button = new Button(this);
        configureButton(button, label, action);
        return button;
    }

    private void configureButton(Button button, String label, Runnable action) {
        button.setText(label);
        button.setTextSize(16);
        button.setAllCaps(false);
        button.setTextColor(Color.WHITE);
        GradientDrawable background = new GradientDrawable();
        background.setColor(RUST);
        background.setCornerRadius(dp(8));
        button.setBackground(background);
        button.setPadding(dp(14), dp(12), dp(14), dp(12));
        button.setMinHeight(dp(52));
        button.setEnabled(!busy);
        button.setOnClickListener(view -> { if (!busy) action.run(); });
        LinearLayout.LayoutParams params = new LinearLayout.LayoutParams(-1, -2);
        params.setMargins(0, dp(6), 0, dp(6));
        page.addView(button, params);
    }

    private void space(int height) { View view = new View(this); page.addView(view, new LinearLayout.LayoutParams(1, dp(height))); }
    private int dp(int value) { return Math.round(value * getResources().getDisplayMetrics().density); }
}
