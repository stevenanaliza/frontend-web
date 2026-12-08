import { GraficaViajes } from "./GraficaViajes";
import { ReportesDescargables } from "./ReportesDescargables";
import { useAuth } from "./auth";
import { puedeDescargarReportes, puedeVerGraficaEntregas } from "./permisos";

export function Reportes() {
  const { perfil } = useAuth();
  const grafica = perfil && puedeVerGraficaEntregas(perfil);
  const descargas = perfil && puedeDescargarReportes(perfil);
  return (
    <>
      <div className="pagina-cabecera">
        <div>
          <h1>Reportes</h1>
          <p>
            {grafica && descargas
              ? "Compara las entregas por motorista y descarga tus reportes operativos."
              : grafica
                ? "Compara las entregas por motorista dentro de tu alcance."
                : "Descarga tus reportes operativos."}
          </p>
        </div>
      </div>
      {grafica && <GraficaViajes />}
      {descargas && <ReportesDescargables />}
    </>
  );
}
