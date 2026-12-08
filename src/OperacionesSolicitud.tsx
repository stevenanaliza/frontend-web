import { useEffect, useRef, useState, type ReactNode } from "react";
import type { z } from "zod";
import { useAuth } from "./auth";
import { api, ApiError, parsear } from "./api";
import { detalleSolicitudSchema, motoristaSchema } from "./contratos-admin";
import { cantidad, leerOrdenes, numeroOrdenes, validarCarga } from "./carga";
import { Campo } from "./admin-comunes";
import { Etiqueta, Panel, fechaHora, numero } from "./componentes";
import { Formulario, SelectorRemoto, useOperacion } from "./formularios";
import { puedeElegirEmpresa } from "./permisos";

type Solicitud = z.infer<typeof detalleSolicitudSchema>;
const estadosAntesDeRecoger = [
  "PENDING",
  "ASSIGNED",
  "GOING_TO_PICKUP",
  "AT_PICKUP",
];

export function OperacionesSolicitud({
  solicitud,
  actualizada,
}: {
  solicitud: Solicitud;
  actualizada: () => void;
}) {
  const { perfil } = useAuth();
  const [accion, setAccion] = useState("");
  const formulario = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (accion) formulario.current?.focus();
  }, [accion]);
  const terminal = [
    "DELIVERED",
    "CANCELLED",
    "PICKUP_FAILED",
    "DELIVERY_FAILED",
  ].includes(solicitud.estado);
  const antesRecoger = estadosAntesDeRecoger.includes(solicitud.estado);
  const cargaConocida =
    solicitud.cantidad_tubos !== null && solicitud.cantidad_frascos != null;
  const asignar =
    cargaConocida &&
    ["PENDING", "ASSIGNED"].includes(solicitud.estado) &&
    perfil?.permisos.includes(
      solicitud.repartidor_asignado_id
        ? "solicitud.reasignar"
        : "solicitud.asignar",
    );
  const carga =
    solicitud.puede_editar_carga ??
    (!terminal &&
      (antesRecoger || !cargaConocida) &&
      Boolean(perfil?.permisos.includes("solicitud.asignar")));
  const cancelar =
    antesRecoger && perfil?.permisos.includes("solicitud.cancelar");
  const diagnostico = solicitud.diagnostico_asignacion;
  const cargaPendiente = diagnostico?.codigo === "CANTIDADES_PENDIENTES";
  const sugerida =
    cargaPendiente && carga
      ? "carga"
      : asignar && (diagnostico?.motoristas_elegibles ?? 0) > 0
        ? "asignar"
        : null;
  const botonAsignar = asignar && (
    <button
      type="button"
      className="boton primario"
      onClick={() => setAccion("asignar")}
    >
      {solicitud.repartidor_asignado_id
        ? "Reasignar motorista"
        : "Asignar motorista"}
    </button>
  );
  const botonCarga = carga && (
    <button
      type="button"
      className={`boton ${sugerida === "carga" ? "primario" : "secundario"}`}
      onClick={() => setAccion("carga")}
    >
      Editar carga
    </button>
  );
  const asignarEnAcciones = sugerida !== "asignar" && botonAsignar;
  const cargaEnAcciones = sugerida !== "carga" && botonCarga;
  return (
    <>
      {diagnostico && (
        <DiagnosticoAsignacion
          datos={diagnostico}
          accion={
            sugerida === "carga"
              ? botonCarga
              : sugerida === "asignar"
                ? botonAsignar
                : null
          }
        />
      )}
      {!terminal && !cargaConocida && !cargaPendiente && (
        <p className="aviso" role="status">
          {carga
            ? "Completa las cantidades no registradas antes de asignar un motorista."
            : "La solicitud tiene cantidades pendientes de registrar."}
        </p>
      )}
      {(asignarEnAcciones || cargaEnAcciones || cancelar) && (
        <div className="acciones separacion-panel">
          {asignarEnAcciones}
          {cargaEnAcciones}
          {cancelar && (
            <button
              className="boton secundario"
              onClick={() => setAccion("cancelar")}
            >
              Cancelar solicitud
            </button>
          )}
        </div>
      )}
      {accion && (
        <div ref={formulario} tabIndex={-1}>
          <Operacion
            key={`${solicitud.id}:${accion}`}
            accion={accion}
            solicitud={solicitud}
            cerrar={() => setAccion("")}
            guardado={() => {
              setAccion("");
              actualizada();
            }}
          />
        </div>
      )}
    </>
  );
}

