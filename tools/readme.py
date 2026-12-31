"""Brings README.md up to date: the list of games, and the pictures in docs/. Needs Pillow; the menu picture also Playwright.

    python3 tools/readme.py            the list only
    python3 tools/readme.py pictures   the pictures too
"""
import json, pathlib, re, subprocess, sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
SITE = 'https://spil-peter-forgacs.github.io/rainy-day-games/'
# Games on the picture at the top, four in a row.
SHOWN = ['water-sort', 'garden-golf-3d', 'whistle-stop', 'glass-tower', 'honey-paws', 'rain-pipes', 'gone-fishing', 'rainbow-tunnel',
         'garden-snake', 'chess', 'duckling-march', 'colouring', 'mahjong', 'caterpillar-cube', 'cabbage-patrol', 'hidden-things']


def games():
    code = "global.window={};require('./games.js');console.log(JSON.stringify([window.GROUPS,window.GAMES]))"
    return json.loads(subprocess.run(['node', '-e', code], cwd=ROOT, capture_output=True, text=True, check=True).stdout)


def write_list():
    groups, list_ = games()
    out = [f'**{len(list_)} games** in {len(groups)} groups.', '']
    for key, name in groups.items():
        own = [g for g in list_ if g['group'] == key]
        out += [f'### {name}', '', '| Game | What you do |', '| --- | --- |']
        out += [f"| [{g['name']}]({SITE}games/{g['id']}/) | {g['about']} |" for g in own] + ['']
    path = ROOT / 'README.md'
    text = path.read_text()
    text = re.sub(r'(<!-- games -->\n).*?(<!-- /games -->)', lambda m: m.group(1) + '\n'.join(out) + m.group(2), text, flags=re.S)
    path.write_text(text)
    print(len(list_), 'games')


def make_pictures():
    from PIL import Image, ImageDraw
    W, H, GAP = 300, 225, 12
    sheet = Image.new('RGB', (4 * W + 5 * GAP, 4 * H + 5 * GAP), '#e4edeb')
    mask = Image.new('L', (W, H), 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, W - 1, H - 1), 18, fill=255)
    for i, game in enumerate(SHOWN):
        picture = Image.open(ROOT / 'games' / game / 'icons/picture.webp').convert('RGB').resize((W, H))
        sheet.paste(picture, (GAP + i % 4 * (W + GAP), GAP + i // 4 * (H + GAP)), mask)
    sheet.save(ROOT / 'docs/games.webp', quality=82)

    import http.server, threading
    from playwright.sync_api import sync_playwright
    handler = lambda *a: http.server.SimpleHTTPRequestHandler(*a, directory=str(ROOT))
    http.server.SimpleHTTPRequestHandler.log_message = lambda *a: None
    server = http.server.ThreadingHTTPServer(('127.0.0.1', 0), handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    menu = Image.new('RGB', (3 * 390 + 4 * 24, 844 + 48), '#e4edeb')
    mask = Image.new('L', (390, 844), 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, 389, 843), 34, fill=255)
    with sync_playwright() as p:
        browser = p.chromium.launch(args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
        for i, (where, page_) in enumerate([('village', ''), ('list', ''), ('', 'games/water-sort/index.html')]):
            page = browser.new_page(viewport={'width': 390, 'height': 844})
            page.add_init_script(f"localStorage['rainy-day-games-arrived']='true';localStorage['rainy-day-games-place']='{where}';localStorage['water-sort-v1']=localStorage['water-sort-v1']||JSON.stringify({{unlocked:12,tapped:1,current:{{level:11}}}})")
            page.goto(f'http://127.0.0.1:{server.server_port}/{page_}')
            page.wait_for_timeout(1200)
            if where == 'list':
                page.locator('header button').first.click()
            page.wait_for_timeout(1500)
            page.screenshot(path='/tmp/readme.png')
            menu.paste(Image.open('/tmp/readme.png').convert('RGB'), (24 + i * 414, 24), mask)
    menu.save(ROOT / 'docs/menu.webp', quality=84)


if __name__ == '__main__':
    if 'pictures' in sys.argv:
        make_pictures()
    write_list()
