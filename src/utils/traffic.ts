export interface TrafficCycleDisplay {
  resetDay: number;
  /** 卡片行内紧凑提示，如 "每月1日重置"（静态重置日，不做跨时区猜测倒计时） */
  compactText: string;
  /** 详情页配额同行右侧极简周期文案，如 "每月1日重置" */
  inlineLabel: string;
  /** 悬停提示文案，如 "按月统计 · 每月1日重置" */
  summary: string;
}

// 与后端 computeUsedByType 保持一致，空或未知类型按 max 处理。
export interface TrafficDisplay {
  fraction: number;
  color: string;
  remainingLabel: string;
  detail: string;
  typeLabel: string;
  cycle?: TrafficCycleDisplay | null;
}

/**
 * 基于 CFSM 公开接口下发的 `reset_day`（1–31）生成静态重置日文案。
 * 不限流量（`trafficLimit <= 0`）或未设置重置日时返回 null，避免无意义展示与跨时区误差。
 */
export function resolveMonthlyTrafficCycleDisplay(
  resetDay: number | null | undefined,
  trafficLimit: number | null | undefined,
): TrafficCycleDisplay | null {
  if (!(typeof trafficLimit === "number" && Number.isFinite(trafficLimit) && trafficLimit > 0)) {
    return null;
  }
  if (typeof resetDay !== "number" || !Number.isFinite(resetDay)) return null;
  const day = Math.trunc(resetDay);
  if (day < 1 || day > 31) return null;

  const label = `每月${day}日重置`;
  return {
    resetDay: day,
    compactText: label,
    inlineLabel: label,
    summary: `按月统计 · ${label}`,
  };
}

function nonNegative(value: number): number {
  return Number.isFinite(value) && value > 0 ? value : 0;
}

/**
 * 按节点的 `traffic_limit_type` 从累计上/下行总量算出已用流量。默认(空/未知)为 "max",与后端一致。
 */
export function computeTrafficUsed(
  type: string | null | undefined,
  up: number,
  down: number,
): number {
  const safeUp = nonNegative(up);
  const safeDown = nonNegative(down);
  switch ((type ?? "").trim().toLowerCase()) {
    case "up":
      return safeUp;
    case "down":
      return safeDown;
    case "sum":
      return safeUp + safeDown;
    case "min":
      return Math.min(safeUp, safeDown);
    case "max":
    default:
      return Math.max(safeUp, safeDown);
  }
}

interface TrafficUsage {
  used: number;
  limit: number;
  unlimited: boolean;
  remaining: number;
  fraction: number;
}

// 首页卡片与实例详情共用同一归约口径。
export function resolveTrafficUsage(
  type: string | null | undefined,
  up: number,
  down: number,
  limit: number,
): TrafficUsage {
  const used = computeTrafficUsed(type, up, down);
  const unlimited = !(limit > 0);
  const remaining = unlimited ? 0 : Math.max(0, limit - used);
  const fraction = unlimited ? 0 : Math.max(0, Math.min(1, used / limit));
  return { used, limit, unlimited, remaining, fraction };
}

export function trafficTypeLabel(type: string | null | undefined): string {
  switch ((type ?? "").trim().toLowerCase()) {
    case "up":
      return "仅上行";
    case "down":
      return "仅下行";
    case "sum":
      return "上行+下行";
    case "min":
      return "上下取小";
    case "max":
    default:
      return "上下取大";
  }
}
