import { expect, test, type Page } from "@playwright/test";
import {
  ejemplosSeccion,
  lista,
  perfil,
  resumenEmpresa,
  solicitud,
  sucursal,
  tokens,
} from "../fixtures";

const empresa = perfil.empresa.id;
const empresaDatos = {
  ...ejemplosSeccion("### `GET /api/v1/organizaciones/empresas/`")[0]
    .resultados[0],
  id: empresa,
};
const opcionesBase = ejemplosSeccion(
  "### `GET /api/v1/solicitudes/opciones-creacion/`",
)[0];
const opcionesClinica = ejemplosSeccion(
  "#### Ejemplo para Clínicas de referencia",
)[0];
const destinoClinica = opcionesClinica.destinos[0].ubicacion;
const servicio = ejemplosSeccion(
  "### `GET /api/v1/solicitudes/tipos-servicio/`",
)[0].resultados[0];
const tipoUbicacion = {
  id: "55555555-5555-4555-8555-555555555555",
  codigo: "CLINICA",
  nombre: "Clínica",
};
const tipoSucursal = {
  id: "11111111-1111-4111-8111-111111111111",
  codigo: "SUCURSAL",
  nombre: "Sucursal",
};
const tipoReferencia = {
  id: "66666666-6666-4666-8666-666666666666",
  codigo: "CLINICA_REFERENCIA",
  nombre: "Clínica de referencia",
};
const tiposUbicacion = [tipoUbicacion, tipoReferencia, tipoSucursal];
const relacion = {
  id: "22222222-2222-4222-8222-222222222222",
  empresa_id: empresa,
  estado: "PENDIENTE",
  permite_origen: true,
  permite_destino: true,
  ubicacion: {
    ...sucursal.ubicacion,
    estado: "ACTIVO",
    pais: empresaDatos.pais,
    tipo_ubicacion: tipoUbicacion,
    departamento: "Francisco Morazán",
    municipio: "Distrito Central",
    ciudad: "Tegucigalpa",
    colonia: null,
    telefono: null,
    nombre_contacto: null,
    horario_atencion: null,
    instrucciones: null,
  },
};
const permisos = [
  ...perfil.permisos,
  "empresa.ver",
  "ubicacion.ver",
  "ubicacion.crear",
  "ubicacion.aprobar",
  "vehiculo.ver",
  "vehiculo.administrar",
  "usuario.administrar",
  "rol.asignar",
  "solicitud.crear",
];
type Peticion = {
  ruta: string;
  metodo: string;
  cuerpo: any;
  query: URLSearchParams;
  bearer: string | undefined;
};
async function preparar(
  page: Page,
  {
    especial = false,
    errorCrear = false,
    restringido = false,
    errorPais = false,
    sinAprobacion = false,
    sinClinicas = false,
    categorias = false,
    horarioInicial = null as Record<string, unknown> | null,
    modeloSolicitud = { ...solicitud, cantidad_tubos: 3, estado: "ASSIGNED" },
  } = {},
) {
  const peticiones: Peticion[] = [];
  let ubicacion = structuredClone({
    ...relacion,
    ubicacion: { ...relacion.ubicacion, horario_atencion: horarioInicial },
  });
  let sucursalRegistrada: typeof sucursal | undefined;
  let solicitudCreada: typeof solicitud | undefined;
  const ubicacionesCategorias = categorias
    ? [
        ...Array.from({ length: 100 }, (_, indice) => ({
          ...relacion,
          id: `sede-${indice + 1}`,
          ubicacion: {
            ...relacion.ubicacion,
            nombre: `Sucursal ${indice + 1}`,
            tipo_ubicacion: tipoSucursal,
          },
        })),
        {
          ...relacion,
          id: "transporte",
          ubicacion: {
            ...relacion.ubicacion,
            nombre: "Transporte Centro",
            tipo_ubicacion: {
              id: "tipo-transporte",
              codigo: "EMPRESA_TRANSPORTE",
              nombre: "Empresa de transporte",
            },
          },
        },
        {
          ...relacion,
          id: "referencia",
          ubicacion: {
            ...relacion.ubicacion,
            nombre: "Clínica del Norte",
            tipo_ubicacion: tipoReferencia,
          },
        },
      ]
    : [];
  const paginar = (items: unknown[]) => ({
    conteo: items.length,
    pagina_siguiente: null,
    pagina_anterior: null,
    resultados: items,
  });
  await page.route("http://api.vitago.test/api/v1/**", async (route) => {
    const req = route.request(),
      url = new URL(req.url()),
      ruta = url.pathname;
    let cuerpo: any = null;
    try {
      cuerpo = req.postDataJSON();
    } catch {}
    peticiones.push({
      ruta,
      metodo: req.method(),
      cuerpo,
      query: url.searchParams,
      bearer: req.headers().authorization,
    });
    const responder = (data: unknown, status = 200) =>
      route.fulfill({
        status,
        contentType: "application/json",
        body: JSON.stringify(data),
      });
    if (ruta.endsWith("iniciar-sesion/")) return responder(tokens);
    if (ruta.endsWith("mi-perfil/"))
      return responder({
        ...perfil,
        permisos: restringido
          ? ["solicitud.ver"]
          : permisos.filter(
              (permiso) => !sinAprobacion || permiso !== "ubicacion.aprobar",
            ),
      });
    if (ruta.endsWith("/repartidores/resumenes/")) return responder(lista);
    if (ruta.endsWith("/solicitudes/agrupaciones/"))
      return responder(paginar([]));
    if (ruta.endsWith("/solicitudes/opciones-creacion/")) {
      const modalidad = url.searchParams.get("modalidad");
      const esClinica = modalidad === "CLINICA_REFERENCIA";
      return responder({
        ...opcionesBase,
        empresa_id: empresa,
        modalidad_seleccionada: modalidad,
        puede_crear_envio_especial: especial,
        modalidades: opcionesClinica.modalidades.filter(
          (opcion: { codigo: string }) =>
            especial || opcion.codigo !== "ESPECIAL",
        ),
        mensaje_disponibilidad:
          esClinica && sinClinicas
            ? "No hay clínicas de referencia habilitadas como destino."
            : null,
        destinos: esClinica
          ? sinClinicas
            ? []
            : opcionesClinica.destinos
          : url.searchParams.get("origen_id") && modalidad !== "ESPECIAL"
            ? opcionesBase.destinos
            : [],
      });
    }
    if (ruta.endsWith("/tipos-servicio/"))
      return responder({ resultados: [servicio] });
    if (ruta === "/api/v1/solicitudes/" && req.method() === "POST") {
      if (errorCrear)
        return responder(
          {
            cantidad_tubos: ["La cantidad no está disponible."],
            cantidad_frascos: ["Revisa la cantidad de frascos."],
          },
          400,
        );
      solicitudCreada = {
        ...solicitud,
        modalidad: cuerpo.modalidad,
        destino:
          cuerpo.modalidad === "CLINICA_REFERENCIA"
            ? destinoClinica
            : solicitud.destino,
        cantidad_tubos: cuerpo.cantidad_tubos,
        cantidad_frascos: cuerpo.cantidad_frascos,
        articulos_historicos: [],
        estado: "ASSIGNED",
      };
      return responder(solicitudCreada, 201);
    }
    if (ruta === `/api/v1/solicitudes/${solicitud.id}/`)
      return responder(solicitudCreada ?? modeloSolicitud);
    if (ruta.endsWith("/evidencias/")) return responder(paginar([]));
    if (ruta === "/api/v1/organizaciones/empresas/")
      return responder(paginar([empresaDatos]));
    if (ruta === `/api/v1/organizaciones/empresas/${empresa}/`)
      return errorPais
        ? responder({ detail: "Consulta temporalmente no disponible." }, 503)
        : responder(empresaDatos);
    if (
      ruta === `/api/v1/organizaciones/empresas/${empresa}/resumen-operativo/`
    )
      return responder({ ...resumenEmpresa, empresa_id: empresa });
    if (ruta.endsWith("/ubicaciones/tipos/"))
      return responder({ resultados: tiposUbicacion });
    if (
      ruta === `/api/v1/organizaciones/empresas/${empresa}/sucursales/` &&
      req.method() === "GET"
    )
      return responder(
        paginar(sucursalRegistrada ? [sucursalRegistrada] : [sucursal]),
      );
    if (ruta === "/api/v1/ubicaciones/") {
      if (req.method() === "POST") {
        const {
          sucursal: datosSucursal,
          tipo_ubicacion_id,
          permite_origen,
          permite_destino,
          ...datosUbicacion
        } = cuerpo;
        if (datosSucursal?.codigo?.toUpperCase() === "REPETIDO")
          return responder(
            {
              sucursal: {
                codigo: [
                  "Ya existe una sucursal con este código en la empresa.",
                ],
              },
            },
            400,
          );
        ubicacion = {
          ...ubicacion,
          estado: datosSucursal ? "APROBADO" : "PENDIENTE",
          permite_origen,
          permite_destino,
          ubicacion: {
            ...ubicacion.ubicacion,
            ...datosUbicacion,
            tipo_ubicacion: tiposUbicacion.find(
              (tipo) => tipo.id === tipo_ubicacion_id,
            ),
          },
        };
        if (datosSucursal) {
          sucursalRegistrada = {
            ...sucursal,
            empresa_id: empresa,
            nombre: ubicacion.ubicacion.nombre,
            telefono: ubicacion.ubicacion.telefono,
            codigo: datosSucursal.codigo?.toUpperCase() ?? null,
            correo: datosSucursal.correo ?? null,
            ubicacion: ubicacion.ubicacion,
          };
          return responder({ ...ubicacion, sucursal: sucursalRegistrada }, 201);
        }
        return responder(ubicacion, 201);
      }
      const tipo = url.searchParams.get("tipo_codigo");
      if (categorias) {
        const pagina = Number(url.searchParams.get("pagina") ?? 1);
        const tamano = Number(url.searchParams.get("tamano_pagina") ?? 20);
        const ubicaciones = tipo
          ? ubicacionesCategorias.filter(
              (item) => item.ubicacion.tipo_ubicacion.codigo === tipo,
            )
          : ubicacionesCategorias;
        return responder({
          conteo: ubicaciones.length,
          pagina_siguiente:
            pagina * tamano < ubicaciones.length
              ? `?pagina=${pagina + 1}`
              : null,
          pagina_anterior: pagina > 1 ? `?pagina=${pagina - 1}` : null,
          resultados: ubicaciones.slice((pagina - 1) * tamano, pagina * tamano),
        });
      }
      return responder(
        paginar(
          tipo && ubicacion.ubicacion.tipo_ubicacion.codigo !== tipo
            ? []
            : [ubicacion],
        ),
      );
    }
    if (ruta.includes("/autorizacion-empresa/")) {
      ubicacion = { ...ubicacion, ...cuerpo };
      return responder(ubicacion);
    }
    if (
      ruta === `/api/v1/ubicaciones/${ubicacion.ubicacion.id}/` &&
      req.method() === "PATCH"
    ) {
      const { empresa_id: _empresaId, tipo_ubicacion_id, ...cambios } = cuerpo;
      ubicacion = {
        ...ubicacion,
        ubicacion: {
          ...ubicacion.ubicacion,
          ...cambios,
          tipo_ubicacion:
            tiposUbicacion.find((tipo) => tipo.id === tipo_ubicacion_id) ??
            ubicacion.ubicacion.tipo_ubicacion,
        },
      };
      return responder(ubicacion);
    }
    return responder({ detail: "Ruta fuera de la prueba." }, 404);
  });
  await page.goto("/");
  await page.getByLabel("Correo electrónico").fill("admin@example.test");
  await page.getByLabel("Contraseña", { exact: true }).fill("solo-prueba");
  await page.getByRole("button", { name: "Entrar al panel" }).click();
  await page
    .getByRole("navigation", { name: "Navegación principal" })
    .waitFor();
  return peticiones;
}
async function completarSolicitud(page: Page, especial = false) {
  await page.goto("/solicitudes/nueva");
  await page
    .getByRole("combobox", { name: "Modalidad", exact: true })
    .selectOption(especial ? "ESPECIAL" : "ENTRE_SUCURSALES");
  await page
    .getByLabel("Sucursal de origen")
    .selectOption(opcionesBase.origenes[0].ubicacion.id);
  if (especial)
    await page
      .getByLabel("Descripción del destino especial")
      .fill("Oficinas del proveedor");
  else
    await page
      .getByRole("combobox", { name: "Destino", exact: true })
      .selectOption(opcionesBase.destinos[0].ubicacion.id);
  await page.getByLabel("Tipo de servicio").selectOption(servicio.id);
  await page.getByLabel("Cantidad de tubos").fill("3");
  await page.getByLabel("Cantidad de frascos").fill("2");
}
test("crea solicitud con catálogos autorizados, frascos y tubos independientes; muestra asignación", async ({
  page,
}) => {
  const peticiones = await preparar(page);
  await page.goto("/administracion");
  await expect(page.getByRole("link", { name: /Crear usuario/ })).toHaveCount(
    1,
  );
  await expect(page.getByRole("link", { name: /Crear motorista/ })).toHaveCount(
    0,
  );
  await expect(
    page.getByRole("link", { name: /Crear solicitud/ }),
  ).toBeVisible();
  await completarSolicitud(page);
  await page.getByLabel("Número de órdenes").fill("4");
  await expect(
    page
      .getByLabel("Modalidad")
      .getByRole("option", { name: "Envío especial" }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Añadir artículo" }),
  ).toHaveCount(0);
  await page
    .getByRole("button", { name: "Crear solicitud", exact: true })
    .click();
  await expect(
    page.getByRole("status").filter({ hasText: /El servidor ya asignó/ }),
  ).toBeVisible();
  const envios = peticiones.filter(
    (p) => p.ruta === "/api/v1/solicitudes/" && p.metodo === "POST",
  );
  expect(envios).toHaveLength(1);
  expect(envios[0].cuerpo).toMatchObject({
    empresa_id: empresa,
    cantidad_ordenes: 4,
    cantidad_tubos: 3,
    origen_id: opcionesBase.origenes[0].ubicacion.id,
    sucursal_id: opcionesBase.origenes[0].sucursal_id,
    destino_id: opcionesBase.destinos[0].ubicacion.id,
  });
  expect(envios[0].cuerpo.cantidad_frascos).toBe(2);
  expect(envios[0].cuerpo).not.toHaveProperty("articulos");
  expect(envios[0].bearer).toBe("Bearer acceso-prueba");
});
test("conserva los datos y errores por campo de una creación rechazada sin repetir POST", async ({
  page,
}) => {
  const peticiones = await preparar(page, { errorCrear: true });
  await completarSolicitud(page);
  await page
    .getByRole("button", { name: "Crear solicitud", exact: true })
    .click();
  await expect(page.locator("#cantidad_tubos-error")).toContainText(
    "La cantidad no está disponible.",
  );
  await expect(page.locator("#cantidad_frascos-error")).toContainText(
    "Revisa la cantidad de frascos.",
  );
  await expect(page.getByLabel("Cantidad de frascos")).toHaveValue("2");
  await expect(page.getByLabel("Cantidad de tubos")).toHaveValue("3");
  expect(
    peticiones.filter(
      (p) => p.metodo === "POST" && p.ruta === "/api/v1/solicitudes/",
    ),
  ).toHaveLength(1);
});
test("repite el recorrido autorizado y crea una solicitud con la carga nueva", async ({
  page,
}) => {
  const origen = opcionesBase.origenes[0];
  const destino = opcionesBase.destinos[0];
  const peticiones = await preparar(page, {
    modeloSolicitud: {
      ...solicitud,
      modalidad: "ENTRE_SUCURSALES",
      origen: origen.ubicacion,
      destino: destino.ubicacion,
      tipo_servicio: servicio,
      prioridad: "PRIORITY",
      cantidad_tubos: 21,
      cantidad_frascos: 7,
      notas: "Notas del traslado anterior",
    },
  });
  await page.goto(`/solicitudes/${solicitud.id}`);
  await page
    .getByRole("link", { name: "Crear otra con este recorrido" })
    .click();
  await expect(page).toHaveURL(/\/solicitudes\/nueva\?desde=/);
  await page.reload();
  await expect(page.getByLabel("Modalidad")).toHaveValue("ENTRE_SUCURSALES");
  await expect(page.getByLabel("Sucursal de origen")).toHaveValue(
    origen.ubicacion.id,
  );
  await expect(
    page.getByRole("combobox", { name: "Destino", exact: true }),
  ).toHaveValue(destino.ubicacion.id);
  await expect(page.getByLabel("Tipo de servicio")).toHaveValue(servicio.id);
  await expect(page.getByLabel("Prioridad")).toHaveValue("NORMAL");
  await expect(page.getByLabel("Cantidad de tubos")).toHaveValue("0");
  await expect(page.getByLabel("Cantidad de frascos")).toHaveValue("0");
  await expect(page.getByLabel("Notas del traslado")).toHaveValue("");
  const altas = () =>
    peticiones.filter(
      (p) => p.metodo === "POST" && p.ruta === "/api/v1/solicitudes/",
    );
  const crear = page.getByRole("button", {
    name: "Crear solicitud",
    exact: true,
  });
  await crear.click();
  await expect(page.locator("#cantidad_frascos-error")).toContainText(
    "Declara al menos un tubo o un frasco.",
  );
  expect(altas()).toHaveLength(0);
  await page.locator("#cantidad_frascos").fill("4");
  await crear.click();
  await expect(
    page.getByRole("status").filter({ hasText: "El servidor ya asignó" }),
  ).toBeVisible();
  expect(altas().map((p) => p.cuerpo)).toEqual([
    {
      empresa_id: empresa,
      sucursal_id: origen.sucursal_id,
      modalidad: "ENTRE_SUCURSALES",
      prioridad: "NORMAL",
      tipo_servicio_id: servicio.id,
      origen_id: origen.ubicacion.id,
      destino_id: destino.ubicacion.id,
      cantidad_tubos: 0,
      cantidad_frascos: 4,
      notas: null,
    },
  ]);
});
test("un recorrido antiguo permite elegir un origen autorizado cuando el anterior ya no está disponible", async ({
  page,
}) => {
  const origenAnterior = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  const peticiones = await preparar(page, {
    modeloSolicitud: {
      ...solicitud,
      modalidad: "ENTRE_SUCURSALES",
      origen: { ...solicitud.origen, id: origenAnterior },
      tipo_servicio: servicio,
    },
  });
  await page.goto(`/solicitudes/nueva?desde=${solicitud.id}`);
  await expect(
    page
      .getByRole("status")
      .filter({ hasText: "Algunos datos del traslado anterior" }),
  ).toBeVisible();
  const origen = page.getByLabel("Sucursal de origen");
  await expect(origen).toHaveValue("");
  await origen.selectOption(opcionesBase.origenes[0].ubicacion.id);
  await page
    .getByRole("combobox", { name: "Destino", exact: true })
    .selectOption(opcionesBase.destinos[0].ubicacion.id);
  expect(
    peticiones.some((p) => p.query.get("origen_id") === origenAnterior),
  ).toBe(false);
  expect(
    peticiones.some(
      (p) => p.metodo === "POST" && p.ruta === "/api/v1/solicitudes/",
    ),
  ).toBe(false);
  await page.getByRole("button", { name: "Cancelar" }).click();
  await expect(page).toHaveURL(new RegExp(`/solicitudes/${solicitud.id}$`));
});
test("envío especial utiliza descripción y destino nulo, según opciones del servidor", async ({
  page,
}) => {
  const peticiones = await preparar(page, { especial: true });
  await completarSolicitud(page, true);
  await expect(
    page.getByRole("combobox", { name: "Destino", exact: true }),
  ).toHaveCount(0);
  await page
    .getByRole("button", { name: "Crear solicitud", exact: true })
    .click();
  await expect(page).toHaveURL(new RegExp(`/solicitudes/${solicitud.id}$`));
  expect(
    peticiones.find(
      (p) => p.metodo === "POST" && p.ruta === "/api/v1/solicitudes/",
    )?.cuerpo,
  ).toMatchObject({
    modalidad: "ESPECIAL",
    destino_id: null,
    destino_especial: "Oficinas del proveedor",
  });
});
test("crea un envío a Clínicas de referencia con el destino autorizado por Django", async ({
  page,
}) => {
  const peticiones = await preparar(page);
  await page.goto("/solicitudes/nueva");
  const modalidad = page.getByRole("combobox", {
    name: "Modalidad",
    exact: true,
  });
  await expect(modalidad.locator("option")).toHaveText([
    "Selecciona una modalidad",
    "Entre sucursales",
    "Clínicas de referencia",
    "Empresa de transporte",
  ]);
  await modalidad.selectOption("CLINICA_REFERENCIA");
  const origen = opcionesBase.origenes[0];
  await page.getByLabel("Sucursal de origen").selectOption(origen.ubicacion.id);
  await page
    .getByRole("combobox", { name: "Destino", exact: true })
    .selectOption(destinoClinica.id);
  await page.getByLabel("Tipo de servicio").selectOption(servicio.id);
  await page.getByLabel("Cantidad de tubos").fill("2");
  await page
    .getByRole("button", { name: "Crear solicitud", exact: true })
    .click();
  const detalle = page.getByRole("region", {
    name: "Información de la solicitud",
  });
  await expect(
    detalle.getByText("Clínicas de referencia", { exact: true }),
  ).toBeVisible();
  await expect(
    detalle.getByRole("definition").filter({ hasText: destinoClinica.nombre }),
  ).toBeVisible();
  const altas = peticiones.filter(
    (p) => p.ruta === "/api/v1/solicitudes/" && p.metodo === "POST",
  );
  expect(altas).toHaveLength(1);
  expect(altas[0].cuerpo).toMatchObject({
    modalidad: "CLINICA_REFERENCIA",
    empresa_id: empresa,
    sucursal_id: origen.sucursal_id,
    origen_id: origen.ubicacion.id,
    destino_id: destinoClinica.id,
  });
  expect(altas[0].cuerpo).not.toHaveProperty("destino_especial");
  expect(
    peticiones.some(
      (p) =>
        p.ruta.endsWith("/opciones-creacion/") &&
        p.query.get("modalidad") === "CLINICA_REFERENCIA" &&
        p.query.get("origen_id") === origen.ubicacion.id,
    ),
  ).toBe(true);
});

test("avisa cuando no hay clínicas de referencia habilitadas como destino", async ({
  page,
}) => {
  const peticiones = await preparar(page, {
    sinClinicas: true,
    especial: true,
  });
  await page.goto("/solicitudes/nueva");
  const modalidad = page.getByRole("combobox", {
    name: "Modalidad",
    exact: true,
  });
  await expect(modalidad.locator("option")).toHaveText([
    "Selecciona una modalidad",
    "Entre sucursales",
    "Clínicas de referencia",
    "Empresa de transporte",
    "Envío especial",
  ]);
  await modalidad.selectOption("CLINICA_REFERENCIA");
  await page
    .getByLabel("Sucursal de origen")
    .selectOption(opcionesBase.origenes[0].ubicacion.id);
  await expect(
    page.getByRole("status").filter({
      hasText: "No hay clínicas de referencia habilitadas como destino.",
    }),
  ).toBeVisible();
  await expect(
    page
      .getByRole("combobox", { name: "Destino", exact: true })
      .locator("option"),
  ).toHaveText(["Selecciona un destino"]);
  await page.getByLabel("Tipo de servicio").selectOption(servicio.id);
  await page.getByLabel("Cantidad de tubos").fill("2");
  await page
    .getByRole("button", { name: "Crear solicitud", exact: true })
    .click();
  expect(
    peticiones.filter(
      (p) => p.ruta === "/api/v1/solicitudes/" && p.metodo === "POST",
    ),
  ).toHaveLength(0);
});

test("cambiar modalidad descarta destino anterior y consulta opciones nuevas", async ({
  page,
}) => {
  const peticiones = await preparar(page);
  await completarSolicitud(page);
  await page
    .getByRole("combobox", { name: "Modalidad", exact: true })
    .selectOption("EMPRESA_TRANSPORTE");
  await expect(page.getByLabel("Sucursal de origen")).toHaveValue("");
  await expect(
    page.getByRole("combobox", { name: "Destino", exact: true }),
  ).toHaveValue("");
  await expect(
    page.getByRole("combobox", { name: "Destino", exact: true }),
  ).toBeDisabled();
  await expect
    .poll(() =>
      peticiones.some(
        (p) =>
          p.query.get("modalidad") === "EMPRESA_TRANSPORTE" &&
          !p.query.has("origen_id"),
      ),
    )
    .toBe(true);
  expect(
    peticiones.filter(
      (p) => p.metodo === "POST" && p.ruta === "/api/v1/solicitudes/",
    ),
  ).toHaveLength(0);
});
test("registra ubicación y aprueba su relación con los identificadores correctos", async ({
  page,
}) => {
  const peticiones = await preparar(page);
  await page.goto("/ubicaciones?crear=1");
  await page.getByLabel("Nombre de ubicación").fill("Clínica Norte");
  await page.getByLabel("Tipo de ubicación").selectOption(tipoUbicacion.id);
  await page.getByLabel("Dirección", { exact: true }).fill("Avenida principal");
  await page
    .getByLabel("Departamento", { exact: true })
    .fill("Francisco Morazán");
  await page.getByLabel("Latitud", { exact: true }).fill("14.072300");
  await page.getByLabel("Longitud", { exact: true }).fill("-87.192100");
  await page
    .getByRole("button", { name: "Registrar ubicación", exact: true })
    .click();
  await expect(
    page.getByRole("status").filter({ hasText: /Ubicación registrada/ }),
  ).toBeVisible();
  const envio = peticiones.find(
    (p) => p.metodo === "POST" && p.ruta === "/api/v1/ubicaciones/",
  );
  expect(envio?.cuerpo).toMatchObject({
    pais_id: empresaDatos.pais.id,
    empresa_id: empresa,
    origen: "REGISTRADA_USUARIO",
    latitud: "14.072300",
    longitud: "-87.192100",
  });
  expect(envio?.cuerpo).not.toHaveProperty("identificador_lugar_google");
  expect(envio?.cuerpo).not.toHaveProperty("sucursal");
  const botonGestion = page.getByRole("button", {
    name: "Gestionar ubicación",
  });
  const posicionBoton = await botonGestion.boundingBox();
  await botonGestion.click();
  const panelDatos = page.getByRole("region", {
    name: "Datos de Clínica Norte",
  });
  await expect(panelDatos).toBeVisible();
  await panelDatos.getByLabel("Nombre de contacto").fill("María López");
  await panelDatos
    .getByLabel("Tipo de ubicación")
    .selectOption(tipoReferencia.id);
  await panelDatos.getByRole("button", { name: "Guardar datos" }).click();
  await expect(
    page
      .getByRole("status")
      .filter({ hasText: /Datos de ubicación actualizados/ }),
  ).toBeVisible();
  const edicion = peticiones.find(
    (p) =>
      p.metodo === "PATCH" &&
      p.ruta === `/api/v1/ubicaciones/${relacion.ubicacion.id}/`,
  );
  expect(edicion?.cuerpo).toEqual({
    empresa_id: empresa,
    nombre_contacto: "María López",
    tipo_ubicacion_id: tipoReferencia.id,
  });
  await expect(
    page
      .getByRole("region", { name: "Directorio de ubicaciones" })
      .getByText("Clínica de referencia", { exact: true }),
  ).toBeVisible();

  await page.getByRole("button", { name: "Gestionar ubicación" }).click();
  const panelAutorizacion = page.getByRole("region", {
    name: "Autorización para Clínica Norte",
  });
  await expect(panelAutorizacion).toBeVisible();
  const posicionPanel = await panelAutorizacion.boundingBox();
  expect(posicionBoton).not.toBeNull();
  expect(posicionPanel).not.toBeNull();
  expect(posicionPanel!.y).toBeGreaterThan(posicionBoton!.y);
  await page.setViewportSize({ width: 375, height: 900 });
  await expect
    .poll(() =>
      page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    )
    .toBe(true);
  await page.getByLabel("Estado de autorización").selectOption("APROBADO");
  await page.getByLabel("Permitir como destino").uncheck();
  await page.getByRole("button", { name: "Guardar autorización" }).click();
  await expect(
    page
      .getByRole("status")
      .filter({ hasText: /Autorización de ubicación actualizada/ }),
  ).toBeVisible();
  const autorizacion = peticiones.find(
    (p) => p.metodo === "PATCH" && p.ruta.includes("/autorizacion-empresa/"),
  );
  expect(autorizacion?.ruta).toBe(
    `/api/v1/ubicaciones/${relacion.ubicacion.id}/autorizacion-empresa/${empresa}/`,
  );
  expect(autorizacion?.cuerpo).toEqual({
    estado: "APROBADO",
    permite_origen: true,
    permite_destino: false,
  });
});
test("edita el horario por día y conserva los horarios anteriores de otros días", async ({
  page,
}) => {
  const peticiones = await preparar(page, {
    horarioInicial: {
      lunes: "08:00-17:00",
      miércoles: ["08:00-12:00", "14:00-17:00"],
      nota: "Horario local",
    },
  });
  await page.goto("/ubicaciones");
  await page.getByRole("button", { name: "Gestionar ubicación" }).click();
  const horario = page.getByRole("group", {
    name: "Horario de atención",
    exact: true,
  });
  const lunes = horario.getByRole("group", { name: "Lunes", exact: true });
  const martes = horario.getByRole("group", { name: "Martes", exact: true });
  await expect(lunes.getByLabel("Apertura")).toHaveValue("08:00");
  await expect(lunes.getByLabel("Cierre")).toHaveValue("17:00");
  await lunes.getByRole("combobox").selectOption({ label: "Cerrado" });
  await martes.getByRole("combobox").selectOption({ label: "Abierto" });
  await martes.getByLabel("Apertura").fill("09:30");
  await martes.getByLabel("Cierre").fill("16:45");
  await page.getByRole("button", { name: "Guardar datos" }).click();
  await expect(
    page
      .getByRole("status")
      .filter({ hasText: "Datos de ubicación actualizados" }),
  ).toBeVisible();
  const cambios = peticiones.filter((p) => p.metodo === "PATCH");
  expect(cambios).toHaveLength(1);
  expect(cambios[0].cuerpo).toEqual({
    empresa_id: empresa,
    horario_atencion: {
      lunes: "cerrado",
      martes: "09:30-16:45",
      miércoles: ["08:00-12:00", "14:00-17:00"],
      nota: "Horario local",
    },
  });
});

test("crea sucursal y ubicación desde el mismo formulario con código y correo en blanco", async ({
  page,
}) => {
  const peticiones = await preparar(page);
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/administracion");
  const contenido = page.getByRole("main");
  await expect(
    contenido.getByRole("link", {
      name: /Crear sucursal|Crear ubicación|Gestionar ubicaciones/,
    }),
  ).toHaveCount(0);
  await contenido
    .getByRole("link", { name: /Ubicaciones y sucursales/ })
    .click();
  await expect(page).toHaveURL(/\/ubicaciones$/);
  await expect(
    page.getByRole("heading", { name: "Ubicaciones y sucursales", level: 1 }),
  ).toBeVisible();
  await expect(
    contenido.getByRole("button", {
      name: /Vincular ubicación existente|Crear sucursal/,
    }),
  ).toHaveCount(0);
  await page
    .getByRole("button", { name: "Crear ubicación", exact: true })
    .click();
  await page.getByLabel("Tipo de ubicación").selectOption(tipoSucursal.id);
  await datosDeSede(page);
  await page
    .getByRole("button", { name: "Crear sucursal y ubicación" })
    .click();
  await expect(
    page
      .getByRole("status")
      .filter({ hasText: "Sucursal Sede Centro creada con su ubicación" }),
  ).toBeVisible();
  const altas = peticiones.filter(
    (p) => p.metodo === "POST" && !p.ruta.endsWith("/iniciar-sesion/"),
  );
  expect(altas).toHaveLength(1);
  expect(altas[0]).toMatchObject({
    ruta: "/api/v1/ubicaciones/",
    cuerpo: {
      empresa_id: empresa,
      tipo_ubicacion_id: tipoSucursal.id,
      nombre: "Sede Centro",
      telefono: "9999-9999",
    },
  });
  expect(altas[0].cuerpo.sucursal).toEqual({});
  await expect(
    page
      .getByRole("region", { name: "Directorio de ubicaciones" })
      .getByText("Sede Centro", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("region", { name: "Directorio de sucursales" }),
  ).toHaveCount(0);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.goto("/ubicaciones?vincular=1");
  await expect(
    page.getByRole("button", { name: "Crear ubicación", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("region", {
      name: /Vincular ubicación existente|Registrar ubicación/,
    }),
  ).toHaveCount(0);
  await page.goto("/sucursales?crear=1");
  await expect(page).toHaveURL(/\/ubicaciones\?crear=1$/);
  await expect(
    page.getByRole("region", { name: "Registrar ubicación" }),
  ).toBeVisible();
});

test("un solo directorio de ubicaciones pagina cada categoría desde Django", async ({
  page,
}) => {
  const peticiones = await preparar(page, { categorias: true });
  await page.goto("/ubicaciones");
  const tabla = page.getByRole("region", { name: "Ubicaciones", exact: true });
  const categorias = page.getByRole("group", {
    name: "Categorías de ubicaciones",
  });
  await expect(tabla.getByRole("row")).toHaveCount(21);
  await expect(
    categorias.getByRole("button", { name: "Todas" }),
  ).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("table")).toHaveCount(1);
  await categorias
    .getByRole("button", { name: "Empresas de transporte" })
    .click();
  await expect(tabla).toContainText("Transporte Centro");
  await expect(tabla.getByRole("row")).toHaveCount(2);
  await categorias
    .getByRole("button", { name: "Clínicas de referencia" })
    .click();
  await expect(tabla).toContainText("Clínica del Norte");
  await categorias
    .getByRole("button", { name: "Sucursales", exact: true })
    .click();
  await page.getByRole("button", { name: "Siguiente", exact: true }).click();
  await expect(tabla).toContainText("Sucursal 21");
  expect(
    peticiones
      .filter((p) => p.ruta === "/api/v1/ubicaciones/" && p.metodo === "GET")
      .map(({ query }) => [
        query.get("tipo_codigo"),
        query.get("pagina"),
        query.get("tamano_pagina"),
      ]),
  ).toEqual([
    [null, "1", "20"],
    ["EMPRESA_TRANSPORTE", "1", "20"],
    ["CLINICA_REFERENCIA", "1", "20"],
    ["SUCURSAL", "1", "20"],
    ["SUCURSAL", "2", "20"],
  ]);
  await page.setViewportSize({ width: 375, height: 900 });
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(375);
});

test("muestra un código de sucursal duplicado junto al campo y conserva los datos", async ({
  page,
}) => {
  const peticiones = await preparar(page);
  await page.goto("/ubicaciones?crear=1");
  await page.getByLabel("Tipo de ubicación").selectOption(tipoSucursal.id);
  await datosDeSede(page);
  const codigo = page.getByLabel("Código de sucursal (opcional)");
  await codigo.fill("REPETIDO");
  await page
    .getByLabel("Correo de sucursal (opcional)")
    .fill("sede@example.test");
  const guardar = page.getByRole("button", {
    name: "Crear sucursal y ubicación",
  });
  await guardar.click();
  await expect(page.locator('[id="sucursal.codigo-error"]')).toContainText(
    "Ya existe una sucursal con este código",
  );
  await expect(page.getByLabel("Nombre de ubicación")).toHaveValue(
    "Sede Centro",
  );
  await expect(codigo).toHaveValue("REPETIDO");
  await codigo.fill("TGU-01");
  await guardar.click();
  await expect(
    page.getByRole("status").filter({ hasText: "Código TGU-01" }),
  ).toBeVisible();
  expect(
    peticiones
      .filter((p) => p.metodo === "POST" && p.ruta === "/api/v1/ubicaciones/")
      .map((p) => p.cuerpo.sucursal),
  ).toEqual([
    { codigo: "REPETIDO", correo: "sede@example.test" },
    { codigo: "TGU-01", correo: "sede@example.test" },
  ]);
});

test("requiere permiso de aprobación para el alta conjunta de sucursal", async ({
  page,
}) => {
  await preparar(page, { sinAprobacion: true });
  await page.goto("/ubicaciones?crear=1&tipo=SUCURSAL");
  await expect(
    page.getByRole("option", { name: "Sucursal", exact: true }),
  ).toHaveJSProperty("disabled", true);
  await expect(
    page.getByRole("option", { name: "Clínica", exact: true }),
  ).toHaveJSProperty("disabled", false);
  await expect(page.getByLabel("Tipo de ubicación")).toHaveValue("");
  await expect(page.getByLabel("Código de sucursal (opcional)")).toHaveCount(0);
});

async function datosDeSede(page: Page) {
  await page.getByLabel("Nombre de ubicación").fill("Sede Centro");
  await page.getByLabel("Dirección", { exact: true }).fill("Avenida principal");
  await page.getByLabel("Latitud", { exact: true }).fill("14.072300");
  await page.getByLabel("Longitud", { exact: true }).fill("-87.192100");
  await page.getByLabel("Teléfono de contacto").fill("9999-9999");
}
test("consulta su empresa Corporate sin un enlace independiente a Vehículos", async ({
  page,
}) => {
  await preparar(page);
  await page.goto("/empresas");
  await expect(
    page.getByRole("heading", { name: "Mi empresa", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("region", { name: empresaDatos.nombre, exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("textbox", { name: "ID de empresa", exact: true }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("link", { name: "Vehículos", exact: true }),
  ).toHaveCount(0);
});
test("reintentar una consulta de país no envía un formulario de ubicación ya completo", async ({
  page,
}) => {
  const peticiones = await preparar(page, { errorPais: true });
  await page.goto("/ubicaciones?crear=1");
  await page.getByLabel("ID del país autorizado").fill(empresaDatos.pais.id);
  await page.getByLabel("Nombre de ubicación").fill("Clínica Norte");
  await page.getByLabel("Tipo de ubicación").selectOption(tipoUbicacion.id);
  await page.getByLabel("Dirección", { exact: true }).fill("Avenida principal");
  await page.getByLabel("Latitud", { exact: true }).fill("14.072300");
  await page.getByLabel("Longitud", { exact: true }).fill("-87.192100");
  await page.getByRole("button", { name: "Volver a intentar" }).click();
  await expect
    .poll(
      () =>
        peticiones.filter(
          (p) => p.ruta === `/api/v1/organizaciones/empresas/${empresa}/`,
        ).length,
    )
    .toBe(2);
  expect(
    peticiones.filter(
      (p) => p.metodo === "POST" && p.ruta === "/api/v1/ubicaciones/",
    ),
  ).toHaveLength(0);
});
test("permisos parciales impiden altas incluso mediante enlace directo", async ({
  page,
}) => {
  const peticiones = await preparar(page, { restringido: true });
  await page.goto(`/solicitudes/${solicitud.id}`);
  await expect(
    page.getByRole("heading", { name: solicitud.numero }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Crear otra con este recorrido" }),
  ).toHaveCount(0);
  await page.goto("/administracion");
  await expect(
    page.getByRole("link", {
      name: /Crear usuario|Crear solicitud|Crear ubicación|Crear motorista/,
    }),
  ).toHaveCount(0);
  for (const ruta of [
    "/solicitudes/nueva",
    "/ubicaciones?crear=1",
    "/vehiculos",
    "/usuarios/nuevo",
  ]) {
    await page.goto(ruta);
    await expect(
      page.getByRole("heading", { name: "No tienes acceso a este módulo" }),
    ).toBeVisible();
  }
  expect(
    peticiones.filter(
      (p) => p.metodo === "POST" && !p.ruta.endsWith("iniciar-sesion/"),
    ),
  ).toHaveLength(0);
});
test("administración y alta de solicitudes se adaptan a escritorio, tablet y teléfono", async ({
  page,
}) => {
  await preparar(page);
  await page.goto("/administracion");
  await page.screenshot({
    path: "artifacts/administracion-escritorio.png",
    fullPage: true,
  });
  await completarSolicitud(page);
  for (const width of [1440, 768, 375]) {
    await page.setViewportSize({ width, height: 1000 });
    await expect
      .poll(() =>
        page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      )
      .toBe(true);
    await page.screenshot({
      path: `artifacts/crear-solicitud-${width}.png`,
      fullPage: true,
    });
  }
});
