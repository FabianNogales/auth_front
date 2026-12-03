import type { Metric } from "../../metrics/types/metric.ts";
import type { RoleChangeEvent } from "../services/experimentRoleService.ts";

export interface PhaseSlice {
  label: string;
  metrics: Metric[];
}

/**
 * `changes` viene MÁS RECIENTE PRIMERO (ver experimentRoleService.history).
 * Esta función devuelve fases en orden cronológico:
 *   [inicial] → [después del change 1] → [después del change 2] → …
 *
 * El label inicial se deduce del `removed` del primer change; si no hay
 * changes, se devuelve una sola fase con label 'inicial'.
 */
export function phaseSplit(
  metrics: Metric[],
  changes: RoleChangeEvent[],
): PhaseSlice[] {
  const sorted = [...metrics].sort((a, b) => a.id - b.id);
  const chronological = [...changes].sort(
    (a, b) =>
      Date.parse(a.created_at) - Date.parse(b.created_at) ||
      (a.payload.after_metric_id ?? 0) - (b.payload.after_metric_id ?? 0),
  );

  if (chronological.length === 0) {
    return [{ label: "inicial", metrics: sorted }];
  }

  const initialLabel = chronological[0].payload.removed?.[0] ?? "inicial";
  const phases: PhaseSlice[] = [];
  let cursor = 0;

  const watermarkOf = (change: RoleChangeEvent, fallback: number): number => {
    const watermark = change.payload.after_metric_id;
    return typeof watermark === "number" ? watermark : fallback;
  };

  for (let i = 0; i < chronological.length; i++) {
    const change = chronological[i];
    const watermark = watermarkOf(change, Number.MAX_SAFE_INTEGER);
    const label =
      i === 0 ? initialLabel : (change.payload.removed?.[0] ?? `fase ${i}`);
    const slice: Metric[] = [];
    while (cursor < sorted.length && sorted[cursor].id <= watermark) {
      slice.push(sorted[cursor]);
      cursor += 1;
    }
    phases.push({ label, metrics: slice });
  }

  if (cursor < sorted.length) {
    const last = chronological[chronological.length - 1];
    phases.push({
      label: last.payload.added?.[0] ?? "final",
      metrics: sorted.slice(cursor),
    });
  }

  return phases;
}
