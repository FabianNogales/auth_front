import type { Metric } from "../../metrics/types/metric.ts";
import { mechanismLabel } from "../constants/experiments.ts";
import type { Experiment, ExperimentMechanism } from "../types/experiment.ts";

/** Celda de la matriz mecanismo × operación. */
export interface HttpCell {
  counts: Record<string, number>;
  samples: Metric[];
}

export interface HttpDistribution {
  mechanisms: string[];
  operations: string[];
  cells: Map<string, HttpCell>;
}

function cellKey(mechanism: string, operation: string): string {
  return `${mechanism}|${operation}`;
}

function statusKey(metric: Metric): string {
  if (metric.http_status === 403 && metric.failed_layer !== null) {
    return `403-${metric.failed_layer}`;
  }
  if (metric.http_status === 422) {
    return "422";
  }
  return String(metric.http_status);
}

/**
 * Agrupa métricas por (mecanismo, operación) → counter de status.
 * Los 403 se separan por `failed_layer` (rbac / ticket_rule / otros).
 * Los 422 quedan como categoría aparte para que la UI los marque
 * "inconclusos" (spec §7, ajuste fila 4).
 */
export function httpDistribution(metrics: Metric[]): HttpDistribution {
  const cells = new Map<string, HttpCell>();
  const mechanismSet = new Set<string>();
  const operationSet = new Set<string>();

  for (const metric of metrics) {
    if (metric.mechanism === "none") continue;
    mechanismSet.add(metric.mechanism);
    operationSet.add(metric.operation);

    const key = cellKey(metric.mechanism, metric.operation);
    const cell = cells.get(key) ?? { counts: {}, samples: [] };
    const status = statusKey(metric);
    cell.counts[status] = (cell.counts[status] ?? 0) + 1;
    cell.samples.push(metric);
    cells.set(key, cell);
  }

  return {
    mechanisms: [...mechanismSet].sort((a, b) =>
      mechanismLabel(a as ExperimentMechanism).localeCompare(
        mechanismLabel(b as ExperimentMechanism),
      ),
    ),
    operations: [...operationSet].sort((a, b) => a.localeCompare(b)),
    cells,
  };
}

export function getCell(
  distribution: HttpDistribution,
  mechanism: string,
  operation: string,
): HttpCell | undefined {
  return distribution.cells.get(cellKey(mechanism, operation));
}

/** Suma totales por mecanismo (útil para el resumen). */
export function summaryByMechanism(
  metrics: Metric[],
): Map<string, { total: number; byStatus: Record<string, number> }> {
  const result = new Map<
    string,
    { total: number; byStatus: Record<string, number> }
  >();
  for (const metric of metrics) {
    if (metric.mechanism === "none") continue;
    const entry = result.get(metric.mechanism) ?? { total: 0, byStatus: {} };
    entry.total += 1;
    const status = statusKey(metric);
    entry.byStatus[status] = (entry.byStatus[status] ?? 0) + 1;
    result.set(metric.mechanism, entry);
  }
  return result;
}

export interface ExperimentsMetricsSource {
  experiment: Experiment;
  metrics: Metric[];
}