function DiagnosticoAsignacion({
  datos,
  accion,
}: {
  datos: NonNullable<Solicitud["diagnostico_asignacion"]>;
  accion: ReactNode;
}) {
  return (
    <Panel
      titulo="Diagnóstico de asignación"
      extra={
        <Etiqueta>
          {datos.modo === "AUTOMATICA"
            ? "Asignación automática"
            : "Asignación manual"}
        </Etiqueta>
      }
    >
      <div className="panel-interior">
        <strong>{datos.mensaje}</strong>
        {accion && (
          <div className="acciones acciones-diagnostico">{accion}</div>
        )}
        <dl className="definiciones">
          <div>
            <dt>Motoristas elegibles</dt>
            <dd>{numero(datos.motoristas_elegibles)}</dd>
          </div>
          <div>
            <dt>Consultado (UTC)</dt>
            <dd>{fechaHora(datos.consultado_en, "UTC")}</dd>
          </div>
        </dl>
        {datos.motivos.length > 0 && (
          <dl className="definiciones">
            {datos.motivos.map((motivo) => (
              <div key={motivo.codigo}>
                <dt>{motivo.mensaje}</dt>
                <dd>
                  {numero(motivo.motoristas)}{" "}
                  {motivo.motoristas === 1 ? "motorista" : "motoristas"}
                </dd>
              </div>
            ))}
          </dl>
        )}
      </div>
    </Panel>
  );
}

