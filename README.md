# Parné

Nóminas, contratos, IRPF y convenio para dos personas. Página estática con los datos cifrados en Firestore.

- `config.js`: datos del proyecto de Firebase (no son secretos).
- `firestore.rules`: reglas que hay que publicar en Firestore.
- `fuente/nube.js`: acceso y datos; se empaqueta en `vendor/nube.js` con `esbuild fuente/nube.js --bundle --minify --format=iife --target=safari15 --outfile=vendor/nube.js` (necesita el paquete `firebase`).
- `calc.js`: IRPF y convenio. `cripto.js`: cifrado. `app.js`: pantallas.

El código de acceso y los datos no están en este repositorio. No borres `acceso/puerta` ni `seguridad/llave` en Firestore: sin ellos los datos no se pueden recuperar.

## Publicar una versión

Sube el número `?v=` de todos los archivos en `index.html` y añade la misma versión, con sus cambios, al principio de `version.json`.

## Lectura de archivos

`leer.js` interpreta nóminas y contratos en el propio dispositivo. Las fotos y los escaneados se leen con Tesseract (`vendor/ocr`, licencia Apache 2.0), que solo se descarga cuando hace falta. Ningún archivo se envía a otro servicio.
