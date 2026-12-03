import { useState } from "react";
import tableStyles from "../../../shared/styles/dataTable.module.css";
import type { HttpDistribution } from "../utils/httpDistribution.ts";
import { getCell } from "../utils/httpDistribution.ts";
import { mechanismLabel } from "../constants/experiments.ts";
import { HttpCellDrilldown } from "./HttpCellDrilldown.tsx";
import styles from "../pages/ExperimentComparisonPage.module.css";

function statusClass(status: string): string {
  if (status.startsWith("2")) return styles.cellOk;
  if (status === "422") return styles.cellInconclusive;
  if (status === "401") return styles.cellBad;
  if (status.startsWith("403")) return styles.cellWarn;
  return "";
}

export function HttpDistributionTable({
  distribution,
}: {
  distribution: HttpDistribution;
}) {
  const [detail, setDetail] = useState<{
    title: string;
    mechanism: string;
    operation: string;
  } | null>(null);

  return (
    <section className={tableStyles.panel} aria-label="Distribución HTTP">
      <h2>Distribución HTTP</h2>
      <p className={styles.warning}>
        Los <strong>422</strong> indican body inválido o transición rechazada:
        la métrica existe, pero la autorización no se validó. Quedan marcados
        como <em>inconclusos</em>.
      </p>
      {distribution.mechanisms.length === 0 ||
      distribution.operations.length === 0 ? (
        <p className={tableStyles.empty}>Sin métricas para mostrar.</p>
      ) : (
        <div className={tableStyles.tableWrap}>
          <table className={tableStyles.table}>
            <caption>Mecanismo × operación → status HTTP</caption>
            <thead>
              <tr>
                <th scope="col">Mecanismo</th>
                {distribution.operations.map((op) => (
                  <th scope="col" key={op}>
                    {op}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {distribution.mechanisms.map((mechanism) => (
                <tr key={mechanism}>
                  <th scope="row">{mechanismLabel(mechanism as never)}</th>
                  {distribution.operations.map((operation) => {
                    const cell = getCell(distribution, mechanism, operation);
                    if (!cell) return <td key={operation}>—</td>;
                    return (
                      <td key={operation}>
                        <button
                          type="button"
                          className={styles.cellButton}
                          onClick={() =>
                            setDetail({
                              title: `${mechanismLabel(mechanism as never)} · ${operation}`,
                              mechanism,
                              operation,
                            })
                          }
                        >
                          {Object.entries(cell.counts)
                            .sort(([a], [b]) => a.localeCompare(b))
                            .map(([status, count]) => (
                              <span
                                key={status}
                                className={`${styles.cellCount} ${statusClass(status)}`}
                              >
                                {status}×{count}{" "}
                              </span>
                            ))}
                        </button>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {detail !== null &&
        (() => {
          const cell = getCell(
            distribution,
            detail.mechanism,
            detail.operation,
          );
          return cell !== undefined ? (
            <HttpCellDrilldown
              title={detail.title}
              cell={cell}
              onClose={() => setDetail(null)}
            />
          ) : null;
        })()}
    </section>
  );
}
