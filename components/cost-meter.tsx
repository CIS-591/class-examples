"use client";

import { CoinsIcon } from "lucide-react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

/** One commentator line's cost, and when it was sent and done (ms). */
export type MeterLine = {
  line: number;
  costUsd: number;
  sentAt: number;
  endedAt: number;
};

/** A broadcast: one game at 1x takes about 2 minutes. */
const BROADCAST_SECONDS = 120;

/** What the commentator has cost so far, and the projections. */
export function meterNumbers(lines: MeterLine[]) {
  const total = lines.reduce((sum, l) => sum + l.costUsd, 0);
  if (lines.length === 0)
    return { total, perLine: null, perBroadcast: null, perHour: null };
  const seconds = (lines.at(-1)!.endedAt - lines[0].sentAt) / 1000;
  const perSecond = seconds > 0 ? total / seconds : null;
  return {
    total,
    perLine: total / lines.length,
    perBroadcast: perSecond === null ? null : perSecond * BROADCAST_SECONDS,
    perHour: perSecond === null ? null : perSecond * 3600,
  };
}

/** $0.0042, $0.061, $1.84: more decimals for small amounts. */
export function usd(amount: number | null): string {
  if (amount === null) return "–";
  const digits = amount < 0.01 ? 4 : amount < 1 ? 3 : 2;
  return `$${amount.toFixed(digits)}`;
}

/**
 * The cost meter: what this broadcast's commentator costs at Google's list
 * price, from the usage the Live API sends after each line. Each viewer
 * opens their own live session, so these costs are per viewer.
 */
export function CostMeter({ lines }: { lines: MeterLine[] }) {
  const n = meterNumbers(lines);
  const rows: [string, string, string][] = [
    ["cost-total", "Cost so far this game", usd(n.total)],
    ["cost-line", "Cost per line", usd(n.perLine)],
    ["cost-broadcast", "Projected per 2-min broadcast", usd(n.perBroadcast)],
    ["cost-hour", "Projected per viewer-hour", usd(n.perHour)],
  ];
  return (
    <Card size="sm" data-testid="cost-meter">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-sm">
          <CoinsIcon className="size-4" />
          Cost meter
        </CardTitle>
        <CardDescription className="text-xs">
          {lines.length === 0
            ? "Shows the commentator's cost after its first line."
            : `${lines.length} line${lines.length === 1 ? "" : "s"} at Google's list price. Free on a free key.`}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
          {rows.map(([id, label, value]) => (
            <div key={id} className="contents">
              <dt className="text-muted-foreground">{label}</dt>
              <dd
                className="text-right font-mono tabular-nums"
                data-testid={id}
              >
                {value}
              </dd>
            </div>
          ))}
        </dl>
      </CardContent>
    </Card>
  );
}
