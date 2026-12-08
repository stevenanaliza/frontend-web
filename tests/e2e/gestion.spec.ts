import { expect, test, type Page } from "@playwright/test";
import type { Perfil } from "../../src/contratos";
import {
  perfil,
  tokens,
  usuario,
  motorista,
  sucursal,
  solicitud,
  historialRoles,
  lista,
  cuentasElegibles,
} from "../fixtures";

const perfilGestion = {
  ...perfil,
  permisos: [
    ...perfil.permisos,
    "rol.asignar",
    "usuario.administrar",
    "ubicacion.ver",
    "vehiculo.ver",
    "vehiculo.administrar",
    "solicitud.reasignar",
    "solicitud.cancelar",
  ],
};
const empresa = perfilGestion.empresa.id;
const empresaAlterna = "3b0407a3-bc31-4d31-9619-7a3f01ac0b96";
const rol = {
  ...historialRoles.resultados[0].rol,
  codigo: "SOLICITANTE_CORPORATIVO",
  nombre: "Solicitante corporativo",
  permite_alcance_sucursal: true,
};
const rolMotorista = {
  ...rol,
  codigo: "REPARTIDOR_CORPORATIVO",
  nombre: "Repartidor corporativo",
  permite_alcance_sucursal: false,
};
const rolAdministrador = {
  ...rol,
  codigo: "ADMINISTRADOR_CORPORATIVO",
  nombre: "Administrador corporativo",
  permite_alcance_global: true,
  permite_alcance_sucursal: false,
};
const rolSuperadmin = {
  ...rolAdministrador,
  codigo: "SUPERADMINISTRADOR",
  nombre: "Superadministrador",
  permite_alcance_empresa: false,
};
const usuarioMotorista = {
  ...usuario,
  empresa_id: empresa,
  roles: [
    {
      codigo: "REPARTIDOR_CORPORATIVO",
      nombre: "Motorista corporativo",
      tipo_alcance: "EMPRESA",
      empresa_id: empresa,
      sucursal_id: null,
    },
  ],
};
const usuarioSuspendido = {
  ...usuarioMotorista,
  id: "cuenta-suspendida",
  nombres: "Óscar",
  apellidos: "Paz",
  correo: "oscar@example.test",
  estado: "SUSPENDIDO",
};
const mensajeRecuperacion =
  "Si la cuenta permite recuperación, recibirás un correo con las instrucciones.";
