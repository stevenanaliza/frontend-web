export const rutaRecuperarContrasena = "/recuperar-contrasena";
export const rutaConfirmarRecuperacion = "/confirmar-recuperacion";

export type EnlaceRecuperacion = { usuario_id: string; token: string };

export function extraerEnlaceRecuperacion(): EnlaceRecuperacion | null {
  const fragmento = new URLSearchParams(window.location.hash.slice(1));
  if (!fragmento.has("usuario_id") && !fragmento.has("token")) return null;
  window.history.replaceState(
    window.history.state,
    "",
    rutaConfirmarRecuperacion,
  );
  const usuario_id = fragmento.get("usuario_id");
  const token = fragmento.get("token");
  if (!usuario_id || !token) return null;
  return { usuario_id, token };
}
