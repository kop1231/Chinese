PWA-версия «Китайский по шагам». Сайт = эти файлы + app.js, data-zh.js, audio/ из папки выше
+ d/0..127.json (черты; собрать: npm pack hanzi-writer-data@2.0.1, python3 tools/mkd.py <package> d).
Перед публикацией: python3 tools/stamp.py (новая VERSION в sw.js → автообновление у пользователя).
