import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { lista, perfil, tokens, motorista } from "../fixtures";
import type { Perfil } from "../../src/contratos";
import { tiposReporte } from "../../src/archivos-reporte";

async function preparar(
  page: Page,
  usuario: Perfil = perfil,
  abrirReportes = true,
) {
  const peticiones: {
    url: URL;
    bearer: string | undefined;
    tipo: "motoristas" | "servicios";
  }[] = [];
  const control = { status: 200, html: false, errorFormato: "" };
  await page.route("https://fonts.googleapis.com/**", (ruta) =>
    ruta.fulfill({ status: 200, contentType: "text/css", body: "" }),
  );
  await page.addInitScript(() => {
    const datos = { creadas: [] as string[], revocadas: [] as string[] };
    (window as unknown as { urls: typeof datos }).urls = datos;
    const crear = URL.createObjectURL.bind(URL);
    const revocar = URL.revokeObjectURL.bind(URL);
    URL.createObjectURL = (blob) => {
      const url = crear(blob);
      datos.creadas.push(url);
      return url;
    };
    URL.revokeObjectURL = (url) => {
      datos.revocadas.push(url);
      revocar(url);
    };
  });
  await page.route("http://api.vitago.test/api/v1/**", async (ruta) => {
    const url = new URL(ruta.request().url());
    const json = (dato: unknown, status = 200) =>
      ruta.fulfill({
        status,
        contentType: "application/json",
        body: JSON.stringify(dato),
      });
    if (url.pathname.endsWith("iniciar-sesion/")) return json(tokens);
    if (url.pathname.endsWith("mi-perfil/")) return json(usuario);
    if (url.pathname.endsWith("/repartidores/resumenes/")) return json(lista);

    const tipo = url.pathname.endsWith("/reportes/motoristas/descargar/")
      ? "motoristas"
      : url.pathname.endsWith("/reportes/servicios/descargar/")
        ? "servicios"
        : null;
    if (tipo) {
      peticiones.push({
        url,
        bearer: ruta.request().headers().authorization,
        tipo,
      });
      if (control.status !== 200)
        return json(
          control.status === 400
            ? control.errorFormato
              ? { formato: control.errorFormato }
              : tipo === "motoristas"
                ? { mes: ["Selecciona un mes válido."] }
                : { fecha: ["Selecciona una fecha válida."] }
            : { detail: "Descarga no autorizada." },
          control.status,
        );
      const pdf = url.searchParams.get("formato") === "pdf";
      return ruta.fulfill({
        status: 200,
        contentType: control.html
          ? "text/html"
          : pdf
            ? tiposReporte.pdf
            : tiposReporte.xlsx,
        headers: {
          "Access-Control-Expose-Headers": "Content-Disposition",
          "Content-Disposition": `attachment; filename="vitago-${tipo}-prueba.${pdf ? "pdf" : "xlsx"}"`,
        },
        body: pdf
          ? Buffer.from("%PDF-1.7\nreporte ficticio")
          : Buffer.from([80, 75, 3, 4, 0, 255]),
      });
    }
    throw Error(`Petición inesperada: ${url.pathname}`);
  });
  await page.goto("/");
  await page.getByLabel("Correo electrónico").fill("admin@example.test");
  await page.getByLabel("Contraseña", { exact: true }).fill("prueba");
  await page.getByRole("button", { name: "Entrar al panel" }).click();
  await expect(
    page.getByRole("heading", { name: "Resúmenes diarios", exact: true }),
  ).toBeVisible();
  if (abrirReportes) {
    await page
      .getByRole("navigation", { name: "Navegación principal" })
      .getByRole("link", { name: "Reportes", exact: true })
      .click();
    await expect(
      page.getByRole("heading", { name: "Reportes", exact: true }),
    ).toBeVisible();
  }
  return { peticiones, control };
}

