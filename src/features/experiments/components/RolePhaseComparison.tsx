import { useState } from "react";
import tableStyles from "../../../shared/styles/dataTable.module.css";
import { formatDateTime } from "../../../shared/utils/formatDateTime.ts";
import type { Metric } from "../../metrics/types/metric.ts";
import type { MultiPhaseRow } from "../utils/privilegeComparison.ts";
import styles from "../pages/ExperimentComparisonPage.module.css";

export function RolePhaseComparison({
  rows,
  loading,
}: {
  rows: MultiPhaseRow[];
  loading: boolean;
}) {
  const [detail, setDetail] = useState<{
    title: string;
    samples: Metric[];
  } | null>(null);
  return (
    <section className={tableStyles.panel} aria-label="Cambio de rol">
      <h2>Cambio de rol</h2>
      {loading && <p role="status">Calculando fases…</p>}
      {!loading && rows.length === 0 && (
        <p className={tableStyles.empty}>
          Los experimentos seleccionados no tienen un cambio de rol registrado.
        </p>
      )}
      {rows.length > 0 && (
        <div className={tableStyles.tableWrap}>
          <table className={tableStyles.table}>
            <caption>Comportamiento por fase (rol)</caption>
            <thead>
              <tr>
                <th scope="col">Experimento</th>
                <th scope="col">Fases</th>
                <th scope="col">Transiciones</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.experimentId}>
                  <th scope="row">{row.rowLabel}</th>
                  <td>
                    <div className={styles.phaseRow}>
                      {row.phases.map((phase) => (
                        <div key={phase.label} className={styles.phaseCol}>
                          <span className={styles.phaseLabel}>
                            {phase.label}
                          </span>
                          <span className={styles.phaseStats}>
                            {phase.cell.accepted}✓ · {phase.cell.rejected}✗
                          </span>
                          {phase.cell.samples.length > 0 && (
                            <button
                              type="button"
                              className={styles.cellButton}
                              onClick={() =>
                                setDetail({
                                  title: `#${row.experimentId} · ${phase.label}`,
                                  samples: phase.cell.samples,
                                })
                              }
                            >
                              Ver muestras
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  </td>
                  <td>
                    <span className={styles.phaseDetail}>
                      {row.differences}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {detail !== null && (
        <div
          className={styles.modal}
          role="dialog"
          aria-modal="true"
          aria-label={detail.title}
        >
          <div className={styles.modalBody}>
            <div className={tableStyles.toolbar}>
              <h3>{detail.title}</h3>
              <button type="button" onClick={() => setDetail(null)}>
                Cerrar
              </button>
            </div>
            <div className={tableStyles.tableWrap}>
              <table className={tableStyles.table}>
                <caption>Muestras de la fase</caption>
                <thead>
                  <tr>
                    {["Fecha", "Operación", "HTTP", "Latencia", "Capa"].map(
                      (label) => (
                        <th scope="col" key={label}>
                          {label}
                        </th>
                      ),
                    )}
                  </tr>
                </thead>
                <tbody>
                  {detail.samples.map((metric) => (
                    <tr key={metric.id}>
                      <td>{formatDateTime(metric.occurred_at)}</td>
                      <td>{metric.operation}</td>
                      <td>{metric.http_status}</td>
                      <td>{metric.latency_ms} ms</td>
                      <td>{metric.failed_layer ?? "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
