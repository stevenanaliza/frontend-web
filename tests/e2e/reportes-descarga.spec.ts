import { expect, test, type Page } from "@playwright/test";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import {
  lista,
  perfil,
  serieEntregasPara,
  tokens,
  motorista,
} from "../fixtures";
import type { Perfil } from "../../src/contratos";
import { tiposReporte } from "../../src/archivos-reporte";

const perfilConGrafica: Perfil = {
  ...perfil,
  permisos: [...perfil.permisos, "empresa.ver"],
};

async function preparar(
  page: Page,
  usuario: Perfil = perfilConGrafica,
  abrirReportes = true,
) {
  const peticiones: {
    url: URL;
    bearer: string | undefined;
    tipo: "motoristas" | "servicios";
  }[] = [];
  const consultasGrafica: URL[] = [];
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
    if (url.pathname.endsWith("/reportes/motoristas/entregas/")) {
      consultasGrafica.push(url);
      return json(serieEntregasPara(url.searchParams));
    }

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
  return { peticiones, control, consultasGrafica };
}

test("la gráfica compara todos los motoristas y admite selección múltiple por rango", async ({
  page,
}) => {
  await preparar(page);
  const panel = page.getByRole("region", { name: "Viajes por motorista" });
  await expect(panel.getByRole("list")).toBeVisible();
  const filtros: URLSearchParams[] = [];
  await page.route("**/api/v1/reportes/motoristas/entregas/**", (route) => {
    const query = new URL(route.request().url()).searchParams;
    filtros.push(query);
    return route.fulfill({
      json: {
        empresa_id: query.get("empresa_id"),
        fecha_desde: query.get("fecha_desde"),
        fecha_hasta: query.get("fecha_hasta"),
        motoristas: [
          {
            repartidor: {
              id: "motorista-ana",
              nombres: "Ana",
              apellidos: "Paz",
            },
            total_periodo: 3,
            entregas_por_dia: [
              { fecha_operativa: "2025-11-01", entregadas: 3 },
            ],
          },
          {
            repartidor: {
              id: "motorista-luis",
              nombres: "Luis",
              apellidos: "Mora",
            },
            total_periodo: 5,
            entregas_por_dia: [
              { fecha_operativa: "2025-10-31", entregadas: 1 },
              { fecha_operativa: "2025-11-02", entregadas: 4 },
            ],
          },
          ...[
            { id: "motorista-elena", nombre: "Elena", entregas: 2 },
            { id: "motorista-marta", nombre: "Marta", entregas: 1 },
            { id: "motorista-rafael", nombre: "Rafael", entregas: 1 },
          ].map(({ id, nombre, entregas }) => ({
            repartidor: { id, nombres: nombre, apellidos: "Díaz" },
            total_periodo: entregas,
            entregas_por_dia: [
              { fecha_operativa: "2025-11-02", entregadas: entregas },
            ],
          })),
        ],
      },
    });
  });
  await panel.getByLabel("Desde").fill("2025-11-01");
  await panel.getByLabel("Hasta").fill("2025-10-31");
  await panel.getByRole("button", { name: "Comparar" }).click();
  await expect(panel.getByRole("alert")).toContainText("igual o posterior");
  expect(filtros).toHaveLength(0);
  await panel.getByLabel("Desde").fill("2025-10-31");
  await panel.getByLabel("Hasta").fill("2025-11-02");
  await panel.getByRole("button", { name: "Comparar" }).click();
  await expect(panel.getByRole("status")).toContainText(
    "Total del período · 12 entregas completadas",
  );
  const grafico = panel.getByRole("img", {
    name: "Gráfico de líneas de entregas acumuladas por fecha",
  });
  await expect(grafico).toBeVisible();
  await expect
    .poll(() =>
      grafico.evaluate((lienzo: HTMLCanvasElement) =>
        lienzo
          .getContext("2d")!
          .getImageData(0, 0, lienzo.width, lienzo.height)
          .data.some((valor, indice) => indice % 4 === 3 && valor > 0),
      ),
    )
    .toBe(true);
  const leyenda = panel
    .getByRole("list", { name: "Motoristas por entregas completadas" })
    .getByRole("listitem");
  await expect(leyenda).toHaveCount(5);
  await expect(grafico).toHaveAccessibleDescription("Todos los motoristas (5)");
  await expect(leyenda.nth(0)).toContainText("Luis Mora");
  await expect(leyenda.nth(0)).toContainText("5 entregas");
  await expect(leyenda.nth(1)).toContainText("Ana Paz");
  await expect(leyenda.nth(1)).toContainText("3 entregas");
  const imagen = async () =>
    createHash("sha256")
      .update(
        await grafico.evaluate((lienzo: HTMLCanvasElement) =>
          lienzo.toDataURL(),
        ),
      )
      .digest("hex");
  const graficoAlCierre = await imagen();
  const dia = panel.getByRole("slider", { name: "Día del gráfico" });
  await dia.press("Home");
  await expect(dia).toHaveAttribute("aria-valuetext", /31.*octubre/);
  await expect(leyenda.nth(0)).toContainText("1 entrega");
  await expect(leyenda.nth(1)).toContainText("0 entregas");
  await expect.poll(imagen).not.toBe(graficoAlCierre);
  const ana = panel.getByRole("checkbox", { name: "Ana Paz" });
  const rafael = panel.getByRole("checkbox", { name: "Rafael Díaz" });
  const todos = panel.getByRole("button", { name: "Ver todos" });
  await expect(ana).not.toBeChecked();
  await expect(rafael).not.toBeChecked();
  await expect(todos).toBeDisabled();

  const graficoCompleto = await imagen();
  await ana.press("Space");
  await expect(ana).toBeChecked();
  await expect(grafico).toHaveAccessibleDescription("1 de 5 motoristas");
  await expect(
    panel.getByText("Total de la selección · 3 entregas", { exact: true }),
  ).toBeVisible();
  await expect.poll(imagen).not.toBe(graficoCompleto);
  const graficoAna = await imagen();
  await panel.getByText("Rafael Díaz", { exact: true }).click();
  await expect(rafael).toBeChecked();
  await expect(grafico).toHaveAccessibleDescription("2 de 5 motoristas");
  await expect(
    panel.getByText("Total de la selección · 4 entregas", { exact: true }),
  ).toBeVisible();
  await expect.poll(imagen).not.toBe(graficoAna);
  await expect(leyenda).toHaveCount(5);

  await ana.uncheck();
  await rafael.uncheck();
  await expect(grafico).toHaveAccessibleDescription("Todos los motoristas (5)");
  await expect.poll(imagen).toBe(graficoCompleto);
  await rafael.check();
  await todos.click();
  await expect(rafael).not.toBeChecked();
  await expect(grafico).toHaveAccessibleDescription("Todos los motoristas (5)");

  await dia.press("End");
  await expect(leyenda.nth(0)).toContainText("5 entregas");
  expect(filtros.map((query) => Object.fromEntries(query))).toEqual([
    {
      fecha_desde: "2025-10-31",
      fecha_hasta: "2025-11-02",
      empresa_id: perfil.empresa.id,
    },
  ]);
  await page.setViewportSize({ width: 320, height: 900 });
  const desde = await panel.getByLabel("Desde").boundingBox();
  const hasta = await panel.getByLabel("Hasta").boundingBox();
  expect(hasta!.y).toBeGreaterThan(desde!.y + desde!.height);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(320);
});

