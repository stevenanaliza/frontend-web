import { test, expect, type Page } from "@playwright/test";
import { createServer, type Server } from "node:http";
import { perfil, tokens, lista } from "../fixtures";

const origen = "http://127.0.0.1:5184";
const apiOrigen = "http://127.0.0.1:5185";
const clave = `vitago:corporate:${apiOrigen}:sesion`;
const usuarioId = "11111111-1111-4111-8111-111111111111";
const perfilWeb = {
  ...perfil,
  usuario: { ...perfil.usuario, id: usuarioId },
  permisos: [...perfil.permisos, "usuario.administrar"],
};
let backend: Server;
let perfilActual = perfilWeb;
let accesoVencido = false;
let rechazarRenovacion = false;
let rechazarPerfil = false;
let renovaciones = 0;
let preflights = 0;
const cambios: unknown[] = [];
const solicitudesRecuperacion: unknown[] = [];
const confirmacionesRecuperacion: unknown[] = [];
const mensajeRecuperacion =
  "Si la cuenta permite recuperación, recibirás un correo con las instrucciones.";
const tokenRecuperacion = "identificador:firma+prueba";
let recuperacionHabilitada = true;
let cambioInicialPendiente = false;
let limitarCambioInicial = false;
const cambiosIniciales: unknown[] = [];
let autorizacion = "Bearer acceso-prueba";
const peticiones: { ruta: string; metodo: string; bearer?: string }[] = [];

