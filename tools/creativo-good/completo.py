"""Creativo GOOD a duración completa: cálculo puro (sin ComfyUI) para el puente local.

El modelo (Wan 2.1 VACE 1.3B) genera 49 fotogramas a 16 fps por pasada, unos 3 s. Para cubrir
todo el vídeo se trocea en tramos que se solapan O fotogramas: el tramo siguiente recibe esos
fotogramas ya generados como contexto fijo (máscara 0), así el fondo continúa sin saltos, y al
coser se funden linealmente. El fondo se genera a ~480p y se escala al formato final; encima va
el original a su resolución nativa con un fundido corto en los bordes que tocan lo generado.
"""
import math

L = 49          # fotogramas por pasada (4n+1, lo que pide Wan)
O = 9           # solape entre tramos
S = L - O       # avance por tramo: 40 fotogramas = 2,5 s
FPS = 16
PRESUPUESTO = 560000  # píxeles del lienzo del modelo; 864×480 = 414720
MAX_SEGUNDOS = 600
SEG_POR_TRAMO = 340   # medido en este Mac Studio con 864×480 y 20 pasos (333,96 s)


def _m16(v, arriba=True):
    return int(math.ceil(v / 16) * 16) if arriba else max(16, int(math.floor(v / 16) * 16))


def _par(v):
    return max(2, int(round(v / 2)) * 2)


def geometria(sw, sh, W, H):
    """Lienzo del modelo, ventana con la proporción exacta del formato y sitio del original.

    Devuelve dict con: modelo (Wm, Hm), ventana (cx, cy, wc, hc) dentro del lienzo, original en el
    lienzo (rx, ry, rw, rh), original en el formato final (RX, RY, RW, RH) y bordes que tocan relleno.
    """
    if min(sw, sh, W, H) <= 0:
        raise ValueError('medidas no válidas')
    a = W / H
    if not 0.25 <= a <= 4:
        raise ValueError('proporción fuera de rango')
    if a >= 1:
        Hm = min(480, _m16(math.sqrt(PRESUPUESTO / a), False)); Wm = _m16(Hm * a)
    else:
        Wm = min(480, _m16(math.sqrt(PRESUPUESTO * a), False)); Hm = _m16(Wm / a)
    if Wm / Hm > a:
        hc = Hm; wc = min(Wm, int(round(Hm * a)))
    else:
        wc = Wm; hc = min(Hm, int(round(Wm / a)))
    cx, cy = (Wm - wc) // 2, (Hm - hc) // 2
    f = min(wc / sw, hc / sh)
    rw, rh = min(wc, _par(sw * f)), min(hc, _par(sh * f))
    rx, ry = cx + (wc - rw) // 2, cy + (hc - rh) // 2
    F = min(W / sw, H / sh)
    RW, RH = min(W, _par(sw * F)), min(H, _par(sh * F))
    RX, RY = (W - RW) // 2, (H - RH) // 2
    bordes = {'izq': RX > 0, 'arr': RY > 0, 'der': W - RX - RW > 0, 'aba': H - RY - RH > 0}
    relleno = 1 - (RW * RH) / (W * H)
    if relleno < 0.02:
        raise ValueError('el vídeo ya tiene el formato pedido')
    return {'modelo': (Wm, Hm), 'ventana': (cx, cy, wc, hc), 'original': (rx, ry, rw, rh),
            'final': (RX, RY, RW, RH), 'formato': (W, H), 'bordes': bordes, 'relleno': round(relleno, 4)}


def fotogramas(duracion):
    return max(1, int(math.ceil(duracion * FPS - 1e-6)))


def tramos(N):
    """Inicio (en fotogramas a 16 fps) de cada pasada de L fotogramas."""
    n = 1 if N <= L else 1 + int(math.ceil((N - L) / S))
    return [k * S for k in range(n)]


def estimacion(N, modelo, seg_por_tramo=SEG_POR_TRAMO):
    Wm, Hm = modelo
    return int(round(len(tramos(N)) * seg_por_tramo * (Wm * Hm) / (864 * 480)))


