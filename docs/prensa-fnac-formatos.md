# Palacio de la Prensa, Fnac · Callao 5 y El Corte Inglés de Callao · formatos

Encargo de Carlos, 21-dic-2026: dar de alta en el Adaptador las pantallas del Palacio de la Prensa y de Fnac · Callao 5, en la plaza del Callao de Madrid, y la de El Corte Inglés de Callao. Las de Callao City Lights, en la misma plaza, están en [callao-city-lights-formatos.md](callao-city-lights-formatos.md).

- **Fichas:** [`adaptaciones/proyectos/prensa-fnac.json`](../adaptaciones/proyectos/prensa-fnac.json) (Palacio de la Prensa y Fnac, que tienen el mismo operador) y [`adaptaciones/proyectos/callao.json`](../adaptaciones/proyectos/callao.json) (El Corte Inglés de Callao).
- **Proyectos de Yokup:** El Corte Inglés de Callao es `callao`, nº 206. **`prensa-fnac` está pendiente de alta en Yokup**: la ficha ya funciona en el Adaptador, porque se muestra aunque Yokup no tenga el proyecto. Cuando exista, hay que añadirlo a `adaptaciones/proyectos/yokup.json` y cambiar la comprobación de `test/proyecto-callao.test.mjs`.
- **Clientes del estudio:** `prensafnac`, nuevo en `data/clientes-mapeo.json`, solo con etiquetas (`#prensafnac`, `#prensa-fnac`) y sin patrones de título: no cambia el dueño de ninguna pieza del Stock (simulado sobre las 2499 piezas). No se usa la etiqueta `palacio`, porque `palacio` ya es otro cliente. El Corte Inglés de Callao usa el cliente que ya existía, `elcorteingles`.
- **Alias en `?proyecto=`:** `prensafnac` y `palacio-prensa-fnac`; `eci-callao` y `callaoeci`.

## Palacio de la Prensa

5 superficies LED, 74 m², pitch 3,9 mm. El operador compone sobre un **lienzo de 4096 × 2160** con el origen arriba a la izquierda, y cada pantalla ocupa una zona:

| Zona (id `prensa-fnac-palacio-…`) | Pantalla | Píxeles | Posición en el lienzo | Posición en la fachada del Adaptador |
|---|---|---|---|---|
| `left-down` | 01 · pantalla baja izquierda | 1024 × 768 | (0, 512) | (1024, 512) |
| `right-down` | 02 · pantalla baja derecha | 1024 × 768 | (3072, 512) | (4096, 512) |
| `left-up` | 03 · lateral izquierdo de la caja | 1024 × 512 | (0, 1280) | (0, 0) |
| `frontal` | 04 · frontal de la caja, sobre la entrada | 4096 × 512 | (0, 0) | (1024, 0) |
| `right-up` | 05 · lateral derecho de la caja | 1024 × 512 | (3072, 1280) | (5120, 0) |

**El número es el de la etiqueta de emisión** (22-dic-2026): la 01 se importa con `#palacioPrensaCallao01`, la 02 con `#palacioPrensaCallao02` y así hasta la 05 ([callao-importacion-por-tags.md](callao-importacion-por-tags.md)). Sale del orden de `zonas` en la ficha, y un test comprueba que coincide con las etiquetas. La primera versión publicada (v.22.12.2026.r1) numeraba 1 el frontal, 2 y 3 los laterales y 4 y 5 las bajas: un archivo `1de5-frontal` de entonces es la 04.

Las zonas suman 4,72 Mpx, el 53 % del lienzo. A 3,9 mm, 74 m² dan unos 4,9 Mpx: cuadra.

En el Adaptador hay dos maneras de entregar:
- **Por pieza**: los 5 formatos estándar `prensa-fnac-palacio-…`, cada uno con su encuadre. Así compone el operador casi todo.
- **Un máster para toda la fachada**: el formato especial `prensa-fnac-palacio-lienzo`. El vídeo se encuadra sobre una fachada de 6144 × 1280: la caja desplegada (lateral, frontal, lateral) y las dos pantallas bajas debajo de sus extremos. Exporta el lienzo de 4096 × 2160 con cada pantalla en su zona y el resto en negro, o un MP4 por pantalla (`palacio-prensa-1de5-left-down-1024x768.mp4`…).

**La fachada es un modelo.** Los laterales doblan la esquina y el Adaptador los pinta planos. La separación real entre la caja y las pantallas bajas, y su retranqueo, no constan: las bajas van pegadas a la caja. Lo que cae fuera de una pantalla se ve sombreado en la vista previa y se pierde. La tarjeta lo explica.

**Entrega** (ficha técnica del operador, diciembre de 2026):
- Vídeo MP4 H.264 a **10 Mb/s**, con 10 s de duración de referencia, a la resolución exacta.
- Imagen JPEG RGB a la resolución exacta.
- El operador también acepta URL o HTML con variables, como franja horaria o tiempo. Eso no sale del Adaptador.