test.beforeAll(async () => {
  // Solo es un backend de pruebas. El panel compilado se sirve como archivos
  // estáticos mediante Vite preview, sin adaptador de sesiones ni cookies.
  backend = createServer(async (req, res) => {
    if (req.headers.origin === origen) {
      res.setHeader("Access-Control-Allow-Origin", origen);
      res.setHeader("Vary", "Origin");
      res.setHeader(
        "Access-Control-Allow-Methods",
        "GET, POST, PATCH, DELETE, OPTIONS",
      );
      res.setHeader(
        "Access-Control-Allow-Headers",
        "authorization, content-type",
      );
      res.setHeader("Access-Control-Expose-Headers", "Retry-After");
    }
    if (req.method === "OPTIONS") {
      preflights++;
      res.statusCode = 204;
      return res.end();
    }
    const ruta = new URL(req.url!, apiOrigen).pathname;
    peticiones.push({
      ruta,
      metodo: req.method!,
      bearer: req.headers.authorization,
    });
    res.setHeader("Content-Type", "application/json");
    if (ruta.endsWith("/iniciar-sesion/") && cambioInicialPendiente) {
      res.statusCode = 403;
      return res.end(
        JSON.stringify({
          codigo: "cambio_contrasena_obligatorio",
          detail: "Debes establecer una nueva contraseña para ingresar.",
        }),
      );
    }
    if (ruta.endsWith("/iniciar-sesion/"))
      return res.end(
        JSON.stringify({
          ...tokens,
          ...(accesoVencido
            ? { expira_token_acceso_en: "2000-01-01T00:00:00Z" }
            : {}),
        }),
      );
    if (ruta.endsWith("/renovar/")) {
      renovaciones++;
      let cuerpo = "";
      for await (const parte of req) cuerpo += parte;
      if (
        rechazarRenovacion ||
        JSON.parse(cuerpo).token_refresco !== tokens.token_refresco
      ) {
        res.statusCode = 401;
        return res.end(JSON.stringify({ detail: "Sesión revocada." }));
      }
      autorizacion = "Bearer acceso-rotado";
      return res.end(
        JSON.stringify({
          ...tokens,
          token_acceso: "acceso-rotado",
          token_refresco: "refresco-rotado",
        }),
      );
    }
    if (
      ruta === "/api/v1/autenticacion/recuperar-contrasena/" ||
      ruta === "/api/v1/autenticacion/confirmar-recuperacion/"
    ) {
      if (req.headers.authorization || req.headers.cookie) {
        res.statusCode = 400;
        return res.end(
          JSON.stringify({ detail: "La petición debe ser pública." }),
        );
      }
      if (!recuperacionHabilitada) {
        res.statusCode = 404;
        return res.end("{}");
      }
      let cuerpo = "";
      for await (const parte of req) cuerpo += parte;
      const datos = JSON.parse(cuerpo);
      if (ruta.endsWith("/recuperar-contrasena/")) {
        solicitudesRecuperacion.push(datos);
        res.statusCode = 202;
        return res.end(JSON.stringify({ detail: mensajeRecuperacion }));
      }
      confirmacionesRecuperacion.push(datos);
      if (datos.usuario_id !== usuarioId || datos.token !== tokenRecuperacion) {
        res.statusCode = 400;
        return res.end(JSON.stringify({ token: ["El enlace venció."] }));
      }
      if (datos.contrasena_nueva === "comun") {
        res.statusCode = 400;
        return res.end(
          JSON.stringify({
            contrasena_nueva: ["La contraseña es demasiado común."],
          }),
        );
      }
      res.statusCode = 204;
      return res.end();
    }
    if (ruta === "/api/v1/autenticacion/cambiar-contrasena-inicial/") {
      if (req.headers.authorization || req.headers.cookie) {
        res.statusCode = 403;
        return res.end(
          JSON.stringify({ detail: "La petición debe ser pública." }),
        );
      }
      let cuerpo = "";
      for await (const parte of req) cuerpo += parte;
      const datos = JSON.parse(cuerpo);
      cambiosIniciales.push(datos);
      if (limitarCambioInicial) {
        res.statusCode = 429;
        res.setHeader("Retry-After", "30");
        return res.end(
          JSON.stringify({ detail: "Límite de intentos alcanzado." }),
        );
      }
      if (datos.contrasena_nueva === "comun") {
        res.statusCode = 400;
        return res.end(
          JSON.stringify({
            contrasena_nueva: ["La contraseña es demasiado común."],
          }),
        );
      }
      cambioInicialPendiente = false;
      res.statusCode = 204;
      return res.end();
    }
    if (req.headers.authorization !== autorizacion) {
      res.statusCode = 401;
      return res.end("{}");
    }
    if (ruta.endsWith("/mi-perfil/")) {
      if (rechazarPerfil) {
        res.statusCode = 500;
        return res.end(JSON.stringify({ detail: "Error interno de prueba." }));
      }
      return res.end(JSON.stringify(perfilActual));
    }
    if (ruta.endsWith("/repartidores/resumenes/"))
      return res.end(JSON.stringify(lista));
    if (ruta === "/api/v1/solicitudes/")
      return res.end(
        JSON.stringify({
          conteo: 0,
          pagina_siguiente: null,
          pagina_anterior: null,
          resultados: [],
        }),
      );
    if (
      ruta === "/api/v1/autenticacion/cambiar-contrasena/" &&
      req.method === "POST"
    ) {
      let cuerpo = "";
      for await (const parte of req) cuerpo += parte;
      const datos = JSON.parse(cuerpo);
      cambios.push(datos);
      if (datos.contrasena_actual === "incorrecta-prueba") {
        res.statusCode = 400;
        return res.end(
          JSON.stringify({
            contrasena_actual: ["La contraseña actual es incorrecta."],
          }),
        );
      }
      if (datos.contrasena_actual === "limite-prueba") {
        res.statusCode = 429;
        res.setHeader("Retry-After", "30");
        return res.end(
          JSON.stringify({ detail: "Límite de intentos alcanzado." }),
        );
      }
      res.statusCode = 204;
      return res.end();
    }
    if (
      ruta.endsWith("/cerrar-todas-las-sesiones/") ||
      ruta.endsWith("/cerrar-sesion/")
    ) {
      res.statusCode = 204;
      return res.end();
    }
    res.statusCode = 404;
    res.end("{}");
  });
  await new Promise<void>((resolve) =>
    backend.listen(5185, "127.0.0.1", resolve),
  );
});
test.beforeEach(() => {
  accesoVencido = false;
  rechazarRenovacion = false;
  rechazarPerfil = false;
  renovaciones = preflights = 0;
  perfilActual = perfilWeb;
  cambios.length = 0;
  solicitudesRecuperacion.length = 0;
  confirmacionesRecuperacion.length = 0;
  recuperacionHabilitada = true;
  cambioInicialPendiente = false;
  limitarCambioInicial = false;
  cambiosIniciales.length = 0;
  autorizacion = "Bearer acceso-prueba";
  peticiones.length = 0;
});
test.afterAll(async () => {
  if (backend)
    await new Promise<void>((resolve) => {
      backend.closeAllConnections();
      backend.close(() => resolve());
    });
});
async function acceder(page: Page, titulo = "Resúmenes diarios") {
  await page.goto(origen);
  await page.getByLabel("Correo electrónico").fill("admin@example.test");
  await page.getByLabel("Contraseña", { exact: true }).fill("solo-prueba");
  await page.getByRole("button", { name: "Entrar al panel" }).click();
  await expect(
    page.getByRole("heading", { name: titulo, exact: true }),
  ).toBeVisible();
}
async function sesionGuardada(page: Page) {
  return page.evaluate((key) => sessionStorage.getItem(key), clave);
}