function Operacion({
  accion,
  solicitud,
  cerrar,
  guardado,
}: {
  accion: string;
  solicitud: Solicitud;
  cerrar: () => void;
  guardado: () => void;
}) {
  const [motorista, setMotorista] = useState("");
  const { perfil } = useAuth();
  const red = puedeElegirEmpresa(perfil);
  const operacion = useOperacion();
  const antesRecoger = estadosAntesDeRecoger.includes(solicitud.estado);
  const titulo =
    accion === "asignar"
      ? solicitud.repartidor_asignado_id
        ? "Reasignar motorista"
        : "Asignar motorista"
      : accion === "carga"
        ? "Actualizar carga"
        : "Cancelar solicitud";
  return (
    <Formulario
      titulo={titulo}
      operacion={operacion}
      cancelar={cerrar}
      textoGuardar={
        accion === "cancelar"
          ? "Confirmar cancelación"
          : accion === "asignar"
            ? "Confirmar asignación"
            : "Guardar carga"
      }
      enviar={async (datos) => {
        const motivo = String(datos.get("motivo")).trim();
        if (!motivo)
          throw new ApiError(400, {
            motivo: ["Escribe el motivo de la operación."],
          });
        let ruta = `/api/v1/solicitudes/${encodeURIComponent(solicitud.id)}/`;
        let cuerpo: Record<string, unknown> = { motivo };
        let metodo = "POST";
        if (accion === "asignar") {
          if (!motorista)
            throw new ApiError(400, {
              repartidor_id: ["Selecciona un motorista disponible."],
            });
          ruta += "asignaciones/";
          cuerpo.repartidor_id = motorista;
        } else if (accion === "carga") {
          ruta += "carga/";
          metodo = "PATCH";
          const ordenes = leerOrdenes(datos.get("cantidad_ordenes"));
          if (ordenes !== undefined && ordenes !== solicitud.cantidad_ordenes)
            cuerpo.cantidad_ordenes = ordenes;
          const tubos = datos.get("cantidad_tubos");
          const frascos = datos.get("cantidad_frascos");
          const nuevas = {
            cantidad_tubos: tubos ? Number(tubos) : solicitud.cantidad_tubos,
            cantidad_frascos: frascos
              ? Number(frascos)
              : solicitud.cantidad_frascos,
          };
          const modificadas = (
            ["cantidad_tubos", "cantidad_frascos"] as const
          ).filter((campo) => nuevas[campo] !== solicitud[campo]);
          if (modificadas.length) {
            const cantidades = validarCarga(
              nuevas.cantidad_tubos,
              nuevas.cantidad_frascos,
            );
            for (const campo of modificadas) cuerpo[campo] = cantidades[campo];
          }
          if (Object.keys(cuerpo).length === 1)
            throw new ApiError(400, {
              detail: "Modifica al menos una cantidad antes de guardar.",
            });
        } else {
          ruta += "transiciones/";
          cuerpo.estado_destino = "CANCELLED";
        }
        parsear(
          detalleSolicitudSchema,
          await api.solicitar(ruta, {
            method: metodo,
            body: JSON.stringify(cuerpo),
          }),
        );
        guardado();
      }}
    >
      {accion === "asignar" && (
        <>
          <p className="ayuda-form">
            Se consultan los candidatos para la recolección y la carga real de
            esta solicitud. La asignación revalida país, departamento, GPS,
            jornada, cupo y prioridad en el servidor. Los perfiles sin cobertura
            configurada no pueden recibir solicitudes nuevas.
          </p>
          <SelectorRemoto
            ruta="/api/v1/repartidores/disponibles/"
            schema={motoristaSchema}
            filtros={{
              solicitud_id: solicitud.id,
            }}
            nombre="repartidor_id"
            etiqueta="Motoristas disponibles"
            valor={motorista}
            cambiar={(id) => setMotorista(id)}
            describir={(m) =>
              `${m.usuario.nombres} ${m.usuario.apellidos} · ${m.departamento_operacion ?? "Departamento no informado"} · ${m.tubos_disponibles} tubos y ${cantidad(m.frascos_disponibles)} frascos disponibles`
            }
            permitido={(m) =>
              m.puede_recibir_solicitudes &&
              m.cobertura_configurada === true &&
              Boolean(
                m.pais_operacion_id && m.departamento_operacion?.trim(),
              ) &&
              (red
                ? m.empresa_id === null
                : m.empresa_id === solicitud.empresa_id) &&
              m.id !== solicitud.repartidor_asignado_id
            }
            error={operacion.error}
          />
        </>
      )}
      {accion === "carga" && (
        <>
          <p className="ayuda-form">
            {antesRecoger
              ? "Corrige las órdenes, los tubos o los frascos e indica el motivo."
              : "Completa las cantidades pendientes con el conteo confirmado."}
          </p>
          <div className="form-grid">
            {antesRecoger ? (
              <Campo
                nombre="cantidad_ordenes"
                etiqueta="Número de órdenes"
                type="number"
                min={1}
                max={2147483647}
                step={1}
                defaultValue={solicitud.cantidad_ordenes ?? ""}
                error={operacion.error}
              />
            ) : (
              <p>
                Número de órdenes: {numeroOrdenes(solicitud.cantidad_ordenes)}
              </p>
            )}
            {(["tubos", "frascos"] as const).map((tipo) => {
              const valor = solicitud[`cantidad_${tipo}`];
              const editable = antesRecoger || valor == null;
              return editable ? (
                <Campo
                  key={tipo}
                  nombre={`cantidad_${tipo}`}
                  etiqueta={`Cantidad de ${tipo}`}
                  type="number"
                  min={0}
                  max={2147483647}
                  step={1}
                  defaultValue={valor ?? ""}
                  required={!antesRecoger}
                  error={operacion.error}
                />
              ) : (
                <p key={tipo}>
                  Cantidad de {tipo}: {cantidad(valor)} · Ya recogida
                </p>
              );
            })}
          </div>
        </>
      )}
      <Campo
        nombre="motivo"
        etiqueta="Motivo"
        required
        error={operacion.error}
      />
      {accion === "cancelar" && (
        <label className="confirmacion">
          <input type="checkbox" required />
          Confirmo la cancelación de la solicitud {solicitud.numero}.
        </label>
      )}
    </Formulario>
  );
}
