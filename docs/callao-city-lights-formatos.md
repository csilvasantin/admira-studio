# Callao City Lights · formatos del Circuito Gran Vía

Encargo de Carlos, 21-dic-2026: dar de alta el proyecto Callao City Lights y sus formatos en el Adaptador.

- **Proyecto Yokup:** `callao-city-lights`, «Callao City Lights», nº 210. No confundir con `callao` (nº 206), que es El Corte Inglés de Callao.
- **Ficha:** [`adaptaciones/proyectos/callao-city-lights.json`](../adaptaciones/proyectos/callao-city-lights.json).
- **Cliente del estudio:** `callaocitylights`, en `data/clientes-mapeo.json`. Una cuenta asignada a ese cliente ve solo este proyecto. El Stock le atribuye lo etiquetado `#callaocitylights` o `#callao-city-lights` y lo que diga «Callao City Lights», separado por espacios, guiones o guiones bajos. No cuenta lo que solo dice «Callao», ni «CallaoCityLights» todo junto: así se titulan piezas del Stock de El Corte Inglés de Callao, etiquetadas `#callao`, que siguen siendo de su dueño.
- **Alias en `?proyecto=`:** `callaocitylights` y `circuito-gran-via`.

## El circuito

Callao City Lights comercializa la publicidad exterior del Circuito Gran Vía, en Madrid: 15 pantallas LED en 4 sedes, unos 460 m². Las marquesinas y los halls de 3 pantallas se entregan como **un archivo único** que respeta los cortes entre pantallas. Por eso son **7 archivos**, no 15.

| Formato (id `callao-city-lights-…`) | Sede | Píxeles | Pantallas y cortes | Medidas · pitch | Estado |
|---|---|---|---|---|---|
| `cines-callao-plaza` | Cines Callao, fachada a la plaza | 1696 × 1664 | 1 | 10,20 × 9,90 m · 6 mm | vigente |
| `cines-callao-gran-via` | Cines Callao, fachada a Gran Vía | 2144 × 1664 | 1 | 12,90 × 9,90 m · 6 mm | vigente |
| `rialto-marquesina` | Teatro Rialto, Gran Vía 54 | 2256 × 432 | 3: 480 \| 1392 \| 384 | 15,04 × 2,88 m · 6,6 mm | vigente |
| `lope-de-vega-marquesina` | Teatro Lope de Vega, Gran Vía 57 | 3552 × 432 | 3: 672 \| 2208 \| 672 | 23,68 × 2,88 m · 6,6 mm | **provisional** |
| `lope-de-vega-hall` | Teatro Lope de Vega, hall | 3816 × 792 | 3 en U: 1224 \| 1368 \| 1224 | 16,96 × 3,52 m · 4,4 mm | **provisional** |
| `coliseum-marquesina` | Teatro Ocaso Coliseum, Gran Vía 78 | 2592 × 336 | 3: 576 \| 1440 \| 576 | 17,33 × 2,30 m · 6,6 mm | **provisional** |
| `coliseum-hall` | Teatro Ocaso Coliseum, sobre la entrada | 1800 × 432 | 1 | 8,10 × 1,91 m · 4,4 mm | **provisional** |

**Provisional.** En noviembre de 2026, Callao City Lights y Stage Entertainment cambiaron las 10 pantallas del Lope de Vega y del Coliseum por otras «de mayor resolución», de LG según Escudo Digital. Nadie ha publicado aún los píxeles nuevos: ni la web del operador ni la prensa. Esos 4 formatos usan los de la especificación de 2022/2023 y su tarjeta lo avisa. Hay que pedir la ficha actualizada al operador y cambiar la ficha del proyecto cuando llegue. Los Cines Callao (LG de 2019) y el Rialto (2022) no entraron en esa renovación, pero Escudo Digital dice que la renovación se extenderá a todo el circuito en los próximos meses: conviene volver a comprobarlo en 2027.

**Cortes.** La división entre pantallas viene del esquema en píxeles de la especificación. En la marquesina del Lope de Vega, que los tramos de 672 px sean los laterales y el de 2208 el frente se deduce de la foto y del esquema. Lo mismo vale para el tramo de 1368 px del hall, que sería el del fondo. Los metros de cada tramo no constan.

## Entrega

Lo pide la especificación y la página de recomendaciones del operador:

- Vídeo MP4 H.264 a **menos de 10 Mb/s**, a la resolución exacta. Imagen JPG, PNG, BMP o TIFF en RGB, a la resolución exacta.
- **Sin sonido**: las pantallas no tienen audio, así que los diálogos van subtitulados.
- Spot de **10 s** normalmente, con el producto en pantalla al menos 3 s. El logo del anunciante es obligatorio.
- El material llega al operador 72 h antes de emitir, por el canal comercial que indique. La especificación trae direcciones personales; no se copian aquí.
- La especificación no da los fps. La ficha usa 25, como el resto de proyectos.