async function entrarConTemporal(page: Page) {
  cambioInicialPendiente = true;
  await page.goto(origen);
  await page.getByLabel("Correo electrónico").fill("admin@example.test");
  await page
    .getByLabel("Contraseña", { exact: true })
    .fill("Temporal-prueba-2026!");
  await page.getByRole("button", { name: "Entrar al panel" }).click();
  await expect(
    page.getByRole("heading", { name: "Cambia tu contraseña temporal" }),
  ).toBeVisible();
}

test("el cambio obligatorio pide otra vez la contraseña temporal y luego permite iniciar sesión", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await entrarConTemporal(page);
  expect(await sesionGuardada(page)).toBeNull();
  expect(peticiones.some((p) => p.ruta.endsWith("/mi-perfil/"))).toBe(false);
  const temporal = page.getByLabel("Contraseña temporal", { exact: true });
  const nueva = page.getByLabel("Nueva contraseña", { exact: true });
  const confirmar = page.getByLabel("Confirmar nueva contraseña", {
    exact: true,
  });
  const guardar = page.getByRole("button", {
    name: "Guardar nueva contraseña",
  });
  await expect(temporal).toHaveValue("");
  await expect(page.getByLabel("Correo electrónico")).toHaveValue(
    "admin@example.test",
  );
  await temporal.fill("Temporal-prueba-2026!");
  await nueva.fill("comun");
  await confirmar.fill("distinta");
  await guardar.click();
  await expect(page.locator("#confirmacion-error")).toContainText(
    "no coinciden",
  );
  expect(cambiosIniciales).toHaveLength(0);
  await confirmar.fill("comun");
  await guardar.click();
  await expect(page.locator("#contrasena_nueva-error")).toContainText(
    "demasiado común",
  );
  await nueva.fill("Definitiva-prueba-2026!");
  await confirmar.fill("Definitiva-prueba-2026!");
  await guardar.click();
  await expect(page.getByRole("status")).toContainText(
    "Tu contraseña se actualizó",
  );
  await expect(page.getByLabel("Contraseña", { exact: true })).toHaveValue("");
  expect(await sesionGuardada(page)).toBeNull();
  expect(cambiosIniciales).toHaveLength(2);
  expect(cambiosIniciales[1]).toEqual({
    correo: "admin@example.test",
    contrasena: "Temporal-prueba-2026!",
    contrasena_nueva: "Definitiva-prueba-2026!",
  });
  await page
    .getByLabel("Contraseña", { exact: true })
    .fill("Definitiva-prueba-2026!");
  await page.getByRole("button", { name: "Entrar al panel" }).click();
  await expect(
    page.getByRole("heading", { name: "Resúmenes diarios" }),
  ).toBeVisible();
  expect(await sesionGuardada(page)).not.toBeNull();
});

test("la espera 429 del cambio inicial se conserva al volver al inicio de sesión", async ({
  page,
}) => {
  limitarCambioInicial = true;
  await entrarConTemporal(page);
  await page
    .getByLabel("Contraseña temporal", { exact: true })
    .fill("Temporal-prueba-2026!");
  await page
    .getByLabel("Nueva contraseña", { exact: true })
    .fill("Definitiva-prueba-2026!");
  await page
    .getByLabel("Confirmar nueva contraseña", { exact: true })
    .fill("Definitiva-prueba-2026!");
  await page.getByRole("button", { name: "Guardar nueva contraseña" }).click();
  await expect(
    page.getByRole("button", { name: /Intenta de nuevo en/ }),
  ).toBeDisabled();
  await page
    .getByRole("button", { name: "Volver al inicio de sesión" })
    .click();
  await expect(
    page.getByRole("heading", { name: "Inicia sesión" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: /Intenta de nuevo en/ }),
  ).toBeDisabled();
  expect(cambiosIniciales).toHaveLength(1);
  expect(await sesionGuardada(page)).toBeNull();
});

