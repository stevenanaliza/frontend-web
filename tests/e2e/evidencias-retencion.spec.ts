import { expect, test, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { evidencia, perfil, solicitud, tokens } from "../fixtures";

const disponible = {
  ...evidencia,
  capturada_en: "2026-10-31T18:00:00Z",
  imagen_expira_en: "2026-12-01T00:00:00-06:00",
  imagen_eliminada_en: null,
};
async function preparar(
  page: Page,
  { status = 200, varias = false, paginar = false } = {},
) {
  const consultas: string[] = [];
  await page.route("https://fonts.googleapis.com/**", (r) =>
    r.fulfill({ status: 200, contentType: "text/css", body: "" }),
  );
  await page.addInitScript(() => {
    const original = URL.revokeObjectURL;
    (window as unknown as { revocados: string[] }).revocados = [];
    URL.revokeObjectURL = (url) => {
      (window as unknown as { revocados: string[] }).revocados.push(url);
      original(url);
    };
  });
  await page.route("http://api.vitago.test/api/v1/**", async (route) => {
    const url = new URL(route.request().url()),
      ruta = url.pathname;
    consultas.push(ruta);
    const json = (datos: unknown) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(datos),
      });
    if (ruta.endsWith("iniciar-sesion/")) return json(tokens);
    if (ruta.endsWith("mi-perfil/"))
      return json({ ...perfil, permisos: ["solicitud.ver", "evidencia.ver"] });
    if (ruta.endsWith("/solicitudes/agrupaciones/"))
      return json({
        conteo: 0,
        pagina_siguiente: null,
        pagina_anterior: null,
        resultados: [],
      });
    if (ruta === `/api/v1/solicitudes/${solicitud.id}/`) return json(solicitud);
    if (ruta.endsWith("/evidencias/")) {
      const segunda = url.searchParams.get("pagina") === "2";
      return json({
        conteo: paginar ? 21 : varias ? 4 : 1,
        pagina_siguiente: paginar && !segunda ? "?pagina=2" : null,
        pagina_anterior: segunda ? "?pagina=1" : null,
        resultados: segunda
          ? [
              {
                ...evidencia,
                id: "otra",
                notas: "Otra página",
                archivo_disponible: false,
              },
            ]
          : varias
            ? [
                disponible,
                {
                  ...disponible,
                  id: "retencion",
                  notas: "Historia eliminada",
                  capturada_en: evidencia.capturada_en,
                  imagen_expira_en: "2026-11-01T00:00:00-06:00",
                  archivo_disponible: false,
                  imagen_eliminada_en: "2026-11-01T00:01:00-06:00",
                },
                {
                  ...disponible,
                  id: "ausente",
                  notas: "Original ausente",
                  archivo_disponible: false,
                  imagen_expira_en: "2026-01-01T00:00:00-06:00",
                },
                {
                  ...evidencia,
                  id: "anterior",
                  notas: "Backend anterior",
                  archivo_disponible: false,
                },
              ]
            : [disponible],
      });
    }
    if (ruta.endsWith("/archivo/"))
      return status === 200
        ? route.fulfill({
            status,
            contentType: "image/png",
            headers: { "Cache-Control": "private, no-store" },
            body: Buffer.from(
              "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/lS0AAAAASUVORK5CYII=",
              "base64",
            ),
          })
        : route.fulfill({
            status,
            contentType: "application/json",
            body: JSON.stringify({
              detail:
                status === 410
                  ? "La fotografía fue eliminada por la retención mensual. El registro de evidencia se conserva."
                  : "No disponible.",
            }),
          });
    return route.fulfill({
      status: 404,
      contentType: "application/json",
      body: "{}",
    });
  });
  await page.goto("/");
  await page.getByLabel("Correo electrónico").fill("admin@example.test");
  await page.getByLabel("Contraseña", { exact: true }).fill("prueba");
  await page.getByRole("button", { name: "Entrar al panel" }).click();
  await expect(
    page.getByRole("heading", { name: "Solicitudes", exact: true }),
  ).toBeVisible();
  await page.goto(`/solicitudes/${solicitud.id}`);
  await expect(
    page.getByRole("region", { name: "Evidencias registradas" }),
  ).toBeVisible();
  return consultas;
}

