import { expect, test, type Page } from "@playwright/test";
import { readFileSync, mkdirSync } from "node:fs";
import { lista, perfil, tokens, motorista } from "../fixtures";
import type { Perfil } from "../../src/contratos";
import { tiposReporte } from "../../src/archivos-reporte";

async function preparar(page: Page, usuario: Perfil = perfil) {
  const peticiones: { url: URL; bearer: string | undefined }[] = [];
  const control = { status: 200, html: false, errorFormato: "" };
  await page.route("https://fonts.googleapis.com/**", (r) =>
    r.fulfill({ status: 200, contentType: "text/css", body: "" }),
  );
  await page.addInitScript(() => {
    const datos = { creadas: [] as string[], revocadas: [] as string[] };
    (window as unknown as { urls: typeof datos }).urls = datos;
    const crear = URL.createObjectURL.bind(URL),
      revocar = URL.revokeObjectURL.bind(URL);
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
  await page.route("http://api.vitago.test/api/v1/**", async (r) => {
    const url = new URL(r.request().url());
    const json = (dato: unknown, status = 200) =>
      r.fulfill({
        status,
        contentType: "application/json",
        body: JSON.stringify(dato),
      });
    if (url.pathname.endsWith("iniciar-sesion/")) return json(tokens);
    if (url.pathname.endsWith("mi-perfil/")) return json(usuario);
    if (url.pathname.endsWith("/repartidores/resumenes/")) return json(lista);
    if (url.pathname.endsWith("/reportes/motoristas/descargar/")) {
      peticiones.push({ url, bearer: r.request().headers().authorization });
      if (control.status !== 200)
        return json(
          control.status === 400
            ? control.errorFormato
              ? { formato: control.errorFormato }
              : {
                  fecha_hasta: [
                    "El reporte admite como máximo 31 días. Reduzca el período.",
                  ],
                }
            : { detail: "Descarga no autorizada." },
          control.status,
        );
      const pdf = url.searchParams.get("formato") === "pdf";
      return r.fulfill({
        status: 200,
        contentType: control.html
          ? "text/html"
          : pdf
            ? tiposReporte.pdf
            : tiposReporte.xlsx,
        headers: {
          "Access-Control-Expose-Headers": "Content-Disposition",
          "Content-Disposition": `attachment; filename="vitago-prueba.${pdf ? "pdf" : "xlsx"}"`,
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
  return { peticiones, control };
}

test("Excel/PDF descargan bytes y nombre del backend, con empresa fija y sin paginación", async ({
  page,
}) => {
  const { peticiones } = await preparar(page);
  const panel = page.getByRole("region", {
    name: "Descargar reportes de motoristas",
  });
  await expect(panel.getByText("ID de empresa", { exact: true })).toHaveCount(
    0,
  );
  await panel.getByLabel("Desde", { exact: true }).fill("2026-11-01");
  await panel.getByLabel("Hasta (inclusive)").fill("2026-11-03");
  await panel.getByLabel("Perfiles del reporte").selectOption("false");
  await panel.getByLabel("Motorista del reporte").fill(motorista.id);
  for (const formato of ["xlsx", "pdf"]) {
    await panel
      .getByRole("combobox", { name: "Formato", exact: true })
      .selectOption(formato);
    const listo = page.waitForEvent("download");
    await panel.getByRole("button", { name: "Descargar reporte" }).click();
    const descarga = await listo;
    expect(descarga.suggestedFilename()).toBe(`vitago-prueba.${formato}`);
    const bytes = readFileSync((await descarga.path())!);
    expect(bytes.subarray(0, 2).toString()).toBe(
      formato === "pdf" ? "%P" : "PK",
    );
    const consulta = peticiones.at(-1)!;
    expect(consulta.bearer).toBe("Bearer acceso-prueba");
    expect(consulta.url.searchParams.get("empresa_id")).toBe(perfil.empresa.id);
    expect(consulta.url.searchParams.get("activo")).toBe("false");
    expect(consulta.url.searchParams.get("fecha_desde")).toBe("2026-11-01");
    expect(consulta.url.searchParams.get("repartidor_id")).toBe(motorista.id);
    expect(consulta.url.searchParams.has("pagina")).toBe(false);
  }
  await expect
    .poll(() =>
      page.evaluate(() => {
        const { creadas, revocadas } = (
          window as unknown as {
            urls: { creadas: string[]; revocadas: string[] };
          }
        ).urls;
        return (
          creadas.length === 2 && creadas.every((u) => revocadas.includes(u))
        );
      }),
    )
    .toBe(true);
});

test("día del servidor por defecto y JSON 400 conservan los filtros y el JWT", async ({
  page,
}) => {
  const { peticiones, control } = await preparar(page);
  const panel = page.getByRole("region", {
    name: "Descargar reportes de motoristas",
  });
  control.status = 400;
  await panel.getByRole("button", { name: "Descargar reporte" }).click();
  await expect(panel.getByRole("alert")).toContainText("31 días");
  expect(peticiones).toHaveLength(1);
  expect(peticiones[0].url.searchParams.has("activo")).toBe(false);
  expect(peticiones[0].url.searchParams.has("fecha_desde")).toBe(false);
  expect(peticiones[0].url.searchParams.has("fecha_hasta")).toBe(false);
  await panel.getByLabel("Desde", { exact: true }).fill("2026-11-01");
  await panel.getByLabel("Hasta (inclusive)").fill("2026-11-03");
  await panel.getByRole("button", { name: "Descargar reporte" }).click();
  await expect(panel.getByRole("alert")).toBeVisible();
  await expect(panel.getByLabel("Hasta (inclusive)")).toHaveValue("2026-11-03");
  control.status = 200;
  const listo = page.waitForEvent("download");
  await panel.getByRole("button", { name: "Descargar reporte" }).click();
  await listo;
  expect(peticiones.at(-1)!.bearer).toBe("Bearer acceso-prueba");
});

for (const mensaje of [
  "Un texto supera la altura máxima de Excel. Descargue el reporte en PDF para verlo completo.",
  "Un texto supera los 32767 caracteres por celda de Excel. Descargue el reporte en PDF.",
]) {
  test(`Excel 400 permite elegir PDF con los mismos filtros: ${mensaje}`, async ({
    page,
  }) => {
    const { peticiones, control } = await preparar(page);
    const panel = page.getByRole("region", {
      name: "Descargar reportes de motoristas",
    });
    const formato = panel.getByRole("combobox", {
      name: "Formato",
      exact: true,
    });
    await expect(formato).not.toHaveAttribute("aria-describedby");
    await panel.getByLabel("Desde", { exact: true }).fill("2026-11-01");
    await panel.getByLabel("Hasta (inclusive)").fill("2026-11-03");
    await panel.getByLabel("Perfiles del reporte").selectOption("false");
    await panel.getByLabel("Motorista del reporte").fill(motorista.id);
    let descargas = 0;
    page.on("download", () => descargas++);
    control.status = 400;
    control.errorFormato = mensaje;
    await panel.getByRole("button", { name: "Descargar reporte" }).click();
    await expect(panel.getByRole("alert")).toContainText(mensaje);
    await expect(formato).toHaveAttribute("aria-invalid", "true");
    await expect(formato).toHaveAttribute(
      "aria-describedby",
      "descarga-formato-error",
    );
    await expect(formato).toHaveAccessibleDescription(mensaje);
    await expect(panel.getByRole("status")).toHaveCount(0);
    expect(peticiones).toHaveLength(1);
    expect(descargas).toBe(0);
    // El enlace del resumen enfoca el selector; la elección y descarga son explícitas.
    await panel.getByRole("alert").getByRole("link").click();
    await expect(formato).toBeFocused();
    await formato.press("ArrowDown");
    await formato.press("Tab");
    await expect(formato).toHaveValue("pdf");
    await expect(panel.getByLabel("Desde", { exact: true })).toHaveValue(
      "2026-11-01",
    );
    await expect(panel.getByLabel("Hasta (inclusive)")).toHaveValue(
      "2026-11-03",
    );
    expect(peticiones).toHaveLength(1);
    const filtrosExcel = Object.fromEntries(peticiones[0].url.searchParams);
    control.status = 200;
    const listo = page.waitForEvent("download");
    await panel.getByRole("button", { name: "Descargar reporte" }).click();
    const pdf = await listo;
    expect(pdf.suggestedFilename()).toBe("vitago-prueba.pdf");
    expect(readFileSync((await pdf.path())!).toString()).toBe(
      "%PDF-1.7\nreporte ficticio",
    );
    expect(peticiones).toHaveLength(2);
    expect(Object.fromEntries(peticiones[1].url.searchParams)).toEqual({
      ...filtrosExcel,
      formato: "pdf",
    });
    expect(peticiones[1].bearer).toBe("Bearer acceso-prueba");
    await expect(panel.getByRole("alert")).toHaveCount(0);
    await expect(formato).not.toHaveAttribute("aria-describedby");
    await expect(formato).not.toHaveAttribute("aria-invalid");
    await expect(panel.getByRole("status")).toContainText("vitago-prueba.pdf");
  });
}

test("un 403 o HTML inesperado no se guarda como archivo ni se convierte en fallo de conexión", async ({
  page,
}) => {
  const { control, peticiones } = await preparar(page);
  const panel = page.getByRole("region", {
    name: "Descargar reportes de motoristas",
  });
  let descargas = 0;
  page.on("download", () => descargas++);
  control.status = 403;
  await panel.getByRole("button", { name: "Descargar reporte" }).click();
  await expect(panel.getByRole("alert")).toContainText(
    "Descarga no autorizada",
  );
  expect(peticiones).toHaveLength(1);
  control.status = 200;
  control.html = true;
  await panel.getByRole("button", { name: "Descargar reporte" }).click();
  await expect(panel.getByRole("alert")).toContainText(
    "Content-Type de reporte",
  );
  expect(descargas).toBe(0);
  await expect(
    page.getByText("No se pudo conectar con el servidor.", { exact: false }),
  ).toHaveCount(0);
});

test("Network global exporta su flota sin empresa y el alcance de sucursal no ofrece descarga", async ({
  page,
}) => {
  const red: Perfil = {
    ...perfil,
    empresa: null,
    roles: perfil.roles.map((r) => ({
      ...r,
      codigo: "OPERADOR_RED",
      tipo_alcance: "GLOBAL",
      empresa_id: null,
    })),
  };
  const { peticiones } = await preparar(page, red);
  const panel = page.getByRole("region", {
    name: "Descargar reportes de motoristas",
  });
  const listo = page.waitForEvent("download");
  await panel.getByRole("button", { name: "Descargar reporte" }).click();
  await listo;
  expect(peticiones[0].url.searchParams.has("empresa_id")).toBe(false);
});

test("consulta de sucursal conserva resúmenes sin ofrecer exportar historial completo", async ({
  page,
}) => {
  await preparar(page, {
    ...perfil,
    roles: perfil.roles.map((r) => ({ ...r, tipo_alcance: "SUCURSAL" })),
  });
  await expect(
    page.getByRole("region", { name: "Descargar reportes de motoristas" }),
  ).toHaveCount(0);
});

test("descarga se cancela al salir de la pantalla", async ({ page }) => {
  await preparar(page);
  let liberar!: () => void;
  const pendiente = new Promise<void>((resolve) => {
    liberar = resolve;
  });
  await page.route("**/api/v1/reportes/motoristas/descargar/**", async (r) => {
    await pendiente;
    await r
      .fulfill({ status: 200, contentType: tiposReporte.pdf, body: "%PDF" })
      .catch(() => {});
  });
  let descargas = 0;
  page.on("download", () => descargas++);
  const peticion = page.waitForRequest(
    "**/api/v1/reportes/motoristas/descargar/**",
  );
  await page.getByRole("button", { name: "Descargar reporte" }).click();
  await peticion;
  await page
    .getByRole("navigation", { name: "Navegación principal" })
    .getByRole("link", { name: "Administración", exact: true })
    .click();
  liberar();
  await expect(
    page.getByRole("heading", { name: "Administración", exact: true }),
  ).toBeVisible();
  expect(descargas).toBe(0);
});

test("reportes conservan el ancho móvil, tableta y escritorio", async ({
  page,
}) => {
  await preparar(page);
  mkdirSync("artifacts/reportes", { recursive: true });
  for (const width of [320, 820, 1440]) {
    await page.setViewportSize({ width, height: 1000 });
    await expect(
      page.getByRole("region", { name: "Descargar reportes de motoristas" }),
    ).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await page.screenshot({
      path: `artifacts/reportes/descarga-${width}.png`,
      fullPage: true,
    });
  }
});