test("la recuperación muestra el mismo acuse para los correos conocidos y desconocidos", async ({
  page,
}) => {
  for (const correo of ["admin@example.test", "otro@example.test"]) {
    await page.goto(origen);
    await page.getByRole("link", { name: "¿Olvidaste tu contraseña?" }).click();
    await page.getByLabel("Correo electrónico").fill(correo);
    await page.getByRole("button", { name: "Solicitar enlace" }).click();
    await expect(page.getByRole("status")).toHaveText(mensajeRecuperacion);
  }
  expect(solicitudesRecuperacion).toEqual([
    { correo: "admin@example.test" },
    { correo: "otro@example.test" },
  ]);
});

test("el enlace se limpia antes del formulario y la confirmación vuelve al login sin JWT", async ({
  page,
}) => {
  await acceder(page);
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto(
    `${origen}/recuperar#usuario_id=${usuarioId}&token=${encodeURIComponent(tokenRecuperacion)}`,
  );
  const nueva = page.getByLabel("Nueva contraseña", { exact: true });
  await expect(nueva).toBeVisible();
  await expect(page).toHaveURL(`${origen}/confirmar-recuperacion`);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  expect(
    await page.evaluate(() => JSON.stringify(history.state)),
  ).not.toContain(tokenRecuperacion);
  expect(await sesionGuardada(page)).not.toBeNull();
  const repetir = page.getByLabel("Confirmar nueva contraseña", {
    exact: true,
  });
  const guardar = page.getByRole("button", {
    name: "Guardar nueva contraseña",
  });
  await nueva.fill("comun");
  await repetir.fill("diferente");
  await guardar.click();
  await expect(page.locator("#confirmacion-error")).toContainText(
    "no coinciden",
  );
  expect(confirmacionesRecuperacion).toHaveLength(0);
  await repetir.fill("comun");
  await guardar.click();
  await expect(page.locator("#contrasena_nueva-error")).toContainText(
    "demasiado común",
  );
  expect(await sesionGuardada(page)).not.toBeNull();
  await nueva.fill("Nueva-segura-prueba-2026!");
  await repetir.fill("Nueva-segura-prueba-2026!");
  await guardar.click();
  await expect(page).toHaveURL(`${origen}/iniciar-sesion`);
  await expect(page.getByRole("status")).toContainText(
    "Tu contraseña se actualizó",
  );
  expect(await sesionGuardada(page)).toBeNull();
  expect(confirmacionesRecuperacion).toHaveLength(2);
  expect(confirmacionesRecuperacion[1]).toEqual({
    usuario_id: usuarioId,
    token: tokenRecuperacion,
    contrasena_nueva: "Nueva-segura-prueba-2026!",
  });
  expect(renovaciones).toBe(0);
});

test("el enlace vencido da acceso a solicitar otro y la recarga no recupera el token", async ({
  page,
}) => {
  await page.goto(
    `${origen}/confirmar-recuperacion#usuario_id=${usuarioId}&token=vencido`,
  );
  await page
    .getByLabel("Nueva contraseña", { exact: true })
    .fill("Nueva-segura-prueba-2026!");
  await page
    .getByLabel("Confirmar nueva contraseña", { exact: true })
    .fill("Nueva-segura-prueba-2026!");
  await page.getByRole("button", { name: "Guardar nueva contraseña" }).click();
  await expect(page.getByRole("alert")).toContainText("venció");
  await page.reload();
  await expect(
    page.getByRole("button", { name: "Guardar nueva contraseña" }),
  ).toHaveCount(0);
  await page.getByRole("link", { name: "Solicitar otro enlace" }).click();
  await expect(page).toHaveURL(`${origen}/recuperar-contrasena`);
});

test("la recuperación deshabilitada muestra un mensaje con regreso al login", async ({
  page,
}) => {
  recuperacionHabilitada = false;
  await page.goto(`${origen}/recuperar-contrasena`);
  await page.getByLabel("Correo electrónico").fill("admin@example.test");
  await page.getByRole("button", { name: "Solicitar enlace" }).click();
  await expect(page.getByRole("alert")).toContainText(
    "La recuperación de contraseña por correo no está disponible.",
  );
  await page.getByRole("link", { name: "Volver al inicio de sesión" }).click();
  await expect(page).toHaveURL(`${origen}/iniciar-sesion`);
});

