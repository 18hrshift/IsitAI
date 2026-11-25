package com.spotslop.daily;

import java.time.LocalDate;
import java.util.Map;

final class DailyStats {
    static int streak(Map<String, Integer> history, String serverDate) {
        LocalDate cursor = LocalDate.parse(serverDate);
        if (!history.containsKey(cursor.toString())) cursor = cursor.minusDays(1);
        int count = 0;
        while (history.containsKey(cursor.toString())) {
            count++;
            cursor = cursor.minusDays(1);
        }
        return count;
    }

    static String share(String date, int score, boolean[] answers, String origin) {
        StringBuilder marks = new StringBuilder();
        for (boolean correct : answers) marks.append(correct ? "🟩" : "⬜");
        return "SpotSlop Daily Five\n" + date + " · " + score + "/" + answers.length
                + "\n" + marks + "\n" + origin + "/daily";
    }
}
