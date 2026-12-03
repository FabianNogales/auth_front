import { useMemo, useState } from "react";
import tableStyles from "../../../shared/styles/dataTable.module.css";
import { formatDateTime } from "../../../shared/utils/formatDateTime.ts";
import type { Metric } from "../../metrics/types/metric.ts";
import styles from "../pages/ManualExperimentPage.module.css";

export function ManualMetricsLive({
  metrics,
  loading,
  onRefresh,
}: {
  metrics: Metric[];
  loading: boolean;
  onRefresh: () => void;
}) {
  const [filter, setFilter] = useState<string>("all");
  const filtered = useMemo(
    () =>
      filter === "all"
        ? metrics
        : metrics.filter((m) => m.failed_layer === filter),
    [metrics, filter],
  );
  return (
    <section aria-label="Métricas acumuladas">
      <div className={tableStyles.toolbar}>
        <h2>Métricas acumuladas</h2>
        <button
          type="button"
          className={styles.button}
          onClick={onRefresh}
          disabled={loading}
        >
          {loading ? "Actualizando…" : "Actualizar"}
        </button>
      </div>
      <div className={styles.grid}>
        <select
          className={styles.select}
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        >
          <option value="all">Todas</option>
          <option value="rbac">Solo rbac</option>
          <option value="ticket_rule">Solo ticket_rule</option>
          <option value="">Sin capa</option>
        </select>
      </div>
      <div className={tableStyles.tableWrap}>
        <table className={tableStyles.table}>
          <caption>Métricas registradas en el experimento</caption>
          <thead>
            <tr>
              {["Hora", "Operación", "HTTP", "Latencia", "Capa"].map(
                (label) => (
                  <th key={label} scope="col">
                    {label}
                  </th>
                ),
              )}
            </tr>
          </thead>
          <tbody>
            {filtered.map((metric) => (
              <tr key={metric.id}>
                <td>{formatDateTime(metric.occurred_at)}</td>
                <td className={styles.logOperation}>{metric.operation}</td>
                <td>{metric.http_status}</td>
                <td>{metric.latency_ms} ms</td>
                <td>{metric.failed_layer ?? "—"}</td>
              </tr>
            ))}
            {filtered.length === 0 && (
              <tr>
                <td colSpan={5} className={tableStyles.empty}>
                  Sin métricas todavía.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
