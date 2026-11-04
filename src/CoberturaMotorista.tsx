import { useState } from "react";
import { api, ApiError, ContratoError, consulta, parsear } from "./api";
import { useAuth } from "./auth";
import { motoristaSchema, type Motorista } from "./contratos-admin";
import { Campo } from "./admin-comunes";
import {
  Cargando,
  ErrorVista,
  Panel,
  useConsulta,
  invalidarConsultasMotoristas,
} from "./componentes";
import { Formulario, useOperacion } from "./formularios";
import { puedeElegirEmpresa } from "./permisos";
import {
  departamentosSchema,
  entradaCobertura,
  puedeAdministrarCobertura,
} from "./cobertura";

export type ValoresCobertura = { pais: string; departamento: string };
export const idsCobertura = (prefijo: string) => ({
  pais_operacion_id: `${prefijo}-pais`,
  departamento_operacion: `${prefijo}-departamento`,
});
export function cuerpoCobertura(red: boolean, valores: ValoresCobertura) {
  const r = entradaCobertura(red, valores.pais, valores.departamento);
  if (!r.success)
    throw new ApiError(
      400,
      Object.fromEntries(
        r.error.issues.map((i) => [
          String(i.path[0]),
          [
            i.path[0] === "pais_operacion_id"
              ? "Selecciona o escribe un ID de país válido."
              : "Escribe un departamento de hasta 150 caracteres.",
          ],
        ]),
      ),
    );
  return r.data;
}
export function CamposCobertura({
  empresa,
  valor,
  cambiar,
  error,
  prefijo,
}: {
  empresa?: string | null;
  valor: ValoresCobertura;
  cambiar: (v: ValoresCobertura) => void;
  error: unknown;
  prefijo: string;
}) {
  const { perfil } = useAuth();
  const red = puedeElegirEmpresa(perfil);
  const permitido = puedeAdministrarCobertura(perfil, empresa);
  const ruta = `/api/v1/repartidores/departamentos/${consulta(red ? {} : { empresa_id: empresa ?? perfil?.empresa?.id ?? "" })}`;
  const opciones = useConsulta(
    async (signal) =>
      permitido
        ? parsear(departamentosSchema, await api.solicitar(ruta, { signal }))
        : null,
    `${ruta}:${permitido}`,
  );
  const sugerencias = opciones.datos?.departamentos ?? [];
  const paises = [
    ...new Map(
      sugerencias.map((d) => [d.pais_operacion_id, d.pais_nombre]),
    ).entries(),
  ];
  const ids = idsCobertura(prefijo);
  return (
    <>
      <p className="ayuda-form">
        {red
          ? "Cobertura de la flota compartida de Network."
          : "El país se obtiene de tu empresa."}{" "}
        El departamento debe coincidir con los orígenes que atenderá. Las
        sugerencias no son un catálogo nacional completo; puedes escribir otro
        departamento.
      </p>
      {opciones.cargando && (
        <Cargando texto="Consultando departamentos sugeridos…" />
      )}
      {opciones.error != null && (
        <>
          <p className="ayuda-form">
            No se pudieron consultar las sugerencias. Puedes escribir la
            cobertura y Django la validará al guardar.
          </p>
          <ErrorVista error={opciones.error} reintentar={opciones.recargar} />
        </>
      )}
      {!opciones.cargando && !opciones.error && !sugerencias.length && (
        <p className="ayuda-form">
          Sin departamentos sugeridos. Introduce la cobertura manualmente.
        </p>
      )}
      <div className="form-grid">
        {red && (
          <>
            <Campo
              nombre="pais_operacion_id"
              id={ids.pais_operacion_id}
              etiqueta="País de operación (ID)"
              list={`${prefijo}-paises`}
              value={valor.pais}
              onChange={(e) => cambiar({ ...valor, pais: e.target.value })}
              pattern="[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}"
              required
              error={error}
            />
            <datalist id={`${prefijo}-paises`}>
              {paises.map(([id, nombre]) => (
                <option key={id} value={id} label={nombre} />
              ))}
            </datalist>
          </>
        )}
        <Campo
          nombre="departamento_operacion"
          id={ids.departamento_operacion}
          etiqueta="Departamento de operación"
          list={`${prefijo}-departamentos`}
          value={valor.departamento}
          onChange={(e) => cambiar({ ...valor, departamento: e.target.value })}
          maxLength={150}
          required
          error={error}
        />
        <datalist id={`${prefijo}-departamentos`}>
          {sugerencias
            .filter((d) => !red || d.pais_operacion_id === valor.pais)
            .map((d) => (
              <option
                key={`${d.pais_operacion_id}:${d.departamento_operacion}`}
                value={d.departamento_operacion}
                label={d.pais_nombre}
              />
            ))}
        </datalist>
      </div>
    </>
  );
}

export function EditarCobertura({
  motorista,
  cerrar,
  guardada,
}: {
  motorista: Motorista;
  cerrar: () => void;
  guardada: () => void;
}) {
  const { perfil } = useAuth();
  const red = puedeElegirEmpresa(perfil);
  const [valor, setValor] = useState<ValoresCobertura>({
    pais: motorista.pais_operacion_id ?? "",
    departamento: motorista.departamento_operacion ?? "",
  });
  const operacion = useOperacion();
  const prefijo = `cobertura-${motorista.id}`;
  if (!puedeAdministrarCobertura(perfil, motorista.empresa_id)) return null;
  if (motorista.solicitudes_activas > 0)
    return (
      <Panel titulo="Cobertura de operación">
        <p className="panel-nota">
          Debe finalizar o reasignar sus servicios activos antes de cambiar el
          departamento.
        </p>
        <div className="acciones-form">
          <button className="boton secundario" onClick={cerrar}>
            Cerrar cobertura
          </button>
        </div>
      </Panel>
    );
  return (
    <Formulario
      titulo={`Configurar departamento de ${motorista.usuario.nombres} ${motorista.usuario.apellidos}`}
      operacion={operacion}
      cancelar={cerrar}
      textoGuardar="Guardar cobertura"
      camposIds={idsCobertura(prefijo)}
      enviar={async (datos) => {
        const motivo = String(datos.get("motivo") ?? "").trim();
        if (!motivo || motivo.length > 1000)
          throw new ApiError(400, {
            motivo: ["Escribe un motivo de hasta 1000 caracteres."],
          });
        const cuerpo = cuerpoCobertura(red, valor);
        const resultado = parsear(
          motoristaSchema,
          await api.solicitar(
            `/api/v1/repartidores/${encodeURIComponent(motorista.id)}/cobertura/`,
            { method: "PATCH", body: JSON.stringify({ ...cuerpo, motivo }) },
          ),
        );
        if (
          resultado.id !== motorista.id ||
          resultado.empresa_id !== motorista.empresa_id
        )
          throw new ContratoError(["motorista de cobertura"]);
        invalidarConsultasMotoristas();
        guardada();
      }}
    >
      <CamposCobertura
        empresa={motorista.empresa_id}
        valor={valor}
        cambiar={setValor}
        error={operacion.error}
        prefijo={prefijo}
      />
      <Campo
        nombre="motivo"
        etiqueta="Motivo del cambio de cobertura"
        maxLength={1000}
        required
        error={operacion.error}
      />
      <p className="ayuda-form">
        La cobertura no garantiza asignación: también se revalidan jornada,
        estado, almuerzo y cupos. Los cambios sin efecto son rechazados por el
        servidor.
      </p>
    </Formulario>
  );
}
