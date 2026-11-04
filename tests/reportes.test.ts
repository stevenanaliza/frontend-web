import { describe, expect, it, vi } from "vitest";
import { crearCliente, ContratoError } from "../src/api";
import { nombreReporte, tiposReporte } from "../src/archivos-reporte";
import { puedeDescargarReportes } from "../src/permisos";
import { tokens, perfil } from "./fixtures";

const json = (valor: unknown, status = 200) =>
  new Response(JSON.stringify(valor), {
    status,
    headers: { "Content-Type": "application/json" },
  });

describe("reportes binarios 0.57", () => {
  for (const formato of ["xlsx", "pdf"] as const)
    it(`descarga ${formato} con Bearer, MIME específico, nombre y bytes intactos`, async () => {
      const bytes = new Uint8Array([80, 75, 3, 4, 0, 255, 17]);
      const fetcher = vi
        .fn<typeof fetch>()
        .mockResolvedValueOnce(json(tokens))
        .mockResolvedValueOnce(
          new Response(bytes, {
            headers: {
              "Content-Type": tiposReporte[formato],
              "Content-Disposition": `attachment; filename="motoristas-revisados.${formato}"`,
            },
          }),
        );
      const cliente = crearCliente(
        "https://corporate.example.test",
        undefined,
        fetcher,
      );
      await cliente.iniciar("admin@example.test", "prueba");
      const archivo = await cliente.reporte("motoristas", formato, {
        periodo: "MENSUAL",
        mes: "2026-11",
        activo: "false",
      });
      expect(archivo.nombre).toBe(`motoristas-revisados.${formato}`);
      expect(new Uint8Array(await archivo.blob.arrayBuffer())).toEqual(bytes);
      const [url, init] = fetcher.mock.calls[1];
      const destino = new URL(String(url));
      expect(destino.pathname).toBe("/api/v1/reportes/motoristas/descargar/");
      expect(destino.searchParams.get("formato")).toBe(formato);
      expect(destino.searchParams.get("periodo")).toBe("MENSUAL");
      expect(destino.searchParams.get("mes")).toBe("2026-11");
      expect(destino.searchParams.get("activo")).toBe("false");
      expect(destino.searchParams.has("pagina")).toBe(false);
      expect(new Headers(init?.headers).get("Authorization")).toBe(
        "Bearer acceso-prueba",
      );
      expect(new Headers(init?.headers).get("Accept")).toBe(
        tiposReporte[formato],
      );
      expect(init?.credentials).toBe("omit");
    });

  it("descarga servicios diarios desde su endpoint y usa su nombre seguro", async () => {
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(json(tokens))
      .mockResolvedValueOnce(
        new Response("servicios", {
          headers: { "Content-Type": tiposReporte.xlsx },
        }),
      );
    const cliente = crearCliente(
      "https://corporate.example.test",
      undefined,
      fetcher,
    );
    await cliente.iniciar("admin@example.test", "prueba");
    const archivo = await cliente.reporte("servicios", "xlsx", {
      fecha: "2026-11-04",
      repartidor_id: "11111111-1111-4111-8111-111111111111",
    });
    expect(archivo.nombre).toBe("vitago-servicios.xlsx");
    const destino = new URL(String(fetcher.mock.calls[1][0]));
    expect(destino.pathname).toBe("/api/v1/reportes/servicios/descargar/");
    expect(destino.searchParams.get("fecha")).toBe("2026-11-04");
    expect(destino.searchParams.has("periodo")).toBe(false);
    expect(destino.searchParams.has("mes")).toBe(false);
  });

  it("mantiene errores JSON de filtros y permisos sin invalidar la sesión", async () => {
    for (const status of [400, 403, 404, 503]) {
      const fetcher = vi
        .fn<typeof fetch>()
        .mockResolvedValueOnce(json(tokens))
        .mockResolvedValueOnce(
          json({ mes: ["Selecciona un mes válido."] }, status),
        );
      const cliente = crearCliente(
        "https://corporate.example.test",
        undefined,
        fetcher,
      );
      await cliente.iniciar("admin@example.test", "prueba");
      await expect(
        cliente.reporte("motoristas", "pdf", {}),
      ).rejects.toMatchObject({ status });
      expect(cliente.tieneSesion()).toBe(true);
      expect(fetcher).toHaveBeenCalledTimes(2);
    }
  });

  it("renueva un 401 de descarga GET una vez y conserva el nuevo JWT", async () => {
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(json(tokens))
      .mockResolvedValueOnce(json({}, 401))
      .mockResolvedValueOnce(json({ ...tokens, token_acceso: "nuevo" }))
      .mockResolvedValueOnce(
        new Response("%PDF-1.7", {
          headers: { "Content-Type": tiposReporte.pdf },
        }),
      );
    const cliente = crearCliente(
      "https://corporate.example.test",
      undefined,
      fetcher,
    );
    await cliente.iniciar("admin@example.test", "prueba");
    expect((await cliente.reporte("motoristas", "pdf", {})).nombre).toBe(
      "vitago-motoristas.pdf",
    );
    expect(
      new Headers(fetcher.mock.calls[3][1]?.headers).get("Authorization"),
    ).toBe("Bearer nuevo");
    expect(fetcher).toHaveBeenCalledTimes(4);
  });

  it("rechaza HTML, JSON 200 y un formato distinto al solicitado", async () => {
    for (const tipo of ["text/html", "application/json", tiposReporte.xlsx]) {
      const fetcher = vi
        .fn<typeof fetch>()
        .mockResolvedValueOnce(json(tokens))
        .mockResolvedValueOnce(
          new Response("contenido", { headers: { "Content-Type": tipo } }),
        );
      const cliente = crearCliente(
        "https://corporate.example.test",
        undefined,
        fetcher,
      );
      await cliente.iniciar("admin@example.test", "prueba");
      await expect(
        cliente.reporte("motoristas", "pdf", {}),
      ).rejects.toBeInstanceOf(ContratoError);
    }
  });

  it("conserva filename UTF-8 y elimina rutas o extensiones inesperadas", () => {
    expect(
      nombreReporte(
        "attachment; filename=anterior.pdf; filename*=UTF-8''desv%C3%ADos.pdf",
        "pdf",
      ),
    ).toBe("desvíos.pdf");
    expect(
      nombreReporte('attachment; filename="../../reporte.xlsx"', "xlsx"),
    ).toBe("reporte.xlsx");
    expect(nombreReporte('attachment; filename="reporte.html"', "pdf")).toBe(
      "vitago-motoristas.pdf",
    );
    expect(nombreReporte(null, "xlsx")).toBe("vitago-motoristas.xlsx");
    expect(nombreReporte(null, "xlsx", "vitago-servicios")).toBe(
      "vitago-servicios.xlsx",
    );
  });

  it("exige todos los permisos y alcance completo; Network global y Corporate con empresa", () => {
    expect(puedeDescargarReportes(perfil)).toBe(true);
    expect(
      puedeDescargarReportes({
        ...perfil,
        permisos: perfil.permisos.filter(
          (permiso) => permiso !== "evidencia.ver",
        ),
      }),
    ).toBe(false);
    expect(
      puedeDescargarReportes({
        ...perfil,
        roles: perfil.roles.map((rol) => ({
          ...rol,
          tipo_alcance: "SUCURSAL" as const,
        })),
      }),
    ).toBe(false);
    const red = {
      ...perfil,
      empresa: null,
      roles: perfil.roles.map((rol) => ({
        ...rol,
        codigo: "OPERADOR_RED",
        empresa_id: null,
        tipo_alcance: "GLOBAL" as const,
      })),
    };
    expect(puedeDescargarReportes(red)).toBe(true);
    expect(
      puedeDescargarReportes({
        ...red,
        roles: red.roles.map((rol) => ({
          ...rol,
          tipo_alcance: "EMPRESA" as const,
          empresa_id: perfil.empresa.id,
        })),
      }),
    ).toBe(false);
    expect(puedeDescargarReportes({ ...perfil, empresa: null })).toBe(false);
  });
});
