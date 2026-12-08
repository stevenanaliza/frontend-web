import { useState } from "react";
import {
  Link,
  useLocation,
  useNavigate,
  useSearchParams,
} from "react-router-dom";
import { useAuth } from "./auth";
import { api, ApiError, consulta, parsear } from "./api";
import { leerOrdenes, validarCarga } from "./carga";
import { detalleSolicitudSchema } from "./contratos-admin";
import { catalogoSchema, opcionesSolicitudSchema } from "./contratos-gestion";
import { Cabecera, Campo } from "./admin-comunes";
import {
  Cargando,
  ErrorCampo,
  ErrorVista,
  Vacio,
  useConsulta,
} from "./componentes";
import { EmpresaCampo, Formulario, useOperacion } from "./formularios";
import { puedeElegirEmpresa, rutaSolicitudes } from "./permisos";

type SolicitudAnterior = ReturnType<typeof detalleSolicitudSchema.parse>;
type RegresoSolicitud = { ruta: string; estado?: { volver: string } };
const rutaOpciones = "/api/v1/solicitudes/opciones-creacion/";

export function NuevaSolicitud() {
  const { perfil } = useAuth();
  const [params] = useSearchParams();
  const { state } = useLocation();
  const desde = params.get("desde");
  const rutaAnterior = desde ? `/solicitudes/${encodeURIComponent(desde)}` : "";
  const regreso: RegresoSolicitud = {
    ruta: rutaAnterior || (perfil ? rutaSolicitudes(perfil) : "/"),
    estado:
      typeof state?.volver === "string" ? { volver: state.volver } : undefined,
  };
  const anterior = useConsulta(
    async (signal) =>
      desde
        ? parsear(
            detalleSolicitudSchema,
            await api.solicitar(`/api/v1${rutaAnterior}/`, { signal }),
          )
        : null,
    rutaAnterior,
  );
  const modelo = anterior.datos ?? null;
  return (
    <>
      <Link to={regreso.ruta} state={regreso.estado} className="enlace-volver">
        {desde ? "Volver al traslado anterior" : "Volver a solicitudes"}
      </Link>
      <Cabecera
        titulo="Crear solicitud"
        texto={
          modelo
            ? `Revisa el recorrido de ${modelo.numero} e ingresa la carga del nuevo traslado.`
            : "Registra el recorrido, las órdenes y la carga que transportará el motorista."
        }
      />
      {desde && anterior.cargando ? (
        <Cargando texto="Consultando el traslado anterior…" />
      ) : anterior.error != null ? (
        <>
          <ErrorVista error={anterior.error} reintentar={anterior.recargar} />
          <Link className="boton secundario" to="/solicitudes/nueva">
            Crear solicitud desde cero
          </Link>
        </>
      ) : (
        <EmpresaSolicitud key={desde ?? ""} modelo={modelo} regreso={regreso} />
      )}
    </>
  );
}

