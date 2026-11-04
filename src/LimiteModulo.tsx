import { Component, type ReactNode } from "react";
import { Panel } from "./componentes";

export class LimiteModulo extends Component<
  { children: ReactNode },
  { fallo: boolean }
> {
  state = { fallo: false };
  static getDerivedStateFromError() {
    return { fallo: true };
  }
  render() {
    return this.state.fallo ? (
      <Panel titulo="No se pudo abrir esta pantalla">
        <div className="estado" role="alert">
          <p>
            Comprueba tu conexión y recarga la página para volver a intentarlo.
            También puedes abrir otra sección desde la navegación.
          </p>
          <button
            className="boton primario"
            onClick={() => window.location.reload()}
          >
            Recargar página
          </button>
        </div>
      </Panel>
    ) : (
      this.props.children
    );
  }
}
