import { expect, test, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";
import {
  lista,
  motorista,
  perfil,
  solicitud,
  tokens,
  usuario,
} from "../fixtures";
const pais = "6e143abc-1ab5-4420-8534-3ad62823135a";
const vacio = {
  conteo: 0,
  pagina_siguiente: null,
  pagina_anterior: null,
  resultados: [],
};
async function preparar(
  page: Page,
  {
    red = false,
    activos = 0,
    sucursal = false,
    opcionesVacias = false,
    anterior = false,
  } = {},
) {
  const consultas: {
    metodo: string;
    url: URL;
    cuerpo: Record<string, unknown>;
  }[] = [];
  const estado = { patch: 200, malaRespuesta: false };
  let actual = {
    ...motorista,
    empresa_id: red ? null : perfil.empresa.id,
    solicitudes_activas: activos,
    pais_operacion_id: null as string | null,
    departamento_operacion: "",
    cobertura_configurada: false,
    puede_recibir_solicitudes: false,
  };
  const cuenta = {
    ...perfil,
    permisos: [...perfil.permisos, "vehiculo.administrar"],
    empresa: red ? null : perfil.empresa,
    roles: perfil.roles.map((r) => ({
      ...r,
      codigo: red ? "OPERADOR_RED" : r.codigo,
      tipo_alcance: sucursal ? "SUCURSAL" : red ? "GLOBAL" : "EMPRESA",
      empresa_id: red ? null : perfil.empresa.id,
    })),
  };
  const u = {
    ...usuario,
    empresa_id: red ? null : perfil.empresa.id,
    estado: "ACTIVO",
    roles: [
      {
        ...perfil.roles[0],
        codigo: red ? "REPARTIDOR_RED" : "REPARTIDOR_CORPORATIVO",
        tipo_alcance: red ? "GLOBAL" : "EMPRESA",
        empresa_id: red ? null : perfil.empresa.id,
      },
    ],
  };
  const moto = {
    ...motorista.vehiculo,
    empresa_id: red ? null : perfil.empresa.id,
    estado: "ACTIVO",
    tipo: "MOTOCICLETA",
    marca: null,
    modelo: null,
    anio: null,
  };
  const pagina = (items: unknown[]) => ({
    ...vacio,
    conteo: items.length,
    resultados: items,
  });
  let asignada = false;
  const detalle = () => ({
    ...solicitud,
    cantidad_tubos: 3,
    cantidad_frascos: 2,
    estado: asignada ? "ASSIGNED" : "PENDING",
    repartidor_asignado_id: asignada ? motorista.id : null,
  });
  await page.route("https://fonts.googleapis.com/**", (r) =>
    r.fulfill({ status: 200, contentType: "text/css", body: "" }),
  );
  await page.route("http://api.vitago.test/api/v1/**", async (r) => {
    const req = r.request(),
      url = new URL(req.url()),
      metodo = req.method(),
      ruta = url.pathname;
    const cuerpo = req.postData() ? JSON.parse(req.postData()!) : {};
    consultas.push({ metodo, url, cuerpo });
    const json = (datos: unknown, status = 200) =>
      r.fulfill({
        status,
        contentType: "application/json",
        body: JSON.stringify(datos),
      });
    if (ruta.endsWith("iniciar-sesion/")) return json(tokens);
    if (ruta.endsWith("mi-perfil/")) return json(cuenta);
    if (ruta.endsWith("/repartidores/resumenes/")) return json(lista);
    if (ruta.endsWith("/repartidores/departamentos/"))
      return json({
        departamentos: opcionesVacias
          ? []
          : [
              {
                pais_operacion_id: pais,
                pais_nombre: "Honduras",
                departamento_operacion: "Cortés",
              },
            ],
      });
    if (ruta.endsWith("/cobertura/")) {
      if (estado.patch !== 200)
        return json(
          estado.patch === 400
            ? {
                departamento_operacion:
                  "Debe finalizar o reasignar sus servicios activos antes de cambiar el departamento.",
              }
            : { detail: "Cobertura no autorizada." },
          estado.patch,
        );
      actual = {
        ...actual,
        pais_operacion_id: pais,
        departamento_operacion:
          String(cuerpo.departamento_operacion) === "Cortes"
            ? "Cortés"
            : String(cuerpo.departamento_operacion),
        cobertura_configurada: true,
      };
      return json({
        ...actual,
        ...(estado.malaRespuesta
          ? { id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa" }
          : {}),
      });
    }
    if (ruta === "/api/v1/repartidores/") {
      if (metodo === "POST") {
        actual = {
          ...actual,
          pais_operacion_id: cuerpo.departamento_operacion ? pais : null,
          departamento_operacion: String(cuerpo.departamento_operacion ?? ""),
          cobertura_configurada: Boolean(cuerpo.departamento_operacion),
        };
        return json(actual, 201);
      }
      const dto: Record<string, unknown> = { ...actual };
      if (anterior)
        for (const k of [
          "pais_operacion_id",
          "departamento_operacion",
          "cobertura_configurada",
        ])
          delete dto[k];
      return json(pagina([dto]));
    }
    if (ruta === "/api/v1/repartidores/cuentas-elegibles/")
      return json(pagina([u]));
    if (ruta === "/api/v1/vehiculos/") return json(pagina([moto]));
    if (ruta === `/api/v1/solicitudes/${solicitud.id}/`) return json(detalle());
    if (ruta.endsWith("/evidencias/")) return json(vacio);
    if (ruta === "/api/v1/repartidores/disponibles/")
      return json(
        pagina([
          {
            ...actual,
            pais_operacion_id: pais,
            departamento_operacion: "Cortés",
            cobertura_configurada: true,
            puede_recibir_solicitudes: true,
          },
        ]),
      );
    if (ruta.endsWith("/asignaciones/")) {
      asignada = true;
      return json(detalle());
    }
    throw Error(`Petición inesperada: ${metodo} ${ruta}`);
  });
  await page.goto("/");
  await page.getByLabel("Correo electrónico").fill("admin@example.test");
  await page.getByLabel("Contraseña", { exact: true }).fill("prueba");
  await page.getByRole("button", { name: "Entrar al panel" }).click();
  await page.goto("/motoristas");
  await expect(
    page.getByRole("heading", { name: "Motoristas", exact: true }),
  ).toBeVisible();
  return { consultas, estado };
}
async function editar(page: Page) {
  await page
    .getByRole("button", { name: /Configurar departamento de/ })
    .click();
  const form = page.getByRole("region", {
    name: /^Configurar departamento de/,
  });
  await expect(
    form.getByLabel("Departamento de operación", { exact: true }),
  ).toBeVisible();
  return form;
}
test("señala pendientes y envía filtros de país/departamento/cobertura al servidor", async ({
  page,
}) => {
  const { consultas } = await preparar(page);
  await expect(
    page.getByText("Departamento pendiente", { exact: true }).last(),
  ).toBeVisible();
  const filtros = page.getByRole("region", { name: "Filtros" });
  await filtros
    .getByRole("combobox", { name: "Cobertura", exact: true })
    .selectOption("false");
  await filtros.getByLabel("Departamento", { exact: true }).fill("Cortes");
  await filtros.getByLabel("País de operación (ID)").fill(pais);
  await filtros.getByRole("button", { name: "Aplicar filtros" }).click();
  await expect
    .poll(() =>
      consultas
        .filter((c) => c.url.pathname === "/api/v1/repartidores/")
        .at(-1)!
        .url.searchParams.get("cobertura_configurada"),
    )
    .toBe("false");
  const q = consultas
    .filter((c) => c.url.pathname === "/api/v1/repartidores/")
    .at(-1)!.url.searchParams;
  expect(q.get("departamento_operacion")).toBe("Cortes");
  expect(q.get("pais_operacion_id")).toBe(pais);
  expect(q.get("empresa_id")).toBe(perfil.empresa.id);
});
test("Corporate guarda solo departamento/motivo, muestra la respuesta normalizada y actualiza el directorio", async ({
  page,
}) => {
  const { consultas } = await preparar(page);
  const form = await editar(page);
  await expect(form.getByLabel("País de operación (ID)")).toHaveCount(0);
  await form
    .getByRole("combobox", { name: "Departamento de operación", exact: true })
    .selectOption({ label: "Otro departamento…" });
  await form.getByLabel("Nombre del departamento").fill("Cortes");
  await form
    .getByLabel("Motivo del cambio de cobertura")
    .fill("Cobertura acordada");
  await form.getByRole("button", { name: "Guardar cobertura" }).click();
  await expect(
    page
      .getByRole("status")
      .filter({ hasText: "Cobertura de operación actualizada" }),
  ).toBeVisible();
  await expect(page.getByText("Cortés", { exact: true })).toBeVisible();
  const op = consultas.find((c) => c.metodo === "PATCH")!;
  expect(op.url.pathname).toBe(
    `/api/v1/repartidores/${motorista.id}/cobertura/`,
  );
  expect(op.cuerpo).toEqual({
    departamento_operacion: "Cortes",
    motivo: "Cobertura acordada",
  });
  expect(
    consultas
      .find((c) => c.url.pathname.endsWith("/departamentos/"))!
      .url.searchParams.get("empresa_id"),
  ).toBe(perfil.empresa.id);
});
test("400 de servicios activos conserva departamento y motivo sin repetir el PATCH", async ({
  page,
}) => {
  const { consultas, estado } = await preparar(page);
  estado.patch = 400;
  const form = await editar(page);
  await form
    .getByLabel("Departamento de operación", { exact: true })
    .selectOption({ label: "Otro departamento…" });
  await form.getByLabel("Nombre del departamento").fill("Atlántida");
  await form
    .getByLabel("Motivo del cambio de cobertura")
    .fill("Cobertura nueva");
  await form.getByRole("button", { name: "Guardar cobertura" }).click();
  await expect(form.getByRole("alert")).toContainText("servicios activos");
  await expect(form.getByLabel("Nombre del departamento")).toHaveValue(
    "Atlántida",
  );
  await expect(form.getByLabel("Motivo del cambio de cobertura")).toHaveValue(
    "Cobertura nueva",
  );
  expect(consultas.filter((c) => c.metodo === "PATCH")).toHaveLength(1);
});
test("un perfil con servicios activos explica el bloqueo sin pedir opciones ni enviar cambios", async ({
  page,
}) => {
  const { consultas } = await preparar(page, { activos: 1 });
  await page
    .getByRole("button", { name: /Configurar departamento de/ })
    .click();
  await expect(
    page.getByText(
      "Debe finalizar o reasignar sus servicios activos antes de cambiar el departamento.",
      { exact: true },
    ),
  ).toBeVisible();
  expect(
    consultas.some(
      (c) => c.metodo === "PATCH" || c.url.pathname.endsWith("/departamentos/"),
    ),
  ).toBe(false);
});
test("Network global omite empresa y exige país explícito al guardar", async ({
  page,
}) => {
  const { consultas } = await preparar(page, { red: true });
  const form = await editar(page);
  await form.getByLabel("País de operación (ID)").fill(pais);
  await form
    .getByLabel("Departamento de operación", { exact: true })
    .selectOption({ label: "Cortés" });
  await form
    .getByLabel("Motivo del cambio de cobertura")
    .fill("Territorio de la red");
  await form.getByRole("button", { name: "Guardar cobertura" }).click();
  await expect(
    page
      .getByRole("status")
      .filter({ hasText: "Cobertura de operación actualizada" }),
  ).toBeVisible();
  expect(
    consultas
      .find((c) => c.url.pathname.endsWith("/departamentos/"))!
      .url.searchParams.has("empresa_id"),
  ).toBe(false);
  expect(consultas.find((c) => c.metodo === "PATCH")!.cuerpo).toEqual({
    pais_operacion_id: pais,
    departamento_operacion: "Cortés",
    motivo: "Territorio de la red",
  });
});
test("sucursal no ofrece editar cobertura ni consulta el catálogo administrativo", async ({
  page,
}) => {
  const { consultas } = await preparar(page, { sucursal: true });
  await expect(
    page.getByRole("button", { name: /Configurar departamento de/ }),
  ).toHaveCount(0);
  expect(
    consultas.some((c) => c.url.pathname.endsWith("/departamentos/")),
  ).toBe(false);
});
test("catálogo vacío permite departamento manual y un 403 no pierde el formulario", async ({
  page,
}) => {
  const { consultas, estado } = await preparar(page, { opcionesVacias: true });
  estado.patch = 403;
  const form = await editar(page);
  await expect(form).toContainText("Sin departamentos sugeridos");
  await form
    .getByLabel("Departamento de operación", { exact: true })
    .selectOption({ label: "Otro departamento…" });
  await form.getByLabel("Nombre del departamento").fill("Atlántida");
  await form
    .getByLabel("Motivo del cambio de cobertura")
    .fill("Origen autorizado");
  await form.getByRole("button", { name: "Guardar cobertura" }).click();
  await expect(form.getByRole("alert")).toContainText(
    "Cobertura no autorizada",
  );
  await expect(form.getByLabel("Nombre del departamento")).toHaveValue(
    "Atlántida",
  );
  expect(consultas.filter((c) => c.metodo === "PATCH")).toHaveLength(1);
});
test("alta Corporate con cobertura obtiene el país de la empresa", async ({
  page,
}) => {
  const { consultas } = await preparar(page);
  await page.goto("/usuarios/nuevo");
  const form = page.getByRole("region", {
    name: "Datos de la cuenta",
    exact: true,
  });
  await form
    .getByRole("group", {
      name: "Cuenta existente con rol de motorista",
      exact: true,
    })
    .getByRole("radio")
    .check();
  await form.getByLabel("Placa").fill("HBA-CORP-01");
  const departamento = form.getByRole("combobox", {
    name: "Departamento de operación (obligatorio)",
    exact: true,
  });
  await expect(departamento).toBeVisible();
  await expect(departamento).toHaveAttribute("required", "");
  for (const ancho of [1440, 375]) {
    await page.setViewportSize({ width: ancho, height: 900 });
    expect((await departamento.boundingBox())?.height).toBeGreaterThanOrEqual(
      44,
    );
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(ancho);
  }
  await expect(
    departamento.getByRole("option", { name: "Cortés", exact: true }),
  ).toHaveCount(1);
  await departamento.selectOption({ label: "Cortés" });
  await form
    .getByRole("button", { name: "Completar perfil", exact: true })
    .click();
  await expect(
    page.getByRole("status").filter({ hasText: "Perfil de motorista creado" }),
  ).toBeVisible();
  const op = consultas.find(
    (c) => c.metodo === "POST" && c.url.pathname === "/api/v1/repartidores/",
  )!;
  expect(op.cuerpo.empresa_id).toBe(perfil.empresa.id);
  expect(op.cuerpo.vehiculo).toMatchObject({ placa: "HBA-CORP-01" });
  expect(op.cuerpo).not.toHaveProperty("vehiculo_id");
  expect(op.cuerpo.departamento_operacion).toBe("Cortés");
  expect(op.cuerpo).not.toHaveProperty("pais_operacion_id");
});
test("alta Network pide país y departamento antes de completar el perfil", async ({
  page,
}) => {
  const { consultas } = await preparar(page, { red: true });
  await page.goto("/usuarios/nuevo");
  const form = page.getByRole("region", {
    name: "Datos de la cuenta",
    exact: true,
  });
  const paisOperacion = form.getByLabel("País de operación (ID)");
  const departamento = form.getByLabel(
    "Departamento de operación (obligatorio)",
    {
      exact: true,
    },
  );
  await expect(paisOperacion).toHaveAttribute("required", "");
  await expect(departamento).toHaveAttribute("required", "");
  await form
    .getByRole("group", {
      name: "Cuenta existente con rol de motorista",
      exact: true,
    })
    .getByRole("radio")
    .check();
  await form.getByLabel("Placa").fill("HBA-RED-01");
  await form
    .getByRole("button", { name: "Completar perfil", exact: true })
    .click();
  await expect(paisOperacion).toBeFocused();
  await paisOperacion.fill(pais);
  await form
    .getByRole("button", { name: "Completar perfil", exact: true })
    .click();
  await expect(departamento).toBeFocused();
  expect(
    consultas.some(
      (c) => c.metodo === "POST" && c.url.pathname === "/api/v1/repartidores/",
    ),
  ).toBe(false);
});
test("alta Network configurada envía país y departamento sin empresa", async ({
  page,
}) => {
  const { consultas } = await preparar(page, { red: true });
  await page.goto("/usuarios/nuevo");
  const form = page.getByRole("region", {
    name: "Datos de la cuenta",
    exact: true,
  });
  await form
    .getByRole("group", {
      name: "Cuenta existente con rol de motorista",
      exact: true,
    })
    .getByRole("radio")
    .check();
  await form.getByLabel("Placa").fill("HBA-RED-02");
  await form.getByLabel("País de operación (ID)").fill(pais);
  await form
    .getByLabel("Departamento de operación (obligatorio)", { exact: true })
    .selectOption({ label: "Cortés" });
  await form
    .getByRole("button", { name: "Completar perfil", exact: true })
    .click();
  await expect(
    page.getByRole("status").filter({ hasText: "Perfil de motorista creado" }),
  ).toBeVisible();
  const op = consultas.find(
    (c) => c.metodo === "POST" && c.url.pathname === "/api/v1/repartidores/",
  )!;
  expect(op.cuerpo).toMatchObject({
    vehiculo: { placa: "HBA-RED-02" },
    pais_operacion_id: pais,
    departamento_operacion: "Cortés",
  });
  expect(op.cuerpo).not.toHaveProperty("empresa_id");
  expect(
    consultas
      .find((c) => c.url.pathname.endsWith("/cuentas-elegibles/"))
      ?.url.searchParams.has("empresa_id"),
  ).toBe(false);
});
for (const status of [200, 403, 404]) {
  test(`candidatos ${status} sin resultados no consultan una flota alternativa`, async ({
    page,
  }) => {
    const { consultas } = await preparar(page);
    let lecturas = 0;
    await page.route("**/api/v1/repartidores/disponibles/**", async (r) => {
      lecturas++;
      expect(new URL(r.request().url()).searchParams.get("solicitud_id")).toBe(
        solicitud.id,
      );
      await r.fulfill({
        status,
        contentType: "application/json",
        body: JSON.stringify(
          status === 200 ? vacio : { detail: "Solicitud no accesible." },
        ),
      });
    });
    await page.goto(`/solicitudes/${solicitud.id}`);
    await page
      .getByRole("button", { name: "Asignar motorista", exact: true })
      .click();
    const form = page.getByRole("region", { name: "Asignar motorista" });
    if (status === 200)
      await expect(form.getByText("Sin opciones disponibles")).toBeVisible();
    else
      await expect(form.getByRole("alert")).toContainText(
        "Solicitud no accesible",
      );
    await expect(form.getByRole("radio")).toHaveCount(0);
    expect(lecturas).toBe(1);
    expect(
      consultas.filter((c) => c.url.pathname === "/api/v1/repartidores/"),
    ).toHaveLength(1);
    expect(
      consultas.filter(
        (c) => c.metodo === "POST" && c.url.pathname.endsWith("/asignaciones/"),
      ),
    ).toHaveLength(0);
  });
}
test("no permite elegir perfiles pendientes o sin información de cobertura", async ({
  page,
}) => {
  await preparar(page);
  await page.route("**/api/v1/repartidores/disponibles/**", (r) => {
    const {
      pais_operacion_id,
      departamento_operacion,
      cobertura_configurada,
      ...anterior
    } = motorista;
    const perfiles = [
      {
        ...motorista,
        puede_recibir_solicitudes: true,
        pais_operacion_id: null,
        departamento_operacion: "",
        cobertura_configurada: false,
      },
      {
        ...anterior,
        id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
        puede_recibir_solicitudes: true,
      },
    ];
    return r.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ ...vacio, conteo: 2, resultados: perfiles }),
    });
  });
  await page.goto(`/solicitudes/${solicitud.id}`);
  await page
    .getByRole("button", { name: "Asignar motorista", exact: true })
    .click();
  const radios = page
    .getByRole("region", { name: "Asignar motorista" })
    .getByRole("radio");
  await expect(radios).toHaveCount(2);
  await expect(radios.nth(0)).toBeDisabled();
  await expect(radios.nth(1)).toBeDisabled();
});
test("candidatos consultan solicitud_id y Network permite flota global sin filtro de empresa", async ({
  page,
}) => {
  const { consultas } = await preparar(page, { red: true });
  await page.goto(`/solicitudes/${solicitud.id}`);
  await page
    .getByRole("button", { name: "Asignar motorista", exact: true })
    .click();
  const form = page.getByRole("region", { name: "Asignar motorista" });
  await form.getByRole("radio").check();
  await form
    .getByLabel("Motivo", { exact: true })
    .fill("Candidato autorizado por el servidor");
  await form.getByRole("button", { name: "Confirmar asignación" }).click();
  await expect(
    page.getByRole("status").filter({ hasText: "Solicitud actualizada" }),
  ).toBeVisible();
  const q = consultas.find((c) => c.url.pathname.endsWith("/disponibles/"))!.url
    .searchParams;
  expect(q.get("solicitud_id")).toBe(solicitud.id);
  expect(q.has("empresa_id")).toBe(false);
  expect(q.has("cantidad_tubos")).toBe(false);
  expect(q.has("cantidad_frascos")).toBe(false);
});
test("una respuesta de cobertura de otro motorista no se presenta como guardada", async ({
  page,
}) => {
  const { estado } = await preparar(page);
  estado.malaRespuesta = true;
  const form = await editar(page);
  await form
    .getByLabel("Departamento de operación", { exact: true })
    .selectOption({ label: "Cortés" });
  await form
    .getByLabel("Motivo del cambio de cobertura")
    .fill("Territorio aprobado");
  await form.getByRole("button", { name: "Guardar cobertura" }).click();
  await expect(form.getByRole("alert")).toContainText("motorista de cobertura");
  await expect(
    page.getByText("Cobertura de operación actualizada.", { exact: true }),
  ).toHaveCount(0);
});
test("un despliegue anterior conserva el estado desconocido de cobertura", async ({
  page,
}) => {
  await preparar(page, { anterior: true });
  await expect(
    page.getByText("Sin información de cobertura", { exact: true }),
  ).toBeVisible();
  await expect(
    page
      .getByText("Departamento pendiente", { exact: true })
      .filter({ visible: true }),
  ).toHaveCount(0);
});
test("formulario y directorio caben en móvil, tableta y escritorio sin IDs duplicados", async ({
  page,
}) => {
  await preparar(page);
  await editar(page);
  mkdirSync("artifacts/cobertura", { recursive: true });
  for (const width of [320, 820, 1440]) {
    await page.setViewportSize({ width, height: 1000 });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    const duplicados = await page.evaluate(() => {
      const ids = [...document.querySelectorAll("[id]")].map((e) => e.id);
      return ids.filter((id, i) => ids.indexOf(id) !== i);
    });
    expect(duplicados).toEqual([]);
    await page.screenshot({
      path: `artifacts/cobertura/formulario-${width}.png`,
      fullPage: true,
    });
  }
});