const moto = {
  ...motorista.vehiculo,
  empresa_id: empresa,
  marca: null,
  modelo: null,
  anio: null,
  notas: null,
};
type MotoGuardada = Omit<typeof moto, "placa"> & { placa: string | null };
const registrarMoto = (datos: Partial<MotoGuardada>): MotoGuardada => ({
  ...moto,
  ...datos,
  placa: datos.placa ?? null,
  estado: datos.placa ? (datos.estado ?? "ACTIVO") : "INACTIVO",
});
const disponible = {
  ...motorista,
  empresa_id: solicitud.empresa_id,
  estado_operativo: "AVAILABLE",
  puede_recibir_solicitudes: true,
  tubos_disponibles: 20,
};
type Peticion = {
  ruta: string;
  metodo: string;
  cuerpo: any;
  query: URLSearchParams;
};
async function preparar(
  page: Page,
  opciones: {
    errorPassword?: boolean;
    correoRestablecimiento?: boolean;
    directorioPaginado?: boolean;
    recuperacionDeshabilitada?: boolean;
    errorAsignar?: boolean;
    errorPlaca?: boolean;
    sinPermisos?: boolean;
    cuentasPaginadas?: boolean;
    perfilSesion?: Perfil;
    catalogoConJerarquia?: boolean;
  } = {},
) {
  const peticiones: Peticion[] = [];
  const roles = structuredClone(historialRoles);
  roles.resultados[0].rol = rolMotorista;
  let detalle = {
    ...solicitud,
    estado: "PENDING",
    repartidor_asignado_id: null,
    cantidad_tubos: 3,
    cantidad_frascos: 2,
  };
  let creada = false;
  let motoristaActual = {
    ...structuredClone(motorista),
    empresa_id: empresa,
    vehiculo: structuredClone(moto) as MotoGuardada | null,
  };
  const pagina = (resultados: unknown[]) => ({
    conteo: resultados.length,
    pagina_siguiente: null,
    pagina_anterior: null,
    resultados,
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
    });
    const responder = (datos: unknown, status = 200) =>
      route.fulfill({
        status,
        contentType: "application/json",
        body: JSON.stringify(datos),
      });
    if (ruta.endsWith("iniciar-sesion/")) return responder(tokens);
    if (ruta.endsWith("/recuperar-contrasena/"))
      return opciones.recuperacionDeshabilitada
        ? responder({ detail: "Recuperación deshabilitada." }, 404)
        : responder({ detail: mensajeRecuperacion }, 202);
    if (ruta.endsWith("mi-perfil/"))
      return responder(
        opciones.perfilSesion ??
          (opciones.sinPermisos
            ? {
                ...perfil,
                permisos: perfil.permisos.filter(
                  (permiso) => permiso !== "repartidor.administrar",
                ),
              }
            : perfilGestion),
      );
    if (ruta.endsWith("/repartidores/resumenes/")) return responder(lista);
    if (ruta.endsWith("cerrar-todas-las-sesiones/"))
      return route.fulfill({ status: 204 });
    if (ruta === "/api/v1/usuarios/roles-asignables/")
      return responder({
        resultados: opciones.catalogoConJerarquia
          ? [
              rol,
              rolMotorista,
              rolAdministrador,
              rolSuperadmin,
              {
                ...rol,
                codigo: "GERENTE_OPERACIONES",
                nombre: "Gerente de operaciones",
              },
              {
                ...rolMotorista,
                codigo: "REPARTIDOR_RED",
                permite_alcance_global: true,
                permite_alcance_empresa: false,
              },
            ]
          : [rol, rolMotorista],
      });
    if (ruta === "/api/v1/usuarios/") {
      if (req.method() === "POST") {
        creada = true;
        return responder(
          {
            ...usuario,
            ...cuerpo,
            roles: [{ ...rol, ...cuerpo }],
            creado_en: usuario.creado_en,
          },
          201,
        );
      }
      if (opciones.directorioPaginado) {
        const primera = url.searchParams.get("pagina") === "1";
        return responder({
          conteo: 2,
          pagina_siguiente: primera ? "?pagina=2" : null,
          pagina_anterior: primera ? null : "?pagina=1",
          resultados: [
            primera
              ? { ...usuarioMotorista, sucursal_id: sucursal.id }
              : usuarioSuspendido,
          ],
        });
      }
      return responder(pagina([usuarioMotorista]));
    }
    if (ruta === "/api/v1/repartidores/cuentas-elegibles/") {
      const primera =
        opciones.cuentasPaginadas && url.searchParams.get("pagina") === "1";
      const cuenta = {
        ...cuentasElegibles.resultados[0],
        empresa_id: url.searchParams.get("empresa_id") ?? empresa,
      };
      return responder({
        conteo: opciones.cuentasPaginadas ? 2 : 1,
        pagina_siguiente: primera ? "?pagina=2" : null,
        pagina_anterior:
          opciones.cuentasPaginadas && !primera ? "?pagina=1" : null,
        resultados: [
          primera
            ? cuenta
            : { ...cuenta, id: usuario.id, correo: usuario.correo },
        ],
      });
    }
    if (ruta === `/api/v1/usuarios/${usuario.id}/`)
      return responder({
        ...usuario,
        empresa_id: empresa,
        roles: creada
          ? [
              {
                ...rol,
                tipo_alcance: "EMPRESA",
                empresa_id: empresa,
                sucursal_id: null,
              },
            ]
          : usuario.roles,
      });
    if (ruta === `/api/v1/usuarios/${usuario.id}/roles/`) {
      if (req.method() === "POST") {
        const asignada = {
          ...roles.resultados[0],
          id: "22222222-1111-4111-8111-111111111111",
          rol,
          ...cuerpo,
        };
        roles.resultados.push(asignada);
        return responder(asignada, 201);
      }
      return responder(roles);
    }
    if (ruta.includes("/roles/") && req.method() === "DELETE") {
      roles.resultados[0].activo = false;
      roles.resultados[0].revocado_en = "2026-10-27T18:00:00Z";
      return route.fulfill({ status: 204 });
    }
    if (ruta.endsWith("/restablecer-contrasena/")) {
      if (opciones.errorPassword)
        return responder(
          { contrasena_temporal: ["La contraseña es demasiado común."] },
          400,
        );
      if (cuerpo.notificar_por_correo === true) {
        const enviado = opciones.correoRestablecimiento === true;
        return responder({
          email_sent: enviado,
          email_sent_at: enviado ? "2026-11-26T15:30:00-06:00" : null,
          last_error: enviado ? null : "El correo está deshabilitado.",
        });
      }
      return route.fulfill({ status: 204 });
    }
    if (ruta === "/api/v1/ubicaciones/")
      return responder(
        pagina([
          {
            id: "11111111-1111-4111-8111-111111111112",
            empresa_id: empresa,
            estado: "APROBADO",
            permite_origen: true,
            permite_destino: true,
            ubicacion: {
              ...sucursal.ubicacion,
              estado: "ACTIVO",
              pais: {
                id: "00000000-0000-4000-8000-000000000001",
                nombre: "Honduras",
              },
              departamento: null,
              municipio: null,
              ciudad: null,
              colonia: null,
              telefono: null,
              nombre_contacto: null,
              instrucciones: null,
            },
          },
        ]),
      );
    if (ruta.includes("/sucursales/") && req.method() === "GET")
      return responder(pagina([{ ...sucursal, empresa_id: empresa }]));
    if (ruta === "/api/v1/organizaciones/empresas/")
      return responder(
        pagina([
          { ...perfil.empresa, estado: "ACTIVO" },
          { id: empresaAlterna, nombre: "Empresa regional", estado: "ACTIVO" },
          {
            id: "empresa-inactiva",
            nombre: "Empresa inactiva",
            estado: "INACTIVO",
          },
        ]),
      );
    if (ruta === "/api/v1/repartidores/departamentos/")
      return responder({
        departamentos: [
          {
            pais_operacion_id: "6e143abc-1ab5-4420-8534-3ad62823135a",
            pais_nombre: "Honduras",
            departamento_operacion: "Cortés",
          },
        ],
      });
    if (ruta === "/api/v1/repartidores/") {
      if (req.method() !== "POST") return responder(pagina([motoristaActual]));
      if (opciones.errorPlaca)
        return responder(
          { vehiculo: { placa: ["Ya existe un vehículo con esta placa."] } },
          400,
        );
      const vehiculo = cuerpo.vehiculo ? registrarMoto(cuerpo.vehiculo) : null;
      motoristaActual = {
        ...motoristaActual,
        ...Object.fromEntries(
          Object.entries(cuerpo).filter(
            ([campo]) => !["usuario", "usuario_id", "vehiculo"].includes(campo),
          ),
        ),
        usuario: cuerpo.usuario
          ? { ...motoristaActual.usuario, ...cuerpo.usuario }
          : motoristaActual.usuario,
        vehiculo,
        cobertura_configurada: Boolean(cuerpo.departamento_operacion),
        puede_recibir_solicitudes: false,
      };
      return responder(motoristaActual, 201);
    }
    if (ruta === `/api/v1/repartidores/${motorista.id}/`) {
      if (req.method() === "GET") return responder(motoristaActual);
      let vehiculo = motoristaActual.vehiculo;
      if (cuerpo.vehiculo) {
        if (vehiculo) {
          const primeraPlaca = !vehiculo.placa && cuerpo.vehiculo.placa;
          vehiculo = {
            ...vehiculo,
            ...(primeraPlaca ? { estado: "ACTIVO" } : {}),
            ...cuerpo.vehiculo,
          };
        } else {
          vehiculo = registrarMoto(cuerpo.vehiculo);
        }
      }
      motoristaActual = {
        ...motoristaActual,
        ...Object.fromEntries(
          Object.entries(cuerpo).filter(
            ([campo]) => !["usuario", "motivo", "vehiculo"].includes(campo),
          ),
        ),
        usuario: {
          ...motoristaActual.usuario,
          ...(cuerpo.usuario ?? {}),
        },
        vehiculo,
      };
      return responder(motoristaActual);
    }
    if (ruta === "/api/v1/repartidores/disponibles/")
      return responder(pagina([disponible]));
    if (ruta === `/api/v1/solicitudes/${solicitud.id}/`)
      return responder(detalle);
    if (ruta.endsWith("/asignaciones/")) {
      if (opciones.errorAsignar)
        return responder(
          { repartidor_id: ["El motorista ya no dispone de cupo."] },
          409,
        );
      detalle = {
        ...detalle,
        repartidor_asignado_id: cuerpo.repartidor_id,
        estado: "ASSIGNED",
      };
      return responder(detalle, 201);
    }
    if (ruta.endsWith("/carga/")) {
      detalle = { ...detalle, ...cuerpo };
      return responder(detalle);
    }
    if (ruta.endsWith("/transiciones/")) {
      detalle = { ...detalle, estado: "CANCELLED" };
      return responder(detalle);
    }
    if (ruta.endsWith("/evidencias/")) return responder(pagina([]));
    return responder({ detail: "Ruta fuera de la prueba." }, 404);
  });
  return peticiones;
}
async function entrar(page: Page) {
  await page.goto("/");
  await page.getByLabel("Correo electrónico").fill("admin@example.test");
  await page.getByLabel("Contraseña", { exact: true }).fill("solo-prueba");
  await page.getByRole("button", { name: "Entrar al panel" }).click();
  await expect(
    page.getByRole("heading", { name: "Resúmenes diarios", exact: true }),
  ).toBeVisible();
}

