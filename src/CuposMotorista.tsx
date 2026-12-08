import { cantidad } from "./carga";
import { Metrica } from "./componentes";

type Cupos = {
  frascos_comprometidos?: number;
  limite_frascos?: number;
  tubos_comprometidos: number;
  limite_tubos: number;
};

function cupo(comprometidos?: number, limite?: number) {
  return comprometidos == null || limite == null
    ? "No registrado"
    : `${cantidad(comprometidos)} / ${cantidad(limite)}`;
}

export function CuposMotorista({ carga }: { carga: Cupos }) {
  return (
    <div
      className="metricas dos"
      role="group"
      aria-label="Cupos de recipientes"
    >
      <Metrica
        etiqueta="Cupo de frascos"
        valor={cupo(carga.frascos_comprometidos, carga.limite_frascos)}
      />
      <Metrica
        etiqueta="Cupo de tubos"
        valor={cupo(carga.tubos_comprometidos, carga.limite_tubos)}
      />
    </div>
  );
}
