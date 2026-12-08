import { useState } from "react";
import { ApiError } from "./api";
import { ErrorCampo, idErrorCampo } from "./componentes";

const dias = [
  ["lunes", "Lunes"],
  ["martes", "Martes"],
  ["miercoles", "Miércoles"],
  ["jueves", "Jueves"],
  ["viernes", "Viernes"],
  ["sabado", "Sábado"],
  ["domingo", "Domingo"],
] as const;
const formatoHora = "(?:[01][0-9]|2[0-3]):[0-5][0-9]";
const horaValida = new RegExp(`^${formatoHora}$`);
const tramo = new RegExp(`^(${formatoHora})\\s*-\\s*(${formatoHora})$`);
type Horario = Record<string, unknown> | null | undefined;
type EstadoDia = "sin-horario" | "abierto" | "cerrado" | "conservar";

function horarioDia(horario: Horario, dia: string) {
  const clave =
    Object.keys(horario ?? {}).find(
      (clave) =>
        clave.trim().toLowerCase().normalize("NFD").replace(/\p{M}/gu, "") ===
        dia,
    ) ?? dia;
  const valor = horario?.[clave];
  const texto = typeof valor === "string" ? valor.trim() : "";
  const rango = tramo.exec(texto);
  if (rango)
    return {
      clave,
      estado: "abierto",
      desde: rango[1],
      hasta: rango[2],
    } as const;
  if (texto.toLowerCase() === "cerrado")
    return { clave, estado: "cerrado" } as const;
  return {
    clave,
    estado: valor === undefined ? "sin-horario" : "conservar",
  } as const;
}

export function leerHorarioAtencion(datos: FormData, actual: Horario) {
  const horario = { ...actual };
  let cambio = false;
  for (const [dia, nombre] of dias) {
    const prefijo = `horario-${dia}`;
    const estado = datos.get(`${prefijo}-estado`);
    const anterior = horarioDia(actual, dia);
    if (estado === null || estado === "conservar") continue;
    if (estado === "abierto") {
      const desde = String(datos.get(`${prefijo}-desde`) ?? "");
      const hasta = String(datos.get(`${prefijo}-hasta`) ?? "");
      if (!horaValida.test(desde) || !horaValida.test(hasta)) {
        throw new ApiError(400, {
          horario_atencion: [
            `Completa la apertura y el cierre del ${nombre.toLowerCase()}.`,
          ],
        });
      }
      if (
        anterior.estado === "abierto" &&
        anterior.desde === desde &&
        anterior.hasta === hasta
      )
        continue;
      horario[anterior.clave] = `${desde}-${hasta}`;
    } else if (estado === "cerrado" && anterior.estado !== "cerrado") {
      horario[anterior.clave] = "cerrado";
    } else if (estado === "sin-horario" && anterior.estado !== "sin-horario") {
      delete horario[anterior.clave];
    } else {
      continue;
    }
    cambio = true;
  }
  if (!cambio) return undefined;
  return Object.keys(horario).length ? horario : null;
}

function FilaHorario({
  dia,
  nombre,
  horario,
}: {
  dia: string;
  nombre: string;
  horario: Horario;
}) {
  const inicial = horarioDia(horario, dia);
  const [estado, setEstado] = useState<EstadoDia>(inicial.estado);
  const abierto = estado === "abierto";
  const prefijo = `horario-${dia}`;
  return (
    <div className="horario-dia" role="group" aria-label={nombre}>
      <label className="campo-form">
        {nombre}
        <select
          name={`${prefijo}-estado`}
          value={estado}
          onChange={(e) => setEstado(e.target.value as EstadoDia)}
        >
          <option value="sin-horario">Sin horario</option>
          <option value="abierto">Abierto</option>
          <option value="cerrado">Cerrado</option>
          {inicial.estado === "conservar" && (
            <option value="conservar">Horario registrado</option>
          )}
        </select>
      </label>
      <div className="horario-horas" hidden={!abierto}>
        <label className="campo-form">
          Apertura
          <input
            type="time"
            name={`${prefijo}-desde`}
            defaultValue={inicial.estado === "abierto" ? inicial.desde : ""}
            disabled={!abierto}
            required
          />
        </label>
        <label className="campo-form">
          Cierre
          <input
            type="time"
            name={`${prefijo}-hasta`}
            defaultValue={inicial.estado === "abierto" ? inicial.hasta : ""}
            disabled={!abierto}
            required
          />
        </label>
      </div>
    </div>
  );
}

export function HorarioAtencion({
  id,
  horario,
  error,
}: {
  id: string;
  horario: Horario;
  error: unknown;
}) {
  return (
    <fieldset
      className="horario-atencion"
      id={id}
      tabIndex={-1}
      aria-describedby={idErrorCampo(error, "horario_atencion", `${id}-error`)}
    >
      <legend>Horario de atención</legend>
      <div className="horario-dias">
        {dias.map(([dia, nombre]) => (
          <FilaHorario key={dia} dia={dia} nombre={nombre} horario={horario} />
        ))}
      </div>
      <ErrorCampo error={error} campo="horario_atencion" id={`${id}-error`} />
    </fieldset>
  );
}
