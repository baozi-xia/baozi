# -*- coding: utf-8 -*-
import os, shutil

src = r'D:\包子电竞网页版'
dst = r'D:\baozi_publish'

exts = ('.html', '.css', '.js', '.svg', '.jpg', '.jpeg',
        '.png', '.gif', '.webp', '.mp3', '.ico')
skip = {'server.js', 'preview-server.js'}

if os.path.exists(dst):
    shutil.rmtree(dst)
os.makedirs(dst)

n = 0
for name in os.listdir(src):
    p = os.path.join(src, name)
    if os.path.isfile(p) and name.lower().endswith(exts) and name not in skip:
        shutil.copy2(p, os.path.join(dst, name))
        n += 1

print('同步完成！共 %d 个静态文件已更新到发布目录。' % n)
print('下一步：告诉助手"更新线上链接"即可发布。')
