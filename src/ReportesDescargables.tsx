import { useEffect, useRef, useState, type FormEvent } from "react";
import { Download } from "lucide-react";
import { api } from "./api";
import { useAuth } from "./auth";
import { ErrorCampo, ErrorVista, Panel, idErrorCampo } from "./componentes";
import { puedeDescargarReportes, puedeElegirEmpresa } from "./permisos";
import { useEsperaReintento } from "./useEsperaReintento";
import type { FormatoReporte, TipoReporte } from "./archivos-reporte";
import "./reportes.css";

type FormularioReporteProps = {
  tipo: TipoReporte;
  empresaId?: string;
  alcance: string;
};

function FormularioReporte({
  tipo,
  empresaId,
  alcance,
}: FormularioReporteProps) {
  const esResumen = tipo === "motoristas";
  const prefijo = esResumen ? "resumen-motoristas" : "servicios-diarios";
  const [formato, setFormato] = useState<FormatoReporte>("xlsx");
  const [periodo, setPeriodo] = useState<"MENSUAL" | "QUINCENAL">("MENSUAL");
  const [error, setError] = useState<unknown>(null);
  const [ocupado, setOcupado] = useState(false);
  const [nombre, setNombre] = useState("");
  const control = useRef<AbortController | null>(null);
  const resumenError = useRef<HTMLDivElement>(null);
  const urlArchivo = useRef<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const espera = useEsperaReintento(error);

  function liberar() {
    clearTimeout(timer.current);
    if (urlArchivo.current) URL.revokeObjectURL(urlArchivo.current);
    urlArchivo.current = null;
  }

  useEffect(
    () => () => {
      control.current?.abort();
      liberar();
    },
    [],
  );

  async function descargar(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (control.current || espera) return;
    const form = new FormData(event.currentTarget);
    const filtros: Record<string, string> = {};
    const campos = esResumen
      ? ["periodo", "mes", "quincena", "repartidor_id", "activo"]
      : ["fecha", "repartidor_id", "activo"];
    for (const campo of campos) {
      const valor = String(form.get(campo) ?? "").trim();
      if (valor) filtros[campo] = valor;
    }
    if (esResumen && filtros.periodo === "MENSUAL") delete filtros.quincena;
    if (empresaId) filtros.empresa_id = empresaId;

    const controller = new AbortController();
    control.current = controller;
    setOcupado(true);
    setError(null);
    setNombre("");
    liberar();
    try {
      const archivo = await api.reporte(
        tipo,
        formato,
        filtros,
        controller.signal,
      );
      if (controller.signal.aborted) return;
      const url = URL.createObjectURL(archivo.blob);
      urlArchivo.current = url;
      const enlace = document.createElement("a");
      enlace.href = url;
      enlace.download = archivo.nombre;
      document.body.append(enlace);
      try {
        enlace.click();
      } finally {
        enlace.remove();
      }
      setNombre(archivo.nombre);
      timer.current = setTimeout(liberar, 1000);
    } catch (fallo) {
      if (!controller.signal.aborted) {
        setError(fallo);
        requestAnimationFrame(() => resumenError.current?.focus());
      }
    } finally {
      if (!controller.signal.aborted) {
        control.current = null;
        setOcupado(false);
      }
    }
  }

  const camposIds = {
    formato: `${prefijo}-formato`,
    periodo: `${prefijo}-periodo`,
    mes: `${prefijo}-mes`,
    quincena: `${prefijo}-quincena`,
    fecha: `${prefijo}-fecha`,
    activo: `${prefijo}-activo`,
    repartidor_id: `${prefijo}-repartidor`,
    empresa_id: `${prefijo}-alcance`,
  };

  return (
    <section className="reporte-bloque" aria-labelledby={`${prefijo}-titulo`}>
      <header className="reporte-bloque-encabezado">
        <div>
          <p className="reporte-bloque-sobrelinea">
            {esResumen ? "Flota y resultados" : "Operación del día"}
          </p>
          <h3 id={`${prefijo}-titulo`}>
            {esResumen
              ? "Resumen de motoristas"
              : "Servicios diarios asignados"}
          </h3>
        </div>
        <p className="ayuda-form">
          {esResumen
            ? "Una fila por motorista, consolidada por mes o quincena."
            : "Un registro por segmento de asignación en la fecha elegida."}
        </p>
      </header>

      <form onSubmit={(event) => void descargar(event)} aria-busy={ocupado}>
        {error != null && (
          <div ref={resumenError} tabIndex={-1}>
            <ErrorVista error={error} camposIds={camposIds} />
          </div>
        )}
        <fieldset disabled={ocupado} className="reportes-campos">
          <legend className="sr-only">
            {esResumen
              ? "Filtros del resumen de motoristas"
              : "Filtros del reporte de servicios diarios"}
          </legend>

          <label htmlFor={`${prefijo}-formato`}>
            Formato
            <select
              id={`${prefijo}-formato`}
              name="formato"
              value={formato}
              onChange={(event) =>
                setFormato(event.target.value as FormatoReporte)
              }
              aria-describedby={idErrorCampo(
                error,
                "formato",
                `${prefijo}-formato-error`,
              )}
              aria-invalid={
                Boolean(idErrorCampo(error, "formato")) || undefined
              }
            >
              <option value="xlsx">Excel (.xlsx)</option>
              <option value="pdf">PDF</option>
            </select>
            <ErrorCampo
              error={error}
              campo="formato"
              id={`${prefijo}-formato-error`}
            />
          </label>

          {esResumen ? (
            <>
              <label htmlFor={`${prefijo}-periodo`}>
                Período
                <select
                  id={`${prefijo}-periodo`}
                  name="periodo"
                  value={periodo}
                  onChange={(event) =>
                    setPeriodo(event.target.value as "MENSUAL" | "QUINCENAL")
                  }
                  required
                  aria-describedby={idErrorCampo(error, "periodo")}
                  aria-invalid={
                    Boolean(idErrorCampo(error, "periodo")) || undefined
                  }
                >
                  <option value="MENSUAL">Mensual</option>
                  <option value="QUINCENAL">Quincenal</option>
                </select>
                <ErrorCampo error={error} campo="periodo" />
              </label>
              <label htmlFor={`${prefijo}-mes`}>
                Mes y año
                <input
                  id={`${prefijo}-mes`}
                  name="mes"
                  type="month"
                  max="9999-11"
                  required
                  aria-describedby={idErrorCampo(error, "mes")}
                  aria-invalid={
                    Boolean(idErrorCampo(error, "mes")) || undefined
                  }
                />
                <ErrorCampo error={error} campo="mes" />
              </label>
              {periodo === "QUINCENAL" && (
                <label htmlFor={`${prefijo}-quincena`}>
                  Quincena
                  <select
                    id={`${prefijo}-quincena`}
                    name="quincena"
                    defaultValue="1"
                    required
                    aria-describedby={idErrorCampo(error, "quincena")}
                    aria-invalid={
                      Boolean(idErrorCampo(error, "quincena")) || undefined
                    }
                  >
                    <option value="1">Primera (días 1–15)</option>
                    <option value="2">Segunda (día 16 al cierre)</option>
                  </select>
                  <ErrorCampo error={error} campo="quincena" />
                </label>
              )}
            </>
          ) : (
            <label htmlFor={`${prefijo}-fecha`}>
              Día de los servicios
              <input
                id={`${prefijo}-fecha`}
                name="fecha"
                type="date"
                max="9999-12-30"
                required
                aria-describedby={idErrorCampo(error, "fecha")}
                aria-invalid={
                  Boolean(idErrorCampo(error, "fecha")) || undefined
                }
              />
              <ErrorCampo error={error} campo="fecha" />
            </label>
          )}

          <label htmlFor={`${prefijo}-activo`}>
            Motoristas incluidos
            <select
              id={`${prefijo}-activo`}
              name="activo"
              defaultValue=""
              aria-describedby={idErrorCampo(
                error,
                "activo",
                `${prefijo}-activo-error`,
              )}
              aria-invalid={Boolean(idErrorCampo(error, "activo")) || undefined}
            >
              <option value="">Todos, incluidos inactivos</option>
              <option value="true">Solo activos</option>
              <option value="false">Solo inactivos</option>
            </select>
            <ErrorCampo
              error={error}
              campo="activo"
              id={`${prefijo}-activo-error`}
            />
          </label>

          <label htmlFor={`${prefijo}-repartidor`}>
            Motorista específico (UUID opcional)
            <input
              id={`${prefijo}-repartidor`}
              name="repartidor_id"
              placeholder="Todos los autorizados"
              pattern="[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}"
              title="Introduce un UUID válido"
              aria-describedby={idErrorCampo(
                error,
                "repartidor_id",
                `${prefijo}-repartidor-error`,
              )}
              aria-invalid={
                Boolean(idErrorCampo(error, "repartidor_id")) || undefined
              }
            />
            <ErrorCampo
              error={error}
              campo="repartidor_id"
              id={`${prefijo}-repartidor-error`}
            />
          </label>
        </fieldset>

        <div className="reportes-acciones">
          <button
            type="submit"
            className="boton primario"
            disabled={ocupado || espera > 0}
          >
            <Download size={17} aria-hidden="true" />
            {ocupado
              ? "Preparando archivo…"
              : esResumen
                ? "Descargar resumen"
                : "Descargar servicios"}
          </button>
          <span id={`${prefijo}-alcance`} className="ayuda-form" tabIndex={-1}>
            {alcance}
          </span>
        </div>
        {nombre && (
          <p className="reporte-descarga-estado" role="status">
            Descarga preparada: {nombre}
          </p>
        )}
      </form>
    </section>
  );
}

export function ReportesDescargables() {
  const { perfil } = useAuth();
  if (!perfil || !puedeDescargarReportes(perfil)) return null;

  const esNetwork = puedeElegirEmpresa(perfil);
  const empresaId = esNetwork ? undefined : perfil.empresa?.id;
  const alcance = esNetwork
    ? "Todas las empresas autorizadas de Network."
    : `Solo ${perfil.empresa?.nombre ?? "la empresa autorizada"}.`;

  return (
    <Panel titulo="Reportes administrativos" className="reportes-descarga">
      <p className="reportes-introduccion">
        Descarga información operativa en Excel o PDF. Los archivos incluyen el
        resultado completo de tu alcance, aunque las tablas de pantalla estén
        paginadas.
      </p>
      <div className="reportes-lista">
        <FormularioReporte
          tipo="motoristas"
          empresaId={empresaId}
          alcance={alcance}
        />
        <FormularioReporte
          tipo="servicios"
          empresaId={empresaId}
          alcance={alcance}
        />
      </div>
      <p className="reportes-nota ayuda-form">
        Límite por archivo: 200 motoristas en los resúmenes y 5000 asignaciones
        en servicios diarios. Si Excel no admite algún texto, selecciona PDF.
      </p>
    </Panel>
  );
}
