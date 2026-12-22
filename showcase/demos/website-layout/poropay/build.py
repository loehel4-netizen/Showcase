# Inlines sections/*.html into index.html -> dist is index.html (works by double-click)
import re
src = open('index.src.html', encoding='utf-8').read()
def inc(m):
    return open(m.group(2), encoding='utf-8').read()
out = re.sub(r'(<div data-include="([^"]+)"[^>]*>)</div>', lambda m: m.group(1)+inc(m)+'</div>', src)
out = re.sub(r'<script src="js/main.js"></script>\n?', '', out)
open('index.html', 'w', encoding='utf-8').write(out)