## Fnac · Callao 5

Torre LED vertical sobre la tienda de Fnac, pitch 6 mm. La ficha del operador da **1008 × 4156** como resolución de la pantalla. La emisión va en ciclos de 120 s:
- 100 s de publicidad en los dos tercios de arriba, con la franja del Ayuntamiento debajo (4 piezas de 25 s);
- 20 s de una pieza a toda la torre.

Las piezas duran 10, 20 o 100 s.

| Formato (id `prensa-fnac-callao5-…`) | Píxeles | Estado |
|---|---|---|
| `publicidad` | 1008 × 4156 | la resolución de la ficha; **aviso**: confirmar si es la pantalla entera o la zona de publicidad |
| `programatica` | 1008 × 1792 (9:16) | propuesta de marcos, **pendiente de validar**. Un mupi de 1080 × 1920 entra al 93,3 % sin recortar |
| `ayuntamiento` | 1008 × 1780 | propuesta de marcos, **pendiente de validar**. Las piezas municipales las produce el Ayuntamiento |
| `torre` | 1008 × 5936 | **hipótesis** |

**La hipótesis de 1008 × 5936.** El plano de procesado de la ficha divide la torre en dos zonas de 1008 × 2016 y una de 1008 × 1904. Suman 5936, que es 4156 + 1780: publicidad más franja municipal. Las fuentes públicas hablan de casi 6 Mpx y de unos 220 m², lo que cuadra con 1008 × 5936 a 6 mm. Si la pantalla mide de verdad 1008 × 4156, la torre completa es el formato `publicidad` y `torre` sobra.

**Entrega:**
- Vídeo MP4 H.264 a **20 Mb/s**.
- Imagen JPEG a 150–300 ppp.
- HTML, datos en tiempo real y streaming, que no salen del Adaptador.

**Piezas de 100 s.** El navegador exporta como mucho unos 96 MiB por archivo. A 18 000 kbps eso son 40 s, y la página rechaza un vídeo más largo con un aviso, no lo corta. Para una pieza de 100 s hay que usar la orden de FFmpeg que muestra el «Plan técnico», ejecutada con FFmpeg nativo. El Palacio, a 9000 kbps, llega a 80 s, y su referencia es 10 s.

## El Corte Inglés de Callao

Pantalla LED vertical en la fachada a la plaza: Daktronics, de noviembre de 2014, 10,61 × 18,29 m, pitch 10 mm, **1044 × 1800**. Formato `callao-eci-fachada`, con aviso: la resolución sale de la noticia pública de la instalación y del manual municipal de pantallas de 2023. Admira no tiene todavía la ficha del reproductor real, así que hay que confirmarla antes de emitir.

Según el manual municipal, las piezas del Ayuntamiento duran 25 s, van sin sonido y llevan la Marca Madrid abajo a la derecha. La nota de la ficha pide dejar libre esa esquina.

La ficha usa el perfil `fhd`: sale a 1044 × 1800 sin reducir, en H.264 High@4.0 y a 8000 kbps como mucho.

## Lo nuevo en el Adaptador

Valen para cualquier proyecto:
- **`nativo: true`** en un formato de medidas propias, o en un especial: sale a su resolución exacta aunque pase de 3840 px por lado. El perfil 4K reduciría 4096 × 2160 a 3840 × 2024 y 1008 × 4156 a 930 × 3840. Solo se admite con `compatibilidad: "uhd"` y si cabe en H.264 High@5.1 a los fps de la ficha: 36 864 macrobloques por fotograma y 983 040 por segundo. 4096 × 2160 cabe a 25 fps, pero no a 30.
- **`maxKbps` por formato**, que manda sobre `ajustes.maxKbps`, para tener dos topes en la misma ficha: Palacio y Fnac.
- **Especial con `zonas`**, en vez de `celda` y `rejilla`, para pantallas de tamaños distintos sobre un lienzo:

  ```json
  {"entrega": [4096, 2160], "pared": {"ancho": 6144, "alto": 1280},
   "zonas": [{"id": "left-down", "nombre": "01 baja izquierda", "nameEn": "01 lower left", "entrega": [0, 512, 1024, 768], "pared": [1024, 512]}, …],
   "pantallas": 5}
  ```

  `validateFicha` comprueba:
  - de 2 a 32 zonas: con una sola no hay lienzo que componer;
  - píxeles pares y lados de 64 px o más;
  - que cada zona quepa en la entrega y en la pared;
  - que no se solapen en ninguna de las dos;
  - que haya una zona por pantalla;
  - y que `nameEn`, si está, sea texto. Sale en el plan técnico en inglés.

  Los supuestos del modelo (`ambiguedades`) pueden ir como texto, como los de Altadis, o como `{es, en}`. Los del Palacio van en los dos idiomas. En la tarjeta salen como «Supuesto del modelo», porque no vienen de un PDF del cliente.

  Cada pantalla se lleva su parte del bitrate según sus píxeles: en el Palacio, 4000 kbps el frontal, 1000 cada lateral y 1500 cada pantalla baja. Cada una sale a H.264 nivel 4.0 mientras quepa (8192 macrobloques; el frontal entra justo), y a 5.1 si no. La fachada puede tener huecos, también en el gemelo 3D.

