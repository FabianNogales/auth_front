import { ApiError } from "../../../shared/services/ApiError.ts";
import { experimentHeaders } from "../../../shared/services/authHeaders.ts";
import { metricsService } from "../../metrics/index.ts";
import type { Metric, MetricComparison } from "../../metrics/types/metric.ts";
import type { Experiment } from "../types/experiment.ts";
import {
  BATTERY_PHASES,
  matchExpectation,
  type BatteryContext,
  type BatteryPhase,
  type Expectation,
} from "../utils/batteryConfig.ts";
import {
  credentialHeaders,
  type ExperimentCredential,
} from "./experimentExecution.ts";
import { experimentRoleService } from "./experimentRoleService.ts";
import { experimentRevocationService } from "./experimentRevocationService.ts";
import { experimentService } from "./experimentService.ts";
import {
  createSetupTickets,
  readSubjectRoles,
  setSubjectRoles,
} from "./experimentSetup.ts";

export interface BatteryFailure {
  phaseId: number;
  actionIndex: number;
  operation: string;
  expect: Expectation | readonly Expectation[];
  actual: number;
  actualLayer: string | null;
  /** Solo presente cuando actual === 422. */
  actualBody?: unknown;
}

export interface BatteryResult {
  experiment: Experiment;
  metrics: Metric[];
  comparison: MetricComparison;
  failures: BatteryFailure[];
  isBasic: boolean;
  expectedMetrics: number;
}

interface BatteryOptions {
  signal: AbortSignal;
  onStarted: (experiment: Experiment) => void;
  onProgress: (message: string) => void;
}

function ensureActive(signal: AbortSignal): void {
  if (signal.aborted) {
    throw new ApiError("La ejecución fue interrumpida");
  }
}

async function changeRoleForPhase(
  phase: BatteryPhase,
  testUserId: string,
  experimentId: number,
): Promise<void> {
  if (phase.nextRole === null) return;
  const currentRole = phase.role;
  if (
    currentRole !== "VIEWER" &&
    currentRole !== "EDITOR" &&
    currentRole !== "ADMIN"
  ) {
    return;
  }
  await experimentRoleService.change(experimentId, testUserId, phase.nextRole, [
    currentRole,
  ]);
}

export async function executeBattery(
  experiment: Experiment,
  credential: ExperimentCredential,
  options: BatteryOptions,
): Promise<BatteryResult> {
  const testUserId = experiment.test_user_id;
  if (testUserId === null) {
    throw new ApiError("El experimento no tiene usuario de prueba configurado");
  }
  if (!experiment.resources?.includes("tickets.list")) {
    throw new ApiError(
      "El experimento no incluye el recurso tickets.list; la batería no puede ejecutarse",
    );
  }

  const isBasic = experiment.mechanism === "basic";
  const supportedPhases = isBasic ? BATTERY_PHASES.slice(0, 3) : BATTERY_PHASES;
  const totalPhases = supportedPhases.length;
  const totalActions = supportedPhases.reduce(
    (sum, phase) => sum + phase.actions.length,
    0,
  );

  const failures: BatteryFailure[] = [];
  let started = false;
  let originalRoles: string[] | null = null;

  try {
    ensureActive(options.signal);
    options.onProgress("Capturando roles originales del test user…");
    originalRoles = await readSubjectRoles(testUserId, options.signal);

    ensureActive(options.signal);
    options.onProgress("Preparando el experimento (reset de rol + tickets)…");
    await setSubjectRoles(testUserId, ["VIEWER"], options.signal);
    const setup = await createSetupTickets(experiment, options.signal);

    ensureActive(options.signal);
    options.onProgress("Iniciando el experimento…");
    const running = await experimentService.start(experiment.id);
    started = true;
    options.onStarted(running);

    const context: BatteryContext = {
      ticketAId: setup.ticketAId,
      ticketBId: setup.ticketBId,
      testUserId,
      experimentId: experiment.id,
    };

    const subjectHeaders = {
      ...credentialHeaders(experiment.mechanism, credential),
      ...experimentHeaders(experiment.id),
    };

    let completed = 0;
    for (const phase of supportedPhases) {
      for (let i = 0; i < phase.actions.length; i++) {
        ensureActive(options.signal);
        const phaseAction = phase.actions[i];
        completed += 1;
        options.onProgress(
          `Acción ${completed} de ${totalActions} · Fase ${phase.id}/${totalPhases} · ${phase.role} · ${phaseAction.action.operation}`,
        );

        try {
          const result = await phaseAction.action.run(
            subjectHeaders,
            context,
            options.signal,
          );
          if (!matchExpectation(result, phaseAction.expect)) {
            failures.push({
              phaseId: phase.id,
              actionIndex: i,
              operation: phaseAction.action.operation,
              expect: phaseAction.expect,
              actual: result.status,
              actualLayer: result.layer,
              ...(result.status === 422 && result.body !== undefined
                ? { actualBody: result.body }
                : {}),
            });
          }
        } catch (actionError) {
          if (actionError instanceof ApiError && options.signal.aborted) {
            throw actionError;
          }
          failures.push({
            phaseId: phase.id,
            actionIndex: i,
            operation: phaseAction.action.operation,
            expect: phaseAction.expect,
            actual: 0,
            actualLayer: "network",
          });
        }
      }

      if (phase.nextRole !== null) {
        ensureActive(options.signal);
        options.onProgress(
          `Cambiando rol del sujeto: ${phase.role} → ${phase.nextRole}…`,
        );
        await changeRoleForPhase(phase, testUserId, experiment.id);
      }

      if (phase.revokeAfter && !isBasic) {
        ensureActive(options.signal);
        options.onProgress("Revocando la credencial del sujeto…");
        await experimentRevocationService.revoke(
          experiment,
          credential.secret,
          options.signal,
        );
      }
    }

    // Δ3: FAILED solo si hubo fallos estrictos. Los `any-terminal` y los
    // `['success', 'bad-request']` no cuentan como fallo.
    const finalStatus = failures.length === 0 ? "COMPLETED" : "FAILED";
    ensureActive(options.signal);
    options.onProgress(`Finalizando experimento (${finalStatus})…`);
    const finished = await experimentService.finish(experiment.id, finalStatus);

    ensureActive(options.signal);
    options.onProgress("Consultando las métricas registradas…");
    const results = await metricsService.get(experiment.id, options.signal);

    return {
      experiment: finished,
      metrics: results.metrics,
      comparison: results.comparison,
      failures,
      isBasic,
      expectedMetrics: totalActions,
    };
  } catch (error) {
    let message =
      error instanceof ApiError
        ? error.message
        : "Ocurrió un fallo operativo durante la batería";
    if (started) {
      try {
        await experimentService.finish(experiment.id, "FAILED");
      } catch {
        message +=
          ". No se pudo confirmar el cierre; actualiza el listado para comprobar el estado";
      }
    }
    throw new ApiError(
      message,
      error instanceof ApiError
        ? { status: error.status, code: error.code }
        : {},
    );
  } finally {
    if (originalRoles !== null) {
      try {
        await setSubjectRoles(
          testUserId,
          originalRoles,
          new AbortController().signal,
        );
      } catch {
        // silencio: no rompemos el resultado del experimento por esto
      }
    }
    credential.email = "";
    credential.secret = "";
  }
}