test("la disponibilidad la decide el servidor, aunque el reloj local esté adelantado", async ({
  page,
}) => {
  await page.clock.install({ time: new Date("2040-01-01") });
  const consultas = await preparar(page, { varias: true });
  const tabla = page.getByRole("region", { name: "Evidencias registradas" });
  await expect(tabla.getByRole("button", { name: "Ver imagen" })).toHaveCount(
    1,
  );
  await expect(
    tabla.getByRole("row").filter({ hasText: "Historia eliminada" }),
  ).toContainText("Imagen eliminada por retención");
  const ausente = tabla
    .getByRole("row")
    .filter({ hasText: "Original ausente" });
  await expect(ausente).toContainText("Imagen no disponible");
  await expect(ausente).not.toContainText("Imagen eliminada por retención");
  await expect(tabla).toContainText("01/12/2026, 00:00 (UTC-06:00)");
  await expect(tabla).toContainText("01/11/2026, 00:01 (UTC-06:00)");
  await expect(
    tabla.getByRole("row").filter({ hasText: "Backend anterior" }),
  ).toContainText("Imagen no disponible");
  expect(consultas.some((r) => r.endsWith("/archivo/"))).toBe(false);
});

for (const status of [404, 410])
  test(`una descarga HTTP ${status} conserva los metadatos y no se reintenta automáticamente`, async ({
    page,
  }) => {
    await page.clock.install();
    const consultas = await preparar(page, { status });
    await page.getByRole("button", { name: "Ver imagen", exact: true }).click();
    const visor = page.getByRole("region", { name: "Imagen de evidencia" });
    await expect(visor).toContainText(
      status === 410
        ? "Imagen eliminada por retención"
        : "Imagen no disponible",
    );
    await expect(visor).toContainText(
      "El registro de evidencia y sus datos se conservan",
    );
    await expect(
      visor.getByRole("button", { name: "Volver a intentar" }),
    ).toHaveCount(0);
    await page.clock.fastForward(60000);
    expect(consultas.filter((r) => r.endsWith("/archivo/"))).toHaveLength(1);
    expect(await page.evaluate(() => sessionStorage.length)).toBe(1);
    await page.getByRole("button", { name: "Cerrar imagen" }).click();
    await expect(
      page.getByRole("button", { name: "Ver imagen", exact: true }),
    ).toHaveCount(0);
    await expect(
      page.getByRole("region", { name: "Evidencias registradas" }),
    ).toContainText(
      status === 410
        ? "Imagen eliminada por retención"
        : "Imagen no disponible",
    );
  });

test("un 403 sigue siendo un problema de permisos y no se presenta como retención", async ({
  page,
}) => {
  await preparar(page, { status: 403 });
  await page.getByRole("button", { name: "Ver imagen", exact: true }).click();
  const visor = page.getByRole("region", { name: "Imagen de evidencia" });
  await expect(visor.getByRole("alert")).toContainText("No disponible.");
  await expect(visor).not.toContainText("Imagen eliminada por retención");
  await expect(visor.getByRole("img")).toHaveCount(0);
});

test("la imagen binaria se libera al cerrar, cambiar página o salir de la solicitud", async ({
  page,
}) => {
  await preparar(page, { paginar: true });
  const abrir = () =>
    page.getByRole("button", { name: "Ver imagen", exact: true }).click();
  const img = page.getByRole("img", {
    name: /Foto de recolección de la solicitud/,
  });
  const liberadas = () =>
    page.evaluate(
      () => (window as unknown as { revocados: string[] }).revocados.length,
    );
  await abrir();
  await expect(img).toHaveAttribute("src", /^blob:/);
  await page.getByRole("button", { name: "Cerrar imagen" }).click();
  await expect.poll(liberadas).toBe(1);
  await abrir();
  await expect(img).toBeVisible();
  await page.getByRole("button", { name: "Siguiente", exact: true }).click();
  await expect(page.getByText("Otra página", { exact: true })).toBeVisible();
  await expect(img).toHaveCount(0);
  await expect.poll(liberadas).toBe(2);
  await page.getByRole("button", { name: "Anterior", exact: true }).click();
  await abrir();
  await expect(img).toBeVisible();
  await page
    .getByRole("navigation")
    .getByRole("link", { name: "Solicitudes", exact: true })
    .click();
  await expect.poll(liberadas).toBe(3);
});

test("la retención y los metadatos se consultan en móvil, tableta y escritorio", async ({
  page,
}) => {
  await preparar(page, { varias: true });
  mkdirSync("artifacts/retencion", { recursive: true });
  for (const width of [320, 820, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await expect(
      page.getByRole("region", { name: "Evidencias registradas" }),
    ).toContainText("Imagen eliminada por retención");
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({
      path: `artifacts/retencion/evidencias-${width}.png`,
      fullPage: true,
    });
  }
});
