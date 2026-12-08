import { expect, test, type Page } from "@playwright/test";
import { perfil, solicitud, tokens } from "../fixtures";

const sucursalId = "d2c7775a-8223-4cf7-b23b-e11caf453120";
const origenId = "2de2d88f-65b5-4e3e-951f-0f6faf8002e3";
const destinoId = "3c18fa32-7bc2-4743-9744-f22453730413";
const sucursalCentro = {
  sucursal_id: sucursalId,
  sucursal_nombre: "Sucursal Centro",
  ubicacion: {
    id: origenId,
    nombre: "Centro",
    direccion: "Avenida principal",
  },
};
const usuario = "solicitante-prueba";
const perfilSolicitante = {
  ...perfil,
  usuario: { ...perfil.usuario, id: usuario, nombres: "María" },
  sucursal: { id: sucursalId, nombre: "Sucursal Centro" },
  roles: [
    {
      codigo: "SOLICITANTE_CORPORATIVO",
      nombre: "Solicitante corporativo",
      tipo_alcance: "SUCURSAL",
      empresa_id: perfil.empresa.id,
      sucursal_id: sucursalId,
    },
  ],
  permisos: ["solicitud.crear", "solicitud.ver_propias"],
};
const solicitudPropia = {
  ...solicitud,
  solicitada_por_id: usuario,
  solicitante: { ...solicitud.solicitante, nombres: "María" },
};

async function preparar(
  page: Page,
  {
    puedeEditarCarga,
    origenes = [sucursalCentro],
  }: {
    puedeEditarCarga?: boolean;
    origenes?: (typeof sucursalCentro)[];
  } = {},
) {
  const peticiones: { ruta: string; metodo: string; cuerpo: any }[] = [];
  let detalle =
    puedeEditarCarga === undefined
      ? solicitudPropia
      : {
          ...solicitudPropia,
          sucursal_id: sucursalId,
          estado: "AT_PICKUP",
          cantidad_tubos: 8,
          cantidad_frascos: 3,
          puede_editar_carga: puedeEditarCarga,
        };
  await page.route("http://api.vitago.test/api/v1/**", async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const ruta = url.pathname;
    const metodo = req.method();
    const cuerpo = req.postData() ? req.postDataJSON() : null;
    peticiones.push({ ruta, metodo, cuerpo });
    const responder = (datos: unknown, status = 200) =>
      route.fulfill({
        status,
        contentType: "application/json",
        body: JSON.stringify(datos),
      });
    if (ruta.endsWith("iniciar-sesion/")) return responder(tokens);
    if (ruta.endsWith("usuarios/mi-perfil/"))
      return responder({
        ...perfilSolicitante,
        permisos: [
          ...perfilSolicitante.permisos,
          ...(puedeEditarCarga === undefined
            ? []
            : ["solicitud.editar_carga_propia"]),
        ],
      });
    if (ruta === "/api/v1/solicitudes/") {
      if (metodo === "POST") return responder(solicitudPropia, 201);
      return responder({
        conteo: 1,
        pagina_siguiente: null,
        pagina_anterior: null,
        resultados: [detalle],
      });
    }
    if (ruta === `/api/v1/solicitudes/${solicitudPropia.id}/`)
      return responder(detalle);
    if (
      ruta === `/api/v1/solicitudes/${solicitudPropia.id}/carga/` &&
      metodo === "PATCH"
    ) {
      if (!puedeEditarCarga)
        return responder({ detail: "Fuera de alcance." }, 403);
      if (cuerpo.cantidad_frascos === 5)
        return responder(
          { cantidad_frascos: ["La modificación supera el cupo de frascos."] },
          400,
        );
      detalle = {
        ...detalle,
        cantidad_tubos: cuerpo.cantidad_tubos ?? detalle.cantidad_tubos,
        cantidad_frascos: cuerpo.cantidad_frascos ?? detalle.cantidad_frascos,
      };
      return responder(detalle);
    }
    if (ruta.endsWith("solicitudes/opciones-creacion/")) {
      const modalidad = url.searchParams.get("modalidad");
      const origen = url.searchParams.get("origen_id");
      return responder({
        empresa_id: perfil.empresa.id,
        sucursal_id: sucursalId,
        modalidad_seleccionada: modalidad,
        mensaje_disponibilidad: origenes.length
          ? null
          : "No hay sucursales disponibles para crear solicitudes.",
        puede_crear_envio_especial: false,
        modalidades: [
          {
            codigo: "ENTRE_SUCURSALES",
            nombre: "Entre sucursales",
            requiere_destino_registrado: true,
          },
        ],
        origenes,
        destinos: origenes.some((punto) => punto.ubicacion.id === origen)
          ? [
              {
                sucursal_id: "bb54ddfa-a0bc-44d7-8845-6078db1ca201",
                sucursal_nombre: "Sucursal Norte",
                ubicacion: {
                  id: destinoId,
                  nombre: "Norte",
                  direccion: "Bulevar Norte",
                },
              },
            ]
          : [],
      });
    }
    if (ruta.endsWith("solicitudes/tipos-servicio/"))
      return responder({
        resultados: [
          { id: "tipo-prueba", codigo: "MUESTRAS", nombre: "Muestras" },
        ],
      });
    return responder({ detail: "Ruta no prevista" }, 404);
  });
  return peticiones;
}

