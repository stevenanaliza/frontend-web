import type { FormEvent } from "react";
import type { z } from "zod";
import {
  Building2,
  LockKeyhole,
  Pencil,
  Search,
  Shield,
  UserRoundCog,
} from "lucide-react";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import { Cabecera, TablaRemota } from "./admin-comunes";
import { api, consulta, parsear } from "./api";
import { useAuth } from "./auth";
import { Etiqueta, numero, useConsulta } from "./componentes";
import { paginaSchema } from "./contratos";
import { sucursalSchema, usuarioSchema } from "./contratos-admin";
import { ContratoError } from "./errores";
import { puedeAdministrarUsuario, puedeEntrarAltaUsuarios } from "./permisos";
import "./DirectorioUsuarios.css";

type Usuario = z.infer<typeof usuarioSchema>;
const rutaUsuarios = "/api/v1/usuarios/";
const filtrosEstado = [
  { codigo: "", nombre: "Todos" },
  { codigo: "activos", nombre: "Activos" },
  { codigo: "inactivos", nombre: "Inactivos y suspendidos" },
];

function leerPagina<T>(
  ruta: string,
  schema: z.ZodType<T>,
  pagina: number,
  tamano: number,
  signal: AbortSignal,
) {
  return api
    .solicitar(`${ruta}${consulta({ pagina, tamano_pagina: tamano })}`, {
      signal,
    })
    .then((respuesta) => parsear(paginaSchema(schema), respuesta));
}

async function leerDirectorio<T extends { id: string }>(
  ruta: string,
  schema: z.ZodType<T>,
  signal: AbortSignal,
) {
  const items = new Map<string, T>();
  for (let pagina = 1; ; pagina += 1) {
    signal.throwIfAborted();
    const respuesta = await leerPagina(ruta, schema, pagina, 100, signal);
    const previos = items.size;
    respuesta.resultados.forEach((item) => items.set(item.id, item));
    if (!respuesta.pagina_siguiente) return [...items.values()];
    if (previos === items.size) throw new ContratoError(["pagina_siguiente"]);
  }
}

function textoBusqueda(texto: string) {
  return texto.toLocaleLowerCase("es").normalize("NFD").replace(/\p{M}/gu, "");
}