def mascara_vace(geo, feather=16):
    """Máscara del modelo (alto×ancho, 0..1): 1 donde hay que inventar; dentro del original, rampa
    cuadrática junto a los bordes con relleno (igual que ImagePadForOutpaint de ComfyUI)."""
    import numpy as np
    Wm, Hm = geo['modelo']; rx, ry, rw, rh = geo['original']
    m = np.ones((Hm, Wm), dtype=np.float32)
    t = np.zeros((rh, rw), dtype=np.float32)
    izq, arr, der, aba = rx > 0, ry > 0, Wm - rx - rw > 0, Hm - ry - rh > 0
    if feather > 0 and feather * 2 < rh and feather * 2 < rw:
        i = np.arange(rh, dtype=np.float32)[:, None]; j = np.arange(rw, dtype=np.float32)[None, :]
        big = np.float32(max(rw, rh))
        d = np.minimum.reduce([
            np.broadcast_to(i if arr else big, (rh, rw)), np.broadcast_to(rh - i if aba else big, (rh, rw)),
            np.broadcast_to(j if izq else big, (rh, rw)), np.broadcast_to(rw - j if der else big, (rh, rw))])
        v = np.clip((feather - d) / feather, 0, 1)
        t = np.where(d < feather, v * v, 0).astype(np.float32)
    m[ry:ry + rh, rx:rx + rw] = t
    return m


def mascara_dura(geo):
    """1 fuera del original, 0 dentro: para componer el contexto del tramo siguiente."""
    import numpy as np
    Wm, Hm = geo['modelo']; rx, ry, rw, rh = geo['original']
    m = np.ones((Hm, Wm, 1), dtype=np.float32); m[ry:ry + rh, rx:rx + rw] = 0
    return m


def fundido(geo):
    """Ancho del fundido del original en el formato final: 1,5 % del lado corto, entre 4 y 48 px."""
    W, H = geo['formato']
    return max(4, min(48, int(round(min(W, H) * 0.015))))


def alfa_original(geo):
    """Alfa (alto×ancho, uint8) del original en el formato final: 255 dentro, rampa en los bordes
    que tocan lo generado; los bordes del formato quedan nítidos."""
    import numpy as np
    RX, RY, RW, RH = geo['final']; b = geo['bordes']; f = fundido(geo)
    i = np.arange(RH, dtype=np.float32)[:, None] + 0.5; j = np.arange(RW, dtype=np.float32)[None, :] + 0.5
    a = np.ones((RH, RW), dtype=np.float32)
    if b['arr']: a = np.minimum(a, np.clip(i / f, 0, 1))
    if b['aba']: a = np.minimum(a, np.clip((RH - i) / f, 0, 1))
    if b['izq']: a = np.minimum(a, np.clip(j / f, 0, 1))
    if b['der']: a = np.minimum(a, np.clip((RW - j) / f, 0, 1))
    return np.round(a * 255).astype(np.uint8)


def control(tramo, previos, originales, geo):
    """Fotogramas de control y máscaras de una pasada.

    previos: los L fotogramas generados en la pasada anterior (o None en la primera).
    originales: los L fotogramas del original encajado en el lienzo con gris en los márgenes.
    En las pasadas siguientes, los O primeros fotogramas son el fondo ya generado con el original
    real encima y máscara 0 (contexto fijo); el resto, el original con máscara de relleno."""
    import numpy as np
    ctrl = originales.astype(np.float32)
    mv = mascara_vace(geo); masc = np.repeat(mv[None], len(ctrl), axis=0)
    if tramo > 0 and previos is not None:
        dura = mascara_dura(geo)
        ctrl[:O] = previos[S:S + O].astype(np.float32) * dura + ctrl[:O] * (1 - dura)
        masc[:O] = 0
    return np.clip(np.round(ctrl), 0, 255).astype(np.uint8), masc


def coser(pasadas, N):
    """Une las pasadas en un único fondo de N fotogramas, fundiendo los O de solape.
    pasadas: iterable de arrays (L, alto, ancho, 3) en orden. Generador de fotogramas uint8."""
    import numpy as np

    def piezas():
        cola = None
        for f in pasadas:
            f = np.asarray(f)
            if cola is not None:
                for i in range(O):
                    a = (i + 1) / (O + 1)
                    yield np.round(cola[i].astype(np.float32) * (1 - a) + f[i].astype(np.float32) * a).astype(np.uint8)
                f = f[O:]
            yield from f[:-O]
            cola = f[-O:]
        if cola is not None:
            yield from cola

    for n, fr in enumerate(piezas()):
        if n >= N:
            return
        yield fr