test("los períodos rápidos aplican las fechas de Honduras incluso al cambiar de año", async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date("2026-01-03T04:30:00Z"));
  const { consultasGrafica } = await preparar(page);
  const panel = page.getByRole("region", { name: "Viajes por motorista" });
  for (const [atajo, desde, hasta] of [
    ["Últimos 7 días", "2025-12-27", "2026-01-02"],
    ["Este mes", "2026-01-01", "2026-01-02"],
    ["Mes anterior", "2025-12-01", "2025-12-31"],
  ]) {
    await panel.getByRole("button", { name: atajo, exact: true }).click();
    await expect(panel.getByLabel("Desde")).toHaveValue(desde);
    await expect(panel.getByLabel("Hasta")).toHaveValue(hasta);
    await expect
      .poll(() => consultasGrafica.at(-1)?.searchParams.get("fecha_desde"))
      .toBe(desde);
    expect(consultasGrafica.at(-1)?.searchParams.get("fecha_hasta")).toBe(
      hasta,
    );
  }
});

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
    ...perfilConGrafica,
    empresa: null,
    roles: perfil.roles.map((rol) => ({
      ...rol,
      codigo: "OPERADOR_RED",
      tipo_alcance: "GLOBAL",
      empresa_id: null,
    })),
  };
  const { peticiones, consultasGrafica } = await preparar(page, red);
  await expect(
    page.getByRole("region", { name: "Viajes por motorista" }).getByRole("img"),
  ).toBeVisible();
  expect(consultasGrafica).toHaveLength(1);
  expect(consultasGrafica[0].searchParams.has("empresa_id")).toBe(false);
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
    page.getByRole("heading", { name: "No tienes acceso a los reportes" }),
  ).toBeVisible();
});

test("el permiso de gráfico de sucursal permite consultar la serie y conserva el alcance de descargas", async ({
  page,
}) => {
  await preparar(page, {
    ...perfilConGrafica,
    roles: perfil.roles.map((rol) => ({ ...rol, tipo_alcance: "SUCURSAL" })),
  });
  await expect(
    page.getByRole("region", { name: "Viajes por motorista" }).getByRole("img"),
  ).toBeVisible();
  await expect(
    page.getByRole("region", { name: "Reportes administrativos" }),
  ).toHaveCount(0);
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
