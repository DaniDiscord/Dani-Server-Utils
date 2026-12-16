import { expect, spyOn, test } from "bun:test";
import { AutoSlowModel } from "../src/models/AutoSlow";
import { AutoSlowUtility } from "../src/utilities/autoSlow";

type Send = (second: number, messages?: number) => number;

function replay(
  traffic: (send: Send) => void,
  { min = 1, max = 300, minFrequency = 0.25, maxFrequency = 10 } = {},
) {
  const autoSlow = new AutoSlowUtility();
  autoSlow.setAutoSlowParams({
    min,
    max,
    targetMsgsPerSec: minFrequency,
    maxMsgsPerSec: maxFrequency,
    enabled: true,
  });
  const channel = {
    rateLimitPerUser: min,
    setRateLimitPerUser(seconds: number) {
      this.rateLimitPerUser = seconds;
    },
  };
  const checks: { second: number; messagesPerSecond: number; slow: number }[] = [];
  const clock = spyOn(Date, "now");
  try {
    traffic((second, messages = 1) => {
      clock.mockReturnValue(second * 1000);
      for (let i = 0; i < messages; i++) {
        const previousCheck = autoSlow.lastSlowSet;
        autoSlow.messageSent();
        autoSlow.setOptimalSlowMode(channel);
        if (autoSlow.lastSlowSet !== previousCheck) {
          checks.push({
            second,
            messagesPerSecond: autoSlow.lastMeasuredRate,
            slow: channel.rateLimitPerUser,
          });
        }
      }
      return channel.rateLimitPerUser;
    });
  } finally {
    clock.mockRestore();
  }

  if (process.env.AUTOSLOW_TRACE) console.table(checks);
  return checks;
}

function repeatPattern(pattern: number[], repeats: number) {
  return (send: Send) => {
    let second = 0;
    for (let i = 0; i < repeats; i++) {
      for (const count of pattern) {
        send(second, count);
        second += 5;
      }
    }
  };
}

test("even an unchanged check waits 15s and then needs another message", () => {
  const checks = replay((send) => {
    send(0);
    send(5, 25);
    send(10, 25);
    send(14.999);
    send(15);
    send(150);
  });
  expect(checks.map(({ second }) => second)).toEqual([0, 15, 150]);
  expect(checks[1].slow).toBeGreaterThan(1);
  expect(checks[2].slow).toBe(1);
});

test("one message every four seconds stays at the minimum", () => {
  const checks = replay((send) => {
    for (let t = 0; t <= 240; t += 4) send(t);
  });
  expect(checks.at(-1)?.messagesPerSecond).toBe(0.25);
  expect(checks.every(({ slow }) => slow === 1)).toBe(true);
});

test.each([
  [1, 24],
  [4, 116],
  [7, 208],
  [10, 300],
  [12, 300],
])("%i sustained messages/s settles at %is", (rate, expected) => {
  const checks = replay(repeatPattern([rate * 5], 60));
  const settled = checks.filter(({ second }) => second >= 120);
  expect(settled.length).toBeGreaterThan(1);
  expect(settled.every(({ slow }) => slow === expected)).toBe(true);
});

test("a small excess stays stable regardless of burst timing", () => {
  const early = replay(repeatPattern([2, 1, 1], 40));
  const late = replay(repeatPattern([1, 1, 2], 40));
  expect(early).toEqual(late);
  expect(early.at(-1)?.slow).toBe(2);
  expect(early.every(({ slow }) => slow <= 2)).toBe(true);
});

test("a two-minute surge ramps up and winds down gradually", () => {
  const checks = replay((send) => {
    for (let t = 0; t < 120; t++) send(t, 10);
    for (let t = 120; t <= 270; t++) send(t);
  });
  const at = (time: number) => checks.find(({ second }) => second === time)?.slow;
  expect(at(15)).toBe(32);
  expect(at(60)).toBe(147);
  expect(at(120)).toBe(300);
  expect(at(180)).toBe(162);
  expect(at(270)).toBe(24);
});

test("a short burst has a limited effect and expires", () => {
  const checks = replay((send) => {
    send(0, 50);
    for (let t = 15; t <= 150; t += 15) send(t);
  });
  expect(Math.max(...checks.map(({ slow }) => slow))).toBeLessThan(10);
  expect(checks.at(-2)?.messagesPerSecond).toBeLessThan(0.25);
  expect(checks.at(-1)?.slow).toBe(1);
});

test("the same average selects the same slowmode on the way up and down", () => {
  const checks = replay(
    (send) => {
      for (let t = 0; t < 120; t++) send(t, 5);
      for (let t = 120; t <= 240; t++) send(t);
    },
    { min: 5, max: 65, minFrequency: 1, maxFrequency: 5 },
  );
  expect(checks.find(({ second }) => second === 60)?.slow).toBe(28);
  expect(checks.find(({ second }) => second === 195)?.slow).toBe(28);
  expect(checks.at(-1)?.slow).toBe(5);
});

test.each([
  [0.4, 5],
  [1, 5],
  [2, 20],
  [3, 35],
  [4, 50],
  [5, 65],
  [6, 65],
])("custom range maps %f msg/s to %is", (rate, expected) => {
  const settings = { min: 5, max: 65, minFrequency: 1, maxFrequency: 5 };
  const checks = replay(repeatPattern([rate * 5], 25), settings);
  expect(checks.at(-1)?.slow).toBe(expected);
});

test("saved channels keep their frequency when loaded without an upper endpoint", () => {
  const original = { min: 3, max: 90, targetMsgsPerSec: 0.5, enabled: true };
  const autoSlow = new AutoSlowUtility();
  autoSlow.setAutoSlowParams(AutoSlowModel.hydrate(original));
  expect(autoSlow.minMsgsPerSec).toBe(0.5);
  expect(autoSlow.maxMsgsPerSec).toBe(10);
  autoSlow.setAutoSlowParams(
    AutoSlowModel.hydrate({ ...original, targetMsgsPerSec: 12 }),
  );
  expect(autoSlow.maxMsgsPerSec).toBeGreaterThan(12);
});

test("two people retrying every 5s stay close to their posting interval", () => {
  const checks = replay((send) => {
    let slow = 1;
    let nextAllowed = 0;
    for (let t = 0; t <= 600; t += 5) {
      if (t < nextAllowed) continue;
      nextAllowed = t + slow;
      slow = send(t, 2);
    }
  });
  expect(checks.some(({ slow }) => slow >= 5)).toBe(true);
  expect(checks.every(({ slow }) => slow <= 6)).toBe(true);
});
