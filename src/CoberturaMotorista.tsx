import { useState } from "react";
import { api, ApiError, ContratoError, consulta, parsear } from "./api";
import { useAuth } from "./auth";
import { motoristaSchema, type Motorista } from "./contratos-admin";
import { Campo } from "./admin-comunes";
import {
  Cargando,
  ErrorCampo,
  ErrorVista,
  Panel,
  useConsulta,
  idErrorCampo,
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
  etiquetaDepartamento = "Departamento de operación",
}: {
  empresa?: string | null;
  valor: ValoresCobertura;
  cambiar: (v: ValoresCobertura) => void;
  error: unknown;
  prefijo: string;
  etiquetaDepartamento?: string;
}) {
  const { perfil } = useAuth();
  const [otroDepartamento, setOtroDepartamento] = useState(false);
  const red = empresa === null || puedeElegirEmpresa(perfil);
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
  const departamentos = new Set(
    sugerencias
      .filter((d) => !red || d.pais_operacion_id === valor.pais)
      .map((d) => d.departamento_operacion),
  );
  if (!otroDepartamento && valor.departamento)
    departamentos.add(valor.departamento);
  const campoDepartamento = "departamento_operacion";
  const idDepartamento = ids[campoDepartamento];
  const idSelector = otroDepartamento
    ? `${idDepartamento}-lista`
    : idDepartamento;
  const idErrorDepartamento = `${idDepartamento}-error`;
  const errorDepartamento = idErrorCampo(
    error,
    campoDepartamento,
    idErrorDepartamento,
  );
  const prefijoOpcion = "departamento:";
  const seleccionDepartamento = otroDepartamento
    ? "otro"
    : valor.departamento
      ? `${prefijoOpcion}${valor.departamento}`
      : "";
  return (
    <>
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
        <div className="campo-departamento">
          <div className="campo-form">
            <label htmlFor={idSelector}>{etiquetaDepartamento}</label>
            <select
              id={idSelector}
              value={seleccionDepartamento}
              onChange={(e) => {
                const opcion = e.target.value;
                const esOtro = opcion === "otro";
                setOtroDepartamento(esOtro);
                cambiar({
                  ...valor,
                  departamento: esOtro
                    ? ""
                    : opcion.slice(prefijoOpcion.length),
                });
              }}
              required
              aria-invalid={!otroDepartamento && Boolean(errorDepartamento)}
              aria-describedby={
                otroDepartamento ? undefined : errorDepartamento
              }
            >
              <option value="" disabled>
                Selecciona el departamento
              </option>
              {[...departamentos].map((nombre) => (
                <option key={nombre} value={`${prefijoOpcion}${nombre}`}>
                  {nombre}
                </option>
              ))}
              <option value="otro">Otro departamento…</option>
            </select>
            {!otroDepartamento && (
              <ErrorCampo
                error={error}
                campo={campoDepartamento}
                id={idErrorDepartamento}
              />
            )}
          </div>
          {otroDepartamento ? (
            <Campo
              nombre={campoDepartamento}
              id={idDepartamento}
              etiqueta="Nombre del departamento"
              value={valor.departamento}
              onChange={(e) =>
                cambiar({ ...valor, departamento: e.target.value })
              }
              maxLength={150}
              required
              error={error}
            />
          ) : (
            <input
              type="hidden"
              name={campoDepartamento}
              value={valor.departamento}
            />
          )}
          {!opciones.cargando &&
            !opciones.error &&
            !departamentos.size &&
            (!red || valor.pais) && (
              <p className="ayuda-form ayuda-cobertura">
                Sin departamentos sugeridos. Elige «Otro departamento» para
                escribirlo.
              </p>
            )}
        </div>
      </div>
      {opciones.cargando && (
        <Cargando texto="Consultando departamentos sugeridos…" />
      )}
      {opciones.error != null && (
        <ErrorVista error={opciones.error} reintentar={opciones.recargar} />
      )}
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