test("el candado del directorio solicita el enlace por correo después de confirmar", async ({
  page,
}) => {
  const peticiones = await preparar(page, { directorioPaginado: true });
  await entrar(page);
  await page.goto("/usuarios");
  const tabla = page.getByRole("table", { name: "Usuarios", exact: true });
  await expect(tabla).toContainText(sucursal.nombre);
  await page.setViewportSize({ width: 375, height: 812 });
  await expect(tabla).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    375,
  );
  const candado = tabla.getByRole("link", {
    name: /Enviar enlace de recuperación/,
  });
  await candado.click();
  const formulario = page.getByRole("region", {
    name: "Enviar enlace de recuperación",
    exact: true,
  });
  await expect(formulario).toContainText(usuario.correo);
  await expect(formulario.locator('input[type="password"]')).toHaveCount(0);
  expect(
    peticiones.filter((p) => p.ruta.endsWith("/recuperar-contrasena/")),
  ).toHaveLength(0);
  const envio = page.waitForRequest(
    (req) =>
      req.url().endsWith("/recuperar-contrasena/") && req.method() === "POST",
  );
  await formulario
    .getByRole("button", { name: "Enviar enlace por correo" })
    .click();
  const cabeceras = await (await envio).allHeaders();
  expect(cabeceras.authorization).toBeUndefined();
  await expect(
    page
      .getByRole("status")
      .filter({ hasText: "Solicitud de recuperación recibida" }),
  ).toBeVisible();
  expect(
    peticiones
      .filter((p) => p.ruta.endsWith("/recuperar-contrasena/"))
      .map((p) => p.cuerpo),
  ).toEqual([{ correo: usuario.correo }]);
  expect(
    peticiones.some((p) => p.ruta.endsWith("/restablecer-contrasena/")),
  ).toBe(false);
});

