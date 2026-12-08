import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  LoaderCircle,
  RefreshCw,
  ShieldX,
  Inbox,
} from "lucide-react";
import { ApiError, ContratoError } from "./api";
import type { Pagina } from "./contratos";
import { useEsperaReintento } from "./useEsperaReintento";

export const numero = (valor: number | string | null, decimales = 0) =>
  valor === null
    ? "Sin dato"
    : new Intl.NumberFormat("es-HN", {
        minimumFractionDigits: decimales,
        maximumFractionDigits: decimales,
      }).format(Number(valor));
export const temperatura = (valor: string | null) =>
  valor === null ? "Sin lectura" : `${numero(valor, 2)} °C`;
export const fechaHora = (valor: string, zona: string) => {
  try {
    return new Intl.DateTimeFormat("es-HN", {
      dateStyle: "medium",
      timeStyle: "short",
      timeZone: zona,
    }).format(new Date(valor));
  } catch {
    return valor;
  }
};
export const fecha = (valor: string) => {
  try {
    return new Intl.DateTimeFormat("es-HN", {
      dateStyle: "long",
      timeZone: "UTC",
    }).format(new Date(`${valor}T12:00:00Z`));
  } catch {
    return valor;
  }
};
export const estados: Record<string, string> = {
  OFFLINE: "Desconectado",
  AVAILABLE: "Disponible",
  ON_ROUTE: "En ruta",
  PAUSED: "En pausa",
  OUT_OF_SERVICE: "Fuera de servicio",
  EMPTY: "Sin carga",
  AVAILABLE_SPACE: "Con espacio",
  FULL: "Ocupado",
};
export function Etiqueta({
  children,
  tono = "",
}: {
  children: ReactNode;
  tono?: string;
}) {
  return <span className={`etiqueta ${tono}`}>{children}</span>;
}
export function Cargando({
  texto = "Consultando información…",
}: {
  texto?: string;
}) {
  return (
    <div className="estado" role="status">
      <LoaderCircle className="girar" size={26} aria-hidden="true" />
      <p>{texto}</p>
    </div>
  );
}
export function Vacio({
  titulo = "No hay resultados",
  texto = "Prueba otra fecha o ajusta los filtros.",
}: {
  titulo?: string;
  texto?: string;
}) {
  return (
    <div className="estado">
      <Inbox size={32} aria-hidden="true" />
      <h3>{titulo}</h3>
      <p>{texto}</p>
    </div>
  );
}
export function ErrorVista({
  error,
  reintentar,
  camposIds,
}: {
  error: unknown;
  reintentar?: () => void;
  camposIds?: Record<string, string>;
}) {
  const esApi = error instanceof ApiError;
  const espera = useEsperaReintento(error);
  const campos = esApi && error.status < 500 ? aplanarCampos(error.campos) : [];
  return (
    <div className="error-vista" role="alert">
      <div className="error-titulo">
        {esApi && error.status === 403 ? (
          <ShieldX size={22} aria-hidden="true" />
        ) : (
          <AlertCircle size={22} aria-hidden="true" />
        )}
        <strong>
          {esApi || error instanceof ContratoError
            ? error.message
            : "No se pudo completar la consulta."}
        </strong>
      </div>
      {error instanceof ContratoError && (
        <p>
          Campos incompatibles: {error.rutas.join(", ")}. El contrato de estos
          campos necesita revisión.
        </p>
      )}
      {campos.length > 0 && (
        <ul>
          {campos.map(([campo, valor]) => (
            <li key={campo}>
              <a href={`#${camposIds?.[campo] ?? campo}`}>{campo}</a>:{" "}
              {Array.isArray(valor)
                ? valor.join(" ")
                : typeof valor === "string"
                  ? valor
                  : JSON.stringify(valor)}
            </li>
          ))}
        </ul>
      )}
      {espera > 0 && <p>Podrás volver a intentar en {espera} s.</p>}
      {reintentar && (
        <button
          type="button"
          className="boton secundario"
          disabled={espera > 0}
          onClick={reintentar}
        >
          <RefreshCw size={16} aria-hidden="true" />
          Volver a intentar
        </button>
      )}
    </div>
  );
}
export function idErrorCampo(
  error: unknown,
  campo: string,
  id = `${campo}-error`,
) {
  return valorErrorCampo(error, campo) ? id : undefined;
}
function aplanarCampos(
  campos: Record<string, unknown>,
  prefijo = "",
): [string, unknown][] {
  return Object.entries(campos).flatMap(([clave, valor]) => {
    if (!prefijo && ["detail", "segundos_espera"].includes(clave)) return [];
    const ruta = prefijo ? `${prefijo}.${clave}` : clave;
    if (valor && typeof valor === "object" && !Array.isArray(valor))
      return aplanarCampos(valor as Record<string, unknown>, ruta);
    return [[ruta, valor]] as [string, unknown][];
  });
}
function valorErrorCampo(error: unknown, campo: string) {
  if (!(error instanceof ApiError)) return null;
  if (error.campos[campo] !== undefined) return error.campos[campo];
  return campo.split(".").reduce<unknown>((valor, parte) => {
    if (!valor || typeof valor !== "object" || Array.isArray(valor))
      return null;
    return (valor as Record<string, unknown>)[parte];
  }, error.campos);
}
export function ErrorCampo({
  error,
  campo,
  id,
}: {
  error: unknown;
  campo: string;
  id?: string;
}) {
  const valor = valorErrorCampo(error, campo);
  return valor ? (
    <span className="error-campo" id={id ?? `${campo}-error`}>
      {Array.isArray(valor) ? valor.join(" ") : String(valor)}
    </span>
  ) : null;
}
export function Paginacion({
  datos,
  pagina,
  tamano,
  cambiar,
}: {
  datos: Pick<
    Pagina<unknown>,
    "conteo" | "pagina_anterior" | "pagina_siguiente"
  >;
  pagina: number;
  tamano: number;
  cambiar: (pagina: number) => void;
}) {
  return (
    <div className="paginacion">
      <span>
        {numero(datos.conteo)} registros · Página {pagina}
        {datos.conteo > 0 && ` de ${Math.ceil(datos.conteo / tamano)}`}
      </span>
      <div>
        <button
          className="boton secundario"
          disabled={datos.pagina_anterior === null}
          onClick={() => cambiar(Math.max(1, pagina - 1))}
        >
          <ArrowLeft size={16} aria-hidden="true" />
          Anterior
        </button>
        <button
          className="boton secundario"
          disabled={datos.pagina_siguiente === null}
          onClick={() => cambiar(pagina + 1)}
        >
          Siguiente
          <ArrowRight size={16} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
export function invalidarConsultasMotoristas() {
  window.dispatchEvent(new Event("vitago:cupos-actualizados"));
}
export function useConsulta<T>(
  cargar: (signal: AbortSignal) => Promise<T>,
  clave: string,
) {
  const [estado, setEstado] = useState<{
    clave: string;
    datos?: T;
    error?: unknown;
    cargando: boolean;
  }>({ clave, cargando: true });
  const [version, setVersion] = useState(0);
  const cargarRef = useRef(cargar);
  cargarRef.current = cargar;
  useEffect(() => {
    if (
      clave.includes("/limites-motoristas/") ||
      !/^\/api\/v1\/(organizaciones\/(empresas|configuracion)|repartidores)\//.test(
        clave,
      )
    )
      return;
    const actualizar = () => setVersion((v) => v + 1);
    window.addEventListener("vitago:cupos-actualizados", actualizar);
    return () =>
      window.removeEventListener("vitago:cupos-actualizados", actualizar);
  }, [clave]);
  useEffect(() => {
    const controller = new AbortController();
    let vigente = true;
    setEstado({ clave, cargando: true });
    cargarRef
      .current(controller.signal)
      .then((datos) => {
        if (vigente) setEstado({ clave, datos, cargando: false });
      })
      .catch((error) => {
        if (vigente && !controller.signal.aborted)
          setEstado({ clave, error, cargando: false });
      });
    return () => {
      vigente = false;
      controller.abort();
    };
  }, [clave, version]);
  const actual = estado.clave === clave ? estado : { clave, cargando: true };
  return { ...actual, recargar: () => setVersion((v) => v + 1) };
}
export function Panel({
  titulo,
  children,
  extra,
  className = "",
}: {
  titulo: string;
  children: ReactNode;
  extra?: ReactNode;
  className?: string;
}) {
  return (
    <section className={`panel ${className}`} aria-label={titulo}>
      <div className="panel-cabecera">
        <h2>{titulo}</h2>
        {extra}
      </div>
      {children}
    </section>
  );
}
export function Metrica({
  etiqueta,
  valor,
  nota,
}: {
  etiqueta: string;
  valor: ReactNode;
  nota?: string;
}) {
  return (
    <div className="metrica">
      <span>{etiqueta}</span>
      <strong>{valor}</strong>
      {nota && <small>{nota}</small>}
    </div>
  );
}
