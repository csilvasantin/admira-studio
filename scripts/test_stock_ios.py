from pathlib import Path
import contextlib
import io
import json
import subprocess
import tempfile
import unittest
from unittest.mock import patch
import stock_ios as s


class StockTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.item = dict(id='abc-1', ext='mp4', size=123, createdAt='2026-12-17')
        self.source = s.fingerprint(self.item)

    def test_select_latest_skip_seen_recheck_updated_and_retry(self):
        items = {'abc-1': self.item, 'old': dict(self.item, id='old', createdAt='2026-10-19')}
        checked = {'abc-1': {'fingerprint':self.source}, 'old':{'fingerprint':self.source,'retry':100}}
        self.assertEqual(s.todo(items, checked, 99), [])
        self.assertEqual(s.todo(items, checked, 100), [items['old']])
        self.assertEqual(s.todo(items, checked, 99, 'abc-1'), [self.item])
        self.item['size'] += 1
        self.assertEqual(s.todo(items, checked, 101), list(items.values()))
        with self.assertRaises(ValueError):
            s.todo(items, checked, 101, '../asset')

    def test_originals_and_codecs(self):
        h264 = {'codec_name':'h264','pix_fmt':'yuv420p'}
        aac = {'codec_name':'aac'}
        self.assertTrue(s.compatible('mp4', h264, aac))
        self.assertTrue(s.compatible('mp4', h264, None))
        self.assertTrue(s.compatible('mov', {'codec_name':'hevc','codec_tag_string':'hvc1'}, aac))
        for codec in ('av1','vp9','vp8'):
            self.assertFalse(s.compatible('mp4', {'codec_name':codec}, aac))
        self.assertFalse(s.compatible('webm', h264, aac))
        self.assertFalse(s.compatible('mp4', h264, {'codec_name':'opus'}))

    def test_real_vp9_portrait_with_and_without_sound(self):
        for audio in (True, False):
            src = self.root / f'video{audio}.webm'
            dst = src.with_suffix('.mp4')
            audio_args = ['-f','lavfi','-i','sine=frequency=440','-c:a','libopus'] if audio else []
            subprocess.run(['ffmpeg','-v','error','-f','lavfi','-i','testsrc2=size=128x224:rate=25',
                            *audio_args,'-t','1','-c:v','libvpx-vp9', str(src)], check=True)
            data = src.read_bytes()
            info = s.get_info(src)
            s.convert(src, dst, info)
            s.validate(dst, info)
            v, a, _ = s.get_info(dst)
            self.assertEqual((v['width'],v['height'],bool(a)), (128,224,audio))
            self.assertEqual(src.read_bytes(),data)
            self.assertLess(dst.read_bytes().index(b'moov'), dst.read_bytes().index(b'mdat'))

    def test_forbid_writing_original(self):
        with patch.object(s, 'identity', side_effect=AssertionError):
            for bad in ['abc-1/asset.mp4','index.json','../asset-h264.mp4','abc-1/asset.webm']:
                with self.assertRaises(ValueError):
                    s.r2(bad, b'data', video=True)

    def test_existing_copy_not_overwritten(self):
        response = io.BytesIO()
        response.headers = {'Content-Length':'123','ETag':'"different"'}
        with patch.object(s, 'request',return_value=response), patch.object(s,'r2') as write:
            with self.assertRaises(ValueError):
                s.ensure_copy('abc-1',{'result':'new','md5':'expected','bytes':123}, self.item)
            write.assert_not_called()

    def test_multipart_and_abort(self):
        target = self.root / 'out.mp4'
        target.write_bytes(b'123456')
        for fail in (True, False):
            actions = []
            def put(path, data, video, q):
                actions.append(q['action'])
                if q['action']=='part' and fail:
                    raise ValueError('part')
                return io.BytesIO(b'{"upload":"temporary"}')
            with patch.object(s,'r2',side_effect=put), patch.object(s,'PART',4):
                if fail:
                    with self.assertRaises(ValueError):
                        s.upload('abc-1/asset-h264.mp4',target,self.item)
                    self.assertEqual(actions,['begin','part','abort'])
                else:
                    s.upload('abc-1/asset-h264.mp4',target,self.item)
                    self.assertEqual(actions,['begin','part','part','finish'])

    def test_publish_checks_source_and_announces_after_verification(self):
        plan = {'abc-1':dict(result='new', fingerprint=self.source, bytes=52)}
        (self.root/'plan.json').write_text(json.dumps(plan))
        for changed, failed in [(False,False),(True,False),(False,True)]:
            videos = {'abc-1':dict(self.item, size=987 if changed else 123)}
            with patch.object(s,'OUT',self.root), patch.object(s,'index',return_value=videos), \
                 patch.object(s,'read_map',side_effect=[{'keep':{}},{}]), patch.object(s,'save_map') as save, \
                 patch.object(s,'ensure_copy',side_effect=ValueError if failed else None) as verify, \
                 contextlib.redirect_stdout(io.StringIO()):
                if failed:
                    with self.assertRaises(SystemExit):
                        s.publish()
                else:
                    s.publish()
                self.assertEqual(verify.called,not changed)
                manifest = save.call_args_list[0].args[1]
                self.assertIn('keep',manifest)
                self.assertEqual('abc-1' in manifest,not changed and not failed)
                if failed:
                    self.assertIn('retry',save.call_args_list[1].args[1]['abc-1'])
