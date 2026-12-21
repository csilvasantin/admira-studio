# Callao · importar contenido por destino

Carlos, 21-dic-2026. En la ventana **Importar** de admira.studio, escribe el destino en **Etiquetas** antes de importar el archivo o la URL:

| Etiqueta | Destino de la demo |
|---|---|
| `#palacioPrensaCallao01` | Abajo izquierda · pantalla principal de PalacioPrensa4D |
| `#palacioPrensaCallao02` | Abajo derecha |
| `#palacioPrensaCallao03` | Arriba · lateral izquierdo |
| `#palacioPrensaCallao04` | Arriba · central |
| `#palacioPrensaCallao05` | Arriba · lateral derecho |
| `#palacioPrensaCallao` | Contenido común para las pantallas sin contenido específico |
| `#FnacCallao` | Pantalla stretch de Fnac, en la demo de Callao |

Las etiquetas de destino se resaltan en negrita con una explicación del destino. Mayúsculas y `#` son opcionales; también se reconocen si van en el título o comentario. Se pueden combinar destinos para mostrar la pieza en las pantallas elegidas. Una pieza con 01 no se añade automáticamente al grupo común ni a 02–05. El importador las prioriza para que no se pierdan al llegar al límite de 22 etiquetas.

Conserva también la etiqueta del cliente cuando corresponda: los destinos no cambian la cuenta ni la propiedad de la pieza. Usa imágenes o vídeos para las pantallas. La etiqueta dirige el contenido; no modifica su formato. La vista del gemelo conserva la relación de aspecto, incluidas las bandas necesarias en sus cinco proporciones.

Al terminar la importación, la pieza debe aparecer en Stock con su etiqueta. El player recoge el contenido desde el Stock con el refresco habitual de un minuto. No hay que copiarlo a mano a cada playlist.

- [PalacioPrensa4D en Win95](https://www.admira.live/windows95/?abrir=palacioprensa4d)
- [Plaza de Callao y Fnac](https://admira.tv/adcelerate/callao/)

Los nombres anteriores `callaoFNAC`, `callaoPalacioPrensa`, `callaoTaquillaOeste` y `callaoTaquillaEste` siguen siendo alias en admira.tv. Cada pantalla busca primero su hashtag numerado. Si no tiene imagen o vídeo propio, usa `palacioPrensaCallao`; un error de lectura muestra error, sin sustituir el encargo por otra pantalla. Las pantallas que usan el común comparten esa reproducción; las numeradas con contenido propio son independientes. La 01 abre la demo y es el destino de «Pantalla principal». La segmentación es por pantalla, sin datos de público. La emisión de ECI y Cines conserva sus destinos.

Los cambios propios del importador y de las etiquetas funcionales están declarados en `marca.json`, además del resultado generado, para conservarlos en la siguiente sincronización del espejo.
