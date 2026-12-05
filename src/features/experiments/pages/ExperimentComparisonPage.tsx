import { lazy, Suspense, useMemo } from "react";
import { useQueries, useQuery } from "@tanstack/react-query";
import { useSearchParams } from "react-router";
import tableStyles from "../../../shared/styles/dataTable.module.css";
import { useSessionStore } from "../../authentication/hooks/useSessionStore.ts";
import { metricsQueryKey, metricsService } from "../../metrics/index.ts";
import { experimentKeys, mechanismLabel } from "../constants/experiments.ts";
import { experimentService } from "../services/experimentService.ts";
import { experimentRoleService } from "../services/experimentRoleService.ts";
import { revocationComparisonService } from "../services/revocationComparisonService.ts";
import { credentialSizeRows } from "../utils/credentialSizes.ts";
import { httpDistribution } from "../utils/httpDistribution.ts";
import { privilegeRowsMultiPhase } from "../utils/privilegeComparison.ts";
import { ComparisonSummary } from "../components/ComparisonSummary.tsx";
import { HttpDistributionTable } from "../components/HttpDistributionTable.tsx";
import { RolePhaseComparison } from "../components/RolePhaseComparison.tsx";
import { UnifiedRevocationComparison } from "../components/UnifiedRevocationComparison.tsx";
import type { Experiment } from "../types/experiment.ts";
import styles from "./ExperimentComparisonPage.module.css";

const LatencyComparison = lazy(() =>
  import("../../metrics/components/LatencyComparison.tsx").then((module) => ({
    default: module.LatencyComparison,
  })),
);

function ExperimentCheckboxCard({
  experiment,
  checked,
  onToggle,
}: {
  experiment: Experiment;
  checked: boolean;
  onToggle: () => void;
}) {
  return (
    <label
      className={`${styles.experimentCard} ${checked ? styles.experimentCardSelected : ""}`}
      title={`#${experiment.id} · ${experiment.name}`}
    >
      <input type="checkbox" checked={checked} onChange={onToggle} />
      <span className={styles.experimentCardId}>#{experiment.id}</span>
      <span className={styles.experimentCardName}>{experiment.name}</span>
      <span className={styles.experimentCardMeta}>
        {mechanismLabel(experiment.mechanism)} · {experiment.status}
      </span>
    </label>
  );
}

