import { expect, it } from "vitest";
import {
  notificacionSchema,
  rutaAviso,
  sinAvisosDuplicados,
  DESVIACION_RUTA,
} from "../src/notificaciones";
const aviso = notificacionSchema.parse({
  id: "92566b94-d543-4b61-bc17-bf63a8aa3b58",
  tipo: DESVIACION_RUTA,
  titulo: "Desvío detectado",
  mensaje: "Revisar ruta.",
  solicitud_id: "c1901dbb-f48b-4ec7-836e-a69f9e47abca",
  ruta: "/solicitudes/c1901dbb-f48b-4ec7-836e-a69f9e47abca",
  leida: false,
  leida_en: null,
  creado_en: "2026-11-03T11:00:00-06:00",
});
it("acepta el nuevo desvío y solo navega hacia la solicitud correspondiente", () => {
  expect(aviso.tipo).toBe(DESVIACION_RUTA);
  expect(rutaAviso(aviso)).toBe(aviso.ruta);
  expect(
    rutaAviso({ ...aviso, ruta: "https://ajeno.example.test" }),
  ).toBeUndefined();
  expect(rutaAviso({ ...aviso, ruta: "/solicitudes/otro" })).toBeUndefined();
});
it("deduplica por ID sin acumular avisos ni interpretar leída como cierre del desvío", () => {
  expect(sinAvisosDuplicados([aviso, { ...aviso, leida: true }])).toEqual([
    { ...aviso, leida: true },
  ]);
  expect("finalizada_en" in aviso).toBe(false);
  expect(sinAvisosDuplicados([])).toEqual([]);
});
