import tableStyles from "../../../shared/styles/dataTable.module.css";
import type { Experiment } from "../types/experiment.ts";
import type { Metric } from "../../metrics/types/metric.ts";
import { summaryByMechanism } from "../utils/httpDistribution.ts";
import { mechanismLabel } from "../constants/experiments.ts";

export function ComparisonSummary({
  experiments,
  metricsByExperiment,
  loading,
}: {
  experiments: Experiment[];
  metricsByExperiment: Metric[];
  loading: boolean;
}) {
  const summary = summaryByMechanism(metricsByExperiment);
  return (
    <section
      className={tableStyles.panel}
      aria-label="Resumen de la comparación"
    >
      <h2>Resumen</h2>
      {loading && <p role="status">Calculando resumen…</p>}
      {!loading && summary.size === 0 && (
        <p className={tableStyles.empty}>No hay métricas para resumir.</p>
      )}
      {summary.size > 0 && (
        <div className={tableStyles.tableWrap}>
          <table className={tableStyles.table}>
            <caption>Totales por mecanismo</caption>
            <thead>
              <tr>
                {[
                  "Mecanismo",
                  "Experimentos",
                  "Métricas",
                  "2xx",
                  "4xx",
                  "401",
                  "403-rbac",
                  "403-ticket_rule",
                  "422",
                ].map((label) => (
                  <th scope="col" key={label}>
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {[...summary].map(([mechanism, data]) => {
                const countOf = (prefix: string) =>
                  Object.entries(data.byStatus)
                    .filter(([status]) => status.startsWith(prefix))
                    .reduce((sum, [, count]) => sum + count, 0);
                return (
                  <tr key={mechanism}>
                    <th scope="row">{mechanismLabel(mechanism as never)}</th>
                    <td>
                      {
                        experiments.filter(
                          (item) => item.mechanism === mechanism,
                        ).length
                      }
                    </td>
                    <td>{data.total}</td>
                    <td>{countOf("2")}</td>
                    <td>{countOf("4")}</td>
                    <td>{data.byStatus["401"] ?? 0}</td>
                    <td>{data.byStatus["403-rbac"] ?? 0}</td>
                    <td>{data.byStatus["403-ticket_rule"] ?? 0}</td>
                    <td>{data.byStatus["422"] ?? 0}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