export function ExperimentComparisonPage() {
  const userId = useSessionStore((state) => state.user?.id);
  const [params, setParams] = useSearchParams();
  const selected = useMemo(
    () => [
      ...new Set(
        (params.get("ids") ?? "")
          .split(",")
          .map(Number)
          .filter((id) => Number.isSafeInteger(id) && id > 0),
      ),
    ],
    [params],
  );

  const experiments = useQuery({
    queryKey: experimentKeys.list(userId),
    queryFn: experimentService.list,
    retry: false,
  });

  const metricsResults = useQueries({
    queries: selected.map((id) => ({
      queryKey: metricsQueryKey(id),
      queryFn: () => metricsService.get(id),
      retry: false,
    })),
  });

  const historyResults = useQueries({
    queries: selected.map((id) => ({
      queryKey: ["role-changes", id],
      queryFn: () => experimentRoleService.history(id),
      retry: false,
    })),
  });

  const evidenceResults = useQueries({
    queries: selected.flatMap((id) => {
      const experiment = experiments.data?.find((item) => item.id === id);
      if (!experiment || experiment.status !== "COMPLETED") return [];
      return [
        {
          queryKey: ["revocation-evidence", id],
          queryFn: () => revocationComparisonService.evidence(experiment),
          retry: false,
        },
      ];
    }),
  });

  const loadingMetrics = metricsResults.some((result) => result.isPending);
  const loadingHistory = historyResults.some((result) => result.isPending);
  const loadingEvidence = evidenceResults.some((result) => result.isPending);

  const allMetrics = metricsResults.flatMap(
    (result) => result.data?.metrics ?? [],
  );
  const allCompleted = (experiments.data ?? []).filter(
    (item) => selected.includes(item.id) && item.status === "COMPLETED",
  );
  const distribution = useMemo(
    () => httpDistribution(allMetrics),
    [allMetrics],
  );

  const multiPhaseRows = useMemo(() => {
    const sources = selected.flatMap((id, index) => {
      const experiment = experiments.data?.find((item) => item.id === id);
      const metrics = metricsResults[index]?.data?.metrics;
      const changes = historyResults[index]?.data;
      return experiment && metrics && changes
        ? [{ experiment, metrics, changes }]
        : [];
    });
    return privilegeRowsMultiPhase(sources);
  }, [selected, experiments.data, metricsResults, historyResults]);

  const credentialRows = useMemo(
    () => credentialSizeRows(allMetrics),
    [allMetrics],
  );
  const evidence = evidenceResults.flatMap((result) =>
    result.data ? [result.data] : [],
  );

  const toggle = (id: number) => {
    const next = selected.includes(id)
      ? selected.filter((item) => item !== id)
      : [...selected, id];
    setParams(next.length ? { ids: next.join(",") } : {});
  };

  return (
    <main className={`${tableStyles.stack} ${styles.page}`}>
      <header>
        <h1>Comparación de experimentos</h1>
        <p className={tableStyles.muted}>
          Latencias, tamaños, distribución HTTP, cambio de rol y revocación en
          los experimentos seleccionados.
        </p>
      </header>

      <section
        className={tableStyles.panel}
        aria-label="Selección de experimentos"
      >
        <div className={tableStyles.toolbar}>
          <h2>Experimentos</h2>
          {selected.length > 0 && (
            <button type="button" onClick={() => setParams({})}>
              Quitar selección
            </button>
          )}
        </div>
        {experiments.isPending && <p role="status">Cargando experimentos…</p>}
        {experiments.isError && <p role="alert">{experiments.error.message}</p>}
        {experiments.data?.length === 0 && (
          <p>Aún no hay experimentos registrados.</p>
        )}
        {experiments.data && experiments.data.length > 0 && (
          <div className={styles.experimentCardGrid}>
            {experiments.data.map((experiment) => (
              <ExperimentCheckboxCard
                key={experiment.id}
                experiment={experiment}
                checked={selected.includes(experiment.id)}
                onToggle={() => toggle(experiment.id)}
              />
            ))}
          </div>
        )}
      </section>

      <ComparisonSummary
        experiments={allCompleted}
        metricsByExperiment={allMetrics}
        loading={loadingMetrics}
      />

      <details className={styles.section} open>
        <summary>Latencia</summary>
        <Suspense
          fallback={<p role="status">Cargando gráfico de latencias…</p>}
        >
          <LatencyComparison
            selectedCount={selected.length}
            excludedCount={
              selected.filter(
                (id) =>
                  experiments.data?.find((item) => item.id === id)?.status !==
                  "COMPLETED",
              ).length
            }
            loading={
              selected.length > 0 && (experiments.isPending || loadingMetrics)
            }
            failed={
              metricsResults.some((result) => result.isError) ||
              experiments.isError
            }
            sources={selected.flatMap((id, index) => {
              const experiment = experiments.data?.find(
                (item) => item.id === id,
              );
              const data = metricsResults[index]?.data;
              return experiment?.status === "COMPLETED" && data
                ? [{ experimentId: id, ...data }]
                : [];
            })}
          />
        </Suspense>
      </details>

      <details className={styles.section} open>
        <summary>Tamaño de credencial</summary>
        {loadingMetrics && <p role="status">Cargando métricas…</p>}
        {!loadingMetrics && credentialRows.length === 0 && (
          <p className={tableStyles.empty}>
            Sin datos de tamaño de credencial.
          </p>
        )}
        {credentialRows.length > 0 && (
          <div className={tableStyles.tableWrap}>
            <table className={tableStyles.table}>
              <caption>Tamaño de credencial por mecanismo</caption>
              <thead>
                <tr>
                  {[
                    "Mecanismo",
                    "Promedio (bytes)",
                    "Mínimo",
                    "Máximo",
                    "Muestras",
                  ].map((label) => (
                    <th scope="col" key={label}>
                      {label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {credentialRows.map((row) => (
                  <tr key={row.mechanism}>
                    <th scope="row">{row.label}</th>
                    <td>{row.average}</td>
                    <td>{row.min}</td>
                    <td>{row.max}</td>
                    <td>{row.samples}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </details>

      <details className={styles.section} open>
        <summary>Distribución HTTP</summary>
        <HttpDistributionTable distribution={distribution} />
      </details>

      <details className={styles.section} open>
        <summary>Cambio de rol</summary>
        <RolePhaseComparison rows={multiPhaseRows} loading={loadingHistory} />
      </details>

      <details className={styles.section} open>
        <summary>Revocación</summary>
        <UnifiedRevocationComparison
          evidence={evidence}
          loading={loadingEvidence}
        />
      </details>
    </main>
  );
}
