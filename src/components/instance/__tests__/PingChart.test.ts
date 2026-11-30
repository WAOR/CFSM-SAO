import { describe, expect, it } from "vitest";
import {
  resolvePingChartPointValue,
  summarizePingRecords,
} from "@/components/instance/PingChart";
import type { PingRecord } from "@/types/cfsm";

function record(
  time: string,
  value: number,
  count: number,
  loss: number,
): PingRecord {
  return { task_id: 1, client: "node-a", time: Date.parse(time), value, count, loss };
}

describe("summarizePingRecords", () => {
  it("weights aggregate latency and loss by the represented sample counts", () => {
    const summary = summarizePingRecords([
      record("2026-01-01T00:00:00Z", 10, 10, 0),
      record("2026-01-01T00:01:00Z", 100, 2, 50),
      record("2026-01-01T00:02:00Z", -1, 5, 100),
    ]);

    expect(summary).toMatchObject({
      latest: 100,
      min: 10,
      max: 100,
      p50: 10,
      total: 17,
      lost: 6,
    });
    expect(summary.avg).toBeCloseTo(200 / 11, 8);
    expect(summary.p99).toBeCloseTo(91, 8);
    expect(summary.loss).toBeCloseTo((6 / 17) * 100, 8);
  });
});

describe("resolvePingChartPointValue", () => {
  it("breaks only on full timeouts and keeps measured latency for partial loss", () => {
    expect(resolvePingChartPointValue({ value: -1, loss: 100 })).toBeNull();
    expect(resolvePingChartPointValue({ value: 0, loss: 100 })).toBeNull();
    // 部分丢包仍保留测得延迟，避免高丢包线路在无 0% 丢包样本时整条线隐身。
    expect(resolvePingChartPointValue({ value: 726, loss: 58.7 })).toBe(726);
    expect(resolvePingChartPointValue({ value: 52, loss: 20 })).toBe(52);
    expect(resolvePingChartPointValue({ value: 0, loss: 0 })).toBe(0);
  });
});
