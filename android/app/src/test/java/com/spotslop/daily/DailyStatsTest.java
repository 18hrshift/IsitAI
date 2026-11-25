package com.spotslop.daily;

import org.junit.Test;
import java.util.Map;
import static org.junit.Assert.*;

public class DailyStatsTest {
    @Test public void streakIncludesCompletedDaysEvenWithZeroCorrect() {
        assertEquals(3, DailyStats.streak(Map.of("2026-10-12", 5, "2026-10-13", 0, "2026-10-14", 2), "2026-10-14"));
    }
    @Test public void yesterdayKeepsStreakAliveUntilTodayIsPlayed() {
        assertEquals(1, DailyStats.streak(Map.of("2026-10-13", 3), "2026-10-14"));
        assertEquals(0, DailyStats.streak(Map.of("2026-10-12", 3), "2026-10-14"));
    }
    @Test public void streakCrossesYearBoundary() {
        assertEquals(2, DailyStats.streak(Map.of("2025-12-31", 4, "2026-01-01", 5), "2026-01-01"));
    }
    @Test public void shareContainsOnlyPublicScoreAndCorrectness() {
        assertEquals("SpotSlop Daily Five\n2026-10-14 · 2/3\n🟩⬜🟩\nhttps://game.example/daily",
                DailyStats.share("2026-10-14", 2, new boolean[]{true, false, true}, "https://game.example"));
    }
}
