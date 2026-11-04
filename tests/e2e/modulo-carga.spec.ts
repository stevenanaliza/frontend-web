import { test, expect } from "@playwright/test";
import { lista, perfil, tokens } from "../fixtures";

test("un módulo que no descarga conserva la navegación y permite abrir otra sección", async ({
  page,
}) => {
  await page.route("https://fonts.googleapis.com/**", (r) =>
    r.fulfill({ status: 200, contentType: "text/css", body: "" }),
  );
  await page.addInitScript(
    ({ tokens }) =>
      sessionStorage.setItem(
        "vitago:corporate:http://127.0.0.1:5185:sesion",
        JSON.stringify(tokens),
      ),
    { tokens },
  );
  const inesperadas: string[] = [];
  await page.route("**/api/v1/**", (r) => {
    const ruta = new URL(r.request().url()).pathname;
    const datos = ruta.endsWith("/usuarios/mi-perfil/")
      ? perfil
      : ruta.endsWith("/repartidores/resumenes/")
        ? lista
        : undefined;
    if (datos === undefined) inesperadas.push(ruta);
    return r.fulfill({
      status: datos === undefined ? 404 : 200,
      contentType: "application/json",
      body: JSON.stringify(datos ?? {}),
    });
  });
  await page.goto("http://127.0.0.1:5184/resumenes");
  await expect(
    page.getByRole("heading", { name: "Resúmenes diarios", exact: true }),
  ).toBeVisible();
  let bloqueados = 0;
  // Tras cargar el resumen, impedir la descarga de la siguiente pantalla.
  const bloquear = async (route: import("@playwright/test").Route) => {
    bloqueados++;
    await route.abort();
  };
  await page.route("**/assets/*.js", bloquear);
  await page
    .getByRole("navigation", { name: "Navegación principal" })
    .getByRole("link", { name: "Usuarios y roles" })
    .click();
  await expect(
    page.getByRole("heading", { name: "No se pudo abrir esta pantalla" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Recargar página" }),
  ).toBeVisible();
  expect(bloqueados).toBeGreaterThan(0);
  await page.unroute("**/assets/*.js", bloquear);
  await page
    .getByRole("navigation", { name: "Navegación principal" })
    .getByRole("link", { name: "Resúmenes diarios", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Resúmenes diarios", exact: true }),
  ).toBeVisible();
  expect(inesperadas).toEqual([]);
});