test("un perfil 500 después del login permite reintentar GET sin repetir credenciales", async ({
  page,
}) => {
  rechazarPerfil = true;
  await page.goto(origen);
  await page.getByLabel("Correo electrónico").fill("admin@example.test");
  await page.getByLabel("Contraseña", { exact: true }).fill("solo-prueba");
  await page.getByRole("button", { name: "Entrar al panel" }).click();
  await expect(
    page.getByRole("heading", { name: "No pudimos cargar tu perfil" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Entrar al panel" }),
  ).toHaveCount(0);
  await expect(page.getByRole("alert")).toContainText(
    "El servidor no pudo completar la operación",
  );
  expect(await sesionGuardada(page)).not.toBeNull();
  expect(peticiones.filter((p) => p.ruta.endsWith("mi-perfil/")).length).toBe(
    1,
  );
  rechazarPerfil = false;
  await page.getByRole("button", { name: "Reintentar perfil" }).click();
  await expect(
    page.getByRole("heading", { name: "Resúmenes diarios", exact: true }),
  ).toBeVisible();
  expect(peticiones.filter((p) => p.ruta.endsWith("mi-perfil/")).length).toBe(
    2,
  );
  expect(
    peticiones.filter((p) => p.ruta.endsWith("iniciar-sesion/")).length,
  ).toBe(1);
  expect(renovaciones).toBe(0);
});

test("un perfil 500 persistente no provoca bucles y permite salir localmente", async ({
  page,
}) => {
  await acceder(page);
  rechazarPerfil = true;
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "No pudimos cargar tu perfil" }),
  ).toBeVisible();
  const antes = peticiones.filter((p) => p.ruta.endsWith("mi-perfil/")).length;
  await page.getByRole("button", { name: "Reintentar perfil" }).click();
  await expect(
    page.getByRole("heading", { name: "No pudimos cargar tu perfil" }),
  ).toBeVisible();
  expect(peticiones.filter((p) => p.ruta.endsWith("mi-perfil/")).length).toBe(
    antes + 1,
  );
  expect(
    peticiones.filter((p) => p.ruta.endsWith("iniciar-sesion/")).length,
  ).toBe(1);
  await page
    .getByRole("button", { name: "Volver al inicio de sesión" })
    .click();
  await expect(
    page.getByRole("heading", { name: "Inicia sesión" }),
  ).toBeVisible();
  expect(await sesionGuardada(page)).toBeNull();
});

test("compilación estática accede directamente con JWT y CORS, recupera la sesión y sale sin cookies", async ({
  page,
  context,
}) => {
  const solicitudesPanel: string[] = [];
  page.on("request", (req) => {
    if (req.url().startsWith(origen))
      solicitudesPanel.push(new URL(req.url()).pathname);
  });
  await acceder(page);
  expect(preflights).toBeGreaterThan(0);
  expect(peticiones.find((p) => p.ruta.endsWith("mi-perfil/"))?.bearer).toBe(
    "Bearer acceso-prueba",
  );
  expect(await sesionGuardada(page)).not.toBeNull();
  expect(await context.cookies()).toEqual([]);
  expect(await page.evaluate(() => localStorage.length)).toBe(0);
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Resúmenes diarios", exact: true }),
  ).toBeVisible();
  await page.goto(`${origen}/mi-cuenta`);
  await expect(
    page.getByRole("heading", { name: "Mi cuenta", exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Cerrar sesión", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Inicia sesión" }),
  ).toBeVisible();
  expect(await sesionGuardada(page)).toBeNull();
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Inicia sesión" }),
  ).toBeVisible();
  expect(
    solicitudesPanel.some(
      (ruta) => ruta.startsWith("/api/") || ruta.startsWith("/web/"),
    ),
  ).toBe(false);
});

test("renueva el par JWT vencido directamente en Django antes de consultar el perfil", async ({
  page,
}) => {
  accesoVencido = true;
  await acceder(page);
  expect(renovaciones).toBe(1);
  const guardado = JSON.parse((await sesionGuardada(page))!);
  expect(guardado.token_acceso).toBe("acceso-rotado");
  expect(guardado.token_refresco).toBe("refresco-rotado");
  expect(peticiones.find((p) => p.ruta.endsWith("mi-perfil/"))?.bearer).toBe(
    "Bearer acceso-rotado",
  );
  expect(
    peticiones.find((p) => p.ruta.endsWith("renovar/"))?.bearer,
  ).toBeUndefined();
});

