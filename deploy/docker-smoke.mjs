import assert from "node:assert/strict";

const origen = new URL(process.argv[2] ?? "http://127.0.0.1:8080");
const apiLocal = process.argv[3] === "--local-api";
assert.ok(
  process.argv.length <= 4 && (!process.argv[3] || apiLocal),
  "Uso: node deploy/docker-smoke.mjs [origen] [--local-api]",
);
assert.ok(
  ["http:", "https:"].includes(origen.protocol),
  "Origen HTTP(S) requerido",
);
assert.ok(
  !origen.username &&
    !origen.password &&
    !origen.search &&
    !origen.hash &&
    origen.pathname === "/",
  "Usa solo el origen, sin credenciales ni rutas",
);

async function pedir(ruta, status, init = {}) {
  const respuesta = await fetch(new URL(ruta, origen), {
    ...init,
    redirect: "error",
    signal: AbortSignal.timeout(10000),
  });
  assert.equal(respuesta.status, status, `Estado HTTP incorrecto en ${ruta}`);
  assert.equal(
    respuesta.headers.get("X-Content-Type-Options"),
    "nosniff",
    `Falta nosniff en ${ruta}`,
  );
  assert.equal(
    respuesta.headers.get("Referrer-Policy"),
    "strict-origin-when-cross-origin",
    `Referente incorrecto en ${ruta}`,
  );
  assert.equal(
    respuesta.headers.get("Permissions-Policy"),
    "camera=(), microphone=(), geolocation=()",
    `Permisos incorrectos en ${ruta}`,
  );
  return respuesta;
}

const entrada = await pedir("/", 200);
assert.match(entrada.headers.get("Content-Type") ?? "", /text\/html/);
assert.equal(entrada.headers.get("Cache-Control"), "no-store");
const html = await entrada.text();
assert.ok(html.includes('id="root"'), "Falta la entrada de React");
for (const ruta of [
  "/healthz",
  "/monitorear",
  "/almuerzos",
  "/mi-cuenta",
  "/usuarios",
]) {
  const respuesta = await pedir(ruta, 200);
  assert.equal(respuesta.headers.get("Cache-Control"), "no-store");
  assert.ok(
    (await respuesta.text()) === html,
    `La ruta ${ruta} no sirve la entrada de la SPA`,
  );
}
const assets = [
  ...html.matchAll(/(?:src|href)="(\/assets\/[^"\s]+\.(?:js|css))"/g),
].map((m) => m[1]);
assert.ok(
  assets.some((a) => a.endsWith(".js")) &&
    assets.some((a) => a.endsWith(".css")),
  "Faltan assets compilados",
);
for (const ruta of assets) {
  const respuesta = await pedir(ruta, 200);
  assert.match(
    respuesta.headers.get("Content-Type") ?? "",
    ruta.endsWith(".js") ? /(?:javascript|ecmascript)/ : /text\/css/,
  );
  assert.equal(
    respuesta.headers.get("Cache-Control"),
    "public, max-age=31536000, immutable",
  );
  const bytes = (await respuesta.arrayBuffer()).byteLength;
  assert.ok(bytes > 0, `Asset vacío: ${ruta}`);
  if (bytes >= 1024) {
    assert.equal(
      respuesta.headers.get("Content-Encoding"),
      "gzip",
      `Falta compresión en ${ruta}`,
    );
    assert.match(respuesta.headers.get("Vary") ?? "", /accept-encoding/i);
  }
}
for (const ruta of [
  "/assets/no-existe.js",
  ...(apiLocal ? [] : ["/api/v1/usuarios/mi-perfil/"]),
  "/.env",
  "/.git/config",
]) {
  const respuesta = await pedir(ruta, 404);
  assert.equal(respuesta.headers.get("Cache-Control"), "no-store");
}
if (apiLocal) {
  const perfil = await pedir("/api/v1/usuarios/mi-perfil/", 401);
  assert.match(perfil.headers.get("Content-Type") ?? "", /application\/json/);
  assert.equal(perfil.headers.get("Set-Cookie"), null);
  const login = await pedir("/api/v1/autenticacion/iniciar-sesion/", 400, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: "{}",
  });
  assert.match(login.headers.get("Content-Type") ?? "", /application\/json/);
  assert.ok(Number.isFinite(Date.parse(login.headers.get("Date") ?? "")));
  assert.equal(login.headers.get("Set-Cookie"), null);
}
console.log(
  `Docker HTTP correcto: salud, rutas SPA, ${assets.length} assets, caché, encabezados y 404. ${apiLocal ? "Proxy local: perfil sin JWT y validación de login vacía correctos; sin autenticar una cuenta." : "Sin consultas a Django."}`,
);
