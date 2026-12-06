import { describe, expect, it } from "vitest";
import { currentStreak, dailyQuests, longestStreak } from "../../src/stores/progress";

describe("play streaks", () => {
  it("counts back from today, or from yesterday until today is played", () => {
    expect(currentStreak([], 100)).toBe(0);
    expect(currentStreak([98, 99, 100], 100)).toBe(3);
    expect(currentStreak([97, 98, 99], 100)).toBe(3); // still alive: play today to keep it
    expect(currentStreak([96, 97, 98], 100)).toBe(0); // missed yesterday
    expect(currentStreak([90, 99, 100], 100)).toBe(2);
    expect(longestStreak([1, 2, 3, 7, 8])).toBe(3);
  });
});

describe("daily quests", () => {
  const log = (games: string[], scored = false, voted = false) => ({ dayLog: { day: 100, games, scored, voted } });
  it("tracks today's three quests", () => {
    const q = dailyQuests(log(["neon-tide"], true), 100);
    expect(q.map((x) => [x.id, x.done])).toEqual([["two-games", false], ["score", true], ["vote", false]]);
    expect(q[0].progress).toEqual([1, 2]);
    expect(dailyQuests(log(["neon-tide", "signal-lost"], true, true), 100).every((x) => x.done)).toBe(true);
  });
  it("starts fresh on a new day", () => {
    expect(dailyQuests(log(["neon-tide", "signal-lost"], true, true), 101).some((x) => x.done)).toBe(false);
    expect(dailyQuests({ dayLog: undefined as never }, 5).some((x) => x.done)).toBe(false);
  });
});
