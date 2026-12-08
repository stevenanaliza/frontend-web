import { describe, it, expect, vi } from "vitest";
import { crearCliente, parsear } from "../src/api";
import {
  detalleSolicitudSchema,
  evidenciaSchema,
  grupoSolicitanteSchema,
  grupoSucursalSchema,
  motoristaSchema,
  rolesHistorialSchema,
  sucursalSchema,
  usuarioSchema,
} from "../src/contratos-admin";
import {
  gruposSolicitante,
  gruposSucursal,
  solicitud,
  evidencia,
  motorista,
  historialRoles,
  sucursal,
  usuario,
  perfil,
  tokens,
} from "./fixtures";
import {
  puedeEntrar,
  puedeEntrarAdministracion,
  rutaInicial,
} from "../src/permisos";
import { estadoImagen } from "../src/evidencias";

describe("Contratos administrativos y archivos privados", () => {
  it("valida agrupaciones oficiales por sucursal y solicitante", () => {
    expect(
      parsear(grupoSucursalSchema, gruposSucursal.resultados[0]).total,
    ).toBe(6);
    expect(
      parsear(grupoSolicitanteSchema, gruposSolicitante.resultados[0])
        .solicitante_nombres,
    ).toBe("Ana");
  });
  it("conserva cantidades históricas y temperaturas desconocidas", () => {
    expect(
      parsear(detalleSolicitudSchema, solicitud).cantidad_tubos,
    ).toBeNull();
    expect(
      parsear(evidenciaSchema, evidencia).temperatura_contenedor_c,
    ).toBeNull();
  });
  it("valida directorios e historial de roles sin exigir permisos inventados", () => {
    expect(parsear(motoristaSchema, motorista).limite_tubos).toBe(20);
    expect(parsear(usuarioSchema, usuario).roles).toHaveLength(1);
    expect(parsear(sucursalSchema, sucursal).codigo).toBe("SPS-01");
    expect(
      parsear(rolesHistorialSchema, historialRoles).resultados[0].activo,
    ).toBe(true);
  });
  it("abre solicitudes con permiso administrativo ver y deniega permisos propios/asignados", () => {
    expect(puedeEntrar({ ...perfil, permisos: ["solicitud.ver"] })).toBe(true);
    expect(rutaInicial({ ...perfil, permisos: ["solicitud.ver"] })).toBe(
      "/solicitudes",
    );
    expect(
      puedeEntrar({
        ...perfil,
        permisos: ["solicitud.ver_propias", "solicitud.ver_asignadas"],
      }),
    ).toBe(false);
  });
  it("descarga la evidencia con Bearer, como binario y sin caché", async () => {
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response(JSON.stringify(tokens)))
      .mockResolvedValueOnce(
        new Response(new Uint8Array([137, 80, 78, 71]), {
          headers: { "Content-Type": "image/png" },
        }),
      );
    const cliente = crearCliente(
      "https://corporate.example.test",
      undefined,
      fetcher,
    );
    await cliente.iniciar("admin@example.test", "prueba");
    const archivo = await cliente.archivo(
      "/api/v1/solicitudes/id/evidencias/evidencia/archivo/",
    );
    expect(archivo.type).toBe("image/png");
    const opciones = fetcher.mock.calls[1][1]!;
    expect(new Headers(opciones.headers).get("Authorization")).toBe(
      "Bearer acceso-prueba",
    );
    expect(opciones.cache).toBe("no-store");
  });
  it("conserva la evidencia histórica y distingue retención de archivo ausente", () => {
    const vencida = parsear(evidenciaSchema, {
      ...evidencia,
      archivo_disponible: false,
      imagen_expira_en: "2026-11-01T00:00:00-06:00",
      imagen_eliminada_en: null,
    });
    // No se deduce el motivo de ausencia a partir del reloj del cliente.
    expect(estadoImagen(vencida)).toBe("Imagen no disponible");
    expect(
      estadoImagen({ ...vencida, imagen_eliminada_en: "2026-11-01T06:01:00Z" }),
    ).toBe("Imagen eliminada por retención");
    expect(estadoImagen({ ...vencida, archivo_disponible: true })).toBe(
      "Imagen disponible",
    );
  });
  it("acepta fechas de retención opcionales y no conserva contenido Base64 en el DTO", () => {
    const nueva = parsear(evidenciaSchema, {
      ...evidencia,
      imagen_expira_en: "2026-12-01T00:00:00-06:00",
      imagen_eliminada_en: null,
      contenido_base64: "no-debe-llegar-al-listado",
    });
    expect(nueva.imagen_expira_en).toBe("2026-12-01T00:00:00-06:00");
    expect(nueva).not.toHaveProperty("contenido_base64");
    expect(
      parsear(evidenciaSchema, evidencia).imagen_expira_en,
    ).toBeUndefined();
    for (const imagen_expira_en of [true, "2026-99-99", 123])
      expect(
        evidenciaSchema.safeParse({ ...evidencia, imagen_expira_en }).success,
      ).toBe(false);
  });
  it("distingue acceso por catálogos, Mis solicitudes y Administración", () => {
    const conCatalogos = {
      ...perfil,
      permisos: [
        "empresa.ver",
        "sucursal.ver",
        "ubicacion.ver",
        "vehiculo.ver",
      ],
    };
    const solicitante = {
      ...conCatalogos,
      permisos: [
        ...conCatalogos.permisos,
        "solicitud.crear",
        "solicitud.ver_propias",
      ],
    };
    const conAprobacion = {
      ...perfil,
      permisos: ["ubicacion.aprobar", "ubicacion.ver"],
    };

    expect(puedeEntrar(conCatalogos)).toBe(false);
    expect(puedeEntrar(solicitante)).toBe(true);
    expect(rutaInicial(solicitante)).toBe("/mis-solicitudes");
    expect(puedeEntrarAdministracion(solicitante)).toBe(false);
    expect(puedeEntrar(conAprobacion)).toBe(true);
    expect(puedeEntrarAdministracion(conAprobacion)).toBe(true);
  });
  it("rechaza HTML o SVG como archivo de evidencia", async () => {
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response(JSON.stringify(tokens)))
      .mockResolvedValueOnce(
        new Response("<svg/>", {
          headers: { "Content-Type": "image/svg+xml" },
        }),
      );
    const cliente = crearCliente(
      "https://corporate.example.test",
      undefined,
      fetcher,
    );
    await cliente.iniciar("admin@example.test", "prueba");
    await expect(
      cliente.archivo("/api/v1/solicitudes/id/evidencias/e/archivo/"),
    ).rejects.toThrow("contrato");
  });
});
