# Copia de admira-design

Copia exacta de seis ficheros del repositorio `csilvasantin/admira-design`, commit `22e9012e8f79e3bdddb01eaedd79b95a5366ecb8`.

Antes se cargaban de `www.carlossilva.info`. Cuando ese dominio no responde, las páginas esperan unos 20 segundos
a que falle, así que admira.studio los sirve desde aquí.

**No los edites aquí.** Cambia el original y trae la copia, desde la raíz del repositorio:

```sh
for f in tokens.css nav.css contact-panel.css contact-panel.js emission-calendar.css emission-calendar.js; do
  gh api "repos/csilvasantin/admira-design/contents/$f" -H "Accept: application/vnd.github.raw" > "assets/admira-design/$f"
done
```

Después, actualiza el commit de arriba.
