import { expect, it } from "vitest";
import { motoristaSchema } from "../src/contratos-admin";
import {
  departamentosSchema,
  entradaCobertura,
  puedeAdministrarCobertura,
  textoCobertura,
} from "../src/cobertura";
import { motorista, perfil } from "./fixtures";
const pais = "6e143abc-1ab5-4420-8534-3ad62823135a";
it("conserva cobertura de 0.51 y distingue datos ausentes de un perfil pendiente", () => {
  const actual = motoristaSchema.parse({
    ...motorista,
    pais_operacion_id: pais,
    departamento_operacion: "Cortés",
    cobertura_configurada: true,
  });
  expect(textoCobertura(actual)).toBe("Cortés");
  const {
    pais_operacion_id,
    departamento_operacion,
    cobertura_configurada,
    ...anterior
  } = actual;
  expect(textoCobertura(motoristaSchema.parse(anterior))).toBe(
    "Sin información de cobertura",
  );
  expect(
    textoCobertura({
      ...actual,
      pais_operacion_id: null,
      departamento_operacion: "",
      cobertura_configurada: false,
    }),
  ).toBe("Departamento pendiente");
});
it("Corporate omite el país del PATCH y conserva el texto para normalización del servidor", () => {
  const resultado = entradaCobertura(false, "pais-ajeno", "  Cortes  ");
  expect(resultado.success && resultado.data).toEqual({
    departamento_operacion: "Cortes",
  });
});
it("Network exige UUID de país, departamento no vacío y longitud máxima", () => {
  expect(entradaCobertura(true, pais, "Cortés").success).toBe(true);
  expect(entradaCobertura(true, "", "Cortés").success).toBe(false);
  expect(entradaCobertura(true, pais, "   ").success).toBe(false);
  expect(entradaCobertura(false, "", "a".repeat(151)).success).toBe(false);
});
it("las sugerencias aceptan catálogo vacío y no reemplazan el texto por un valor geográfico inventado", () => {
  expect(departamentosSchema.parse({ departamentos: [] })).toEqual({
    departamentos: [],
  });
  expect(
    departamentosSchema.parse({
      departamentos: [
        {
          pais_operacion_id: pais,
          pais_nombre: "Honduras",
          departamento_operacion: "Cortés",
        },
      ],
    }).departamentos[0].departamento_operacion,
  ).toBe("Cortés");
});
it("administrar cobertura requiere permiso y alcance de empresa propia o Network global", () => {
  expect(puedeAdministrarCobertura(perfil, perfil.empresa.id)).toBe(true);
  expect(puedeAdministrarCobertura(perfil, "otra")).toBe(false);
  expect(
    puedeAdministrarCobertura(
      {
        ...perfil,
        roles: perfil.roles.map((r) => ({
          ...r,
          tipo_alcance: "SUCURSAL" as const,
        })),
      },
      perfil.empresa.id,
    ),
  ).toBe(false);
  expect(
    puedeAdministrarCobertura({ ...perfil, permisos: [] }, perfil.empresa.id),
  ).toBe(false);
  const red = {
    ...perfil,
    empresa: null,
    roles: perfil.roles.map((r) => ({
      ...r,
      codigo: "OPERADOR_RED",
      tipo_alcance: "GLOBAL" as const,
      empresa_id: null,
    })),
  };
  expect(puedeAdministrarCobertura(red, null)).toBe(true);
  expect(puedeAdministrarCobertura(red, perfil.empresa.id)).toBe(false);
  expect(
    puedeAdministrarCobertura(
      {
        ...red,
        roles: red.roles.map((r) => ({
          ...r,
          tipo_alcance: "EMPRESA" as const,
        })),
      },
      null,
    ),
  ).toBe(false);
});
