"""Opens the games in a browser without a network and reports errors. Needs Playwright.

    python3 tools/check.py               all games
    python3 tools/check.py chess darts   only these, with pictures in the folder `shots`
"""
import functools, http.server, pathlib, sys, threading
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent

# What sticks out at the side of a small phone, also with the longest name of a level.
WIDE = '''async () => {
  const title = document.getElementById('level');
  if (title) { title.click(); document.getElementById('levels').close(); }
  const names = [...document.querySelectorAll('#level-grid.named button')].map((b) => (b.querySelector('strong') || b.firstChild || b).textContent);
  if (title && names.length) { title.textContent = names.sort((a, b) => b.length - a.length)[0]; dispatchEvent(new Event('resize')); await new Promise((r) => setTimeout(r, 60)); }
  return [...document.querySelectorAll('header *, footer *, #stage')].filter((e) => e.getClientRects().length && e.getBoundingClientRect().right > innerWidth + 1).map((e) => e.id || e.tagName).slice(0, 4).join(' ');
}'''


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def main():
    server = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=ROOT))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    home = f'http://127.0.0.1:{server.server_port}/'
    bad = 0
    with sync_playwright() as p:
        browser = p.chromium.launch(args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader'])  # 3D without a graphics card
        context = browser.new_context(viewport={'width': 320, 'height': 640})
        page = context.new_page()
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.on('response', lambda r: errors.append(f'{r.status} {r.url}') if r.status >= 400 else None)
        page.goto(home)
        ids = page.evaluate('GAMES.map((g) => g.id)')
        page.evaluate('navigator.serviceWorker.ready')
        page.wait_for_function('caches.keys().then((k) => k.length > 0)')
        page.wait_for_timeout(1500)
        context.set_offline(True)
        some = [i for i in sys.argv[1:] if i in ids]
        for game in some or ids:
            errors.clear()
            page.goto(f'{home}games/{game}/index.html')
            page.wait_for_timeout(400)
            if not page.locator('#home').count():
                errors.append('the page did not open')
            page.keyboard.press('Escape')  # an invitation to the lessons
            wide = page.evaluate(WIDE)
            if wide:
                errors.append(f'too wide at 320: {wide}')
            for button in ('open-help', 'open-settings'):
                page.click(f'#{button}')
                page.wait_for_timeout(60)
                page.keyboard.press('Escape')
            if some:
                (ROOT / 'shots').mkdir(exist_ok=True)
                page.wait_for_timeout(1200)
                page.screenshot(path=ROOT / 'shots' / f'{game}.png')
            bad += bool(errors)
            print('ERROR' if errors else 'ok   ', game, *errors)
        browser.close()
    server.shutdown()
    print(f'{len(some or ids)} games, {bad} with errors')
    sys.exit(1 if bad else 0)


main()
