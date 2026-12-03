import tableStyles from "../../../shared/styles/dataTable.module.css";
import { revocationRows } from "../utils/revocationComparison.ts";
import type { ExperimentEvidence } from "../services/revocationComparisonService.ts";

export function UnifiedRevocationComparison({
  evidence,
  loading,
}: {
  evidence: ExperimentEvidence[];
  loading: boolean;
}) {
  const rows = revocationRows(evidence);
  return (
    <section className={tableStyles.panel} aria-label="Revocación">
      <h2>Revocación</h2>
      {loading && <p role="status">Cargando evidencias de revocación…</p>}
      {!loading && evidence.length === 0 && (
        <p className={tableStyles.empty}>
          No hay evidencia de revocación para los experimentos seleccionados.
        </p>
      )}
      {evidence.length > 0 && (
        <div className={tableStyles.tableWrap}>
          <table className={tableStyles.table}>
            <caption>Comportamiento pre / post revocación</caption>
            <thead>
              <tr>
                {[
                  "Mecanismo",
                  "Códigos post-revoke",
                  "Estado",
                  "Descripción",
                  "Muestras",
                ].map((label) => (
                  <th scope="col" key={label}>
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.mechanism}>
                  <th scope="row">{row.label}</th>
                  <td>{row.codes}</td>
                  <td>{row.state}</td>
                  <td>{row.description}</td>
                  <td>{row.count}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
