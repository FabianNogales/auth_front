import { render, screen } from "@testing-library/react";

import userEvent from "@testing-library/user-event";

import { MemoryRouter } from "react-router";

import { beforeEach, expect, it, vi } from "vitest";

import { OAuthLoginPage } from "./OAuthLoginPage.tsx";

import { OAuthSessionPage } from "./OAuthSessionPage.tsx";

import { useSessionStore } from "../hooks/useSessionStore.ts";

import { sessionHeaders } from "../services/sessionHeaders.ts";

import { oauthService } from "../services/oauthService.ts";

import { httpClient } from "../../../shared/services/httpClient.ts";

vi.mock("../services/oauthService.ts", () => ({
  oauthService: { login: vi.fn(), refreshToken: vi.fn(), revokeToken: vi.fn() },
}));

vi.mock("../../../shared/services/httpClient.ts", () => ({
  httpClient: { get: vi.fn() },
}));

const pair = {
  token_type: "Bearer",
  access_token: "admin-access",
  refresh_token: "admin-refresh",
  expires_in: 3600,
};

const user = {
  id: "1",
  email: "admin@lab.test",
  name: "Admin",
  is_active: true,
};

beforeEach(() => {
  vi.resetAllMocks();
  useSessionStore.getState().logout();
});

it("inicia OAuth y carga identidad y permisos sin guardar la contraseña", async () => {
  vi.mocked(oauthService.login).mockResolvedValue(pair);

  vi.mocked(httpClient.get).mockResolvedValue({
    data: { user, roles: [{ name: "ADMIN" }], permissions: ["ADMIN", "READ"] },
  });

  render(
    <MemoryRouter>
      <OAuthLoginPage />
    </MemoryRouter>,
  );

  await userEvent.type(screen.getByLabelText("Correo electrónico"), user.email);

  await userEvent.type(screen.getByLabelText("Contraseña"), "password");

  await userEvent.click(
    screen.getByRole("button", { name: "Ingresar con OAuth" }),
  );

  expect(
    await screen.findByRole("button", { name: "Ingresar con OAuth" }),
  ).toBeEnabled();

  expect(useSessionStore.getState()).toMatchObject({
    mechanism: "OAUTH2",
    user,
    permissions: ["ADMIN", "READ"],
    basicPassword: null,
  });

  expect(sessionHeaders()).toEqual({
    Authorization: "Bearer admin-access",
    "X-Auth-Mechanism": "oauth",
  });
});

it("los tokens experimentales no sobrescriben la sesión y renovar solo reemplaza el par administrativo", async () => {
  useSessionStore.getState().loginOAuth(pair, user, ["ADMIN"], ["ADMIN"]);

  const experimental = {
    ...pair,
    access_token: "subject-access",
    refresh_token: "subject-refresh",
  };

  useSessionStore.getState().rememberOAuthPair(experimental);

  expect(sessionHeaders().Authorization).toBe("Bearer admin-access");

  vi.mocked(oauthService.refreshToken).mockResolvedValue({
    ...pair,
    access_token: "new-admin",
    refresh_token: "new-refresh",
  });

  render(
    <MemoryRouter>
      <OAuthSessionPage />
    </MemoryRouter>,
  );

  expect(screen.queryByDisplayValue("admin-access")).not.toBeInTheDocument();

  await userEvent.click(
    screen.getByRole("button", { name: "Mostrar tokens de mi sesión" }),
  );

  expect(screen.getByDisplayValue("admin-access")).toBeInTheDocument();

  await userEvent.click(
    screen.getByRole("button", { name: "Renovar mi sesión" }),
  );

  expect(await screen.findByRole("status")).toHaveTextContent(
    "Sesión renovada",
  );

  expect(sessionHeaders().Authorization).toBe("Bearer new-admin");

  expect(useSessionStore.getState().oauthToken).toBe("subject-access");

  useSessionStore.getState().clearOAuthTokens();

  expect(sessionHeaders().Authorization).toBe("Bearer new-admin");
});

it("no crea sesión si falla la carga del usuario y revoca el par emitido", async () => {
  vi.mocked(oauthService.login).mockResolvedValue(pair);
  vi.mocked(httpClient.get).mockRejectedValue(new Error("offline"));

  render(
    <MemoryRouter>
      <OAuthLoginPage />
    </MemoryRouter>,
  );

  await userEvent.type(screen.getByLabelText("Correo electrónico"), user.email);
  await userEvent.type(screen.getByLabelText("Contraseña"), "password");

  await userEvent.click(
    screen.getByRole("button", { name: "Ingresar con OAuth" }),
  );

  expect(await screen.findByRole("alert")).toHaveTextContent(
    "No se pudo iniciar",
  );

  expect(useSessionStore.getState().user).toBeNull();
  expect(oauthService.revokeToken).toHaveBeenCalledWith(pair.access_token);
});
