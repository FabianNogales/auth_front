import type { Metric } from "../../metrics/types/metric.ts";
import { mechanismLabel } from "../constants/experiments.ts";
import type { RoleChangeEvent } from "../services/experimentRoleService.ts";
import type { Experiment } from "../types/experiment.ts";

export interface PrivilegeCell {
  accepted: number;
  rejected: number;
  codes: number[];
  samples: Metric[];
}
export interface PrivilegeRow {
  mechanism: string;
  label: string;
  before: PrivilegeCell;
  after: PrivilegeCell;
  firstAfter: string;
}

const emptyCell = (): PrivilegeCell => ({
  accepted: 0,
  rejected: 0,
  codes: [],
  samples: [],
});

function add(cell: PrivilegeCell, metric: Metric): void {
  cell.samples.push(metric);
  if (metric.http_status >= 200 && metric.http_status < 300) cell.accepted += 1;
  else if (metric.http_status >= 400) cell.rejected += 1;
  if (!cell.codes.includes(metric.http_status))
    cell.codes.push(metric.http_status);
}

function firstAfter(row: Pick<PrivilegeRow, "before" | "after">): string {
  const lastBefore = row.before.samples.at(-1);
  const first = row.after.samples[0];
  if (!lastBefore || !first)
    return "Faltan solicitudes antes o después del cambio";
  return lastBefore.http_status === first.http_status
    ? `Sin cambio en la primera solicitud posterior (HTTP ${first.http_status})`
    : `Cambió en la primera solicitud posterior: HTTP ${lastBefore.http_status} → ${first.http_status}`;
}

/**
 * Separa las métricas de cada experimento en antes/después de su cambio de rol
 * más reciente. `changes` viene con el más reciente primero (experimentRoleService.history).
 * Agrupa por el mecanismo del experimento: las métricas viejas pueden traer 'none'.
 */
export function privilegeRows(
  items: {
    experiment: Experiment;
    metrics: Metric[];
    changes: RoleChangeEvent[];
  }[],
): PrivilegeRow[] {
  const rows = new Map<
    string,
    Pick<PrivilegeRow, "mechanism" | "label" | "before" | "after">
  >();
  for (const { experiment, metrics, changes } of items) {
    const change = changes[0];
    if (!change) continue;
    const watermark = change.payload.after_metric_id;
    const changedAt = Date.parse(change.created_at);
    const row = rows.get(experiment.mechanism) ?? {
      mechanism: experiment.mechanism,
      label: mechanismLabel(experiment.mechanism),
      before: emptyCell(),
      after: emptyCell(),
    };
    for (const metric of [...metrics].sort((a, b) => a.id - b.id)) {
      const isAfter =
        typeof watermark === "number"
          ? metric.id > watermark
          : Date.parse(metric.occurred_at) >= changedAt;
      add(isAfter ? row.after : row.before, metric);
    }
    rows.set(experiment.mechanism, row);
  }
  return [...rows.values()].map((row) => ({
    ...row,
    firstAfter: firstAfter(row),
  }));
}

// === Extensión Sprint 3: comparación multi-fase ===

export interface MultiPhaseCell {
  label: string;
  cell: PrivilegeCell;
}

export interface MultiPhaseRow {
  experimentId: number;
  mechanism: string;
  rowLabel: string;
  phases: MultiPhaseCell[];
  differences: string;
}

function summarizeDifferences(phases: MultiPhaseCell[]): string {
  if (phases.length < 2) return "Sin cambios de rol registrados";
  return phases
    .map(
      (phase) =>
        `${phase.label}: ${phase.cell.accepted}✓ ${phase.cell.rejected}✗`,
    )
    .join(" → ");
}

export function privilegeRowsMultiPhase(
  sources: {
    experiment: Experiment;
    metrics: Metric[];
    changes: RoleChangeEvent[];
  }[],
): MultiPhaseRow[] {
  return sources.flatMap(({ experiment, metrics, changes }) => {
    if (changes.length === 0) return [];

    const chronological = [...changes].sort(
      (a, b) =>
        Date.parse(a.created_at) - Date.parse(b.created_at) ||
        (a.payload.after_metric_id ?? 0) - (b.payload.after_metric_id ?? 0),
    );
    const sortedMetrics = [...metrics].sort((a, b) => a.id - b.id);
    const initialLabel = chronological[0].payload.removed?.[0] ?? "inicial";

    const phases: MultiPhaseCell[] = [];
    let cursor = 0;

    for (let i = 0; i < chronological.length; i++) {
      const change = chronological[i];
      const watermark =
        typeof change.payload.after_metric_id === "number"
          ? change.payload.after_metric_id
          : Number.MAX_SAFE_INTEGER;
      const label =
        i === 0 ? initialLabel : (change.payload.removed?.[0] ?? `fase ${i}`);
      const cell = emptyCell();
      while (
        cursor < sortedMetrics.length &&
        sortedMetrics[cursor].id <= watermark
      ) {
        add(cell, sortedMetrics[cursor]);
        cursor += 1;
      }
      phases.push({ label, cell });
    }

    if (cursor < sortedMetrics.length) {
      const last = chronological[chronological.length - 1];
      const cell = emptyCell();
      for (let i = cursor; i < sortedMetrics.length; i++)
        add(cell, sortedMetrics[i]);
      phases.push({ label: last.payload.added?.[0] ?? "final", cell });
    }

    return [
      {
        experimentId: experiment.id,
        mechanism: experiment.mechanism,
        rowLabel: `#${experiment.id} · ${mechanismLabel(experiment.mechanism)}`,
        phases,
        differences: summarizeDifferences(phases),
      },
    ];
  });
}
