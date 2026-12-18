"""Creativo GOOD a duración completa: geometría, tramos, máscaras, contexto y costura.
Necesita numpy (el entorno de GOOD lo tiene): sin numpy se omite."""
import importlib.util
import pathlib
import unittest

spec = importlib.util.spec_from_file_location('completo', pathlib.Path(__file__).parents[1] / 'tools/creativo-good/completo.py')
C = importlib.util.module_from_spec(spec)
spec.loader.exec_module(C)
try:
    import numpy as np
except ImportError:  # pragma: no cover
    np = None


class Geometria(unittest.TestCase):
    def test_vertical_a_horizontal(self):
        g = C.geometria(1080, 1920, 1920, 1080)
        self.assertEqual(g['modelo'], (864, 480))
        self.assertEqual(g['ventana'], (5, 0, 853, 480))
        self.assertEqual(g['original'], (296, 0, 270, 480))
        self.assertEqual(g['final'], (656, 0, 608, 1080))  # mismo sitio que el Creativo de imagen
        self.assertEqual(g['bordes'], {'izq': True, 'arr': False, 'der': True, 'aba': False})
        self.assertAlmostEqual(g['relleno'], 0.6833, places=3)

    def test_horizontal_a_vertical_y_extremos(self):
        g = C.geometria(1920, 1080, 1080, 1920)
        self.assertEqual(g['modelo'], (480, 864))
        self.assertTrue(g['bordes']['arr'] and g['bordes']['aba'])
        ancho = C.geometria(1080, 1080, 3840, 1080)  # 32:9, lienzo acotado
        Wm, Hm = ancho['modelo']
        self.assertLessEqual(Wm * Hm, C.PRESUPUESTO * 1.1)
        self.assertEqual((Wm % 16, Hm % 16), (0, 0))

    def test_rechaza_mismo_formato_y_proporciones_imposibles(self):
        with self.assertRaises(ValueError):
            C.geometria(1920, 1080, 1280, 720)
        with self.assertRaises(ValueError):
            C.geometria(1920, 1080, 5000, 1000)


class Tramos(unittest.TestCase):
    def test_cubren_todo_el_video(self):
        self.assertEqual(C.tramos(49), [0])
        self.assertEqual(C.tramos(50), [0, 40])
        self.assertEqual(C.tramos(89), [0, 40])
        self.assertEqual(C.tramos(90), [0, 40, 80])
        for N in range(1, 400):
            t = C.tramos(N)
            self.assertGreaterEqual(t[-1] + C.L, N)
            self.assertTrue(len(t) == 1 or t[-1] < N)

    def test_estimacion_crece_con_tramos_y_area(self):
        self.assertEqual(C.estimacion(49, (864, 480), 340), 340)
        self.assertEqual(C.estimacion(90, (864, 480), 340), 1020)
        self.assertGreater(C.estimacion(49, (1120, 480), 340), 340)


@unittest.skipUnless(np, 'numpy')
class Mascaras(unittest.TestCase):
    def setUp(self):
        self.g = C.geometria(1080, 1920, 1920, 1080)

    def test_mascara_del_modelo(self):
        m = C.mascara_vace(self.g)
        rx, ry, rw, rh = self.g['original']
        self.assertEqual(m.shape, (480, 864))
        self.assertEqual(m[240, 0], 1)
        self.assertEqual(m[240, rx + rw // 2], 0)
        self.assertEqual(m[240, rx], 1)                      # borde con relleno: rampa
        self.assertAlmostEqual(float(m[240, rx + 8]), 0.25)  # ((16 - 8) / 16)²
        self.assertEqual(m[0, rx + rw // 2], 0)              # borde del formato: sin rampa

    def test_alfa_del_original(self):
        a = C.alfa_original(self.g)
        RX, RY, RW, RH = self.g['final']
        self.assertEqual(a.shape, (RH, RW))
        self.assertEqual(a[RH // 2, RW // 2], 255)
        self.assertLess(a[RH // 2, 0], 20)
        self.assertEqual(a[0, RW // 2], 255)
        self.assertEqual(C.fundido(self.g), 16)


@unittest.skipUnless(np, 'numpy')
class ContextoYCostura(unittest.TestCase):
    def test_contexto_del_tramo_siguiente(self):
        g = C.geometria(1080, 1920, 1920, 1080)
        Wm, Hm = g['modelo']; rx, ry, rw, rh = g['original']
        orig = np.full((C.L, Hm, Wm, 3), 128, np.uint8); orig[:, ry:ry + rh, rx:rx + rw] = 200
        prev = np.full((C.L, Hm, Wm, 3), 50, np.uint8)
        c0, m0 = C.control(0, None, orig, g)
        self.assertTrue((c0 == orig).all()); self.assertEqual(float(m0[0, 240, 0]), 1)
        c1, m1 = C.control(1, prev, orig, g)
        self.assertTrue((m1[:C.O] == 0).all())
        self.assertEqual(c1[0, 240, 0, 0], 50)                # margen: lo generado antes
        self.assertEqual(c1[0, 240, rx + rw // 2, 0], 200)    # centro: el original real
        self.assertEqual(c1[C.O, 240, 0, 0], 128)             # después: gris por inventar
        self.assertEqual(float(m1[C.O, 240, 0]), 1)

    def test_costura_continua_y_con_la_duracion_exacta(self):
        for N in [30, 49, 50, 89, 90, 131, 200]:
            g = np.arange(N + C.L, dtype=np.float32)
            pasadas = [np.repeat(np.clip(g[t:t + C.L], 0, 255)[:, None, None, None], 3, axis=-1).astype(np.uint8)
                       for t in C.tramos(N)]
            out = list(C.coser(pasadas, N))
            self.assertEqual(len(out), N)
            self.assertEqual([int(f[0, 0, 0]) for f in out], [min(255, i) for i in range(N)])

    def test_fundido_en_el_solape(self):
        a = np.zeros((C.L, 1, 1, 3), np.uint8); b = np.full((C.L, 1, 1, 3), 100, np.uint8)
        out = [int(f[0, 0, 0]) for f in C.coser([a, b], 89)]
        self.assertEqual(out[:40], [0] * 40)
        solape = out[40:49]
        self.assertTrue(all(x < y for x, y in zip(solape, solape[1:])))
        self.assertEqual(out[49:], [100] * 40)


if __name__ == '__main__':
    unittest.main()
