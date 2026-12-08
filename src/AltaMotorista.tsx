import { useState } from "react";
import { useAuth } from "./auth";
import { api, ApiError, parsear } from "./api";
import {
  cuentaMotoristaElegibleSchema,
  motoristaSchema,
} from "./contratos-admin";
import { Campo } from "./admin-comunes";
import { ErrorCampo, Vacio } from "./componentes";
import { puedeElegirEmpresa, puedeElegirEmpresaMotoristas } from "./permisos";
import {
  CamposCobertura,
  cuerpoCobertura,
  idsCobertura,
} from "./CoberturaMotorista";
import { SelectorRemoto } from "./formularios";

export const idsAltaMotorista = {
  ...idsCobertura("alta-cobertura"),
  "usuario.correo": "correo",
  "usuario.nombres": "nombres",
  "usuario.apellidos": "apellidos",
  "usuario.telefono": "telefono",
  "usuario.contrasena_temporal": "contrasena_temporal",
  "vehiculo.placa": "alta-vehiculo-placa",
  "vehiculo.marca": "alta-vehiculo-marca",
  "vehiculo.modelo": "alta-vehiculo-modelo",
  "vehiculo.anio": "alta-vehiculo-anio",
  "vehiculo.notas": "alta-vehiculo-notas",
};

type Cuenta =
  | { usuario_id: string }
  | {
      usuario: {
        correo: string;
        nombres: string;
        apellidos: string;
        telefono: string | null;
        contrasena_temporal: string;
      };
    };

export async function crearPerfilMotorista(
  datos: FormData,
  red: boolean,
  empresa: string,
  cuenta: Cuenta,
) {
  if (!red && !empresa)
    throw new ApiError(400, { empresa_id: ["Selecciona una empresa."] });
  if ("usuario_id" in cuenta && !cuenta.usuario_id)
    throw new ApiError(400, {
      usuario_id: ["Selecciona una cuenta de motorista."],
    });
  const texto = (campo: string) => String(datos.get(campo) ?? "").trim();
  const placa = texto("vehiculo.placa").toUpperCase();
  const marca = texto("vehiculo.marca");
  const modelo = texto("vehiculo.modelo");
  const anio = texto("vehiculo.anio");
  const notas = texto("vehiculo.notas");
  const vehiculo =
    placa || marca || modelo || anio || notas
      ? {
          placa: placa || undefined,
          marca: marca || undefined,
          modelo: modelo || undefined,
          anio: anio ? Number(anio) : undefined,
          notas: notas || undefined,
        }
      : undefined;
  const cobertura = cuerpoCobertura(red, {
    pais: texto("pais_operacion_id"),
    departamento: texto("departamento_operacion"),
  });
  return parsear(
    motoristaSchema,
    await api.solicitar("/api/v1/repartidores/", {
      method: "POST",
      body: JSON.stringify({
        ...(!red ? { empresa_id: empresa } : {}),
        ...cuenta,
        vehiculo,
        ...cobertura,
      }),
    }),
  );
}

export function CuentaMotoristaExistente({
  empresa,
  usuario,
  cambiar,
  error,
}: {
  empresa: string;
  usuario: string;
  cambiar: (id: string) => void;
  error: unknown;
}) {
  const { perfil } = useAuth();
  const red = puedeElegirEmpresa(perfil);
  return (
    <>
      {!red && !puedeElegirEmpresaMotoristas(perfil) && (
        <div id="empresa_id" className="empresa-campo" tabIndex={-1}>
          <p className="contexto-form">
            <strong>Empresa:</strong>{" "}
            {perfil?.empresa?.nombre ?? "Sin empresa asignada"}
          </p>
          <ErrorCampo campo="empresa_id" error={error} />
        </div>
      )}
      {red || empresa ? (
        <SelectorRemoto
          key={red ? "RED" : empresa}
          ruta="/api/v1/repartidores/cuentas-elegibles/"
          schema={cuentaMotoristaElegibleSchema.refine(
            (cuenta) =>
              cuenta.estado === "ACTIVO" &&
              cuenta.empresa_id === (red ? null : empresa),
          )}
          filtros={red ? {} : { empresa_id: empresa }}
          nombre="usuario_id"
          etiqueta="Cuenta existente con rol de motorista"
          valor={usuario}
          cambiar={cambiar}
          describir={(u) => `${u.nombres} ${u.apellidos} · ${u.correo}`}
          vacio={{
            titulo: "Sin cuentas pendientes de completar",
            texto:
              "Aquí aparecen las cuentas de motorista que aún carecen de perfil operativo.",
          }}
          error={error}
        />
      ) : (
        <Vacio
          titulo="Empresa sin asignar"
          texto="Tu cuenta necesita una empresa para consultar motoristas elegibles."
        />
      )}
    </>
  );
}

export function CoberturaAltaMotorista({
  empresa,
  red,
  error,
}: {
  empresa: string;
  red: boolean;
  error: unknown;
}) {
  const [cobertura, setCobertura] = useState({ pais: "", departamento: "" });
  return (
    <section className="cobertura-alta" aria-label="Cobertura del motorista">
      <CamposCobertura
        empresa={red ? null : empresa}
        valor={cobertura}
        cambiar={setCobertura}
        error={error}
        prefijo="alta-cobertura"
        etiquetaDepartamento="Departamento de operación (obligatorio)"
      />
    </section>
  );
}

export function MotocicletaAltaMotorista({ error }: { error: unknown }) {
  const { perfil } = useAuth();
  if (!perfil?.permisos.includes("vehiculo.administrar")) return null;
  return (
    <section className="bloque-form" aria-labelledby="alta-moto-titulo">
      <h3 id="alta-moto-titulo">Motocicleta (opcional)</h3>
      <p className="ayuda-form">
        Puedes guardar los datos de la moto sin placa y completarla más adelante
        desde Motoristas. El registro de la moto es independiente de las
        asignaciones.
      </p>
      <div className="form-grid">
        <Campo
          nombre="vehiculo.placa"
          id={idsAltaMotorista["vehiculo.placa"]}
          etiqueta="Placa"
          maxLength={32}
          error={error}
        />
        <Campo
          nombre="vehiculo.marca"
          id={idsAltaMotorista["vehiculo.marca"]}
          etiqueta="Marca (opcional)"
          maxLength={80}
          error={error}
        />
        <Campo
          nombre="vehiculo.modelo"
          id={idsAltaMotorista["vehiculo.modelo"]}
          etiqueta="Modelo (opcional)"
          maxLength={80}
          error={error}
        />
        <Campo
          nombre="vehiculo.anio"
          id={idsAltaMotorista["vehiculo.anio"]}
          etiqueta="Año (opcional)"
          type="number"
          min={1900}
          max={9999}
          step={1}
          error={error}
        />
        <Campo
          nombre="vehiculo.notas"
          id={idsAltaMotorista["vehiculo.notas"]}
          etiqueta="Notas de la motocicleta (opcional)"
          error={error}
        />
      </div>
    </section>
  );
}
