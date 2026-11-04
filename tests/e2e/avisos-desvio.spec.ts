import { expect, test, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { solicitud } from "../fixtures";
import { prepararMonitoreo, abrirMonitoreo } from "./soporte-monitoreo";
import { simularGoogleMaps } from "./mapa-doble";

async function preparar(page: Page) {
  await page.route("https://fonts.googleapis.com/**", (r) =>
    r.fulfill({ status: 200, contentType: "text/css", body: "" }),
  );
  await simularGoogleMaps(page);
  await prepararMonitoreo(page);
  const aviso = {
    id: "92566b94-d543-4b61-bc17-bf63a8aa3b58",
    tipo: "DESVIACION_RUTA",
    titulo: "Desvío de ruta detectado",
    mensaje: "Revisa el servicio reportado.",
    solicitud_id: solicitud.id,
    ruta: `/solicitudes/${solicitud.id}`,
    leida: false,
    leida_en: null as string | null,
    creado_en: "2026-11-03T11:00:00-06:00",
  };
  const control = {
    vencido: false,
    status: 200,
    leida: false,
    rutaExterna: false,
  };
  const peticiones: { metodo: string; ruta: string }[] = [];
  await page.route("**/api/v1/notificaciones/**", async (r) => {
    const ruta = new URL(r.request().url()).pathname;
    peticiones.push({ metodo: r.request().method(), ruta });
    const json = (datos: unknown, status = 200) =>
      r.fulfill({
        status,
        contentType: "application/json",
        body: JSON.stringify(datos),
      });
    if (control.status !== 200)
      return json({ detail: "Avisos no disponibles." }, control.status);
    if (ruta.endsWith("/marcar-leida/")) {
      if (control.vencido) return json({}, 404);
      control.leida = true;
      return json({
        ...aviso,
        leida: true,
        leida_en: "2026-11-03T11:05:00-06:00",
      });
    }
    if (ruta.endsWith("conteo-no-leidas/"))
      return json({
        conteo_no_leidas: control.vencido || control.leida ? 0 : 1,
      });
    const item = {
      ...aviso,
      leida: control.leida,
      leida_en: control.leida ? "2026-11-03T11:05:00-06:00" : null,
      ruta: control.rutaExterna ? "https://ajeno.example.test" : aviso.ruta,
    };
    return json({
      conteo: control.vencido ? 0 : 1,
      pagina_siguiente: null,
      pagina_anterior: null,
      resultados: control.vencido ? [] : [item, item],
    });
  });
  await abrirMonitoreo(page);
  const panel = page.getByRole("region", { name: "Desvíos y avisos" });
  await expect(panel.getByRole("status")).toContainText("1 sin leer");
  await panel.locator("summary").click();
  await expect(panel.getByText("Revisa el servicio reportado.")).toBeVisible();
  return { panel, control, peticiones };
}

test("muestra el desvío reportado una vez, conserva offset y enlace seguro sin afirmar estado activo", async ({
  page,
}) => {
  const { panel } = await preparar(page);
  await expect(
    panel.getByText("Desvío reportado", { exact: true }),
  ).toHaveCount(1);
  await expect(panel).toContainText("no confirma que siga activo");
  await expect(panel).toContainText("03/11/2026, 11:00 (UTC-06:00)");
  await expect(
    panel.getByRole("link", { name: "Ver solicitud" }),
  ).toHaveAttribute("href", `/solicitudes/${solicitud.id}`);
  await expect(page.locator("gmp-marcador-prueba")).toHaveCount(2);
});

test("marcar leído actualiza lista y contador sin cerrar ficticiamente el desvío", async ({
  page,
}) => {
  const { panel, peticiones } = await preparar(page);
  await panel.getByRole("button", { name: "Marcar leído" }).click();
  await expect(panel.getByRole("status")).toContainText("0 sin leer");
  await expect(panel.getByText("Leído", { exact: true })).toBeVisible();
  await expect(
    panel.getByText("Desvío reportado", { exact: true }),
  ).toBeVisible();
  expect(peticiones.filter((p) => p.metodo === "POST")).toHaveLength(1);
});

test("404 al marcar un aviso vencido lo retira, sin repetir escritura ni error de conexión", async ({
  page,
}) => {
  const { panel, control, peticiones } = await preparar(page);
  control.vencido = true;
  await panel.getByRole("button", { name: "Marcar leído" }).click();
  await expect(
    panel.getByText("El aviso ya no está disponible. Se actualizó la lista."),
  ).toBeVisible();
  await expect(
    panel.getByRole("status").filter({ hasText: "0 sin leer" }),
  ).toBeVisible();
  await expect(
    panel.getByText("Desvío reportado", { exact: true }),
  ).toHaveCount(0);
  expect(peticiones.filter((p) => p.metodo === "POST")).toHaveLength(1);
});

test("al recuperar red reemplaza los avisos y no abre enlaces externos", async ({
  page,
}) => {
  const { panel, control } = await preparar(page);
  control.rutaExterna = true;
  await panel.getByRole("button", { name: "Actualizar avisos" }).click();
  await expect(panel.getByText("Revisa el servicio reportado.")).toBeVisible();
  await expect(panel.getByRole("link", { name: "Ver solicitud" })).toHaveCount(
    0,
  );
  control.vencido = true;
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect(panel.getByRole("status")).toContainText("0 sin leer");
  await expect(panel.getByText("Revisa el servicio reportado.")).toHaveCount(0);
});

test("403 de avisos se muestra sin ocultar el mapa autorizado y permite reintentar", async ({
  page,
}) => {
  const { panel, control } = await preparar(page);
  control.status = 403;
  await panel.getByRole("button", { name: "Actualizar avisos" }).click();
  await expect(panel.getByRole("alert")).toContainText("Avisos no disponibles");
  await expect(page.locator("gmp-marcador-prueba")).toHaveCount(2);
  control.status = 200;
  await panel.getByRole("button", { name: "Volver a intentar" }).click();
  await expect(panel.getByText("Revisa el servicio reportado.")).toBeVisible();
});

test("avisos se mantienen dentro del ancho móvil y de escritorio", async ({
  page,
}) => {
  const { panel } = await preparar(page);
  mkdirSync("artifacts/reportes", { recursive: true });
  await expect(page.locator("gmp-marcador-prueba")).toHaveCount(2);
  for (const width of [320, 1440]) {
    await page.setViewportSize({ width, height: 1000 });
    await expect(
      panel.getByText("Revisa el servicio reportado."),
    ).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await page.screenshot({
      path: `artifacts/reportes/avisos-${width}.png`,
      fullPage: true,
    });
  }
});