async function entrar(page: Page) {
  await page.goto("/");
  await page.getByLabel("Correo electrónico").fill("maria@example.test");
  await page.getByLabel("Contraseña", { exact: true }).fill("solo-prueba");
  await page.getByRole("button", { name: "Entrar al panel" }).click();
  await expect(page).toHaveURL(/\/mis-solicitudes$/);
}

test("solicitante entra, consulta las propias y crea sin ver administración", async ({
  page,
}) => {
  const peticiones = await preparar(page);
  await entrar(page);
  await expect(
    page.getByRole("heading", { name: "Mis solicitudes" }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Administración", exact: true }),
  ).toHaveCount(0);
  await expect(page.getByText(solicitudPropia.numero)).toBeVisible();
  await page.goto("/administracion");
  await expect(
    page.getByText("No tienes acceso a administración"),
  ).toBeVisible();
  await page.goto("/mis-solicitudes");

  await page.getByRole("link", { name: "Crear solicitud" }).first().click();
  await expect(
    page.getByRole("heading", { name: "Crear solicitud" }),
  ).toBeVisible();
  await expect(
    page.getByText("Entre sucursales", { exact: true }),
  ).toBeVisible();
  await page.getByLabel("Sucursal de origen").selectOption(origenId);
  await page.locator("#destino_id").selectOption(destinoId);
  await page.getByLabel("Tipo de servicio").selectOption("tipo-prueba");
  await page.getByLabel("Cantidad de tubos").fill("2");
  await page.getByRole("button", { name: "Crear solicitud" }).click();
  await expect(page).toHaveURL(
    new RegExp(`/solicitudes/${solicitudPropia.id}$`),
  );
  await expect(
    page.getByRole("link", { name: "Volver a solicitudes" }),
  ).toHaveAttribute("href", "/mis-solicitudes");
  expect(
    peticiones.find(
      (p) => p.ruta === "/api/v1/solicitudes/" && p.metodo === "POST",
    )?.cuerpo,
  ).toMatchObject({
    empresa_id: perfil.empresa.id,
    sucursal_id: sucursalId,
    modalidad: "ENTRE_SUCURSALES",
    origen_id: origenId,
    destino_id: destinoId,
    cantidad_tubos: 2,
  });
  expect(peticiones.some((p) => p.ruta.includes("/agrupaciones/"))).toBe(false);
});

test("el gerente empieza con su sucursal de origen y la modalidad Entre sucursales", async ({
  page,
}) => {
  const peticiones = await preparar(page, { puedeEditarCarga: true });
  await entrar(page);
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/solicitudes/nueva");
  await expect(
    page.getByText("Entre sucursales", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("combobox", { name: "Modalidad", exact: true }),
  ).toHaveCount(0);
  await expect(
    page.getByText("Sucursal Centro · Avenida principal", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("combobox", { name: "Sucursal de origen", exact: true }),
  ).toHaveCount(0);
  const destino = page.getByRole("combobox", { name: "Destino", exact: true });
  await expect(destino).toBeEnabled();
  await expect(destino.locator(`option[value="${destinoId}"]`)).toHaveCount(1);
  expect(
    peticiones.some(
      (p) => p.ruta === "/api/v1/solicitudes/" && p.metodo === "POST",
    ),
  ).toBe(false);
  await destino.selectOption(destinoId);
  await page.getByLabel("Tipo de servicio").selectOption("tipo-prueba");
  await page.getByLabel("Cantidad de tubos").fill("1");
  await page.getByRole("button", { name: "Crear solicitud" }).click();
  await expect(page).toHaveURL(
    new RegExp(`/solicitudes/${solicitudPropia.id}$`),
  );
  expect(
    peticiones.find(
      (p) => p.ruta === "/api/v1/solicitudes/" && p.metodo === "POST",
    )?.cuerpo,
  ).toMatchObject({
    modalidad: "ENTRE_SUCURSALES",
    sucursal_id: sucursalId,
    origen_id: origenId,
    destino_id: destinoId,
  });
});

test("el origen del gerente queda vacío si la sucursal asignada no está disponible", async ({
  page,
}) => {
  await preparar(page, { puedeEditarCarga: true, origenes: [] });
  await entrar(page);
  await page.goto("/solicitudes/nueva");
  await expect(
    page.getByText("No hay sucursales disponibles para crear solicitudes."),
  ).toBeVisible();
  await expect(page.getByLabel("Sucursal de origen")).toHaveValue("");
  await expect(
    page.getByRole("combobox", { name: "Destino", exact: true }),
  ).toBeDisabled();
});

test("el gerente de sucursal corrige frascos al llegar a recolección y conserva los tubos", async ({
  page,
}) => {
  const peticiones = await preparar(page, { puedeEditarCarga: true });
  await entrar(page);
  await page.setViewportSize({ width: 375, height: 812 });
  await page.getByRole("link", { name: "Ver detalle" }).click();
  await expect(
    page.getByRole("button", { name: /Asignar motorista|Reasignar motorista/ }),
  ).toHaveCount(0);
  await page.getByRole("button", { name: "Editar carga" }).click();
  const tubos = page.locator("#cantidad_tubos");
  const frascos = page.locator("#cantidad_frascos");
  const motivo = page.getByLabel("Motivo", { exact: true });
  const guardar = page.getByRole("button", { name: "Guardar carga" });
  await expect(tubos).toHaveValue("8");
  await expect(frascos).toHaveValue("3");
  await frascos.fill("5");
  await motivo.fill("Conteo confirmado en sucursal");
  await guardar.click();
  await expect(page.locator("#cantidad_frascos-error")).toContainText(
    "cupo de frascos",
  );
  await expect(motivo).toHaveValue("Conteo confirmado en sucursal");
  await frascos.fill("4");
  await guardar.click();
  await expect(
    page.getByRole("status").filter({ hasText: "Solicitud actualizada" }),
  ).toBeVisible();
  const parches = peticiones.filter((p) => p.metodo === "PATCH");
  expect(parches).toHaveLength(2);
  expect(parches[1]).toEqual({
    ruta: `/api/v1/solicitudes/${solicitudPropia.id}/carga/`,
    metodo: "PATCH",
    cuerpo: { cantidad_frascos: 4, motivo: "Conteo confirmado en sucursal" },
  });
  await page.getByRole("button", { name: "Editar carga" }).click();
  await expect(tubos).toHaveValue("8");
  await expect(frascos).toHaveValue("4");
});

test("el permiso del gerente no habilita la edición si el detalle devuelve falso", async ({
  page,
}) => {
  const peticiones = await preparar(page, { puedeEditarCarga: false });
  await entrar(page);
  await page.getByRole("link", { name: "Ver detalle" }).click();
  await expect(
    page.getByRole("heading", { name: solicitudPropia.numero }),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "Editar carga" })).toHaveCount(
    0,
  );
  expect(peticiones.some((p) => p.metodo === "PATCH")).toBe(false);
});
