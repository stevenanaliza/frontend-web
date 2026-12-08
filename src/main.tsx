import { createRoot } from "react-dom/client";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { AuthProvider } from "./auth";
import { App } from "./App";
import {
  extraerEnlaceRecuperacion,
  rutaConfirmarRecuperacion,
  rutaRecuperarContrasena,
} from "./enlace-recuperacion";
import {
  ConfirmarRecuperacion,
  SolicitarRecuperacion,
} from "./RecuperacionContrasena";
import "./styles.css";
import "./admin.css";
import "./gestion.css";
import "./responsive.css";

const enlaceRecuperacion = { current: extraerEnlaceRecuperacion() };
createRoot(document.getElementById("root")!).render(
  <BrowserRouter>
    <AuthProvider>
      <Routes>
        <Route
          path={rutaRecuperarContrasena}
          element={<SolicitarRecuperacion />}
        />
        <Route
          path={rutaConfirmarRecuperacion}
          element={<ConfirmarRecuperacion entrada={enlaceRecuperacion} />}
        />
        <Route path="*" element={<App />} />
      </Routes>
    </AuthProvider>
  </BrowserRouter>,
);