export function Usuarios() {
  const { perfil } = useAuth();
  const ubicacion = useLocation();
  const [params, setParams] = useSearchParams();
  const busqueda =
    typeof ubicacion.state?.buscarUsuario === "string"
      ? ubicacion.state.buscarUsuario
      : "";
  const estadoSolicitado = params.get("estado") ?? "";
  const estado = filtrosEstado.some(({ codigo }) => codigo === estadoSolicitado)
    ? estadoSolicitado
    : "";
  const palabras = textoBusqueda(busqueda).split(/\s+/).filter(Boolean);
  const filtrando = Boolean(estado || palabras.length);
  const paginaSolicitada = Math.max(
    1,
    Math.trunc(Number(params.get("pagina")) || 1),
  );
  const filas = Number(params.get("tamano_pagina"));
  const tamano = [20, 50, 100].includes(filas) ? filas : 20;

  const remoto = useConsulta(
    async (signal) =>
      filtrando
        ? {
            todos: await leerDirectorio(rutaUsuarios, usuarioSchema, signal),
          }
        : {
            pagina: await leerPagina(
              rutaUsuarios,
              usuarioSchema,
              paginaSolicitada,
              tamano,
              signal,
            ),
          },
    filtrando ? rutaUsuarios : `${rutaUsuarios}:${paginaSolicitada}:${tamano}`,
  );
  const filtrados = remoto.datos?.todos?.filter((usuario) => {
    if (estado && (usuario.estado === "ACTIVO") !== (estado === "activos"))
      return false;
    const texto = textoBusqueda(
      [
        usuario.nombres,
        usuario.apellidos,
        usuario.correo,
        ...usuario.roles.map((rol) => rol.nombre),
      ].join(" "),
    );
    return palabras.every((palabra) => texto.includes(palabra));
  });
  const ultimaPagina = Math.max(
    1,
    Math.ceil((filtrados?.length ?? 0) / tamano),
  );
  const pagina = filtrados
    ? Math.min(paginaSolicitada, ultimaPagina)
    : paginaSolicitada;
  const datos = filtrados
    ? {
        conteo: filtrados.length,
        pagina_anterior: pagina > 1 ? String(pagina - 1) : null,
        pagina_siguiente: pagina < ultimaPagina ? String(pagina + 1) : null,
        resultados: filtrados.slice((pagina - 1) * tamano, pagina * tamano),
      }
    : remoto.datos?.pagina;

  function actualizar(filtros: Record<string, string>, buscar = busqueda) {
    const siguientes = new URLSearchParams(params);
    for (const [clave, valor] of Object.entries(filtros)) {
      if (valor) siguientes.set(clave, valor);
      else siguientes.delete(clave);
    }
    setParams(siguientes, { state: { buscarUsuario: buscar } });
  }
  function buscar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    const texto = String(
      new FormData(evento.currentTarget).get("buscar"),
    ).trim();
    actualizar({ pagina: "" }, texto);
  }

  return (
    <>
      <Cabecera
        titulo="Usuarios y roles"
        texto={
          datos
            ? `${numero(datos.conteo)} ${datos.conteo === 1 ? "usuario" : "usuarios"} ${filtrando ? "en el resultado" : "en tu alcance"}`
            : "Administra las cuentas y los roles dentro de tu alcance."
        }
        recargar={remoto.recargar}
        cargando={remoto.cargando}
        accion={
          puedeEntrarAltaUsuarios(perfil) ? (
            <Link className="boton primario" to="/usuarios/nuevo">
              Crear usuario
            </Link>
          ) : undefined
        }
      />
      <section className="directorio-filtros" aria-label="Filtros de usuarios">
        <form
          className="directorio-buscador"
          role="search"
          aria-label="Buscar usuarios"
          onSubmit={buscar}
          key={busqueda}
        >
          <label className="directorio-campo-busqueda">
            <Search size={17} aria-hidden="true" />
            <span className="sr-only">Buscar por nombre, correo o rol</span>
            <input
              name="buscar"
              type="search"
              defaultValue={busqueda}
              placeholder="Nombre, correo o rol"
            />
          </label>
          <button className="boton primario">Buscar</button>
          {busqueda && (
            <button
              className="boton secundario"
              type="button"
              onClick={() => actualizar({ pagina: "" }, "")}
            >
              Limpiar búsqueda
            </button>
          )}
        </form>
        <div className="directorio-filtros-secundarios">
          <div
            className="directorio-estados"
            role="group"
            aria-label="Estado de la cuenta"
          >
            {filtrosEstado.map(({ codigo, nombre }) => (
              <button
                className="boton secundario"
                key={codigo}
                type="button"
                aria-pressed={codigo === estado}
                onClick={() => actualizar({ estado: codigo, pagina: "" })}
              >
                {nombre}
              </button>
            ))}
          </div>
          <label className="directorio-tamano">
            Filas por página
            <select
              value={tamano}
              onChange={(e) =>
                actualizar({ tamano_pagina: e.target.value, pagina: "" })
              }
            >
              <option>20</option>
              <option>50</option>
              <option>100</option>
            </select>
          </label>
        </div>
      </section>
      <section
        className="panel directorio-resultados"
        aria-label="Usuarios en tu alcance"
      >
        <TablaRemota
          consulta={{
            ...remoto,
            datos,
            pagina,
            tamano,
            cambiar: (nueva) => actualizar({ pagina: String(nueva) }),
          }}
          tituloVacio={
            filtrando
              ? "Ningún usuario coincide con los filtros"
              : "Sin usuarios visibles"
          }
        >
          {(usuarios) => (
            <TablaUsuarios usuarios={usuarios} buscarUsuario={busqueda} />
          )}
        </TablaRemota>
      </section>
    </>
  );
}

const referenciaSucursal = sucursalSchema.pick({ id: true, nombre: true });

