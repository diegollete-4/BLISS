import { test } from "node:test";
import assert from "node:assert/strict";
import { CORREO, TELEFONO, UUID, fechaValida, imagenValida, limitar, texto } from "../src/util.js";

test("texto: recorta, y devuelve vacío si no es texto o se pasa del máximo", () => {
  assert.equal(texto("  hola  ", 10), "hola");
  assert.equal(texto("abcdef", 3), "");
  assert.equal(texto(123, 10), "");
  assert.equal(texto(undefined, 10), "");
});

test("fechaValida: rechaza fechas imposibles y formatos raros", () => {
  assert.equal(fechaValida("2026-12-25"), true);
  assert.equal(fechaValida("2028-02-29"), true); // año bisiesto
  assert.equal(fechaValida("2027-02-29"), false);
  assert.equal(fechaValida("2026-02-31"), false);
  assert.equal(fechaValida("2026-13-01"), false);
  assert.equal(fechaValida("0000-01-01"), false);
  assert.equal(fechaValida("25/12/2026"), false);
  assert.equal(fechaValida(20261225), false);
  assert.equal(fechaValida(undefined), false);
});

test("imagenValida: vacío, base64 de imagen o https; nada más", () => {
  assert.equal(imagenValida(""), true);
  assert.equal(imagenValida("data:image/jpeg;base64,/9j/4AAQSkZJRg=="), true);
  assert.equal(imagenValida("https://ejemplo.com/foto.jpg"), true);
  assert.equal(imagenValida("javascript:alert(1)"), false);
  assert.equal(imagenValida("data:text/html;base64,PHNjcmlwdD4="), false);
  assert.equal(imagenValida("http://ejemplo.com/foto.jpg"), false);
  assert.equal(imagenValida("data:image/png;base64," + "A".repeat(400_000)), false);
  assert.equal(imagenValida(null), false);
});

test("UUID, CORREO y TELEFONO", () => {
  assert.equal(UUID.test("3F2504E0-4F89-41D3-9A0C-0305E82C3301"), true);
  assert.equal(UUID.test("no-es-uuid"), false);
  assert.equal(CORREO.test("a@b.co"), true);
  assert.equal(CORREO.test("a@b"), false);
  assert.equal(TELEFONO.test("667 123 4567"), true);
  assert.equal(TELEFONO.test("+52 (667) 123-4567"), true);
  assert.equal(TELEFONO.test("12345"), false);
  assert.equal(TELEFONO.test("abc1234567"), false);
});

function falsaRespuesta() {
  return {
    codigo: 200, cuerpo: null, cabeceras: {},
    set(k, v) { this.cabeceras[k] = v; return this; },
    status(c) { this.codigo = c; return this; },
    json(c) { this.cuerpo = c; return this; },
  };
}

test("limitar: deja pasar hasta el máximo, bloquea con 429 y se reinicia después de la ventana", async () => {
  const mw = limitar({ max: 2, ventanaMs: 60 });
  const peticion = () => {
    const res = falsaRespuesta();
    let paso = false;
    mw({ ip: "1.2.3.4" }, res, () => { paso = true; });
    return { res, paso };
  };
  assert.equal(peticion().paso, true);
  assert.equal(peticion().paso, true);
  const bloqueada = peticion();
  assert.equal(bloqueada.paso, false);
  assert.equal(bloqueada.res.codigo, 429);
  assert.ok(Number(bloqueada.res.cabeceras["Retry-After"]) >= 1);

  // otra IP no se ve afectada
  const otra = falsaRespuesta();
  let paso = false;
  mw({ ip: "5.6.7.8" }, otra, () => { paso = true; });
  assert.equal(paso, true);

  await new Promise((ok) => setTimeout(ok, 80));
  assert.equal(peticion().paso, true);
});