test("resumen mensual y quincenal envía solo los filtros 0.57", async ({
  page,
}) => {
  const { peticiones } = await preparar(page);
  const panel = page.getByRole("region", { name: "Resumen de motoristas" });
  await expect(
    panel.getByRole("button", { name: "Descargar resumen" }),
  ).toHaveCSS("background-color", "rgb(209, 57, 61)");
  await expect(panel.getByText("ID de empresa", { exact: true })).toHaveCount(
    0,
  );
  await panel.getByLabel("Mes y año").fill("2026-10");
  await panel.getByLabel("Motoristas incluidos").selectOption("false");
  await panel.getByLabel(/Motorista específico/).fill(motorista.id);

  const primera = page.waitForEvent("download");
  await panel.getByRole("button", { name: "Descargar resumen" }).click();
  expect((await primera).suggestedFilename()).toBe(
    "vitago-motoristas-prueba.xlsx",
  );
  expect(peticiones[0].url.searchParams.get("periodo")).toBe("MENSUAL");
  expect(peticiones[0].url.searchParams.get("mes")).toBe("2026-10");
  expect(peticiones[0].url.searchParams.has("quincena")).toBe(false);
  expect(peticiones[0].url.searchParams.has("fecha_desde")).toBe(false);
  expect(peticiones[0].url.searchParams.get("empresa_id")).toBe(
    perfil.empresa.id,
  );
  expect(peticiones[0].bearer).toBe("Bearer acceso-prueba");

  await panel.getByLabel("Período").selectOption("QUINCENAL");
  await panel.locator("#resumen-motoristas-quincena").selectOption("2");
  await panel.getByLabel("Formato").selectOption("pdf");
  const segunda = page.waitForEvent("download");
  await panel.getByRole("button", { name: "Descargar resumen" }).click();
  const descarga = await segunda;
  expect(descarga.suggestedFilename()).toBe("vitago-motoristas-prueba.pdf");
  expect(
    readFileSync((await descarga.path())!)
      .subarray(0, 4)
      .toString(),
  ).toBe("%PDF");
  expect(peticiones[1].url.searchParams.get("periodo")).toBe("QUINCENAL");
  expect(peticiones[1].url.searchParams.get("quincena")).toBe("2");
});

test("servicios diarios usa endpoint, fecha y filtros independientes", async ({
  page,
}) => {
  const { peticiones } = await preparar(page);
  const panel = page.getByRole("region", {
    name: "Servicios diarios asignados",
  });
  await panel.getByLabel("Día de los servicios").fill("2026-10-27");
  await panel.getByLabel("Motoristas incluidos").selectOption("true");
  await panel.getByLabel(/Motorista específico/).fill(motorista.id);
  const listo = page.waitForEvent("download");
  await panel.getByRole("button", { name: "Descargar servicios" }).click();
  expect((await listo).suggestedFilename()).toBe(
    "vitago-servicios-prueba.xlsx",
  );
  expect(peticiones[0].tipo).toBe("servicios");
  expect(peticiones[0].url.searchParams.get("fecha")).toBe("2026-10-27");
  expect(peticiones[0].url.searchParams.get("activo")).toBe("true");
  expect(peticiones[0].url.searchParams.get("repartidor_id")).toBe(
    motorista.id,
  );
  expect(peticiones[0].url.searchParams.has("periodo")).toBe(false);
  expect(peticiones[0].url.searchParams.has("mes")).toBe(false);
});

test("los filtros obligatorios detienen la solicitud y el error 400 conserva valores", async ({
  page,
}) => {
  const { peticiones, control } = await preparar(page);
  const panel = page.getByRole("region", { name: "Resumen de motoristas" });
  await panel.getByRole("button", { name: "Descargar resumen" }).click();
  expect(peticiones).toHaveLength(0);
  await expect(panel.getByLabel("Mes y año")).toBeFocused();

  await panel.getByLabel("Mes y año").fill("2026-10");
  control.status = 400;
  await panel.getByRole("button", { name: "Descargar resumen" }).click();
  await expect(panel.getByRole("alert")).toContainText("mes válido");
  await expect(panel.getByLabel("Mes y año")).toHaveValue("2026-10");
  expect(peticiones).toHaveLength(1);
});

test("error de Excel permite elegir PDF conservando el período", async ({
  page,
}) => {
  const { peticiones, control } = await preparar(page);
  const panel = page.getByRole("region", { name: "Resumen de motoristas" });
  const formato = panel.getByLabel("Formato");
  await panel.getByLabel("Mes y año").fill("2026-10");
  await panel.getByLabel("Período").selectOption("QUINCENAL");
  await panel.locator("#resumen-motoristas-quincena").selectOption("1");
  control.status = 400;
  control.errorFormato =
    "Un texto supera la altura máxima de Excel. Descargue el reporte en PDF.";
  await panel.getByRole("button", { name: "Descargar resumen" }).click();
  await expect(panel.getByRole("alert")).toContainText("PDF");
  await expect(formato).toHaveAttribute("aria-invalid", "true");
  await panel.getByRole("alert").getByRole("link").click();
  await expect(formato).toBeFocused();
  await formato.selectOption("pdf");
  control.status = 200;
  const listo = page.waitForEvent("download");
  await panel.getByRole("button", { name: "Descargar resumen" }).click();
  await listo;
  expect(Object.fromEntries(peticiones[1].url.searchParams)).toEqual({
    ...Object.fromEntries(peticiones[0].url.searchParams),
    formato: "pdf",
  });
});

