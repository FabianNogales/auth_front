import { useRef, useState } from "react";
import { Link, useNavigate } from "react-router";
import { oauthService } from "../services/oauthService.ts";
import { httpClient } from "../../../shared/services/httpClient.ts";
import { bearerHeaders } from "../../../shared/services/authHeaders.ts";
import { useSessionStore } from "../hooks/useSessionStore.ts";
import type { LabUser } from "../types/auth.ts";
import styles from "./JwtLoginPage.module.css";
import formStyles from "../components/JwtLoginForm.module.css";

export function OAuthLoginPage() {
  const [pending, setPending] = useState(false);
  const inFlight = useRef(false);
  const [error, setError] = useState("");
  const navigate = useNavigate();
  return (
    <div className={styles.page}>
      <section className={styles.brand} aria-label="Presentación">
        <h2>
          El acceso correcto.
          <br />
          Con el mecanismo correcto.
        </h2>
        <p>OAuth 2.0 · Servidor propio del laboratorio</p>
      </section>
      <section className={styles.panel}>
        <div className={styles.card}>
          <Link to="/login" className={styles.back}>
            ← Volver a mecanismos
          </Link>
          <h1>Ingresar con OAuth 2.0</h1>
          <p className={styles.subtitle}>
            Identifícate una vez. Después utilizarás tokens para acceder y
            renovar tu sesión.
          </p>
          <form
            className={formStyles.form}
            onSubmit={async (event) => {
              event.preventDefault();
              if (inFlight.current) return;
              const form = event.currentTarget;
              const values = new FormData(form);
              inFlight.current = true;
              setPending(true);
              setError("");
              let issued: string | null = null;
              try {
                const pair = await oauthService.login({
                  email: String(values.get("email")).trim(),
                  password: String(values.get("password")),
                });
                issued = pair.access_token;
                const { data } = await httpClient.get<{
                  user: LabUser;
                  roles: { name: string }[];
                  permissions: string[];
                }>("/users/me", {
                  headers: bearerHeaders(pair.access_token, "oauth"),
                });
                useSessionStore.getState().loginOAuth(
                  pair,
                  data.user,
                  data.roles.map((role) => role.name),
                  data.permissions,
                );
                form.reset();
                void navigate("/sesion/oauth");
              } catch {
                if (issued) {
                  try {
                    await oauthService.revokeToken(issued);
                  } catch {
                    /* No guardar un par cuyo usuario no pudo verificarse. */
                  }
                }
                setError(
                  "No se pudo iniciar sesión OAuth. Comprueba tus credenciales y la conexión con el servidor.",
                );
              } finally {
                inFlight.current = false;
                setPending(false);
              }
            }}
          >
            <div className={formStyles.field}>
              <label htmlFor="oauth-login-email">Correo electrónico</label>
              <input
                id="oauth-login-email"
                name="email"
                type="email"
                autoComplete="username"
                required
                disabled={pending}
              />
            </div>
            <div className={formStyles.field}>
              <label htmlFor="oauth-login-password">Contraseña</label>
              <input
                id="oauth-login-password"
                name="password"
                type="password"
                autoComplete="current-password"
                required
                disabled={pending}
              />
            </div>
            {error && <p role="alert">{error}</p>}
            <button className={formStyles.submit} disabled={pending}>
              {pending ? "Ingresando…" : "Ingresar con OAuth"}
            </button>
          </form>
        </div>
      </section>
    </div>
  );
}
