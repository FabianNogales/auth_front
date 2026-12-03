import tableStyles from "../../../shared/styles/dataTable.module.css";
import { formatDateTime } from "../../../shared/utils/formatDateTime.ts";
import type { HttpCell } from "../utils/httpDistribution.ts";
import styles from "../pages/ExperimentComparisonPage.module.css";

export function HttpCellDrilldown({
  title,
  cell,
  onClose,
}: {
  title: string;
  cell: HttpCell;
  onClose: () => void;
}) {
  return (
    <div
      className={styles.modal}
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div className={styles.modalBody}>
        <div className={tableStyles.toolbar}>
          <h3>{title}</h3>
          <button type="button" onClick={onClose}>
            Cerrar
          </button>
        </div>
        <div className={tableStyles.tableWrap}>
          <table className={tableStyles.table}>
            <caption>Muestras crudas de la celda</caption>
            <thead>
              <tr>
                {[
                  "Fecha",
                  "HTTP",
                  "Latencia (ms)",
                  "Auth (ms)",
                  "Tamaño",
                  "Capa de fallo",
                ].map((label) => (
                  <th scope="col" key={label}>
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {cell.samples.map((metric) => (
                <tr key={metric.id}>
                  <td>{formatDateTime(metric.occurred_at)}</td>
                  <td>{metric.http_status}</td>
                  <td>{metric.latency_ms}</td>
                  <td>{metric.auth_ms}</td>
                  <td>{metric.credential_size}</td>
                  <td>{metric.failed_layer ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