test("403 y HTML inesperado no se guardan como archivo", async ({ page }) => {
  const { control, peticiones } = await preparar(page);
  const panel = page.getByRole("region", {
    name: "Servicios diarios asignados",
  });
  await panel.getByLabel("Día de los servicios").fill("2026-10-27");
  let descargas = 0;
  page.on("download", () => descargas++);
  control.status = 403;
  await panel.getByRole("button", { name: "Descargar servicios" }).click();
  await expect(panel.getByRole("alert")).toContainText(
    "Descarga no autorizada",
  );
  control.status = 200;
  control.html = true;
  await panel.getByRole("button", { name: "Descargar servicios" }).click();
  await expect(panel.getByRole("alert")).toContainText(
    "Content-Type de reporte",
  );
  expect(peticiones).toHaveLength(2);
  expect(descargas).toBe(0);
});

test("Network global no envía empresa", async ({ page }) => {
  const red: Perfil = {
    ...perfil,
    empresa: null,
    roles: perfil.roles.map((rol) => ({
      ...rol,
      codigo: "OPERADOR_RED",
      tipo_alcance: "GLOBAL",
      empresa_id: null,
    })),
  };
  const { peticiones } = await preparar(page, red);
  const panel = page.getByRole("region", { name: "Resumen de motoristas" });
  await panel.getByLabel("Mes y año").fill("2026-10");
  const listo = page.waitForEvent("download");
  await panel.getByRole("button", { name: "Descargar resumen" }).click();
  await listo;
  expect(peticiones[0].url.searchParams.has("empresa_id")).toBe(false);
});

test("el alcance de sucursal no ofrece reportes completos", async ({
  page,
}) => {
  await preparar(
    page,
    {
      ...perfil,
      roles: perfil.roles.map((rol) => ({ ...rol, tipo_alcance: "SUCURSAL" })),
    },
    false,
  );
  await page.goto("/reportes");
  await expect(
    page.getByRole("heading", { name: "No tienes acceso a las descargas" }),
  ).toBeVisible();
});

test("la descarga se cancela al salir de la pantalla", async ({ page }) => {
  await preparar(page);
  let liberar!: () => void;
  const pendiente = new Promise<void>((resolve) => {
    liberar = resolve;
  });
  await page.route(
    "**/api/v1/reportes/motoristas/descargar/**",
    async (ruta) => {
      await pendiente;
      await ruta
        .fulfill({ status: 200, contentType: tiposReporte.xlsx, body: "PK" })
        .catch(() => {});
    },
  );
  const panel = page.getByRole("region", { name: "Resumen de motoristas" });
  await panel.getByLabel("Mes y año").fill("2026-10");
  const peticion = page.waitForRequest(
    "**/api/v1/reportes/motoristas/descargar/**",
  );
  await panel.getByRole("button", { name: "Descargar resumen" }).click();
  await peticion;
  await page
    .getByRole("navigation", { name: "Navegación principal" })
    .getByRole("link", { name: "Resumen diario", exact: true })
    .click();
  liberar();
  await expect(
    page.getByRole("heading", { name: "Resúmenes diarios", exact: true }),
  ).toBeVisible();
});

test("los dos reportes caben en móvil, tableta y escritorio sin IDs repetidos", async ({
  page,
}) => {
  await preparar(page);
  for (const width of [320, 820, 1440]) {
    await page.setViewportSize({ width, height: 1000 });
    await expect(
      page.getByRole("region", { name: "Reportes administrativos" }),
    ).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  }
  expect(
    await page.evaluate(() => {
      const ids = [...document.querySelectorAll("[id]")].map((n) => n.id);
      return ids.length - new Set(ids).size;
    }),
  ).toBe(0);
});