## Bitrate

Topes de la ficha: **9000 kbps en el Palacio y 18 000 kbps en Fnac**, con el búfer de 1 s que arranca a medias, como en Callao City Lights.

Se midió con FFmpeg nativo, ejecutando las órdenes del Adaptador sobre vídeo con mucho ruido a la resolución de cada formato, con sonido. El total incluye el audio, AAC a 128 kbps.

| Formato | Tope | Clip de 1 s | 2 s | 4 s | 10 s |
|---|---|---|---|---|---|
| Palacio · laterales 1024 × 512 | 9000 kbps | 9,0 Mb/s | 9,0 Mb/s | 9,1 Mb/s | 9,1 Mb/s |
| Palacio · frontal 4096 × 512 | 9000 kbps | 10,2 Mb/s ✗ | 9,6 Mb/s | 9,2 Mb/s | 9,2 Mb/s |
| Palacio · bajas 1024 × 768 | 9000 kbps | 10,8 Mb/s ✗ | 9,9 Mb/s | 9,3 Mb/s | 9,1 Mb/s |
| Palacio · lienzo 4096 × 2160 | 9000 kbps | 8,5 Mb/s | 9,4 Mb/s | 8,9 Mb/s | 9,0 Mb/s |
| Fnac · publicidad y torre | 18 000 kbps | 20,0 Mb/s ✗ | 18,4 a 19,1 Mb/s | 18,1 a 18,6 Mb/s | 18,1 Mb/s |
| Fnac · marcos 1008 × 1792 y 1780 | 18 000 kbps | 21,4 Mb/s ✗ | 19,2 Mb/s | 18,1 a 18,2 Mb/s | 18,1 Mb/s |

Por pantalla, el lienzo del Palacio da 4,0 Mb/s al frontal, 1,0 a cada lateral y 1,5 a cada baja, con nivel 4.0 en todas.

Antes se probó con 9500 y 19 000. Los clips de 10 s quedaban en 9,6 y 19,1 Mb/s, pero los de 2 s ya pasaban de 10 y de 20 Mb/s: 10,3 Mb/s en el Palacio y 20,3 en Fnac. Con los de 1 s se llegaba a 11,3 y 22,5. Bajar un 5 % deja por debajo todo clip de 2 s o más, y en calidad no se nota. Las piezas de estas pantallas duran 10, 20 o 100 s.

**Por segundos sueltos.** En un clip de ruido de 10 s, el peor segundo llega a 11,4–11,7 Mb en el Palacio y a 21,8–22,9 Mb en Fnac. Un búfer de 1 s lo permite. Si el operador mide el pico de cada segundo, y no la media del archivo, hay que bajar el búfer o el tope: con el búfer a un cuarto, el Palacio a 9500 kbps queda en 10,4 Mb en el peor segundo. Está entre las preguntas para el operador.

## Pendiente de confirmar con el operador

- La medida real de la torre de Fnac: 1008 × 4156 o 1008 × 5936. Y la propuesta de marcos.
- Los fps de las dos pantallas. La ficha usa 25.
- Si 10 y 20 Mb/s son techos o el bitrate de referencia, y si se miden como media del archivo o por segundo.
- El modelo de los reproductores, y si decodifican H.264 de más de 4096 px de lado, porque la torre completa tiene 5936.
- La distancia real entre la caja del Palacio y sus pantallas bajas.
- La ficha del reproductor de El Corte Inglés de Callao.

## Pruebas

- `node --test test/proyecto-callao.test.mjs` comprueba:
  - las dos fichas, el mapa de píxeles del lienzo y la fachada;
  - el bitrate y el nivel de cada pantalla y los nombres de archivo;
  - la resolución nativa y los topes por formato;
  - que `validateFicha` rechaza las zonas mal hechas;
  - que los videowalls de Altadis no cambian;
  - el gemelo 3D con huecos;
  - la cuenta de El Corte Inglés, los alias y el índice;
  - el cliente del Stock.
- `PLAYWRIGHT_MODULE=… node --test test/proyecto-callao.e2e.test.mjs` usa un navegador real, sin red y con la sesión simulada. Comprueba:
  - la cuenta del operador y la de El Corte Inglés;
  - la vista de la fachada con sus huecos y del lienzo con el negro;
  - el plan técnico de un vídeo: 9000 y 18 000 kbps, 4096 × 512 y 1008 × 5936 sin reducir, y el bitrate de cada pantalla;
  - los botones de exportar;
  - los alias y el inglés.
