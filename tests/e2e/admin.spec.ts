import { expect, test, type Page } from "@playwright/test";
import {
  evidencia,
  diagnosticoAsignacion,
  gruposSolicitante,
  gruposSucursal,
  historialRoles,
  lista,
  motorista,
  pendienteAsignacion,
  perfil,
  solicitud,
  sucursal,
  tokens,
  usuario,
} from "../fixtures";

const rutaPendientes = "/api/v1/solicitudes/pendientes-asignacion/";
const diagnosticos = {
  gps: diagnosticoAsignacion,
  carga: {
    ...diagnosticoAsignacion,
    codigo: "CANTIDADES_PENDIENTES",
    mensaje: "Registre las cantidades de tubos y frascos del envío.",
    motivos: [],
  },
  elegibles: {
    ...diagnosticoAsignacion,
    codigo: "PENDIENTE_ASIGNACION",
    mensaje: "Hay motoristas elegibles en esta consulta.",
    motoristas_elegibles: 1,
    motivos: [],
  },
};

async function backendAdmin(
  page: Page,
  opciones: {
    sinEditarLimite?: boolean;
    errorLimite?: boolean;
    soloSolicitudes?: boolean;
    cronologia?: boolean;
    diagnostico?: keyof typeof diagnosticos;
    puedeEditarCarga?: boolean;
    cola?: { archivado: boolean };
  } = {},
) {
  const peticiones: { url: URL; metodo: string; cuerpo: unknown }[] = [];
  let estadoMotorista = structuredClone(motorista);
  let estadoUsuario = {
    ...structuredClone(usuario),
    empresa_id: perfil.empresa.id,
  };
  const perfilAdmin = {
    ...perfil,
    permisos: opciones.soloSolicitudes
      ? ["solicitud.ver"]
      : [
          ...perfil.permisos,
          "usuario.administrar",
          "empresa.ver",
          "empresa.administrar",
        ],
  };
  if (opciones.sinEditarLimite)
    perfilAdmin.permisos = perfilAdmin.permisos.filter(
      (p) => p !== "empresa.administrar",
    );
  const pagina = (resultados: unknown[]) => ({
    conteo: resultados.length,
    pagina_siguiente: null,
    pagina_anterior: null,
    resultados,
  });
  await page.route("http://api.vitago.test/api/v1/**", async (route) => {
    const req = route.request(),
      url = new URL(req.url());
    let cuerpo: unknown;
    try {
      cuerpo = req.postDataJSON();
    } catch {
      cuerpo = null;
    }
    peticiones.push({ url, metodo: req.method(), cuerpo });
    const responder = (datos: unknown, status = 200) =>
      route.fulfill({
        status,
        contentType: "application/json",
        body: JSON.stringify(datos),
      });
    const ruta = url.pathname;
    if (ruta.endsWith("iniciar-sesion/")) return responder(tokens);
    if (ruta.endsWith("mi-perfil/")) return responder(perfilAdmin);
    if (ruta.endsWith("/repartidores/resumenes/")) return responder(lista);
    if (ruta === rutaPendientes) {
      if (opciones.cola?.archivado) return responder(pagina([]));
      const aviso = {
        ...pendienteAsignacion,
        id: solicitud.id,
        numero: solicitud.numero,
        empresa_id: perfil.empresa.id,
        sucursal: { id: sucursal.id, nombre: sucursal.nombre },
      };
      const anterior = {
        ...aviso,
        id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
        numero: "SOL-REASIGNACION",
        sucursal: null,
        origen_nombre: "Origen sin sucursal",
        reasignacion_pendiente: true,
        estado: "IN_TRANSIT",
        pendiente_desde: "2026-12-03T09:48:00-06:00",
        minutos_en_espera: 30,
        motivo_alerta: null,
      };
      const reciente = {
        ...aviso,
        id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
        numero: "SOL-RECIENTE-COLA",
        pendiente_desde: "2026-12-03T10:15:00-06:00",
        minutos_en_espera: 3,
        en_demora: false,
        motivo_alerta: null,
      };
      const segunda = url.searchParams.get("pagina") === "2";
      if (!opciones.cola)
        return responder({
          ...pagina([aviso]),
          conteo: 21,
          pagina_siguiente: segunda
            ? null
            : `http://api.vitago.test${ruta}?pagina=2`,
          pagina_anterior: segunda ? `http://api.vitago.test${ruta}` : null,
        });
      const resultados = [anterior, aviso, reciente].filter(
        (item) =>
          (url.searchParams.get("solo_con_demora") !== "true" ||
            item.en_demora) &&
          (!url.searchParams.has("sucursal_id") ||
            item.sucursal?.id === url.searchParams.get("sucursal_id")),
      );
      return responder(pagina(resultados));
    }
    if (ruta === "/api/v1/notificaciones/conteo-no-leidas/")
      return responder({
        conteo_no_leidas: opciones.cola?.archivado === false ? 1 : 0,
      });
    if (ruta === "/api/v1/notificaciones/")
      return responder(
        pagina(
          opciones.cola?.archivado === false
            ? [
                {
                  id: "92566b94-d543-4b61-bc17-bf63a8aa3b58",
                  tipo: "DEMORA_ASIGNACION",
                  titulo: "Envío pendiente de asignación",
                  mensaje: "La solicitud lleva 18 minutos sin motorista.",
                  solicitud_id: solicitud.id,
                  ruta: `/solicitudes/${solicitud.id}`,
                  leida: false,
                  leida_en: null,
                  creado_en: "2026-12-03T10:18:00-06:00",
                },
              ]
            : [],
        ),
      );
    if (ruta.endsWith("/solicitudes/agrupaciones/"))
      return responder(
        url.searchParams.get("por") === "solicitante"
          ? gruposSolicitante
          : {
              ...gruposSucursal,
              conteo: 3,
              resultados: [
                ...gruposSucursal.resultados,
                {
                  ...gruposSucursal.resultados[0],
                  sucursal_id: null,
                  sucursal_nombre: null,
                  total: 1,
                },
              ],
            },
      );
    if (ruta === "/api/v1/solicitudes/") {
      const segunda = url.searchParams.get("pagina") === "2";
      const resultados =
        opciones.cronologia && !segunda
          ? [
              {
                ...solicitud,
                id: "sol-reciente",
                numero: "SOL-20261208-D7FFC099",
                creado_en: "2026-11-02T14:15:00Z",
                cantidad_ordenes: 10,
                cantidad_tubos: 5,
                cantidad_frascos: 8,
                solicitante: {
                  ...solicitud.solicitante,
                  nombres: "María José Alejandra",
                  apellidos: "Rodríguez Hernández del Castillo",
                },
                origen: {
                  ...solicitud.origen,
                  nombre: "TEG - Unidad de Recolección de Boulevard Morazán",
                },
              },
              {
                ...solicitud,
                id: "sol-anterior",
                numero: "SOL-ANTERIOR",
                creado_en: "2026-11-02T12:30:00Z",
                solicitante: { ...solicitud.solicitante, nombres: "Marta" },
              },
            ]
          : [solicitud];
      return responder({
        ...pagina(resultados),
        conteo: 21,
        pagina_siguiente: segunda
          ? null
          : "http://api.vitago.test/api/v1/solicitudes/?pagina=2",
        pagina_anterior: segunda
          ? "http://api.vitago.test/api/v1/solicitudes/"
          : null,
      });
    }
    if (ruta.endsWith("/archivo/"))
      return route.fulfill({
        status: 200,
        contentType: "image/png",
        body: Buffer.from(
          "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/lS0AAAAASUVORK5CYII=",
          "base64",
        ),
      });
    if (ruta.endsWith("/evidencias/")) return responder(pagina([evidencia]));
    if (ruta === `/api/v1/solicitudes/${solicitud.id}/`)
      return responder(
        opciones.diagnostico
          ? {
              ...solicitud,
              estado: "PENDING",
              repartidor_asignado_id: null,
              cantidad_tubos: 3,
              cantidad_frascos: opciones.diagnostico === "carga" ? null : 2,
              diagnostico_asignacion: diagnosticos[opciones.diagnostico],
              puede_editar_carga: opciones.puedeEditarCarga,
            }
          : solicitud,
      );
    if (ruta === "/api/v1/repartidores/")
      return responder(pagina([estadoMotorista]));
    if (ruta === "/api/v1/repartidores/disponibles/")
      return responder(pagina([estadoMotorista]));
    if (ruta === `/api/v1/organizaciones/empresas/${perfil.empresa.id}/`)
      return responder({
        id: perfil.empresa.id,
        nombre: perfil.empresa.nombre,
        estado: "ACTIVO",
        razon_social: "Analiza S. A.",
        identificacion_fiscal: null,
        telefono: null,
        correo: null,
        pais: { id: "hn", iso2: "HN", nombre: "Honduras" },
      });
    if (
      ruta ===
      `/api/v1/organizaciones/empresas/${perfil.empresa.id}/limites-motoristas/`
    ) {
      if (opciones.errorLimite && req.method() === "PATCH")
        return responder(
          {
            limite_tubos: [
              "El límite no puede ser menor que los tubos comprometidos.",
            ],
          },
          400,
        );
      if (req.method() === "PATCH")
        estadoMotorista = {
          ...estadoMotorista,
          limite_tubos: (cuerpo as { limite_tubos: number }).limite_tubos,
          limite_solicitudes: (cuerpo as { limite_solicitudes: number })
            .limite_solicitudes,
        };
      return responder({
        empresa_id: perfil.empresa.id,
        alcance: "EMPRESA",
        limite_tubos: estadoMotorista.limite_tubos,
        limite_frascos: estadoMotorista.limite_frascos,
        limite_solicitudes: estadoMotorista.limite_solicitudes,
      });
    }
    if (ruta === "/api/v1/usuarios/") return responder(pagina([estadoUsuario]));
    if (ruta === `/api/v1/usuarios/${usuario.id}/roles/`)
      return responder(historialRoles);
    if (ruta === `/api/v1/usuarios/${usuario.id}/`) {
      if (req.method() === "PATCH")
        estadoUsuario = { ...estadoUsuario, ...(cuerpo as object) };
      return responder(estadoUsuario);
    }
    if (
      ruta.includes("/organizaciones/empresas/") &&
      ruta.endsWith("/sucursales/")
    )
      return responder(pagina([sucursal]));
    return responder({ detail: "Ruta no prevista por la prueba." }, 404);
  });
  return peticiones;
}
async function entrar(page: Page) {
  await page.goto("/");
  await page.getByLabel("Correo electrónico").fill("admin@example.test");
  await page.getByLabel("Contraseña", { exact: true }).fill("solo-prueba");
  await page.getByRole("button", { name: "Entrar al panel" }).click();
}
test("Corporate no muestra ni acepta el ID de otra empresa en sus consultas", async ({
  page,
}) => {
  const peticiones = await backendAdmin(page);
  await entrar(page);
  const otra = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

  await page.goto(`/motoristas?empresa_id=${otra}`);
  await expect(
    page.getByRole("heading", { name: "Motoristas", exact: true }),
  ).toBeVisible();
  await expect(page.getByLabel("ID de empresa")).toHaveCount(0);
  await expect
    .poll(() =>
      peticiones.some(
        (p) =>
          p.url.pathname === "/api/v1/repartidores/" &&
          p.url.searchParams.get("empresa_id") === perfil.empresa.id,
      ),
    )
    .toBe(true);

  await page.goto(`/solicitudes?empresa_id=${otra}`);
  await expect(
    page.getByRole("heading", { name: "Solicitudes", exact: true }),
  ).toBeVisible();
  await expect(page.getByLabel("ID de empresa")).toHaveCount(0);
  await expect
    .poll(() =>
      peticiones.some(
        (p) =>
          p.url.pathname === "/api/v1/solicitudes/" &&
          p.url.searchParams.get("empresa_id") === perfil.empresa.id,
      ),
    )
    .toBe(true);
  await page.getByRole("button", { name: "Por sucursal", exact: true }).click();
  await expect
    .poll(() =>
      peticiones.some(
        (p) =>
          p.url.pathname === "/api/v1/solicitudes/agrupaciones/" &&
          p.url.searchParams.get("empresa_id") === perfil.empresa.id,
      ),
    )
    .toBe(true);

  await page.goto(`/resumenes?empresa_id=${otra}`);
  await page.getByRole("button", { name: "Más filtros" }).click();
  await expect(page.getByLabel("ID de empresa")).toHaveCount(0);
  await expect
    .poll(() =>
      peticiones.some(
        (p) =>
          p.url.pathname === "/api/v1/repartidores/resumenes/" &&
          p.url.searchParams.get("empresa_id") === perfil.empresa.id,
      ),
    )
    .toBe(true);

  await page.goto("/empresas");
  await expect(page.getByRole("heading", { name: "Mi empresa" })).toBeVisible();
  await expect(
    page.getByRole("heading", { name: perfil.empresa.nombre }),
  ).toBeVisible();
  await expect(page.getByText("ID de empresa")).toHaveCount(0);
  expect(
    peticiones.some(
      (p) =>
        p.url.pathname ===
        `/api/v1/organizaciones/empresas/${perfil.empresa.id}/`,
    ),
  ).toBe(true);
});
test("solicitudes abre la lista cronológica con hora, solicitantes y paginación", async ({
  page,
}) => {
  const peticiones = await backendAdmin(page, { cronologia: true });
  await entrar(page);
  await page.getByRole("link", { name: "Solicitudes", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Más recientes" }),
  ).toHaveAttribute("aria-pressed", "true");
  const listado = page.getByRole("region", { name: "Solicitudes recientes" });
  const filas = listado.locator("tbody tr");
  await expect(filas).toHaveCount(2);
  await expect(filas.nth(0)).toContainText("SOL-20261208-D7FFC099");
  await expect(filas.nth(0)).toContainText("8:15");
  await expect(filas.nth(0)).toContainText("Órdenes");
  await expect(filas.nth(0)).toContainText("10");
  await expect(filas.nth(1)).toContainText("SOL-ANTERIOR");
  await expect(filas.nth(1)).toContainText("Marta López");
  expect(
    peticiones
      .find((p) => p.url.pathname === "/api/v1/solicitudes/")
      ?.url.searchParams.get("empresa_id"),
  ).toBe(solicitud.empresa_id);
  expect(
    peticiones.some(
      (p) =>
        p.url.pathname.endsWith("/agrupaciones/") ||
        p.url.searchParams.has("solicitada_por_id") ||
        p.url.searchParams.has("sucursal_id"),
    ),
  ).toBe(false);
  const tabla = listado.getByRole("region", { name: "Tabla de solicitudes" });
  for (const width of [1536, 1366, 1280, 1080, 820, 390]) {
    await page.setViewportSize({ width, height: 900 });
    await expect
      .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
      .toBeLessThanOrEqual(width);
    await expect
      .poll(() =>
        tabla.evaluate(
          (elemento) => elemento.scrollWidth - elemento.clientWidth,
        ),
      )
      .toBeLessThanOrEqual(1);
    const detalle = await filas
      .first()
      .getByRole("link", { name: "Ver detalle" })
      .boundingBox();
    expect(detalle).not.toBeNull();
    expect(detalle!.x + detalle!.width).toBeLessThanOrEqual(width);
  }
  await listado.getByRole("button", { name: "Siguiente", exact: true }).click();
  await expect(listado).toContainText(solicitud.numero);
  const horaLista = await listado.locator("tbody time").innerText();
  await listado.getByRole("link", { name: "Ver detalle", exact: true }).click();
  const datos = page.getByRole("region", {
    name: "Información de la solicitud",
  });
  await expect(datos).toContainText("Fecha de creación (Honduras)");
  await expect(datos.locator("time")).toHaveText(horaLista);
  await page.getByRole("link", { name: "Volver a solicitudes" }).click();
  await expect(page).toHaveURL(/\/solicitudes\?pagina=2$/);
  await expect(listado).toContainText("Página 2");
});
test("Por atender aplica filtros en el servidor, vuelve a la primera página y conserva la vista al regresar", async ({
  page,
}) => {
  const peticiones = await backendAdmin(page);
  await entrar(page);
  await page.goto("/solicitudes");
  await page.setViewportSize({ width: 375, height: 812 });
  const vistas = page.getByRole("group", { name: "Vistas de solicitudes" });
  await expect(vistas.getByRole("button")).toHaveCount(4);
  expect(
    await vistas
      .getByRole("button")
      .evaluateAll(
        (botones) =>
          new Set(botones.map((boton) => boton.getBoundingClientRect().top))
            .size,
      ),
  ).toBe(2);
  await page.getByRole("button", { name: "Por atender", exact: true }).click();
  const filtros = page.getByRole("group", { name: "Filtros por atender" });
  await expect(
    filtros.getByRole("button", { name: "Sin asignar" }),
  ).toHaveAttribute("aria-pressed", "true");
  const pendientes = page.getByRole("region", {
    name: "Sin asignar",
    exact: true,
  });
  await expect(pendientes).toContainText(solicitud.numero);
  await expect(pendientes).toContainText("18 min");
  await expect(
    pendientes.getByRole("columnheader", {
      name: "Pendiente desde (Honduras)",
    }),
  ).toBeVisible();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(375);
  await pendientes
    .getByRole("button", { name: "Siguiente", exact: true })
    .click();
  await expect(pendientes).toContainText("Página 2");
  for (const [nombre, estado, prioridad] of [
    ["Prioritarias", null, "PRIORITY"],
    ["Recolección fallida", "PICKUP_FAILED", null],
    ["Entrega fallida", "DELIVERY_FAILED", null],
  ] as const) {
    await filtros.getByRole("button", { name: nombre, exact: true }).click();
    await expect(
      filtros.getByRole("button", { name: nombre, exact: true }),
    ).toHaveAttribute("aria-pressed", "true");
    await expect(
      page.getByRole("region", { name: nombre, exact: true }),
    ).toContainText("Página 1");
    const consulta = peticiones
      .filter((p) => p.url.pathname === "/api/v1/solicitudes/")
      .at(-1)?.url.searchParams;
    expect(consulta?.get("pagina")).toBe("1");
    expect(consulta?.get("empresa_id")).toBe(perfil.empresa.id);
    expect(consulta?.get("estado")).toBe(estado);
    expect(consulta?.get("prioridad")).toBe(prioridad);
  }
  expect(
    peticiones.some(
      (p) =>
        p.url.pathname === rutaPendientes &&
        p.url.searchParams.get("empresa_id") === perfil.empresa.id &&
        p.url.searchParams.get("pagina") === "2",
    ),
  ).toBe(true);
  await page
    .getByRole("region", { name: "Entrega fallida" })
    .getByRole("link", { name: "Ver detalle" })
    .click();
  await page.getByRole("link", { name: "Volver a solicitudes" }).click();
  await expect(
    filtros.getByRole("button", { name: "Entrega fallida" }),
  ).toHaveAttribute("aria-pressed", "true");
  await expect(
    page.getByRole("region", { name: "Entrega fallida" }),
  ).toContainText(solicitud.numero);
});
test("la cola conserva el orden del servidor, filtra demoras y sucursal y actualiza sus avisos", async ({
  page,
}) => {
  const cola = { archivado: false };
  const peticiones = await backendAdmin(page, { cola });
  await entrar(page);
  await page.goto("/solicitudes?por=atender");
  const panel = page.getByRole("region", { name: "Sin asignar", exact: true });
  const filas = panel.locator("tbody tr");
  await expect(filas).toHaveCount(3);
  await expect(filas.first()).toContainText("SOL-REASIGNACION");
  await expect(filas.first()).toContainText("Origen sin sucursal");
  await expect(filas.first()).toContainText("En tránsito");
  await expect(filas.first()).toContainText("Reasignación pendiente");
  await expect(filas.first()).toContainText("Motivo aún sin registrar");
  await expect(filas.nth(1)).toContainText(
    pendienteAsignacion.motivo_alerta.mensaje,
  );
  const soloDemoras = panel.getByRole("checkbox", {
    name: "Solo con demora (15 min o más)",
  });
  await soloDemoras.click();
  await expect(soloDemoras).toBeChecked();
  await expect(filas).toHaveCount(2);
  await panel.getByText("Filtrar por sucursal", { exact: true }).click();
  const filtroSucursal = panel.getByRole("radio", { name: sucursal.nombre });
  await filtroSucursal.click();
  await expect(filtroSucursal).toBeChecked();
  await expect(filas).toHaveCount(1);
  expect(
    peticiones
      .filter((p) => p.url.pathname === rutaPendientes)
      .at(-1)
      ?.url.searchParams.get("sucursal_id"),
  ).toBe(sucursal.id);
  expect(
    peticiones
      .filter((p) => p.url.pathname === rutaPendientes)
      .at(-1)
      ?.url.searchParams.get("solo_con_demora"),
  ).toBe("true");

  const avisos = page.getByRole("region", { name: "Avisos de operación" });
  await expect(avisos.getByRole("status")).toContainText("1 sin leer");
  await avisos.getByText("Ver avisos (1)", { exact: true }).click();
  await expect(
    avisos.getByText("Demora de asignación", { exact: true }),
  ).toBeVisible();
  await avisos.getByRole("link", { name: "Ver solicitud" }).click();
  await page.getByRole("link", { name: "Volver a solicitudes" }).click();
  await expect(soloDemoras).toBeChecked();
  await expect(filas).toHaveCount(1);
  cola.archivado = true;
  await panel.getByRole("button", { name: "Actualizar", exact: true }).click();
  await expect(panel).toContainText("Sin solicitudes con demora");
  await expect(avisos.getByRole("status")).toContainText("0 sin leer");
  expect(
    peticiones
      .filter(
        (p) =>
          p.url.pathname === rutaPendientes ||
          p.url.pathname.startsWith("/api/v1/notificaciones/"),
      )
      .every((p) => p.metodo === "GET"),
  ).toBe(true);
});
test("la consulta sin permiso de asignar conserva la vista de pendientes de solo lectura", async ({
  page,
}) => {
  const peticiones = await backendAdmin(page, { soloSolicitudes: true });
  await entrar(page);
  await page.goto("/solicitudes?por=atender&solo_con_demora=true");
  const pendientes = page.getByRole("region", {
    name: "Sin asignar",
    exact: true,
  });
  await expect(pendientes).toContainText(solicitud.numero);
  await expect(pendientes.getByRole("checkbox")).toHaveCount(0);
  expect(
    peticiones.some(
      (p) =>
        p.url.pathname === rutaPendientes ||
        p.url.pathname.startsWith("/api/v1/notificaciones/"),
    ),
  ).toBe(false);
});
test("solicitudes por sucursal, sin sucursal, solicitante y paginación remota", async ({
  page,
}) => {
  const peticiones = await backendAdmin(page);
  await entrar(page);
  await page.getByRole("link", { name: "Solicitudes", exact: true }).click();
  await page.getByRole("button", { name: "Por sucursal", exact: true }).click();
  await page
    .getByRole("row")
    .filter({
      has: page.getByRole("cell", { name: "Sin sucursal", exact: true }),
    })
    .getByRole("button", { name: "Ver solicitudes" })
    .click();
  await expect(
    page.getByRole("region", { name: "Solicitudes del grupo" }),
  ).toContainText("Ana López");
  expect(
    peticiones.some(
      (p) =>
        p.url.pathname === "/api/v1/solicitudes/" &&
        p.url.searchParams.get("sin_sucursal") === "true" &&
        !p.url.searchParams.has("sucursal_id"),
    ),
  ).toBe(true);
  await page
    .getByRole("region", { name: "Solicitudes del grupo" })
    .getByRole("button", { name: "Siguiente", exact: true })
    .click();
  await expect(
    page.getByRole("region", { name: "Solicitudes del grupo" }),
  ).toContainText("Página 2");
  expect(
    peticiones.some(
      (p) =>
        p.url.pathname === "/api/v1/solicitudes/" &&
        p.url.searchParams.get("pagina") === "2",
    ),
  ).toBe(true);
  await page
    .getByRole("button", { name: "Por solicitante", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Ver solicitudes", exact: true })
    .click();
  await expect(
    page.getByRole("region", { name: "Solicitudes del grupo" }),
  ).toContainText("No registrado");
  expect(
    peticiones.some(
      (p) =>
        p.url.searchParams.get("solicitada_por_id") ===
          solicitud.solicitada_por_id &&
        p.url.searchParams.get("empresa_id") === solicitud.empresa_id,
    ),
  ).toBe(true);
  await page.getByRole("link", { name: "Ver detalle", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: solicitud.numero, exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("region", { name: "Información de la solicitud" }),
  ).toContainText("Ana López");
});
test("muestra evidencia privada y libera la imagen al cerrar", async ({
  page,
}) => {
  const peticiones = await backendAdmin(page);
  await entrar(page);
  await page.goto(`/solicitudes/${solicitud.id}`);
  await page.getByRole("button", { name: "Ver imagen", exact: true }).click();
  const img = page.getByRole("img", {
    name: /Foto de recolección de la solicitud/,
  });
  await expect(img).toBeVisible();
  await expect(img).toHaveAttribute("src", /^blob:/);
  await page.getByRole("button", { name: "Cerrar imagen" }).click();
  await expect(img).toHaveCount(0);
  expect(
    peticiones.filter((p) => p.url.pathname.endsWith("/archivo/")),
  ).toHaveLength(1);
});
test("el detalle explica con los datos del servidor por qué sigue sin motorista", async ({
  page,
}) => {
  const peticiones = await backendAdmin(page, { diagnostico: "gps" });
  await entrar(page);
  await page.goto(`/solicitudes/${solicitud.id}`);
  const diagnostico = page.getByRole("region", {
    name: "Diagnóstico de asignación",
  });
  await expect(diagnostico).toContainText("Asignación automática");
  await expect(diagnostico).toContainText(diagnosticoAsignacion.mensaje);
  await expect(diagnostico).toContainText("Motoristas elegibles");
  await expect(diagnostico).toContainText("Hay motoristas sin jornada activa.");
  await expect(
    diagnostico.getByText("1 motorista", { exact: true }),
  ).toBeVisible();
  await expect(
    diagnostico.getByText("2 motoristas", { exact: true }),
  ).toBeVisible();
  expect(
    peticiones.filter(
      (p) => p.url.pathname.includes("/solicitudes/") && p.metodo !== "GET",
    ),
  ).toHaveLength(0);
});

for (const [diagnostico, nombre, formulario] of [
  ["carga", "Editar carga", "Actualizar carga"],
  ["elegibles", "Asignar motorista", "Asignar motorista"],
] as const) {
  test(`el diagnóstico abre la acción recomendada ${nombre} sin duplicarla`, async ({
    page,
  }) => {
    const peticiones = await backendAdmin(page, { diagnostico });
    await entrar(page);
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto(`/solicitudes/${solicitud.id}`);
    const panel = page.getByRole("region", {
      name: "Diagnóstico de asignación",
    });
    const accion = panel.getByRole("button", { name: nombre, exact: true });
    await expect(accion).toBeVisible();
    await expect(
      page.getByRole("button", { name: nombre, exact: true }),
    ).toHaveCount(1);
    await accion.click();
    await expect(page.getByRole("region", { name: formulario })).toBeVisible();
    expect(
      peticiones.filter(
        (p) => p.url.pathname.includes("/solicitudes/") && p.metodo !== "GET",
      ),
    ).toHaveLength(0);
  });
}

test("el diagnóstico de cantidades respeta la denegación de la API", async ({
  page,
}) => {
  await backendAdmin(page, { diagnostico: "carga", puedeEditarCarga: false });
  await entrar(page);
  await page.goto(`/solicitudes/${solicitud.id}`);
  await expect(
    page.getByRole("region", { name: "Diagnóstico de asignación" }),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "Editar carga" })).toHaveCount(
    0,
  );
});
test("guarda el límite con motivo una sola vez y muestra la respuesta", async ({
  page,
}) => {
  const peticiones = await backendAdmin(page);
  await entrar(page);
  await page
    .getByRole("link", { name: "Límites de motoristas", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Editar límites compartidos" })
    .click();
  await page.getByLabel("Límite de tubos por motorista").fill("30");
  await page.getByLabel("Motivo del cambio").fill("Contenedor aprobado");
  await page
    .getByRole("button", { name: "Guardar límites", exact: true })
    .click();
  await expect(
    page.getByRole("status").filter({ hasText: "Límites actualizados" }),
  ).toContainText("30 tubos, 20 frascos y 5 solicitudes activas por motorista");
  const cambios = peticiones.filter((p) => p.metodo === "PATCH");
  expect(cambios).toHaveLength(1);
  expect(cambios[0].cuerpo).toEqual({
    limite_tubos: 30,
    limite_frascos: 20,
    limite_solicitudes: 5,
    motivo: "Contenedor aprobado",
  });
});
test("conserva valores y errores por campo del límite sin reintentar", async ({
  page,
}) => {
  const peticiones = await backendAdmin(page, { errorLimite: true });
  await entrar(page);
  await page.goto("/limites-motoristas");
  await page
    .getByRole("button", { name: "Editar límites compartidos" })
    .click();
  await page.getByLabel("Límite de tubos por motorista").fill("1");
  await page.getByLabel("Motivo del cambio").fill("Revisión de cupo");
  await page
    .getByRole("button", { name: "Guardar límites", exact: true })
    .click();
  await expect(page.locator("#limite_tubos-error")).toContainText(
    "tubos comprometidos",
  );
  await expect(page.getByLabel("Límite de tubos por motorista")).toHaveValue(
    "1",
  );
  await expect(page.getByLabel("Motivo del cambio")).toHaveValue(
    "Revisión de cupo",
  );
  expect(peticiones.filter((p) => p.metodo === "PATCH")).toHaveLength(1);
});
test("sin administrar permite consultar motoristas y oculta la edición", async ({
  page,
}) => {
  const peticiones = await backendAdmin(page, { sinEditarLimite: true });
  await entrar(page);
  await page.goto("/motoristas");
  await expect(
    page.getByRole("heading", { name: "Directorio de motoristas" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Configurar límite" }),
  ).toHaveCount(0);
  expect(peticiones.some((p) => p.metodo === "PATCH")).toBe(false);
});
test("usuarios, historial de roles, edición permitida y sucursales", async ({
  page,
}) => {
  const peticiones = await backendAdmin(page);
  await entrar(page);
  await page.getByRole("link", { name: "Usuarios y roles" }).click();
  await page.getByRole("link", { name: "Ver usuario" }).click();
  await expect(
    page.getByRole("region", { name: "Historial de roles" }),
  ).toContainText("Vigente");
  await page.getByRole("button", { name: "Editar usuario" }).click();
  await page.getByLabel("Nombres", { exact: true }).fill("Nombre corregido");
  await page.getByRole("button", { name: "Guardar cambios" }).click();
  await expect(
    page
      .getByRole("status")
      .filter({ hasText: "Cambios del usuario guardados" }),
  ).toContainText("Cambios del usuario guardados");
  expect(peticiones.filter((p) => p.metodo === "PATCH")).toHaveLength(1);
  await page
    .getByRole("navigation", { name: "Navegación principal" })
    .getByRole("link", { name: "Ubicaciones y sucursales", exact: true })
    .click();
  await expect(
    page.getByRole("region", { name: "Directorio de sucursales" }),
  ).toContainText("SPS-01");
  await expect(
    page.getByRole("region", { name: "Directorio de ubicaciones" }),
  ).toHaveCount(0);
  expect(
    peticiones.some((p) => p.url.pathname === "/api/v1/ubicaciones/"),
  ).toBe(false);
});
test("un administrador de solo solicitudes llega a su módulo y no consulta reportes", async ({
  page,
}) => {
  const peticiones = await backendAdmin(page, { soloSolicitudes: true });
  await entrar(page);
  await expect(page).toHaveURL(/\/solicitudes$/);
  await expect(
    page.getByRole("heading", { name: "Solicitudes recientes" }),
  ).toBeVisible();
  await page.goto("/usuarios");
  await expect(
    page.getByRole("heading", { name: "No tienes acceso a este módulo" }),
  ).toBeVisible();
  expect(
    peticiones.some(
      (p) =>
        p.url.pathname.endsWith("/usuarios/") ||
        p.url.pathname.endsWith("/resumenes/"),
    ),
  ).toBe(false);
});
test("capturas de nuevos módulos en escritorio y tablet sin desbordar", async ({
  page,
}) => {
  await backendAdmin(page);
  await entrar(page);
  for (const ruta of ["solicitudes", "motoristas", "usuarios", "sucursales"]) {
    await page.goto(`/${ruta}`);
    await expect(page.getByRole("table")).toBeVisible();
    await page.screenshot({
      path: `artifacts/${ruta}-fase2-escritorio.png`,
      fullPage: true,
    });
    await page.setViewportSize({ width: 768, height: 1024 });
    await expect
      .poll(() =>
        page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      )
      .toBe(true);
    await page.screenshot({
      path: `artifacts/${ruta}-fase2-tablet.png`,
      fullPage: true,
    });
    await page.setViewportSize({ width: 1440, height: 1000 });
  }
});
