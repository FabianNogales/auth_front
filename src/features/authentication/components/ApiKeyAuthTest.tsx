import { useState } from "react";

import { apiKeyService } from "../services/apiKeyService";
import type { ApiKeyCheck } from "../types/apiKey.ts";
import { ApiKeyVerification } from "./ApiKeyVerification.tsx";

/**
 * Prueba de autenticación con API Key: además de validar, muestra a quién
 * pertenece, qué permisos tiene y permite probarlos de forma segura.
 */
export function ApiKeyAuthTest() {
  const [apiKey, setApiKey] = useState("");
  const [verified, setVerified] = useState<{
    key: string;
    check: ApiKeyCheck;
  } | null>(null);
  const [failed, setFailed] = useState(false);
  const [loading, setLoading] = useState(false);

  const verify = async (key: string) => {
    setLoading(true);
    setFailed(false);

    if (!key.trim()) {
      setVerified(null);
      setFailed(true);
      setLoading(false);
      return;
    }

    try {
      const check = await apiKeyService.verify(key);
      setVerified({ key: key.trim(), check });
    } catch {
      setVerified(null);
      setFailed(true);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ marginTop: "1rem" }}>
      <h2>Probar Autenticación con API Key</h2>
      <p style={{ fontSize: "0.9rem", color: "#64748b", marginBottom: "1rem" }}>
        Ingresa una clave para verificar el acceso a recursos protegidos.
      </p>

      <div
        style={{
          display: "flex",
          flexDirection: "column",
          gap: "0.5rem",
          marginBottom: "1rem",
          width: "100%",
        }}
      >
        <label htmlFor="api-key-test-input" style={{ fontWeight: "600" }}>
          API Key
        </label>
        <input
          id="api-key-test-input"
          type="text"
          value={apiKey}
          onChange={(e) => setApiKey(e.target.value)}
          placeholder="Pega aquí tu API Key completa..."
          style={{
            padding: "0.6rem",
            borderRadius: "6px",
            border: "1px solid #cbd5e1",
            fontSize: "0.9rem",
            fontFamily: "monospace",
            width: "100%",
            boxSizing: "border-box",
          }}
        />
      </div>

      <button
        type="button"
        onClick={() => void verify(apiKey)}
        disabled={loading}
        style={{
          padding: "0.6rem 1.2rem",
          backgroundColor: "#2563eb",
          color: "#ffffff",
          border: "none",
          borderRadius: "6px",
          fontWeight: "600",
          cursor: loading ? "not-allowed" : "pointer",
        }}
      >
        {loading && verified === null ? "Verificando..." : "Enviar solicitud"}
      </button>

      {failed && (
        <div
          role="alert"
          style={{
            marginTop: "1.5rem",
            padding: "1rem 1.2rem",
            borderRadius: "6px",
            backgroundColor: "#fef2f2",
            color: "#991b1b",
            border: "1px solid #fecaca",
            fontFamily: "monospace",
            maxWidth: "600px",
          }}
        >
          No autenticado
        </div>
      )}

      {verified !== null && (
        <div style={{ marginTop: "1.5rem" }}>
          <ApiKeyVerification
            check={verified.check}
            apiKey={verified.key}
            rechecking={loading}
            onRecheck={() => void verify(verified.key)}
          />
        </div>
      )}
    </div>
  );
}
