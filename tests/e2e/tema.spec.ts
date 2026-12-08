import { expect, test, type Locator } from "@playwright/test";
import {
  cargarPantalla,
  prepararResponsive,
  rutaSolicitud,
} from "./soporte-responsive";

async function comprobarContraste(
  locator: Locator,
  propiedad = "color",
  minimo = 4.5,
) {
  await expect(locator).toBeVisible();
  const contraste = await locator.evaluate((elemento, propiedadCss) => {
    function rgb(valor: string) {
      return Array.from(valor.matchAll(/[\d.]+/g), ([canal]) => Number(canal));
    }
    function luminancia(color: number[]) {
      const [r, g, b] = color.slice(0, 3).map((valor) => {
        const canal = valor / 255;
        return canal <= 0.04045
          ? canal / 12.92
          : ((canal + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    }
    const frente = getComputedStyle(elemento).getPropertyValue(propiedadCss);
    const capas: number[][] = [];
    // El anillo de foco queda fuera del control. Los textos se pintan encima.
    let actual =
      propiedadCss === "outline-color" ? elemento.parentElement : elemento;
    while (actual) {
      const fondo = rgb(getComputedStyle(actual).backgroundColor);
      capas.push(fondo);
      if ((fondo[3] ?? 1) === 1) break;
      actual = actual.parentElement;
    }
    const fondo = capas.reverse().reduce(
      (base, capa) => {
        const opacidad = capa[3] ?? 1;
        return base.map(
          (canal, i) => capa[i] * opacidad + canal * (1 - opacidad),
        );
      },
      [255, 255, 255],
    );
    const a = luminancia(rgb(frente));
    const b = luminancia(fondo);
    return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
  }, propiedad);
  expect(
    contraste,
    `Contraste de ${propiedad} en ${locator}`,
  ).toBeGreaterThanOrEqual(minimo);
}

for (const esquema of ["light", "dark"] as const) {
  test(`VitaGo sigue el sistema y conserva el contraste en modo ${esquema}`, async ({
    page,
  }, info) => {
    await page.emulateMedia({ colorScheme: esquema });
    await page.goto("/iniciar-sesion");
    const raiz = page.locator("html");
    await expect(raiz).toHaveCSS("color-scheme", esquema);
    const correo = page.getByLabel("Correo electrónico");
    await page.keyboard.press("Tab");
    await expect(correo).toBeFocused();
    await expect(correo).toHaveCSS("outline-style", "solid");
    await comprobarContraste(correo, "outline-color", 3);
    await comprobarContraste(correo, "border-top-color", 3);
    await comprobarContraste(page.locator(".form-contenedor > .muted"));
    await comprobarContraste(
      page.getByRole("button", { name: "Entrar al panel" }),
    );
    await page.screenshot({ path: info.outputPath("acceso.png") });

    const inesperadas = await prepararResponsive(page);
    await comprobarContraste(page.locator(".sidebar nav a.active"));
    await cargarPantalla(page, "/motoristas");
    await comprobarContraste(page.locator("main th").first());
    await comprobarContraste(page.locator("main td strong").first());
    await comprobarContraste(page.locator("main td .etiqueta").first());
    await page.screenshot({ path: info.outputPath("tabla.png") });

    await cargarPantalla(page, "/mi-cuenta");
    await page.getByRole("button", { name: "Cambiar mi contraseña" }).click();
    const formulario = page.getByRole("region", {
      name: "Cambiar mi contraseña",
    });
    await comprobarContraste(
      formulario.getByLabel("Contraseña actual", { exact: true }),
    );
    await comprobarContraste(
      formulario.getByRole("button", {
        name: "Confirmar nueva contraseña",
        exact: true,
      }),
    );
    await comprobarContraste(
      formulario.getByRole("button", { name: "Cancelar" }),
    );
    await page.screenshot({ path: info.outputPath("formulario.png") });

    await cargarPantalla(page, rutaSolicitud);
    await page.getByRole("button", { name: "Ver imagen", exact: true }).click();
    const visor = page.getByRole("region", { name: "Imagen de evidencia" });
    await expect(visor.getByRole("img")).toBeVisible();
    await comprobarContraste(visor.getByRole("heading"));
    await comprobarContraste(
      visor.getByRole("button", { name: "Cerrar imagen" }),
    );
    await visor.screenshot({ path: info.outputPath("visor.png") });
    const fondo = await visor.evaluate(
      (el) => getComputedStyle(el).backgroundColor,
    );
    await page.emulateMedia({
      colorScheme: esquema === "dark" ? "light" : "dark",
    });
    await expect(visor).not.toHaveCSS("background-color", fondo);
    await expect(visor.getByRole("img")).toBeVisible();
    await page.emulateMedia({ colorScheme: esquema });

    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole("button", { name: "Abrir navegación" }).click();
    const nav = page.getByRole("navigation", { name: "Navegación principal" });
    await comprobarContraste(
      nav.getByRole("link", { name: "Solicitudes", exact: true }),
    );
    await expect(page.locator(".fondo-menu")).toBeVisible();
    await page.screenshot({ path: info.outputPath("menu-movil.png") });
    await page.keyboard.press("Escape");
    await expect(
      page.getByRole("button", { name: "Abrir navegación" }),
    ).toBeFocused();
    expect(inesperadas).toEqual([]);
  });
}
