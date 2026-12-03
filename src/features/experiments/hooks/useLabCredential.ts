import { useCallback, useEffect, useRef, useState } from "react";
import {
  labCredentialService,
  MissingPasswordError,
  type LabCredential,
} from "../../authentication/services/labCredentialService.ts";
import type { Experiment } from "../types/experiment.ts";
import type { LabUser } from "../../authentication/types/auth.ts";

export interface UseLabCredentialResult {
  credential: LabCredential | null;
  pending: boolean;
  error: string | null;
  needsPassword: boolean;
  generate: () => Promise<void>;
  submitPassword: (password: string) => Promise<void>;
  reset: () => void;
}

interface CacheEntry {
  key: string;
  credential: LabCredential;
}

function subjectKey(
  experimentId: number | null,
  testUserId: string | null,
  mechanism: string | null,
): string {
  return `${experimentId ?? "none"}::${testUserId ?? "none"}::${mechanism ?? "none"}`;
}

export function useLabCredential(
  experiment: Experiment | null,
  testUser: LabUser | null,
): UseLabCredentialResult {
  const experimentId = experiment?.id ?? null;
  const mechanism = experiment?.mechanism ?? null;
  const testUserId = testUser?.id ?? null;
  const testUserEmail = testUser?.email ?? null;
  const currentKey = subjectKey(experimentId, testUserId, mechanism);

  // ✅ credential vive en useState (no en ref). La cache también es state.
  const [cache, setCache] = useState<CacheEntry | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [needsPassword, setNeedsPassword] = useState(false);

  // ✅ Patrón "ajustar state en render": si cambia el sujeto, limpiamos
  // error/needsPassword sin useEffect. React re-renderiza inmediatamente.
  const [lastKey, setLastKey] = useState(currentKey);
  if (lastKey !== currentKey) {
    setLastKey(currentKey);
    setError(null);
    setNeedsPassword(false);
  }

  // ✅ Derivado en render: no hay refs, no hay efectos.
  const credential: LabCredential | null =
    cache !== null && cache.key === currentKey ? cache.credential : null;

  // Refs legítimos: solo se usan dentro de callbacks/effects, nunca en render.
  const abortRef = useRef<AbortController | null>(null);
  const inFlightRef = useRef<Promise<void> | null>(null);

  const runGenerate = useCallback(
    async (password?: string): Promise<void> => {
      if (
        experimentId === null ||
        testUserId === null ||
        testUserEmail === null ||
        mechanism === null
      ) {
        return;
      }
      if (inFlightRef.current !== null) {
        return inFlightRef.current;
      }
      // Cache short-circuit (leemos el estado actual del caller, no el ref).
      // Comparamos contra la key calculada, no contra cacheRef.current.
      // Si ya hay credencial válida para esta key y no se fuerza password,
      // no re-generamos. Usamos un updater para leer el valor más fresco.
      let shouldSkip = false;
      setCache((prev) => {
        if (
          password === undefined &&
          prev !== null &&
          prev.key === currentKey
        ) {
          shouldSkip = true;
          return prev;
        }
        return prev;
      });
      if (shouldSkip) return;

      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      const promise = (async () => {
        setPending(true);
        setError(null);
        setNeedsPassword(false);
        try {
          const cred = await labCredentialService.generate(
            { mechanism, testUserId, testUserEmail, password },
            controller.signal,
          );
          if (controller.signal.aborted) return;
          setCache({ key: currentKey, credential: cred });
        } catch (failure) {
          if (controller.signal.aborted) return;
          if (failure instanceof MissingPasswordError) {
            setNeedsPassword(true);
          } else {
            setError(
              failure instanceof Error
                ? failure.message
                : "No se pudo generar la credencial",
            );
          }
        } finally {
          if (!controller.signal.aborted) {
            setPending(false);
          }
          inFlightRef.current = null;
        }
      })();

      inFlightRef.current = promise;
      return promise;
    },
    [experimentId, testUserId, testUserEmail, mechanism, currentKey],
  );

  const generate = useCallback(() => runGenerate(), [runGenerate]);
  const submitPassword = useCallback(
    (password: string) => runGenerate(password),
    [runGenerate],
  );
  const reset = useCallback(() => {
    abortRef.current?.abort();
    inFlightRef.current = null;
    setCache(null);
    setError(null);
    setNeedsPassword(false);
  }, []);

  // Único efecto: cleanup al desmontar. No hace setState → cumple la regla.
  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  return {
    credential,
    pending,
    error,
    needsPassword,
    generate,
    submitPassword,
    reset,
  };
}
