import { useState, useMemo } from "react";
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

function groupByVerb(operations: string[]): Map<string, string[]> {
  const map = new Map<string, string[]>();
  for (const op of operations) {
    const verb = op.split(" ")[0] ?? "OTHER";
    map.set(verb, [...(map.get(verb) ?? []), op]);
  }
  return map;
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
  const grouped = useMemo(
    () => groupByVerb(distribution.operations),
    [distribution.operations],
  );

  if (
    distribution.mechanisms.length === 0 ||
    distribution.operations.length === 0
  ) {
    return (
      <section className={tableStyles.panel} aria-label="Distribución HTTP">
        <h2>Distribución HTTP</h2>
        <p className={tableStyles.empty}>Sin métricas para mostrar.</p>
      </section>
    );
  }

  return (
    <section className={tableStyles.panel} aria-label="Distribución HTTP">
      <h2>Distribución HTTP</h2>
      <p className={styles.warning}>
        Los <strong>422</strong> indican body inválido o transición rechazada:
        la métrica existe, pero la autorización no se validó. Quedan marcados
        como <em>inconclusos</em>.
      </p>
      {[...grouped].map(([verb, ops]) => (
        <details
          key={verb}
          className={styles.verbGroup}
          open={verb === "GET" || verb === "POST"}
        >
          <summary>
            {verb} ({ops.length} operaciones)
          </summary>
          <div className={tableStyles.tableWrap}>
            <table className={tableStyles.table}>
              <thead>
                <tr>
                  <th scope="col">Operación</th>
                  {distribution.mechanisms.map((mechanism) => (
                    <th scope="col" key={mechanism}>
                      {mechanismLabel(mechanism as never)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {ops.map((operation) => (
                  <tr key={operation}>
                    <th scope="row" title={operation}>
                      {operation}
                    </th>
                    {distribution.mechanisms.map((mechanism) => {
                      const cell = getCell(distribution, mechanism, operation);
                      if (!cell) return <td key={mechanism}>—</td>;
                      return (
                        <td key={mechanism}>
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
        </details>
      ))}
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