test("cambiar mi contraseña usa Django y borra el JWT para exigir un nuevo acceso", async ({
  page,
}) => {
  perfilActual = {
    ...perfilWeb,
    roles: [
      {
        ...perfilWeb.roles[0],
        codigo: "SOLICITANTE_CORPORATIVO",
        nombre: "Solicitante corporativo",
      },
    ],
    permisos: ["solicitud.crear", "solicitud.ver_propias"],
  };
  await acceder(page, "Mis solicitudes");
  await page.goto(`${origen}/mi-cuenta`);
  await page
    .getByRole("button", { name: "Cambiar mi contraseña", exact: true })
    .click();
  await page
    .getByLabel("Contraseña actual", { exact: true })
    .fill("solo-prueba");
  await page
    .getByLabel("Nueva contraseña", { exact: true })
    .fill("Nueva-prueba-segura-2026!");
  await page
    .getByLabel("Confirmar nueva contraseña", { exact: true })
    .fill("Nueva-prueba-segura-2026!");
  await page
    .getByRole("button", { name: "Confirmar nueva contraseña", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Inicia sesión" }),
  ).toBeVisible();
  expect(cambios).toEqual([
    {
      contrasena_actual: "solo-prueba",
      contrasena_nueva: "Nueva-prueba-segura-2026!",
    },
  ]);
  expect(
    peticiones.filter((p) => p.ruta.endsWith("/cambiar-contrasena/")),
  ).toEqual([
    {
      ruta: "/api/v1/autenticacion/cambiar-contrasena/",
      metodo: "POST",
      bearer: "Bearer acceso-prueba",
    },
  ]);
  expect(
    peticiones.some((p) => p.ruta.endsWith("/restablecer-contrasena/")),
  ).toBe(false);
  expect(await sesionGuardada(page)).toBeNull();
});

test("el cambio propio muestra el error de contraseña actual y respeta Retry-After", async ({
  page,
}) => {
  await acceder(page);
  await page.goto(`${origen}/mi-cuenta`);
  const abrir = page.getByRole("button", {
    name: "Cambiar mi contraseña",
    exact: true,
  });
  await abrir.click();
  const form = page.getByRole("region", { name: "Cambiar mi contraseña" });
  const actual = form.locator("#contrasena_actual");
  const guardar = form.getByRole("button", {
    name: "Confirmar nueva contraseña",
    exact: true,
  });
  await actual.fill("incorrecta-prueba");
  await form
    .getByLabel("Nueva contraseña", { exact: true })
    .fill("Nueva-prueba-segura-2026!");
  await form
    .getByLabel("Confirmar nueva contraseña", { exact: true })
    .fill("Nueva-prueba-segura-2026!");
  await guardar.click();
  await expect(form.locator("#contrasena_actual-error")).toHaveText(
    "La contraseña actual es incorrecta.",
  );
  expect(await sesionGuardada(page)).not.toBeNull();
  await actual.fill("limite-prueba");
  await guardar.click();
  await expect(
    form.getByRole("button", { name: /Intenta de nuevo en \d+ s/ }),
  ).toBeDisabled();
  await form.getByRole("button", { name: "Cancelar", exact: true }).click();
  await abrir.click();
  await expect(
    form.getByRole("button", { name: /Intenta de nuevo en \d+ s/ }),
  ).toBeDisabled();
  expect(cambios).toHaveLength(2);
  expect(await sesionGuardada(page)).not.toBeNull();
});

test("cerrar todas las sesiones llama a Django y elimina las credenciales locales", async ({
  page,
}) => {
  await acceder(page);
  await page.goto(`${origen}/mi-cuenta`);
  await page
    .getByLabel("Confirmo que quiero cerrar todas mis sesiones.")
    .check();
  await page
    .getByRole("button", { name: "Cerrar todas las sesiones", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Inicia sesión" }),
  ).toBeVisible();
  expect(await sesionGuardada(page)).toBeNull();
  expect(
    peticiones.filter((p) => p.ruta.endsWith("cerrar-todas-las-sesiones/"))
      .length,
  ).toBe(1);
});

test("una renovación rechazada borra la sesión y no crea un ciclo de reintentos", async ({
  page,
}) => {
  await acceder(page);
  await page.evaluate((key) => {
    const datos = JSON.parse(sessionStorage.getItem(key)!);
    datos.expira_token_acceso_en = "2000-01-01T00:00:00Z";
    sessionStorage.setItem(key, JSON.stringify(datos));
  }, clave);
  rechazarRenovacion = true;
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Inicia sesión" }),
  ).toBeVisible();
  expect(await sesionGuardada(page)).toBeNull();
  expect(renovaciones).toBe(1);
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Inicia sesión" }),
  ).toBeVisible();
  expect(renovaciones).toBe(1);
});