function EmpresaSolicitud({
  modelo,
  regreso,
}: {
  modelo: SolicitudAnterior | null;
  regreso: RegresoSolicitud;
}) {
  const { perfil } = useAuth();
  const [empresaElegida, setEmpresa] = useState<string | null>(null);
  const empresa =
    empresaElegida ??
    (puedeElegirEmpresa(perfil) ? modelo?.empresa_id : undefined) ??
    perfil?.empresa?.id ??
    "";
  return (
    <>
      <EmpresaCampo valor={empresa} cambiar={setEmpresa} />
      {empresa && (
        <DatosSolicitud
          key={empresa}
          empresa={empresa}
          regreso={regreso}
          modelo={
            empresaElegida === null && modelo?.empresa_id === empresa
              ? modelo
              : null
          }
        />
      )}
    </>
  );
}
function DatosSolicitud({
  empresa,
  regreso,
  modelo,
}: {
  empresa: string;
  regreso: RegresoSolicitud;
  modelo: SolicitudAnterior | null;
}) {
  const { perfil } = useAuth();
  const navegar = useNavigate();
  const operacion = useOperacion();
  const [modalidadDeseada, setModalidad] = useState(modelo?.modalidad ?? "");
  const [origenNuevo, setOrigen] = useState<string>();
  const [destinoNuevo, setDestino] = useState<string>();
  const [destinoEspecial, setDestinoEspecial] = useState(
    modelo?.destino_especial ?? "",
  );
  const [servicioDeseado, setServicio] = useState(
    modelo?.tipo_servicio.id ?? "",
  );
  const rutaBase = `${rutaOpciones}${consulta({ empresa_id: empresa })}`;
  const base = useConsulta(
    async (signal) =>
      parsear(
        opcionesSolicitudSchema,
        await api.solicitar(rutaBase, { signal }),
      ),
    rutaBase,
  );
  const datos = base.datos;
  const unicaModalidad =
    datos?.modalidades.length === 1 ? datos.modalidades[0] : undefined;
  const modalidadFija =
    unicaModalidad?.codigo === "ENTRE_SUCURSALES" ? unicaModalidad : undefined;
  const modalidadAutorizada = datos?.modalidades.some(
    (m) => m.codigo === modalidadDeseada,
  );
  const modalidad = modalidadAutorizada
    ? modalidadDeseada
    : (modalidadFija?.codigo ?? "");

  const origenes = datos?.origenes ?? [];
  const puedeEditarCargaPropia = perfil?.permisos.includes(
    "solicitud.editar_carga_propia",
  );
  const sucursalesGerencia = new Set(
    perfil?.roles
      .filter(
        (rol) =>
          (rol.codigo === "GERENTE_OPERACIONES" ||
            (rol.codigo === "SOLICITANTE_CORPORATIVO" &&
              puedeEditarCargaPropia)) &&
          rol.tipo_alcance === "SUCURSAL" &&
          rol.empresa_id === empresa &&
          rol.sucursal_id,
      )
      .map((rol) => rol.sucursal_id),
  );
  const sucursalPerfil = perfil?.sucursal?.id;
  const sucursalAsignada =
    sucursalPerfil && sucursalesGerencia.has(sucursalPerfil)
      ? sucursalPerfil
      : sucursalesGerencia.size === 1
        ? [...sucursalesGerencia][0]
        : undefined;
  const origenAsignado = sucursalAsignada
    ? origenes.find((opcion) => opcion.sucursal_id === sucursalAsignada)
    : undefined;
  const origenPorDefecto =
    modalidad === "ENTRE_SUCURSALES" ? origenAsignado : undefined;
  const origenFijo = origenes.length === 1 ? origenPorDefecto : undefined;

  const recorridoAnterior = modelo?.modalidad === modalidad ? modelo : null;
  const origenAnterior = origenes.find(
    (opcion) => opcion.ubicacion.id === recorridoAnterior?.origen.id,
  );
  const origenDeseado =
    origenFijo?.ubicacion.id ??
    origenNuevo ??
    origenAnterior?.ubicacion.id ??
    origenPorDefecto?.ubicacion.id ??
    "";
  const origenElegido = modalidad
    ? origenes.find((opcion) => opcion.ubicacion.id === origenDeseado)
    : undefined;
  const origen = origenElegido?.ubicacion.id ?? "";
  const destinoDeseado =
    destinoNuevo ??
    (origen === origenAnterior?.ubicacion.id
      ? recorridoAnterior?.destino?.id
      : undefined) ??
    "";
  const ruta = modalidad
    ? `${rutaOpciones}${consulta({ empresa_id: empresa, modalidad, origen_id: origen })}`
    : "";
  const opciones = useConsulta(
    async (signal) =>
      ruta
        ? parsear(
            opcionesSolicitudSchema,
            await api.solicitar(ruta, { signal }),
          )
        : null,
    ruta,
  );
  const servicios = useConsulta(
    async (signal) =>
      parsear(
        catalogoSchema,
        await api.solicitar("/api/v1/solicitudes/tipos-servicio/", { signal }),
      ),
    "servicios",
  );
  const especial = modalidad === "ESPECIAL";
  const destinos = opciones.datos?.destinos ?? [];
  const destino =
    origen && destinos.some((d) => d.ubicacion.id === destinoDeseado)
      ? destinoDeseado
      : "";
  const tipos = servicios.datos?.resultados ?? [];
  const servicio = tipos.some((s) => s.id === servicioDeseado)
    ? servicioDeseado
    : "";
  const disponibilidad =
    opciones.datos?.mensaje_disponibilidad ?? datos?.mensaje_disponibilidad;
  const revisarRecorrido =
    modelo &&
    datos &&
    (Boolean(modalidadDeseada && !modalidadAutorizada) ||
      Boolean(
        recorridoAnterior && origenNuevo === undefined && !origenAnterior,
      ) ||
      Boolean(modalidad && origenDeseado && !origen) ||
      Boolean(
        origen && !especial && destinoDeseado && opciones.datos && !destino,
      ) ||
      Boolean(servicioDeseado && servicios.datos && !servicio));
  const listo = Boolean(
    !opciones.cargando &&
    !opciones.error &&
    !servicios.cargando &&
    !servicios.error &&
    origenElegido &&
    (especial ? opciones.datos?.puede_crear_envio_especial : destino),
  );
  return (
    <Formulario
      titulo="Datos del traslado"
      operacion={operacion}
      cancelar={() => navegar(regreso.ruta, { state: regreso.estado })}
      textoGuardar="Crear solicitud"
      enviar={async (form) => {
        if (!listo || !origenElegido)
          throw new ApiError(400, {
            origen_id: [
              "Selecciona una ruta disponible antes de crear la solicitud.",
            ],
          });
        if (!servicio)
          throw new ApiError(400, {
            tipo_servicio_id: ["Selecciona un servicio disponible."],
          });
        const carga = validarCarga(
          Number(form.get("cantidad_tubos")),
          Number(form.get("cantidad_frascos")),
        );
        const ordenes = leerOrdenes(form.get("cantidad_ordenes"));
        const nueva = parsear(
          detalleSolicitudSchema,
          await api.solicitar("/api/v1/solicitudes/", {
            method: "POST",
            body: JSON.stringify({
              empresa_id: empresa,
              sucursal_id: origenElegido.sucursal_id,
              modalidad,
              prioridad: form.get("prioridad"),
              tipo_servicio_id: servicio,
              origen_id: origen,
              ...(especial
                ? {
                    destino_id: null,
                    destino_especial: String(
                      form.get("destino_especial"),
                    ).trim(),
                  }
                : { destino_id: destino }),
              cantidad_ordenes: ordenes,
              ...carga,
              notas: String(form.get("notas")).trim() || null,
            }),
          }),
        );
        navegar(`/solicitudes/${nueva.id}`, {
          replace: true,
          state: {
            ...regreso.estado,
            mensaje: `Solicitud ${nueva.numero} creada. ${nueva.estado === "ASSIGNED" ? "El servidor ya asignó un motorista." : "Quedó pendiente de asignación."}`,
          },
        });
      }}
    >
      {(base.cargando || (ruta && opciones.cargando)) && (
        <Cargando texto="Consultando rutas autorizadas…" />
      )}
      {base.error != null && (
        <ErrorVista error={base.error} reintentar={base.recargar} />
      )}
      {opciones.error != null && (
        <ErrorVista error={opciones.error} reintentar={opciones.recargar} />
      )}
      {servicios.error != null && (
        <ErrorVista error={servicios.error} reintentar={servicios.recargar} />
      )}
      {revisarRecorrido && (
        <p className="aviso" role="status">
          Algunos datos del traslado anterior ya no están disponibles. Completa
          los campos vacíos con opciones autorizadas.
        </p>
      )}
      <div className="form-grid">
        {modalidadFija ? (
          <div className="campo-form">
            <dl className="dato-fijo-form">
              <dt>Modalidad</dt>
              <dd>{modalidadFija.nombre}</dd>
            </dl>
            <ErrorCampo campo="modalidad" error={operacion.error} />
          </div>
        ) : (
          <label className="campo-form" htmlFor="modalidad">
            Modalidad
            <select
              id="modalidad"
              required
              value={modalidad}
              onChange={(e) => {
                const nueva = e.target.value;
                setModalidad(nueva);
                setOrigen(
                  nueva === "ENTRE_SUCURSALES"
                    ? (origenAsignado?.ubicacion.id ?? "")
                    : "",
                );
                setDestino("");
                setDestinoEspecial("");
              }}
              aria-describedby="modalidad-error"
            >
              <option value="">Selecciona una modalidad</option>
              {datos?.modalidades.map((m) => (
                <option key={m.codigo} value={m.codigo}>
                  {m.nombre}
                </option>
              ))}
            </select>
            <ErrorCampo campo="modalidad" error={operacion.error} />
          </label>
        )}
        <label className="campo-form" htmlFor="prioridad">
          Prioridad
          <select id="prioridad" name="prioridad" defaultValue="NORMAL">
            <option value="NORMAL">Normal</option>
            <option value="PRIORITY">Prioritaria</option>
          </select>
          <ErrorCampo campo="prioridad" error={operacion.error} />
        </label>
        {origenFijo ? (
          <div className="campo-form">
            <dl className="dato-fijo-form">
              <dt>Sucursal de origen</dt>
              <dd>
                {origenFijo.sucursal_nombre ?? origenFijo.ubicacion.nombre} ·{" "}
                {origenFijo.ubicacion.direccion}
              </dd>
            </dl>
            <ErrorCampo campo="origen_id" error={operacion.error} />
            <ErrorCampo campo="sucursal_id" error={operacion.error} />
          </div>
        ) : (
          <label className="campo-form" htmlFor="origen_id">
            Sucursal de origen
            <select
              id="origen_id"
              required
              disabled={!modalidad}
              value={origen}
              onChange={(e) => {
                setOrigen(e.target.value);
                setDestino("");
              }}
              aria-describedby="origen_id-error"
            >
              <option value="">Selecciona un origen</option>
              {origenes.map((opcion) => (
                <option key={opcion.ubicacion.id} value={opcion.ubicacion.id}>
                  {opcion.sucursal_nombre ?? opcion.ubicacion.nombre} ·{" "}
                  {opcion.ubicacion.direccion}
                </option>
              ))}
            </select>
            <ErrorCampo campo="origen_id" error={operacion.error} />
            <ErrorCampo campo="sucursal_id" error={operacion.error} />
          </label>
        )}
        {especial ? (
          <Campo
            nombre="destino_especial"
            etiqueta="Descripción del destino especial"
            value={destinoEspecial}
            onChange={(e) => setDestinoEspecial(e.target.value)}
            required
            error={operacion.error}
          />
        ) : (
          <label className="campo-form" htmlFor="destino_id">
            Destino
            <select
              id="destino_id"
              required
              disabled={!origen || opciones.cargando}
              value={destino}
              onChange={(e) => setDestino(e.target.value)}
              aria-describedby="destino_id-error"
            >
              <option value="">Selecciona un destino</option>
              {destinos.map((d) => (
                <option key={d.ubicacion.id} value={d.ubicacion.id}>
                  {d.sucursal_nombre ?? d.ubicacion.nombre} ·{" "}
                  {d.ubicacion.direccion}
                </option>
              ))}
            </select>
            <ErrorCampo campo="destino_id" error={operacion.error} />
          </label>
        )}
        <label className="campo-form" htmlFor="tipo_servicio_id">
          Tipo de servicio
          <select
            id="tipo_servicio_id"
            name="tipo_servicio_id"
            required
            value={servicio}
            onChange={(e) => setServicio(e.target.value)}
            disabled={servicios.cargando}
            aria-describedby="tipo_servicio_id-error"
          >
            <option value="">Selecciona un servicio</option>
            {tipos.map((s) => (
              <option key={s.id} value={s.id}>
                {s.nombre}
              </option>
            ))}
          </select>
          <ErrorCampo campo="tipo_servicio_id" error={operacion.error} />
        </label>
        <Campo
          nombre="cantidad_ordenes"
          etiqueta="Número de órdenes"
          type="number"
          min={1}
          max={2147483647}
          step={1}
          error={operacion.error}
        />
        <Campo
          nombre="cantidad_tubos"
          etiqueta="Cantidad de tubos"
          type="number"
          min={0}
          defaultValue={0}
          max={2147483647}
          step={1}
          required
          error={operacion.error}
        />
        <Campo
          nombre="cantidad_frascos"
          etiqueta="Cantidad de frascos"
          type="number"
          min={0}
          max={2147483647}
          step={1}
          defaultValue={0}
          required
          error={operacion.error}
        />
      </div>
      {disponibilidad && (
        <p className="aviso" role="status">
          {disponibilidad}
        </p>
      )}
      {datos && !datos.modalidades.length && (
        <Vacio
          titulo="Sin modalidades disponibles"
          texto="No hay modalidades autorizadas en esta empresa."
        />
      )}
      <p className="ayuda-form">
        El número de órdenes es opcional. Declara al menos un tubo o un frasco.
      </p>
      <Campo
        nombre="notas"
        etiqueta="Notas del traslado"
        error={operacion.error}
      />
    </Formulario>
  );
}
