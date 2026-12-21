"""Перед каждой публикацией: python3 tools/stamp.py
Считает отпечаток файлов приложения и пишет его в sw.js (VERSION).
Новая версия = телефон/компьютер сами скачают обновление при следующем открытии."""
import hashlib, pathlib, re
root = pathlib.Path(__file__).resolve().parent.parent
files = ['index.html', 'app.js', 'data-zh.js', 'pwa.js', 'manifest.webmanifest', 'look.css', 'look.js', 'exam.js',
         'vendor/hanzi-writer.min.js', 'vendor/pinyin-pro.js'] + [f'audio/{i}.json' for i in range(16)] \
        + sorted(str(p.relative_to(root)) for p in (root / 'icons').glob('*.png')) \
        + sorted(str(p.relative_to(root)) for p in (root / 'bg').glob('*.svg'))
h = hashlib.sha256()
for f in files: h.update(f.encode()); h.update((root / f).read_bytes())
sw = root / 'sw.js'; src = sw.read_text()
body = re.sub(r"const VERSION = '[^']*';", "const VERSION = '';", src)
h.update(body.encode())
v = h.hexdigest()[:10]
sw.write_text(re.sub(r"const VERSION = '[^']*';", f"const VERSION = '{v}';", src))
print('VERSION', v)