function TablaUsuarios({
  usuarios,
  buscarUsuario,
}: {
  usuarios: Usuario[];
  buscarUsuario: string;
}) {
  const { perfil } = useAuth();
  const { search } = useLocation();
  const empresas = perfil?.permisos.includes("sucursal.ver")
    ? [
        ...new Set(
          usuarios.flatMap((u) =>
            u.sucursal_id && u.empresa_id ? [u.empresa_id] : [],
          ),
        ),
      ].sort()
    : [];
  const sucursales = useConsulta(async (signal) => {
    const listas = await Promise.all(
      empresas.map((id) =>
        leerDirectorio(
          `/api/v1/organizaciones/empresas/${encodeURIComponent(id)}/sucursales/`,
          referenciaSucursal,
          signal,
        ).catch(() => []),
      ),
    );
    return new Map(listas.flat().map(({ id, nombre }) => [id, nombre]));
  }, empresas.join(","));
  const volverUsuarios = { search, buscarUsuario };
  return (
    <div className="directorio-tabla">
      <table role="table" aria-label="Usuarios">
        <thead role="rowgroup">
          <tr role="row">
            <th scope="col">Usuario</th>
            <th scope="col">Sucursal</th>
            <th scope="col">Roles vigentes</th>
            <th scope="col">Estado</th>
            <th scope="col">Acciones</th>
          </tr>
        </thead>
        <tbody role="rowgroup">
          {usuarios.map((usuario) => {
            const nombre = `${usuario.nombres} ${usuario.apellidos}`.trim();
            const iniciales = [usuario.nombres, usuario.apellidos]
              .map((parte) => Array.from(parte.trim())[0])
              .join("")
              .toLocaleUpperCase("es");
            const ruta = `/usuarios/${encodeURIComponent(usuario.id)}`;
            const administrar = puedeAdministrarUsuario(perfil, usuario);
            const activa = usuario.estado === "ACTIVO";
            const suspendida = usuario.estado === "SUSPENDIDO";
            const sucursal = usuario.sucursal_id
              ? (sucursales.datos?.get(usuario.sucursal_id) ??
                (perfil?.sucursal?.id === usuario.sucursal_id
                  ? perfil.sucursal.nombre
                  : "Sucursal asignada"))
              : "Sin sucursal";
            const acciones = [
              {
                icono: Pencil,
                modo: "editar",
                texto: "Editar usuario",
                visible: administrar,
              },
              {
                icono: LockKeyhole,
                modo: "recuperar",
                texto: "Enviar enlace de recuperación",
                visible: administrar && activa,
              },
              {
                icono: Shield,
                modo: "roles",
                texto: "Gestionar roles",
                visible:
                  administrar && perfil?.permisos.includes("rol.asignar"),
              },
              {
                icono: UserRoundCog,
                modo: "estado",
                texto: "Cambiar estado",
                visible: administrar && perfil?.usuario.id !== usuario.id,
              },
            ];
            return (
              <tr key={usuario.id} role="row">
                <td role="cell" className="directorio-usuario">
                  <div className="directorio-identidad">
                    <span className="directorio-iniciales" aria-hidden="true">
                      {iniciales}
                    </span>
                    <span>
                      <Link
                        to={ruta}
                        state={{ volverUsuarios }}
                        aria-label={`Ver usuario ${nombre}`}
                      >
                        <strong>{nombre}</strong>
                      </Link>
                      <small>{usuario.correo}</small>
                    </span>
                  </div>
                </td>
                <td role="cell" className="directorio-sucursal">
                  <span>
                    <Building2 size={15} aria-hidden="true" />
                    {sucursal}
                  </span>
                </td>
                <td role="cell" className="directorio-roles">
                  {usuario.roles.length
                    ? usuario.roles.map((rol) => (
                        <span
                          className="rol-linea"
                          key={`${rol.codigo}:${rol.tipo_alcance}:${rol.empresa_id}:${rol.sucursal_id}`}
                        >
                          {rol.nombre}
                          <small>
                            {rol.tipo_alcance === "GLOBAL"
                              ? "Global"
                              : rol.tipo_alcance === "EMPRESA"
                                ? "Empresa"
                                : "Sucursal"}
                          </small>
                        </span>
                      ))
                    : "Sin roles vigentes"}
                </td>
                <td role="cell" className="directorio-estado">
                  <Etiqueta tono={activa ? "verde" : suspendida ? "ambar" : ""}>
                    {activa ? "Activo" : suspendida ? "Suspendido" : "Inactivo"}
                  </Etiqueta>
                </td>
                <td role="cell" className="directorio-acciones">
                  <div>
                    {acciones
                      .filter(({ visible }) => visible)
                      .map(({ icono: Icono, modo, texto }) => (
                        <Link
                          className={`boton secundario directorio-accion directorio-accion-${modo}`}
                          key={modo}
                          to={`${ruta}?accion=${modo}`}
                          state={{ volverUsuarios }}
                          title={texto}
                          aria-label={`${texto} de ${nombre}`}
                        >
                          <Icono size={16} aria-hidden="true" />
                        </Link>
                      ))}
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