test("el directorio busca en otras páginas y conserva los filtros al volver de editar", async ({
  page,
}) => {
  const peticiones = await preparar(page, { directorioPaginado: true });
  await entrar(page);
  await page.goto("/usuarios");
  const tabla = page.getByRole("table", { name: "Usuarios", exact: true });
  await expect(tabla).toContainText(usuario.correo);
  const buscar = page.getByRole("searchbox", {
    name: "Buscar por nombre, correo o rol",
  });
  await buscar.fill("oscar paz");
  await buscar.press("Enter");
  await expect(tabla).toContainText(usuarioSuspendido.correo);
  await expect(
    tabla.getByRole("link", { name: /Enviar enlace de recuperación/ }),
  ).toHaveCount(0);
  expect(
    peticiones.some(
      (p) => p.ruta === "/api/v1/usuarios/" && p.query.get("pagina") === "2",
    ),
  ).toBe(true);
  await page.getByRole("button", { name: "Activos", exact: true }).click();
  await expect(
    page.getByText("Ningún usuario coincide con los filtros"),
  ).toBeVisible();
  await page.getByRole("button", { name: "Limpiar búsqueda" }).click();
  await tabla.getByRole("link", { name: /Editar usuario/ }).click();
  await expect(page.getByLabel("Nombres", { exact: true })).toBeFocused();
  await page.getByRole("link", { name: "Volver a usuarios" }).click();
  await expect(
    page.getByRole("button", { name: "Activos", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await expect(tabla).toContainText(usuario.correo);
  await tabla.getByRole("link", { name: /Gestionar roles/ }).click();
  await expect(
    page.getByRole("region", { name: "Historial de roles" }),
  ).toBeVisible();
  await expect(
    page.getByRole("combobox", { name: "Rol autorizado" }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Volver a usuarios" }).click();
  await tabla.getByRole("link", { name: /Cambiar estado/ }).click();
  await expect(
    page.getByRole("combobox", { name: "Estado", exact: true }),
  ).toBeFocused();
  expect(peticiones.some((p) => p.metodo === "PATCH")).toBe(false);
});

test("el directorio informa si la recuperación por correo está deshabilitada", async ({
  page,
}) => {
  await preparar(page, { recuperacionDeshabilitada: true });
  await entrar(page);
  await page.goto(`/usuarios/${usuario.id}?accion=recuperar`);
  await page.getByRole("button", { name: "Enviar enlace por correo" }).click();
  await expect(
    page.getByText(
      "La recuperación por correo no está disponible en este entorno.",
    ),
  ).toBeVisible();
  await expect(
    page
      .getByRole("status")
      .filter({ hasText: "Solicitud de recuperación recibida" }),
  ).toHaveCount(0);
});
test("alta de solicitante exige una sucursal y envía el alcance autorizado", async ({
  page,
}) => {
  const peticiones = await preparar(page);
  await entrar(page);
  await page.goto("/usuarios/nuevo");
  await page.getByLabel("Correo electrónico").fill("nuevo@example.test");
  await page.getByLabel("Nombres", { exact: true }).fill("Nueva");
  await page.getByLabel("Apellidos", { exact: true }).fill("Persona");
  await page
    .getByLabel("Contraseña temporal", { exact: true })
    .fill("Temporal-prueba-2026!");
  await page
    .getByLabel("Confirmar contraseña temporal", { exact: true })
    .fill("Temporal-prueba-2026!");
  const roles = page.getByLabel("Rol autorizado");
  const crear = page.getByRole("button", {
    name: "Crear usuario",
    exact: true,
  });
  await expect(
    roles.getByRole("option", { name: "Motorista Corporate" }),
  ).toBeAttached();
  await expect(roles.getByRole("option", { name: rol.nombre })).toHaveCount(0);
  await page
    .getByRole("combobox", { name: "Alcance" })
    .selectOption("SUCURSAL");
  const sucursales = page.getByRole("group", { name: "Sucursal del alcance" });
  await expect(sucursales).toBeVisible();
  await crear.click();
  await expect(sucursales.locator("#sucursal_id-error")).toHaveText(
    "Selecciona una sucursal.",
  );
  expect(
    peticiones.some(
      (p) => p.ruta === "/api/v1/usuarios/" && p.metodo === "POST",
    ),
  ).toBe(false);
  await sucursales
    .getByRole("radio", { name: new RegExp(sucursal.nombre) })
    .check();
  await roles.selectOption(rol.codigo);
  await crear.click();
  await expect(
    page
      .getByRole("status")
      .filter({ hasText: "Usuario creado con su primer rol" }),
  ).toBeVisible();
  await expect(page).toHaveURL(/\/usuarios\/nuevo$/);
  await expect(page.getByLabel("Correo electrónico")).toHaveValue("");
  expect(
    peticiones.filter(
      (p) => p.ruta === "/api/v1/usuarios/" && p.metodo === "POST",
    ),
  ).toHaveLength(1);
  const creacion = peticiones.find(
    (p) => p.ruta === "/api/v1/usuarios/" && p.metodo === "POST",
  )!;
  expect(creacion.cuerpo.rol_codigo).toBe(rol.codigo);
  expect(creacion.cuerpo.empresa_id).toBe(empresa);
  expect(creacion.cuerpo.tipo_alcance).toBe("SUCURSAL");
  expect(creacion.cuerpo.sucursal_id).toBe(sucursal.id);
  expect(creacion.cuerpo).not.toHaveProperty("confirmacion");
});
test("asigna y revoca roles con confirmación y conserva historial", async ({
  page,
}) => {
  const peticiones = await preparar(page);
  await entrar(page);
  await page.goto(`/usuarios/${usuario.id}`);
  await page.getByRole("button", { name: "Asignar rol", exact: true }).click();
  const asignar = page.getByRole("region", {
    name: "Asignar rol",
    exact: true,
  });
  const catalogo = asignar.getByLabel("Rol autorizado");
  await expect(catalogo).toBeVisible();
  await expect(catalogo.getByRole("option", { name: rol.nombre })).toHaveCount(
    0,
  );
  await asignar
    .getByRole("combobox", { name: "Alcance" })
    .selectOption("SUCURSAL");
  await asignar
    .getByRole("group", { name: "Sucursal del alcance" })
    .getByRole("radio", { name: new RegExp(sucursal.nombre) })
    .check();
  await catalogo.selectOption(rol.codigo);
  await asignar
    .getByRole("button", { name: "Asignar rol", exact: true })
    .click();
  await expect(
    page.getByRole("status").filter({ hasText: "Rol asignado" }),
  ).toBeVisible();
  expect(
    peticiones.find((p) => p.metodo === "POST" && p.ruta.endsWith("/roles/"))
      ?.cuerpo,
  ).toEqual({
    rol_codigo: rol.codigo,
    tipo_alcance: "SUCURSAL",
    empresa_id: empresa,
    sucursal_id: sucursal.id,
  });
  await page
    .getByRole("button", { name: /Revocar Repartidor corporativo/ })
    .click();
  await page.getByLabel("Confirmo la revocación de este rol.").check();
  await page.getByRole("button", { name: "Confirmar revocación" }).click();
  await expect(
    page.getByRole("status").filter({ hasText: "Rol revocado" }),
  ).toBeVisible();
  expect(peticiones.filter((p) => p.metodo === "DELETE")).toHaveLength(1);
});

test("Corporate oculta el alcance global y los roles del mismo nivel o superiores", async ({
  page,
}) => {
  const peticiones = await preparar(page, {
    catalogoConJerarquia: true,
    perfilSesion: {
      ...perfilGestion,
      roles: perfil.roles.map((r) => ({
        ...r,
        tipo_alcance: "GLOBAL",
        empresa_id: null,
      })),
    },
  });
  await entrar(page);
  await page.goto("/usuarios/nuevo");
  const alcance = page.getByRole("combobox", { name: "Alcance" });
  await expect(alcance.getByRole("option", { name: "Global" })).toHaveCount(0);
  const roles = page.getByRole("combobox", { name: "Rol autorizado" });
  await expect(roles.getByRole("option")).toHaveText([
    "Selecciona un rol",
    "Motorista Corporate",
    "Gerente de operaciones",
  ]);
  expect(
    peticiones.some(
      (p) =>
        p.ruta.endsWith("/roles-asignables/") &&
        p.query.get("tipo_alcance") === "GLOBAL",
    ),
  ).toBe(false);
});

test("un superadministrador global puede crear otro desde Crear usuario", async ({
  page,
}) => {
  const peticiones = await preparar(page, {
    catalogoConJerarquia: true,
    perfilSesion: {
      ...perfilGestion,
      empresa: null,
      roles: [
        {
          ...perfil.roles[0],
          codigo: "SUPERADMINISTRADOR",
          tipo_alcance: "GLOBAL",
          empresa_id: null,
        },
      ],
    },
  });
  await entrar(page);
  await page.goto("/usuarios/nuevo");
  await expect(page.getByRole("combobox", { name: "Alcance" })).toHaveValue(
    "GLOBAL",
  );
  await page.getByLabel("Correo electrónico").fill("superadmin@example.test");
  await page.getByLabel("Nombres", { exact: true }).fill("Cuenta");
  await page.getByLabel("Apellidos", { exact: true }).fill("Administrativa");
  await page
    .getByLabel("Contraseña temporal", { exact: true })
    .fill("Temporal-prueba-2026!");
  await page
    .getByLabel("Confirmar contraseña temporal", { exact: true })
    .fill("Temporal-prueba-2026!");
  await page.getByLabel("Rol autorizado").selectOption("SUPERADMINISTRADOR");
  await page
    .getByRole("button", { name: "Crear usuario", exact: true })
    .click();
  await expect(
    page
      .getByRole("status")
      .filter({ hasText: "Usuario creado con su primer rol" }),
  ).toBeVisible();
  expect(
    peticiones.find(
      (p) => p.ruta === "/api/v1/usuarios/" && p.metodo === "POST",
    )?.cuerpo,
  ).toMatchObject({
    rol_codigo: "SUPERADMINISTRADOR",
    tipo_alcance: "GLOBAL",
    empresa_id: null,
    sucursal_id: null,
  });
});

test("Network conserva su alcance global y oculta el rol de superadministrador para un operador", async ({
  page,
}) => {
  await preparar(page, {
    catalogoConJerarquia: true,
    perfilSesion: {
      ...perfilGestion,
      empresa: null,
      roles: [
        {
          ...perfil.roles[0],
          codigo: "OPERADOR_RED",
          tipo_alcance: "GLOBAL",
          empresa_id: null,
        },
      ],
    },
  });
  await entrar(page);
  await page.goto("/usuarios/nuevo");
  await expect(page.getByRole("combobox", { name: "Alcance" })).toHaveValue(
    "GLOBAL",
  );
  const roles = page.getByRole("combobox", { name: "Rol autorizado" });
  await expect(roles.getByRole("option")).toHaveText([
    "Selecciona un rol",
    "Motorista Network",
  ]);
});
test("restablece contraseña usando endpoint documentado y no envía confirmación local", async ({
  page,
}) => {
  const peticiones = await preparar(page);
  await entrar(page);
  await page.goto(`/usuarios/${usuario.id}`);
  await page
    .getByRole("button", { name: "Restablecer contraseña", exact: true })
    .click();
  await page
    .getByLabel("Nueva contraseña", { exact: true })
    .fill("Nueva-segura-prueba-2026!");
  await page
    .getByLabel("Confirmar nueva contraseña", { exact: true })
    .fill("Nueva-segura-prueba-2026!");
  await page
    .getByRole("button", { name: "Confirmar nueva contraseña", exact: true })
    .click();
  await expect(
    page.getByRole("status").filter({ hasText: "Contraseña restablecida" }),
  ).toBeVisible();
  const cambios = peticiones.filter((p) =>
    p.ruta.endsWith("/restablecer-contrasena/"),
  );
  expect(cambios).toHaveLength(1);
  expect(Object.keys(cambios[0].cuerpo)).toEqual(["contrasena_temporal"]);
});
for (const enviado of [true, false]) {
  test(`el restablecimiento administrativo se confirma con aviso ${enviado ? "aceptado" : "fallido"}`, async ({
    page,
  }) => {
    const peticiones = await preparar(page, {
      correoRestablecimiento: enviado,
    });
    await entrar(page);
    await page.goto(`/usuarios/${usuario.id}`);
    await page
      .getByRole("button", { name: "Restablecer contraseña", exact: true })
      .click();
    await page
      .getByLabel("Nueva contraseña", { exact: true })
      .fill("Nueva-segura-prueba-2026!");
    await page
      .getByLabel("Confirmar nueva contraseña", { exact: true })
      .fill("Nueva-segura-prueba-2026!");
    await page
      .getByRole("checkbox", { name: "Notificar por correo electrónico" })
      .check();
    await page
      .getByRole("button", { name: "Confirmar nueva contraseña", exact: true })
      .click();
    const status = page
      .getByRole("status")
      .filter({ hasText: "Contraseña restablecida" });
    await expect(status).toContainText(
      enviado
        ? "El servidor de correo aceptó el aviso."
        : "No se pudo enviar el aviso por correo.",
    );
    expect(
      peticiones
        .filter((p) => p.ruta.endsWith("/restablecer-contrasena/"))
        .map((p) => p.cuerpo),
    ).toEqual([
      {
        contrasena_temporal: "Nueva-segura-prueba-2026!",
        notificar_por_correo: true,
      },
    ]);
  });
}
test("conserva el formulario y la validación de contraseña del backend", async ({
  page,
}) => {
  const peticiones = await preparar(page, { errorPassword: true });
  await entrar(page);
  await page.goto(`/usuarios/${usuario.id}`);
  await page
    .getByRole("button", { name: "Restablecer contraseña", exact: true })
    .click();
  await page.getByLabel("Nueva contraseña", { exact: true }).fill("comun");
  await page
    .getByLabel("Confirmar nueva contraseña", { exact: true })
    .fill("comun");
  await page
    .getByRole("button", { name: "Confirmar nueva contraseña", exact: true })
    .click();
  await expect(page.locator("#contrasena_temporal-error")).toContainText(
    "demasiado común",
  );
  expect(
    peticiones.filter((p) => p.ruta.endsWith("/restablecer-contrasena/")),
  ).toHaveLength(1);
});
test("el enlace anterior de alta de sucursal respeta el permiso de crear ubicaciones", async ({
  page,
}) => {
  const peticiones = await preparar(page);
  await entrar(page);
  await page.goto("/sucursales?crear=1");
  await expect(page).toHaveURL(/\/ubicaciones\?crear=1$/);
  await expect(
    page.getByRole("region", { name: "Directorio de ubicaciones" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Crear ubicación", exact: true }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("region", { name: "Registrar ubicación" }),
  ).toHaveCount(0);
  expect(
    peticiones.some(
      (p) =>
        p.metodo === "POST" &&
        (p.ruta.includes("/sucursales/") || p.ruta === "/api/v1/ubicaciones/"),
    ),
  ).toBe(false);
});
test("alta integral crea cuenta, perfil y motocicleta en una petición", async ({
  page,
}) => {
  const peticiones = await preparar(page);
  await entrar(page);
  await page.goto("/motoristas");
  await expect(
    page.getByRole("button", { name: "Crear motorista", exact: true }),
  ).toHaveCount(0);
  await page.goto("/usuarios/nuevo");
  const formulario = page.getByRole("region", {
    name: "Datos de la cuenta",
    exact: true,
  });
  await formulario.getByLabel("Correo electrónico").fill("moto@example.test");
  await formulario.getByLabel("Nombres").fill("María");
  await formulario.getByLabel("Apellidos").fill("Rivera");
  await formulario.getByLabel("Teléfono (opcional)").fill("9999-9999");
  await formulario
    .getByLabel("Contraseña temporal", { exact: true })
    .fill("TemporalMoto!2026");
  await formulario
    .getByLabel("Confirmar contraseña temporal", { exact: true })
    .fill("TemporalMoto!2026");
  await formulario
    .getByLabel("Rol autorizado")
    .selectOption(rolMotorista.codigo);
  await expect(formulario.getByLabel("Correo electrónico")).toHaveValue(
    "moto@example.test",
  );
  await formulario.getByLabel("Placa").fill("hba-2026");
  await formulario.getByLabel("Marca (opcional)").fill("Honda");
  await formulario.getByLabel("Modelo (opcional)").fill("XR150");
  await page.setViewportSize({ width: 375, height: 900 });
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(375);
  const crear = formulario.getByRole("button", { name: "Crear usuario" });
  const departamento = formulario.getByLabel(
    "Departamento de operación (obligatorio)",
    {
      exact: true,
    },
  );
  await expect(departamento).toHaveAttribute("required", "");
  const posicionDepartamento = (await departamento.boundingBox())!;
  const posicionCorreo = (await formulario
    .getByLabel("Correo electrónico")
    .boundingBox())!;
  const posicionPlaca = (await formulario
    .getByLabel("Placa", { exact: true })
    .boundingBox())!;
  expect(posicionDepartamento.y).toBeLessThan(posicionCorreo.y);
  expect(posicionDepartamento.y).toBeLessThan(posicionPlaca.y);
  await crear.click();
  await expect(departamento).toBeFocused();
  expect(
    peticiones.some(
      (p) => p.metodo === "POST" && /\/(usuarios|repartidores)\/$/.test(p.ruta),
    ),
  ).toBe(false);
  await departamento.selectOption({ label: "Cortés" });
  await crear.click();
  await expect(
    page
      .getByRole("status")
      .filter({ hasText: "Cuenta y perfil de motorista creados" }),
  ).toBeVisible();
  await expect(page).toHaveURL(/\/usuarios\/nuevo$/);
  expect(
    peticiones.filter(
      (p) => p.metodo === "POST" && p.ruta === "/api/v1/usuarios/",
    ),
  ).toHaveLength(0);
  expect(
    peticiones.find(
      (p) => p.metodo === "POST" && p.ruta === "/api/v1/repartidores/",
    )?.cuerpo,
  ).toEqual({
    empresa_id: empresa,
    departamento_operacion: "Cortés",
    usuario: {
      correo: "moto@example.test",
      nombres: "María",
      apellidos: "Rivera",
      telefono: "9999-9999",
      contrasena_temporal: "TemporalMoto!2026",
    },
    vehiculo: {
      placa: "HBA-2026",
      marca: "Honda",
      modelo: "XR150",
    },
  });
});
test("crea una cuenta sin moto, corrige el contacto y completa la moto en dos pasos", async ({
  page,
}) => {
  const peticiones = await preparar(page);
  await entrar(page);
  await page.goto("/usuarios/nuevo");
  await page.getByLabel("Correo electrónico").fill("cuenta-moto@example.test");
  await page.getByLabel("Nombres", { exact: true }).fill("María");
  await page.getByLabel("Apellidos", { exact: true }).fill("Rivera");
  await page
    .getByLabel("Contraseña temporal", { exact: true })
    .fill("TemporalMoto!2026");
  await page
    .getByLabel("Confirmar contraseña temporal", { exact: true })
    .fill("TemporalMoto!2026");
  await page.getByLabel("Rol autorizado").selectOption(rolMotorista.codigo);
  const placa = page.getByLabel("Placa", { exact: true });
  const departamento = page.getByLabel(
    "Departamento de operación (obligatorio)",
    {
      exact: true,
    },
  );
  const guardar = page.getByRole("button", {
    name: "Crear usuario",
    exact: true,
  });
  const altas = () =>
    peticiones.filter(
      (p) => p.metodo === "POST" && /\/(usuarios|repartidores)\/$/.test(p.ruta),
    );

  await expect(placa).toHaveValue("");
  await expect(departamento).toHaveAttribute("required", "");
  await guardar.click();
  await expect(departamento).toBeFocused();
  expect(altas()).toHaveLength(0);

  await departamento.selectOption({ label: "Otro departamento…" });
  const nombreDepartamento = page.getByLabel("Nombre del departamento");
  await guardar.click();
  await expect(nombreDepartamento).toBeFocused();
  expect(altas()).toHaveLength(0);
  await nombreDepartamento.fill("Cortés");
  await guardar.click();
  const exito = page
    .getByRole("status")
    .filter({ hasText: "Cuenta y perfil de motorista creados" });
  await expect(exito).toContainText(
    "La motocicleta se puede registrar más adelante",
  );
  expect(altas().map((p) => p.ruta)).toEqual(["/api/v1/repartidores/"]);
  expect(altas()[0].cuerpo).toMatchObject({
    empresa_id: empresa,
    departamento_operacion: "Cortés",
    usuario: { correo: "cuenta-moto@example.test" },
  });
  expect(altas()[0].cuerpo).not.toHaveProperty("vehiculo");

  await page.goto("/motoristas");
  const fila = page
    .getByRole("row")
    .filter({ hasText: "cuenta-moto@example.test" });
  await expect(fila).toContainText("Cortés");
  await expect(fila).toContainText("Sin motocicleta registrada");
  await expect(fila).toContainText("No puede recibir solicitudes");
  await fila
    .getByRole("button", { name: "Editar motorista", exact: true })
    .click();
  const edicion = page.getByRole("region", { name: "Editar María Rivera" });
  const guardarEdicion = edicion.getByRole("button", {
    name: "Guardar motorista y motocicleta",
  });
  const abrirEdicion = fila.getByRole("button", {
    name: "Editar motorista",
    exact: true,
  });
  await edicion.getByLabel("Teléfono", { exact: true }).fill("8899-0011");
  await guardarEdicion.click();
  await expect(fila).toContainText("Sin motocicleta registrada");
  await abrirEdicion.click();
  await edicion.getByLabel("Marca (opcional)").fill("Honda");
  await guardarEdicion.click();
  await expect(fila).toContainText("Placa pendiente");
  await expect(fila).toContainText("No puede recibir solicitudes");
  await abrirEdicion.click();
  await expect(edicion.getByLabel("Marca (opcional)")).toHaveValue("Honda");
  await edicion.getByLabel("Teléfono", { exact: true }).fill("8899-0012");
  await guardarEdicion.click();
  await fila
    .getByRole("button", { name: "Completar placa", exact: true })
    .click();
  const campoPlaca = edicion.getByLabel("Placa", { exact: true });
  await expect(campoPlaca).toBeFocused();
  await campoPlaca.fill("hba-9876");
  await guardarEdicion.click();
  await expect(
    page.getByRole("status").filter({ hasText: "Placa registrada" }),
  ).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(fila).toContainText("HBA-9876");
  await expect(fila).toContainText("Honda");
  await expect(fila).toContainText("No puede recibir solicitudes");
  expect(
    peticiones
      .filter(
        (p) =>
          p.metodo === "PATCH" &&
          p.ruta === `/api/v1/repartidores/${motorista.id}/`,
      )
      .map((p) => p.cuerpo),
  ).toEqual([
    { usuario: { telefono: "8899-0011" } },
    { vehiculo: { marca: "Honda" } },
    { usuario: { telefono: "8899-0012" } },
    { vehiculo: { placa: "HBA-9876" } },
  ]);
});

test("guarda una moto sin placa al completar una cuenta de motorista", async ({
  page,
}) => {
  const peticiones = await preparar(page);
  await entrar(page);
  await page.goto("/usuarios/nuevo");
  await page.getByLabel("Tipo de alta").selectOption("existente");
  await page
    .getByRole("group", { name: "Cuenta existente con rol de motorista" })
    .getByRole("radio")
    .check();
  await page
    .getByLabel("Departamento de operación (obligatorio)")
    .selectOption({ label: "Cortés" });
  await page.getByLabel("Modelo (opcional)").fill("XR150");
  await page.getByRole("button", { name: "Completar perfil" }).click();
  await expect(
    page.getByRole("status").filter({ hasText: "Perfil de motorista creado" }),
  ).toContainText("La moto quedó pendiente de placa");
  expect(
    peticiones.find(
      (p) => p.metodo === "POST" && p.ruta === "/api/v1/repartidores/",
    )?.cuerpo.vehiculo,
  ).toEqual({ modelo: "XR150" });
  await page.getByRole("link", { name: "Ver motorista", exact: true }).click();
  await expect(page).toHaveURL(
    new RegExp(`/motoristas\\?perfil=${motorista.id}$`),
  );
  const ficha = page.getByRole("region", {
    name: "Perfil de motorista",
    exact: true,
  });
  await expect(ficha).toContainText("Placa pendiente");
  expect(
    peticiones.some(
      (p) =>
        p.metodo === "GET" &&
        p.ruta === `/api/v1/repartidores/${motorista.id}/`,
    ),
  ).toBe(true);
  await ficha.getByRole("button", { name: "Completar placa" }).click();
  await expect(page.getByLabel("Placa", { exact: true })).toBeFocused();
});

test("confirma el reemplazo con ambas placas antes de enviar un solo cambio", async ({
  page,
}) => {
  const peticiones = await preparar(page);
  await entrar(page);
  await page.goto("/motoristas");
  await page
    .getByRole("button", { name: "Editar motorista", exact: true })
    .click();
  const placa = page.getByLabel("Placa", { exact: true });
  const guardar = page.getByRole("button", {
    name: "Guardar motorista y motocicleta",
  });
  const dialogo = page.getByRole("dialog", {
    name: "Confirmar reemplazo de motocicleta",
  });
  const cambios = () =>
    peticiones.filter(
      (p) =>
        p.metodo === "PATCH" &&
        p.ruta === `/api/v1/repartidores/${motorista.id}/`,
    );
  await placa.fill("hba-nueva-01");
  await guardar.click();
  await expect(dialogo).toContainText(moto.placa);
  await expect(dialogo).toContainText("HBA-NUEVA-01");
  expect(cambios()).toHaveLength(0);
  await page.keyboard.press("Escape");
  await expect(dialogo).toHaveCount(0);
  await expect(placa).toHaveValue("hba-nueva-01");
  await placa.fill("hba-nueva-02");
  await page.setViewportSize({ width: 375, height: 900 });
  await guardar.click();
  await expect(dialogo).toContainText("HBA-NUEVA-02");
  expect((await dialogo.boundingBox())!.width).toBeLessThan(375);
  await dialogo
    .getByRole("button", { name: "Confirmar reemplazo", exact: true })
    .click();
  await expect(page.getByRole("table")).toContainText("HBA-NUEVA-02");
  expect(cambios().map((p) => p.cuerpo)).toEqual([
    { vehiculo: { placa: "HBA-NUEVA-02" } },
  ]);
});

test("un administrador global sin empresa elige una Corporate activa para completar un motorista", async ({
  page,
}) => {
  const peticiones = await preparar(page, {
    perfilSesion: {
      ...perfilGestion,
      empresa: null,
      sucursal: null,
      roles: [],
      permisos: [...perfilGestion.permisos, "empresa.ver"],
    },
  });
  await entrar(page);
  await page.goto("/usuarios/nuevo");
  const empresas = page.getByRole("group", {
    name: "Empresa activa",
    exact: true,
  });
  await expect(
    empresas.getByRole("radio", { name: "Empresa inactiva" }),
  ).toBeDisabled();
  await empresas.getByRole("radio", { name: "Empresa regional" }).check();
  await page.getByLabel("Rol autorizado").selectOption(rolMotorista.codigo);
  const departamento = page.getByLabel(
    "Departamento de operación (obligatorio)",
  );
  await expect(departamento).toBeVisible();
  await page.getByLabel("Tipo de alta").selectOption("existente");
  await expect(departamento).toHaveCount(0);
  await empresas.getByRole("radio", { name: "Empresa regional" }).check();
  await page
    .getByRole("group", { name: "Cuenta existente con rol de motorista" })
    .getByRole("radio")
    .check();
  await departamento.selectOption({ label: "Cortés" });
  await page.getByLabel("Marca (opcional)").fill("Yamaha");
  await page.getByRole("button", { name: "Completar perfil" }).click();
  await expect(
    page.getByRole("status").filter({ hasText: "Perfil de motorista creado" }),
  ).toContainText("pendiente de placa");
  for (const ruta of [
    "/api/v1/repartidores/cuentas-elegibles/",
    "/api/v1/repartidores/departamentos/",
  ])
    expect(
      peticiones.find((p) => p.ruta === ruta)?.query.get("empresa_id"),
    ).toBe(empresaAlterna);
  expect(
    peticiones.find(
      (p) => p.ruta === "/api/v1/repartidores/" && p.metodo === "POST",
    )?.cuerpo,
  ).toEqual({
    empresa_id: empresaAlterna,
    departamento_operacion: "Cortés",
    usuario_id: usuario.id,
    vehiculo: { marca: "Yamaha" },
  });
});

test("completa el perfil de una cuenta elegible con departamento y sin permiso de vehículo", async ({
  page,
}) => {
  const peticiones = await preparar(page, {
    cuentasPaginadas: true,
    perfilSesion: {
      ...perfilGestion,
      permisos: perfilGestion.permisos.filter(
        (permiso) => permiso !== "vehiculo.administrar",
      ),
    },
  });
  await entrar(page);
  await page.goto("/usuarios/nuevo");
  const formulario = page.getByRole("region", {
    name: "Datos de la cuenta",
    exact: true,
  });
  await formulario.getByLabel("Tipo de alta").selectOption("existente");
  const cuentas = formulario.getByRole("group", {
    name: "Cuenta existente con rol de motorista",
  });
  await expect(cuentas.getByRole("radio")).toHaveCount(1);
  await expect(cuentas).toContainText("2 registros");
  await cuentas
    .getByRole("button", {
      name: "Página siguiente de cuenta existente con rol de motorista",
    })
    .click();
  await expect(cuentas.getByRole("radio")).toHaveCount(1);
  await cuentas
    .getByRole("radio", { name: new RegExp(usuario.correo) })
    .check();
  expect(
    peticiones
      .filter((p) => p.ruta === "/api/v1/repartidores/cuentas-elegibles/")
      .map((p) => [p.query.get("empresa_id"), p.query.get("pagina")]),
  ).toEqual([
    [empresa, "1"],
    [empresa, "2"],
  ]);
  expect(
    peticiones.some(
      (p) => p.ruta === "/api/v1/usuarios/" && p.metodo === "GET",
    ),
  ).toBe(false);
  await expect(formulario.getByLabel("Placa", { exact: true })).toHaveCount(0);
  await formulario
    .getByLabel("Departamento de operación (obligatorio)", { exact: true })
    .selectOption({ label: "Cortés" });
  await formulario.getByRole("button", { name: "Completar perfil" }).click();
  await expect(
    page.getByRole("status").filter({ hasText: "Perfil de motorista creado" }),
  ).toBeVisible();
  await expect(page).toHaveURL(/\/usuarios\/nuevo$/);
  const operacion = peticiones.find(
    (p) => p.metodo === "POST" && p.ruta === "/api/v1/repartidores/",
  );
  expect(operacion?.cuerpo.usuario_id).toBe(usuario.id);
  expect(operacion?.cuerpo.departamento_operacion).toBe("Cortés");
  expect(operacion?.cuerpo).not.toHaveProperty("vehiculo");
  expect(operacion?.cuerpo).not.toHaveProperty("vehiculo_id");
});
test("muestra el error anidado de una placa duplicada junto al campo", async ({
  page,
}) => {
  await preparar(page, { errorPlaca: true });
  await entrar(page);
  await page.goto("/motoristas?crear=1");
  await expect(page).toHaveURL(/\/usuarios\/nuevo$/);
  const formulario = page.getByRole("region", {
    name: "Datos de la cuenta",
    exact: true,
  });
  await formulario.getByLabel("Correo electrónico").fill("moto@example.test");
  await formulario.getByLabel("Nombres").fill("María");
  await formulario.getByLabel("Apellidos").fill("Rivera");
  await formulario
    .getByLabel("Contraseña temporal", { exact: true })
    .fill("TemporalMoto!2026");
  await formulario
    .getByLabel("Confirmar contraseña temporal", { exact: true })
    .fill("TemporalMoto!2026");
  await formulario
    .getByLabel("Rol autorizado")
    .selectOption(rolMotorista.codigo);
  await formulario.getByLabel("Placa").fill(moto.placa);
  await formulario
    .getByLabel("Departamento de operación (obligatorio)", { exact: true })
    .selectOption({ label: "Cortés" });
  await formulario.getByRole("button", { name: "Crear usuario" }).click();
  await expect(formulario.locator("#alta-vehiculo-placa-error")).toContainText(
    "Ya existe un vehículo",
  );
});
test("el enlace de vehículos lleva al directorio de motoristas", async ({
  page,
}) => {
  const peticiones = await preparar(page);
  await entrar(page);
  const menu = page.getByRole("navigation", { name: "Navegación principal" });
  await expect(
    menu.getByRole("link", { name: "Motoristas", exact: true }),
  ).toBeVisible();
  await expect(
    menu.getByRole("link", { name: "Vehículos", exact: true }),
  ).toHaveCount(0);
  await page.goto("/vehiculos");
  await expect(page).toHaveURL(/\/motoristas$/);
  await expect(page.getByRole("table")).toContainText(moto.placa);
  expect(peticiones.some((p) => p.ruta === "/api/v1/vehiculos/")).toBe(false);
});
test("edita la moto de un perfil activo sin desactivarlo ni mezclar cobertura o cupos", async ({
  page,
}) => {
  const peticiones = await preparar(page);
  await entrar(page);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/motoristas");
  const tabla = page.getByRole("region", { name: "Tabla de motoristas" });
  await expect
    .poll(() =>
      tabla.evaluate((elemento) => elemento.scrollWidth - elemento.clientWidth),
    )
    .toBeLessThanOrEqual(1);
  await page.getByRole("button", { name: "Editar motorista" }).click();
  const formulario = page.getByRole("region", {
    name: new RegExp(`Editar ${motorista.usuario.nombres}`),
  });
  await formulario.getByLabel("Teléfono").fill("9999-1111");
  const anchoAbierto = await tabla.evaluate((elemento) => elemento.clientWidth);
  const contraer = page.getByRole("button", { name: "Contraer menú lateral" });
  await expect(contraer).toBeInViewport();
  await contraer.click();
  const expandir = page.getByRole("button", { name: "Expandir menú lateral" });
  await expect(expandir).toHaveAttribute("aria-expanded", "false");
  await expect
    .poll(() => tabla.evaluate((elemento) => elemento.clientWidth))
    .toBeGreaterThan(anchoAbierto);
  const navegacion = page.getByRole("navigation", {
    name: "Navegación principal",
  });
  await expect(
    navegacion.getByRole("link", { name: "Motoristas", exact: true }),
  ).toHaveAttribute("aria-current", "page");
  await expect(formulario.getByLabel("Teléfono")).toHaveValue("9999-1111");
  await expandir.click();
  await expect(contraer).toHaveAttribute("aria-expanded", "true");
  await expect
    .poll(() => tabla.evaluate((elemento) => elemento.clientWidth))
    .toBe(anchoAbierto);
  await page.setViewportSize({ width: 820, height: 900 });
  await expect
    .poll(() =>
      tabla.evaluate((elemento) => elemento.scrollWidth - elemento.clientWidth),
    )
    .toBeLessThanOrEqual(1);
  await formulario.getByLabel("Modelo (opcional)").fill("XR190");
  await formulario
    .getByLabel("Estado de la motocicleta")
    .selectOption("MANTENIMIENTO");
  await formulario
    .getByLabel("Motivo del cambio (opcional)")
    .fill("Actualización administrativa");
  await formulario
    .getByRole("button", { name: "Guardar motorista y motocicleta" })
    .click();
  await expect(
    page.getByRole("status").filter({ hasText: "Motorista actualizado" }),
  ).toBeVisible();
  const operacion = peticiones.find(
    (p) =>
      p.metodo === "PATCH" &&
      p.ruta === `/api/v1/repartidores/${motorista.id}/`,
  );
  expect(operacion?.cuerpo).toEqual({
    usuario: { telefono: "9999-1111" },
    vehiculo: { modelo: "XR190", estado: "MANTENIMIENTO" },
    motivo: "Actualización administrativa",
  });
  expect(operacion?.cuerpo).not.toHaveProperty("estado_operativo");
  expect(operacion?.cuerpo).not.toHaveProperty("limite_tubos");
  expect(operacion?.cuerpo).not.toHaveProperty("departamento_operacion");
});
test("asigna motorista por perfil y consulta candidatos por solicitud; corrige y cancela", async ({
  page,
}) => {
  const peticiones = await preparar(page);
  await entrar(page);
  await page.goto(`/solicitudes/${solicitud.id}`);
  await page
    .getByRole("button", { name: "Asignar motorista", exact: true })
    .click();
  await page.getByRole("radio", { name: /frascos disponibles/ }).check();
  await page
    .getByLabel("Motivo", { exact: true })
    .fill("Asignación confirmada");
  await page.getByRole("button", { name: "Confirmar asignación" }).click();
  await expect(
    page.getByRole("status").filter({ hasText: "Solicitud actualizada" }),
  ).toBeVisible();
  expect(
    peticiones
      .find((p) => p.ruta.endsWith("/disponibles/"))
      ?.query.get("solicitud_id"),
  ).toBe(solicitud.id);
  expect(
    peticiones
      .find((p) => p.ruta.endsWith("/disponibles/"))
      ?.query.has("cantidad_frascos"),
  ).toBe(false);
  expect(
    peticiones.find((p) => p.ruta.endsWith("/asignaciones/"))?.cuerpo
      .repartidor_id,
  ).toBe(motorista.id);
  await page.getByRole("button", { name: "Editar carga" }).click();
  await page.getByLabel("Cantidad de tubos", { exact: true }).fill("4");
  await page.getByLabel("Motivo", { exact: true }).fill("Conteo confirmado");
  await page.getByRole("button", { name: "Guardar carga" }).click();
  await expect(
    page.getByRole("region", { name: "Información de la solicitud" }),
  ).toContainText("4");
  await page
    .getByRole("button", { name: "Cancelar solicitud", exact: true })
    .click();
  await page.getByLabel("Motivo", { exact: true }).fill("Servicio retirado");
  await page
    .getByLabel(new RegExp("Confirmo la cancelación de la solicitud"))
    .check();
  await page.getByRole("button", { name: "Confirmar cancelación" }).click();
  await expect(
    page.getByRole("region", { name: "Información de la solicitud" }),
  ).toContainText("Cancelada");
  expect(
    peticiones.filter((p) => p.ruta.endsWith("/transiciones/")),
  ).toHaveLength(1);
});
test("un 409 de asignación conserva motivo y no repite la operación", async ({
  page,
}) => {
  const peticiones = await preparar(page, { errorAsignar: true });
  await entrar(page);
  await page.goto(`/solicitudes/${solicitud.id}`);
  await page
    .getByRole("button", { name: "Asignar motorista", exact: true })
    .click();
  await page.getByRole("radio", { name: /frascos disponibles/ }).check();
  await page
    .getByLabel("Motivo", { exact: true })
    .fill("Reasignación revisada");
  await page.getByRole("button", { name: "Confirmar asignación" }).click();
  await expect(page.locator("#repartidor_id-error")).toContainText(
    "ya no dispone de cupo",
  );
  await expect(page.getByLabel("Motivo", { exact: true })).toHaveValue(
    "Reasignación revisada",
  );
  expect(
    peticiones.filter((p) => p.ruta.endsWith("/asignaciones/")),
  ).toHaveLength(1);
});
test("sin permisos no expone altas ni gestión de roles o contraseñas", async ({
  page,
}) => {
  const peticiones = await preparar(page, { sinPermisos: true });
  await entrar(page);
  await page.goto("/usuarios/nuevo");
  await expect(
    page.getByRole("heading", { name: "No tienes acceso a este módulo" }),
  ).toBeVisible();
  await page.goto("/usuarios");
  const tabla = page.getByRole("table", { name: "Usuarios", exact: true });
  await expect(tabla.getByRole("link", { name: /Ver usuario/ })).toBeVisible();
  await expect(
    tabla.getByRole("link", {
      name: /Editar usuario|Enviar enlace de recuperación|Gestionar roles|Cambiar estado/,
    }),
  ).toHaveCount(0);
  await page.goto(`/usuarios/${usuario.id}?accion=recuperar`);
  await expect(
    page.getByRole("region", { name: "Datos del usuario" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Enviar enlace por correo" }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Restablecer contraseña", exact: true }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Asignar rol", exact: true }),
  ).toHaveCount(0);
  expect(
    peticiones.filter(
      (p) => p.metodo === "POST" && !p.ruta.endsWith("iniciar-sesion/"),
    ),
  ).toHaveLength(0);
});
test("capturas de altas y contraseña en escritorio y tablet", async ({
  page,
}) => {
  await preparar(page);
  await entrar(page);
  await page.goto("/usuarios/nuevo");
  await expect(page.getByLabel("Rol autorizado")).toBeVisible();
  await page.screenshot({
    path: "artifacts/alta-usuario-escritorio.png",
    fullPage: true,
  });
  await page.setViewportSize({ width: 768, height: 1024 });
  await expect
    .poll(() =>
      page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    )
    .toBe(true);
  await page.screenshot({
    path: "artifacts/alta-usuario-tablet.png",
    fullPage: true,
  });
  await page.goto("/mi-cuenta");
  await page
    .getByRole("button", { name: "Cambiar mi contraseña", exact: true })
    .click();
  await expect(
    page.getByLabel("Nueva contraseña", { exact: true }),
  ).toBeVisible();
  await page.screenshot({
    path: "artifacts/mi-cuenta-tablet.png",
    fullPage: true,
  });
});