**Bitrate.** La ficha pone `ajustes.maxKbps: 8000`. Con ese tope, el Adaptador codifica a 8000 kbps como mucho, en vez de los 20 000 kbps del perfil 4K. Con un origen de bitrate conocido y bajo, puede quedarse por debajo. El búfer VBV pasa de 2 s a 1 s y arranca a medias (`-rc_init_occupancy`), no al 90 % que pone x264 por defecto. Ese arranque es lo que mantiene los clips cortos por debajo de 10 Mb/s: x264 se gasta al principio lo que encuentra en el búfer.

Se midió con FFmpeg nativo, ejecutando las órdenes que muestra la página («Plan técnico») sobre vídeo con mucho ruido y con pista de sonido. El total incluye el audio, AAC a 128 kbps. En Crear entran las marquesinas del Lope y del Coliseum con un vídeo 16:9, y salen igual.

| Tope y búfer | Clip de 1 s | 2 s | 4 s | 10 s |
|---|---|---|---|---|
| 9000 kbps · 2 s, lleno al 90 % | | 11,9 Mb/s ✗ | 10,7 Mb/s ✗ | 9,7 Mb/s |
| 8000 kbps · 1 s, lleno al 90 % | 9,9 a 11,2 Mb/s ✗ | 9,1 a 9,8 Mb/s | 8,9 Mb/s | 8,2 a 8,3 Mb/s |
| **8000 kbps · 1 s, a medias (lo que hace el Adaptador), los 7 formatos** | **8,0 a 8,3 Mb/s** | **8,1 a 8,2 Mb/s** | **8,1 Mb/s** | **7,9 a 8,0 Mb/s** |

La fila del medio no se midió en los 7 formatos, solo en 4. La de 10 s, sin sonido. Un vídeo de menos de 1 s sí puede pasarse, aunque ningún spot de este circuito dura tan poco: en las dos pantallas más pequeñas, el Rialto y el hall del Coliseum, se midieron 10,2 Mb/s en 0,5 s y 13 Mb/s en 0,2 s.

## Fuera de este proyecto

Hay otras pantallas en la plaza de Callao que no son de este operador:
- **Palacio de la Prensa** y la vertical de Plaza del Callao 5: las explota Super 8 Media.
- **Capitol / Edificio Carrión**: lo explota Capitol Gran Vía.

Si hace falta cubrir toda la plaza, cada operador sería otro proyecto, con su propia especificación.

## Fuentes

Consultadas el 21-dic-2026:
- [Web del operador · Circuito Gran Vía](https://callaocitylights.es/circuito_gran_via/). La especificación técnica oficial, en PDF, está enlazada desde ahí: creada el 12-jul-2022 y modificada el 12-sep-2023. Para los Cines Callao, la noticia de Digital AV Magazine de 2019 da la misma resolución.
- [Recomendaciones DOOH del operador](https://callaocitylights.es/landing-recomendaciones-dooh/)
- [Renovación de las pantallas del Lope de Vega y del Ocaso Coliseum](https://callaocitylights.es/pantallas/circuito-gran-via-renueva-las-pantallas-exteriores-de-los-teatros-lope-de-vega-y-ocaso-coliseum/) e [IPMARK](https://ipmark.com/circuito-gran-via-renueva-las-pantallas-exteriores-de-los-teatros/), noviembre de 2026
- [Escudo Digital, 2-dic-2026](https://www.escudodigital.com/empresas/el-circuito-gran-via-renueva-sus-pantallas-led-para-mejorar-la-calidad-de-imagen-y-reducir-el-consumo-energetico.html): LG como fabricante, y la renovación del resto del circuito
- [TotalMedios, 1-dic-2026](https://www.totalmedios.com/nota/66032/callao-city-lights-y-stage-entertainment-actualizan-las-pantallas-digitales-del-circuito-gran-via-en-madrid)
- [Digital AV Magazine, 2022](https://www.digitalavmagazine.com/en/2022/06/08/callao-city-lights-lanza-el-mayor-circuito-digital-de-gran-formato-en-entorno-urbano-de-espana) y [2019](https://www.digitalavmagazine.com/en/2019/04/23/cines-callao-renueva-pantallas-digitales-en-pro-calidad-imagen-y-eficiencia-led)

## Pruebas

- `node --test test/callao-city-lights.test.mjs` comprueba:
  - la ficha, con el id de Yokup, los 7 tamaños y cortes de la especificación y los avisos;
  - el tope y el búfer en Adaptar, en Crear y en los videowalls;
  - las campañas y el índice;
  - la vista de una cuenta del cliente;
  - la atribución en el Stock.
- `PLAYWRIGHT_MODULE=… node --test test/callao-city-lights.e2e.test.mjs` usa un navegador real, sin red y con la sesión simulada. Comprueba:
  - que una cuenta de Callao ve solo su proyecto, con vertical y horizontal delante;
  - que las líneas de corte solo aparecen donde hay corte;
  - el plan técnico de un vídeo: 8000 kbps con búfer de 1 s a medias en los 7 formatos, y nada de eso en los de siempre;
  - el alias en la dirección;
  - el inglés.
