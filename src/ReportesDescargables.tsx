import { useEffect, useRef, useState, type FormEvent } from "react";
import { Download } from "lucide-react";
import { api } from "./api";
import { useAuth } from "./auth";
import { ErrorCampo, ErrorVista, Panel, idErrorCampo } from "./componentes";
import { puedeDescargarReportes, puedeElegirEmpresa } from "./permisos";
import { useEsperaReintento } from "./useEsperaReintento";
import type { FormatoReporte } from "./archivos-reporte";
import "./reportes.css";

export function ReportesDescargables() {
  const { perfil } = useAuth();
  const [formato, setFormato] = useState<FormatoReporte>("xlsx");
  const [desde, setDesde] = useState("");
  const [error, setError] = useState<unknown>(null);
  const [ocupado, setOcupado] = useState(false);
  const [nombre, setNombre] = useState("");
  const control = useRef<AbortController | null>(null);
  const resumen = useRef<HTMLDivElement>(null);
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
  if (!perfil || !puedeDescargarReportes(perfil)) return null;
  async function descargar(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (control.current || espera || !perfil || !puedeDescargarReportes(perfil))
      return;
    const form = new FormData(event.currentTarget);
    const filtros: Record<string, string> = {};
    for (const campo of [
      "fecha_desde",
      "fecha_hasta",
      "repartidor_id",
      "activo",
    ]) {
      const valor = String(form.get(campo) ?? "").trim();
      if (valor) filtros[campo] = valor;
    }
    if (!puedeElegirEmpresa(perfil) && perfil.empresa)
      filtros.empresa_id = perfil.empresa.id;
    const controller = new AbortController();
    control.current = controller;
    setOcupado(true);
    setError(null);
    setNombre("");
    liberar();
    try {
      const archivo = await api.reporte(formato, filtros, controller.signal);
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
        requestAnimationFrame(() => resumen.current?.focus());
      }
    } finally {
      if (!controller.signal.aborted) {
        control.current = null;
        setOcupado(false);
      }
    }
  }
  return (
    <Panel
      titulo="Descargar reportes de motoristas"
      className="reportes-descarga"
    >
      <p className="ayuda-form">
        Jornadas, servicios, temperaturas y desvíos en un archivo. Sin fechas se
        usa el día del servidor; una sola fecha consulta ese día. Máximo 31
        días, 200 motoristas y 5000 filas de detalle.
      </p>
      <form onSubmit={(e) => void descargar(e)} aria-busy={ocupado}>
        {error != null && (
          <div ref={resumen} tabIndex={-1}>
            <ErrorVista
              error={error}
              camposIds={{
                formato: "descarga-formato",
                activo: "descarga-activo",
                repartidor_id: "descarga-repartidor",
              }}
            />
          </div>
        )}
        <fieldset disabled={ocupado} className="reportes-campos">
          <legend className="sr-only">Filtros del archivo</legend>
          <label htmlFor="descarga-formato">
            <span id="descarga-formato-etiqueta">Formato</span>
            <select
              id="descarga-formato"
              aria-labelledby="descarga-formato-etiqueta"
              value={formato}
              onChange={(e) => setFormato(e.target.value as FormatoReporte)}
              aria-describedby={idErrorCampo(
                error,
                "formato",
                "descarga-formato-error",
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
              id="descarga-formato-error"
            />
          </label>
          <label htmlFor="fecha_desde">
            Desde
            <input
              id="fecha_desde"
              name="fecha_desde"
              type="date"
              max="9999-12-30"
              value={desde}
              onChange={(e) => setDesde(e.target.value)}
              aria-describedby={idErrorCampo(error, "fecha_desde")}
              aria-invalid={
                Boolean(idErrorCampo(error, "fecha_desde")) || undefined
              }
            />
            <ErrorCampo error={error} campo="fecha_desde" />
          </label>
          <label htmlFor="fecha_hasta">
            Hasta (inclusive)
            <input
              id="fecha_hasta"
              name="fecha_hasta"
              type="date"
              max="9999-12-30"
              min={desde || undefined}
              aria-describedby={idErrorCampo(error, "fecha_hasta")}
              aria-invalid={
                Boolean(idErrorCampo(error, "fecha_hasta")) || undefined
              }
            />
            <ErrorCampo error={error} campo="fecha_hasta" />
          </label>
          <label htmlFor="descarga-activo">
            Perfiles del reporte
            <select
              id="descarga-activo"
              name="activo"
              defaultValue=""
              aria-describedby={idErrorCampo(
                error,
                "activo",
                "descarga-activo-error",
              )}
              aria-invalid={Boolean(idErrorCampo(error, "activo")) || undefined}
            >
              <option value="">Todos, incluidos inactivos</option>
              <option value="true">Activos</option>
              <option value="false">Inactivos</option>
            </select>
            <ErrorCampo
              error={error}
              campo="activo"
              id="descarga-activo-error"
            />
          </label>
          <label htmlFor="descarga-repartidor">
            Motorista del reporte (UUID opcional)
            <input
              id="descarga-repartidor"
              name="repartidor_id"
              placeholder="Todos los autorizados"
              pattern="[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}"
              title="Introduce un UUID válido"
              aria-describedby={idErrorCampo(
                error,
                "repartidor_id",
                "descarga-repartidor-error",
              )}
              aria-invalid={
                Boolean(idErrorCampo(error, "repartidor_id")) || undefined
              }
            />
            <ErrorCampo
              error={error}
              campo="repartidor_id"
              id="descarga-repartidor-error"
            />
          </label>
        </fieldset>
        <div className="reportes-acciones">
          <button className="boton primario" disabled={ocupado || espera > 0}>
            <Download size={17} aria-hidden="true" />
            {ocupado ? "Preparando archivo…" : "Descargar reporte"}
          </button>
          <span className="ayuda-form">
            {puedeElegirEmpresa(perfil)
              ? "Flota compartida de Network, sin filtro de empresa."
              : `Solo ${perfil.empresa?.nombre ?? "el alcance autorizado"}.`}
          </span>
        </div>
        {nombre && <p role="status">Descarga preparada: {nombre}</p>}
      </form>
      <p className="ayuda-form">
        El archivo incluye todo el resultado autorizado; la paginación de la
        tabla no lo limita. Los kilómetros provienen de jornadas. La comparación
        histórica con Google está pendiente.
      </p>
    </Panel>
  );
}
