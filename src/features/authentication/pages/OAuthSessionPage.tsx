import { useRef, useState } from "react";
import { Link } from "react-router";
import { useSessionStore } from "../hooks/useSessionStore.ts";
import { oauthService } from "../services/oauthService.ts";
import { isApiError } from "../../../shared/services/ApiError.ts";
import styles from "./OAuthPage.module.css";

export function OAuthSessionPage() {
  const session = useSessionStore((state) => state.oauthSession);
  const mechanism = useSessionStore((state) => state.mechanism);
  const user = useSessionStore((state) => state.user);
  const [visible, setVisible] = useState(false);
  const [pending, setPending] = useState(false);
  const lock = useRef(false);
  const [message, setMessage] = useState("");
  if (mechanism !== "OAUTH2" || !session)
    return (
      <main className={styles.page}>
        <h1>Mi sesión OAuth</h1>
        <p>
          Esta sesión utiliza otro mecanismo. Puedes ingresar con OAuth desde la
          pantalla de acceso.
        </p>
      </main>
    );
  async function renew() {
    if (!session || lock.current) return;
    lock.current = true;
    setPending(true);
    setMessage("");
    setVisible(false);
    try {
      const pair = await oauthService.refreshToken(session.refresh_token);
      useSessionStore.getState().renewOAuthSession(pair, session.access_token);
      setMessage("Sesión renovada. El par anterior ya no es válido.");
    } catch (error) {
      setMessage(
        isApiError(error) ? error.message : "No se pudo renovar la sesión",
      );
      if (
        isApiError(error) &&
        error.status === 400 &&
        useSessionStore.getState().oauthSession?.access_token ===
          session.access_token
      )
        useSessionStore.getState().logout();
    } finally {
      lock.current = false;
      setPending(false);
    }
  }
  return (
    <main className={styles.page}>
      <header>
        <h1>Mi sesión OAuth</h1>
        <p>{user?.email} · OAuth 2.0 del laboratorio</p>
      </header>
      <section className={styles.panel}>
        <p>
          <strong>Access token:</strong> autentica las solicitudes al servidor.
          No se reenvía tu contraseña.
        </p>
        <p>
          <strong>Vigencia del acceso:</strong> hasta{" "}
          {new Date(session.expiresAt).toLocaleString()}. Al vencer, renueva la
          sesión.
        </p>
        <p>
          <strong>Refresh token:</strong> obtiene un nuevo par sin volver a
          escribir tu contraseña. Cada renovación reemplaza ambos tokens.
        </p>
        <p>
          Los tokens se conservan en memoria hasta cerrar o recargar la página.
          No hay renovación automática durante los experimentos.
        </p>
        <div className={styles.actions}>
          <button
            type="button"
            onClick={() => setVisible((value) => !value)}
            disabled={pending}
          >
            {visible ? "Ocultar tokens" : "Mostrar tokens de mi sesión"}
          </button>
          <button type="button" onClick={() => void renew()} disabled={pending}>
            {pending ? "Renovando…" : "Renovar mi sesión"}
          </button>
        </div>
        {visible && (
          <div className={styles.form}>
            {(["access_token", "refresh_token"] as const).map((key) => (
              <div key={key}>
                <label htmlFor={key}>
                  {key === "access_token"
                    ? "Access token de mi sesión"
                    : "Refresh token de mi sesión"}
                </label>
                <input id={key} readOnly value={session[key]} />
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(session[key]);
                      setMessage("Token copiado");
                    } catch {
                      setMessage(
                        "No se pudo copiar. Selecciona el campo y copia manualmente.",
                      );
                    }
                  }}
                >
                  Copiar{" "}
                  {key === "access_token" ? "access token" : "refresh token"}
                </button>
              </div>
            ))}
          </div>
        )}
        {message && <p role="status">{message}</p>}
      </section>
      <section className={styles.panel}>
        <h2>Preparar un experimento</h2>
        <p>
          Esta credencial mantiene tu acceso al panel. Emite otra para el
          usuario de prueba: revocarla no cerrará tu sesión administrativa. El
          usuario de prueba debe tener los permisos del escenario.
        </p>
        <nav className={styles.actions}>
          <Link to="/oauth/emitir">Emitir tokens de prueba</Link>
          <Link to="/solicitudes/configurar">Configurar solicitud</Link>
          <Link to="/experimentos">Experimentos</Link>
        </nav>
        <p>
          Credencial válida y permiso de lectura: 200. Credencial inválida o
          revocada: 401. Credencial válida sin permiso: 403.
        </p>
      </section>
    </main>
  );
}
