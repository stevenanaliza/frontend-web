import { ReportesDescargables } from "./ReportesDescargables";

export function Reportes() {
  return (
    <>
      <div className="pagina-cabecera">
        <div>
          <h1>Reportes</h1>
          <p>
            Exporta el resumen periódico de la flota o los servicios de un día.
          </p>
        </div>
      </div>
      <ReportesDescargables />
    </>
  );
}
