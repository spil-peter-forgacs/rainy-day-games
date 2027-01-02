"""Takes the menu pictures from the games themselves. Needs Playwright and Pillow.

    python3 tools/pictures.py              all games
    python3 tools/pictures.py sudoku 2048  only these
"""
import http.server, io, json, pathlib, sys, threading
from PIL import Image
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
# id: level, presses on Hint, seconds to wait, extra script to run before the picture
SHOTS = {
    'light-beam': (13, 6, .6, ''),
    'jigsaw': (5, 0, 1.2, '() => { Game.solve(9); }'),
    'pairs': (2, 0, .8, "() => { const b = document.querySelectorAll('#table button'); b[1].click(); b[8].click(); }"),
    'word-search': (9, 0, .5, "() => { Game.load(9, [0, 2, 5]); document.getElementById('list').style.display = 'none'; dispatchEvent(new Event('resize')); }"),
    'merchant-road': (8, 0, .5, '''() => { document.getElementById('counts').style.display='none'; const n=8,g=Logic.createLevel(n),s=Logic.newGame(g);s.own={cart:2,horse:2,arms:1,floor:0};s.cart={cheese:3,honey:2}; const w=Logic.way(g.towns[0],g.towns[1],c=>g.road[c]?1:Infinity);const k=w[Math.floor(w.length/2)];s.me={c:k,n:k,t:0,path:[]}; const f=s.foxes;const near=Logic.sides(k).filter(c=>Logic.open(g.land,c));Object.assign(f[0],{c:near[0],n:near[0],t:0,state:'hunt',wait:9});const q=Logic.sides(near[near.length-1]).filter(c=>c!==k&&Logic.open(g.land,c))[0];Object.assign(f[1],{c:q,n:q,t:0,state:'dizzy',wait:9});const r=w[1];Object.assign(f[2],{c:r,n:r,t:0,state:'loot',loot:{coins:3},wait:9});const o=w[w.length-3];Object.assign(s.soldiers[0],{c:o,n:o,t:0});s.chest={c:g.land.findIndex((x,c)=>x===0&&!g.road[c]&&Logic.far(c,k)>3),coins:9};Logic.drive(g,s,g.towns[1]);Game.load(n,s,true)}'''),
    'mahjong-four': (2, 0, .3, '''() => { const d = document.getElementById('school'); if (d.open) d.close(); const s = document.getElementById('stage'); s.innerHTML = `<div style="display:grid;grid-template-columns:repeat(5,1fr);gap:20px 9px;padding:20px 17%;height:100%;align-content:center;background:repeating-linear-gradient(0deg,#2f7a5f 0 18px,#2a6f56 18px 19px);font-size:30px">${[0, 1, 2, 9, 31, 21, 22, 23, 27, 33].map((k) => Tiles.tile(k)).join('')}</div>`; s.style.cssText = 'display:block;max-width:100%;height:100%'; }'''),
    'fruit-proofs': (14, 0, .5, '''() => { for (const id of ['steps', 'facts', 'goal']) document.getElementById(id).style.display = 'none'; const s = document.getElementById('stage'); s.style.gridTemplate = 'auto minmax(0, 1fr) auto / 1fr'; for (const id of ['paper', 'goal']) { const e = document.getElementById(id); e.style.gridColumn = 1; e.style.borderRadius = 0; } s.style.gap = 0; s.style.maxWidth = '100%'; document.getElementById('paper').style.gridRow = '1 / 3'; for (let i = 0; i < 3; i++) Proof.take(); for (const e of document.querySelectorAll('#lines small, #goal small')) e.style.display = 'none'; document.getElementById('lines').style.cssText = 'gap:10px;justify-content:center;zoom:1.35'; }'''),
    'dusty-attic': (14, 0, .1, '''() => { document.getElementById('counts').style.display = 'none'; document.getElementById('stage').style.gridTemplate = '1fr / 1fr'; document.getElementById('land').style.borderRadius = 0; document.getElementById('board').setAttribute('viewBox', '0 300 800 600'); for (let i = 0; i < 900; i++) { Attic.auto(.05); const s = Attic.state(); if (s.time > 2 && s.bubbles.length && s.me.cell > 31 && s.me.cell < 64 && s.dust.filter((k) => k.cell > 23 && k.cell < 72 && !Logic.hidden(k)).length > 3) break; } Attic.stop(); }'''),
    'puffball-push': (12, 0, .25, '''() => { document.getElementById('people').style.display = 'none'; document.getElementById('stage').style.gridTemplate = '1fr / 1fr'; document.getElementById('land').style.borderRadius = 0; const b = document.getElementById('board'); b.setAttribute('viewBox', '0 200 900 675'); for (let i = 0; i < 900; i++) { Puff.auto(.05); const s = Puff.state(); if (s.time > 3 && s.clouds.some((c) => c.cells.length > 5 && c.cell > 30 && c.cell < 66)) break; } Puff.auto(.05); Puff.stop(); }'''),
    'rails-ahead': (20, 0, .6, '''() => { document.getElementById('desk').style.display = 'none'; document.getElementById('stage').style.gridTemplate = '1fr / 1fr'; document.getElementById('land').style.borderRadius = 0; for (let m; (m = Logic.advise(Rails.level(), Rails.state()));) { Rails.choose(m.slot); if (m.at === undefined) Rails.away(); else Rails.lay(m.at); } Rails.warp(12); for (let i = 0; i < 24; i++) Rails.warp(.8); }'''),
    'tin-gardener': (26, 0, 4.2, '''() => { for (const id of ['speed', 'desk']) document.getElementById(id).style.display = 'none'; document.getElementById('stage').style.gridTemplate = '1fr / 1fr'; document.getElementById('garden').style.borderRadius = 0; Gardener.fill(Gardener.level().program); document.getElementById('go').click(); }'''),
    'amoeba': (3, 0, .7, '''() => { let k = 1674; const luck = () => (k = (k * 48271) % 2147483647) / 2147483647; const b = Logic.start(); const m = []; for (let i = 0; i < 44; i++) { const x = Logic.think(b, i % 2 ? -1 : 1, { depth: 1, ms: 1e6, slip: .12, luck }).move; b[x] = i % 2 ? -1 : 1; m.push(x); if (Logic.line(b, x)) break; } Game.play(m); }'''),
    'little-garden': (1, 0, .6, '''() => { for (const id of ['counts', 'wish']) document.getElementById(id).style.display = 'none'; const g=Logic.newGarden(1000);const k=['daisy','tulip','sunflower','rose','lavender','strawberry','carrot','mushroom','pumpkin','cactus','apple','rainbow'];k.forEach((x,i)=>g.beds[i]={dug:true,kind:x,grown:99,water:2});g.beds[12]={dug:true,kind:'rose',grown:5,water:1};g.beds[13]={dug:true,kind:'tulip',grown:0,water:0};g.beds[14]={dug:true,kind:'pumpkin',grown:9,water:2};g.beds[15]={dug:true};g.step=6;Game.load(g); }'''),
    'free-cells': (3, 0, .7, '() => { const r = Game.search(); for (let i = 0; i < 34; i++) Game.change(r[i]); }'),
    'spider': (3, 0, .7, '() => { const r = Game.search(); for (let i = 0; i < 26; i++) Game.change(r[i]); }'),
    'dominoes': (2, 0, .7, '''() => { let k = 4; const luck = () => (k = (k * 48271) % 2147483647) / 2147483647; const s = Logic.deal(luck); let first = -1; while (s.line.length < 12 && Logic.turn(s) >= 0) { const m = Logic.quick(s, luck); if (m >= 0 && !s.line.length) first = m >> 1; Logic.go(s, m); }
        Game.load({ level: 2, state: s, first, points: [12, 20], rounds: 2, helped: 0, before: null }); Game.feel('happy'); }'''),
    'mill': (3, 0, .7, '''() => { let k = 5; const luck = () => (k = (k * 48271) % 2147483647) / 2147483647; const m = []; let p = Logic.start(); for (let i = 0; i < 20; i++) { const x = Logic.think(p, { depth: 2, ms: 900, luck }).move; m.push(x); p = Logic.play(p, x); } Game.play(m); }'''),
    'hidden-boats': (2, 0, .7, '''() => { let k = 9; const luck = () => (k = (k * 48271) % 2147483647) / 2147483647; const g = { level: 2, ponds: [Logic.pond(Logic.scatter(luck)), Logic.pond(Logic.scatter(luck))], turn: 0, throws: 20, started: true, helped: 0 }; for (let i = 0; i < 24; i++) Logic.toss(g.ponds[1], Logic.think(g.ponds[1], 3, luck)); for (let i = 0; i < 16; i++) Logic.toss(g.ponds[0], Logic.think(g.ponds[0], 1, luck)); Game.load(g); }'''),
    'dice-garden': (1, 0, .7, '''() => { const s = Logic.newGame(1); s.cards[0] = [3, 6, null, 12, null, 18, 22, null, 25, null, 40, null, null]; s.dice = [5, 5, 2, 5, 1]; s.keep = [true, true, false, true, false]; s.thrown = 2; Game.load({ level: 1, state: s, before: null, helped: 0 }); document.getElementById('totals').style.display = 'none'; }'''),
    'race-home': (2, 0, .7, '''() => { const s = Logic.newGame([0, 1, 2, 3]); s.at = [[-1, 3, 17, 41], [-1, -1, 8, 26], [-1, 12, 42, 43], [-1, -1, -1, 5]]; s.die = 4; Game.load({ level: 2, state: s, throws: 20 }); }'''),
    'duck-bridge': (27, 0, 4.6, '() => { Game.best(); document.getElementById("shelf").style.display = "none"; Game.go(); }'),
    'mole-crew': (12, 0, .4, '''() => { for (const id of ['counts', 'shelf']) document.getElementById(id).style.display = 'none'; Game.demo(7, 560); document.getElementById('pause').click(); }'''),
    'marble-maze': (12, 0, .8, '() => Game.play(12, 4.4)'),
    'zsirozas': (1, 0, .9, '''() => { let k = 5; const luck = () => (k = (k * 48271) % 2147483647) / 2147483647; for (let n = 0; n < 9e4; n++) { const s = Logic.deal(3, luck); s.lead = s.turn = 1; for (let i = 0; i < 3; i++) Logic.go(s, Logic.quick(s, luck));
        if (s.phase === 'play' && s.trick.some((t) => Logic.worth(t.card)) && Logic.winner(s.trick) !== 2 && s.hands[0].some((c) => Logic.rank(c) === 7) && s.hands[0].filter((c) => Logic.rank(c) < 5).length > 2) { s.points = [30, 20]; Table.load({ level: 1, state: s, scores: [3, 2, 3, 2], deals: 4, dealer: 3, past: [], helped: 0 }); Table.pose({ 1: 'happy', 2: 'wow', 3: 'happy' }); Table.words(2, 'Üss! Beat it!'); return; } } }'''),
    'makao': (1, 0, .9, '''() => { let k = 11; const luck = () => (k = (k * 48271) % 2147483647) / 2147483647; const s = Logic.deal(3, luck); s.hands = [[0, 14, 19, 26], [7, 9], [21], [3, 4, 5]]; s.pile = [10, 12, 28, 31]; s.suit = 3; s.turn = 0; s.take = 0;
        Table.load({ level: 1, state: s, scores: [12, 9, 17, 4], deals: 3, dealer: 3, past: [], helped: 0 }); Table.pose({ 1: 'sleep', 2: 'happy', 3: 'wow' }); Table.words(2, 'Makaó!'); }'''),
    'hearts': (1, 0, .9, '''() => { const s = Logic.deal(3, Math.random); Object.assign(s, { phase: 'play', turn: 0, lead: 2, open: true, points: [2, 0, 5, 1], got: [[], [], [], []], hands: [[3, 9, 18, 24, 35, 49], [0, 1, 2, 4, 5], [14, 15, 16, 17, 19], [20, 21, 22, 23, 25]], trick: [{ seat: 2, card: 11 }, { seat: 3, card: 10 }], past: [{ seat: 0, card: 26 }] });
        Table.load({ level: 1, state: s, scores: [8, 14, 21, 9], deals: 3, dealer: 3, past: [], helped: 0 }); Table.pose({ 1: 'sleep', 2: 'wow', 3: 'happy' }); Table.words(3, 'A lady for you!'); }'''),
    'tarokk': (1, 0, .9, '''() => { const s = Logic.deal(3, Math.random); Object.assign(s, { phase: 'play', turn: 0, lead: 2, caller: 2, take: 2, called: 19, talon: [], out: [true, true, false, true], hands: [[19, 13, 8, 27, 34], [1, 2, 3, 4, 5], [6, 7, 9, 10], [11, 12, 14, 15]], trick: [{ seat: 2, card: 21 }, { seat: 3, card: 4 }], past: [{ seat: 0, card: 23 }], won: [[], [23, 24], [], []] });
        Table.load({ level: 1, state: s, scores: [5, 2, -1, -6], deals: 2, dealer: 3, past: [], helped: 0 }); Table.pose({ 1: 'sleep', 2: 'happy', 3: 'wow' }); Table.words(2, 'Where is my partner?'); }'''),
    'garden-guard': (8, 0, .5, '''() => { const g=Logic.createLevel(8); const s=Logic.newGame(g); for(let i=0;i<90000&&s.wave<4;i++){ if(!s.running||i%30===0) for(let a=Logic.advise(g,s);a;a=Logic.advise(g,s)) if(!(a.grow!==undefined?Logic.grow(s,a.grow):Logic.plant(g,s,a.kind,a.c))) break; Logic.send(g,s); Logic.step(g,s,[]);} Logic.send(g,s); for(let i=0;i<330;i++) Logic.step(g,s,[]); document.getElementById('counts').style.display = document.getElementById('shelf').style.display = 'none'; Game.load(8,s); Game.run(); }'''),
    'snapszer': (1, 0, .9, '''() => { let k = 1; const luck = () => (k = (k * 48271) % 2147483647) / 2147483647; for (let n = 0; n < 9e4; n++) { const s = Logic.deal(3, luck); s.dealer = 1; s.caller = s.turn = 2; Logic.go(s, Logic.quick(s, luck)); for (let i = 0; i < 4; i++) Logic.go(s, -1); Logic.go(s, Logic.quick(s, luck));
        if (s.turn === 3) Logic.go(s, Logic.quick(s, luck)); if (s.turn === 0 && s.trick.length === 2 && s.hands[0].includes(s.called) && s.hands[0].filter((c) => [0, 2, 3].includes(c % 6)).length > 4) { Table.load({ level: 1, state: s, scores: [3, 1, 2, 4], deals: 4, dealer: 1, past: [], helped: 0 }); Table.pose({ 1: 'sleep', 2: 'happy', 3: 'wow' }); Table.words(2, 'Who has it?!'); return; } } }'''),
    'go': (6, 0, .6, 'GO'),
    'honey-paws': (23, 0, .8, '() => { const e = (t, x, y) => document.getElementById("stage").dispatchEvent(new PointerEvent(t, { clientX: x, clientY: y, pointerId: 1, isPrimary: true, bubbles: true })); HTMLElement.prototype.setPointerCapture = () => {}; document.getElementById("counts").style.display = "none"; e("pointerdown", 200, 200); e("pointermove", 200, 170); }'),
    'chinese-chess': (6, 0, .6, 'XIANGQI'),
    'shogi': (6, 0, .6, 'SHOGI'),
    'cloudburst': (2, 0, .3, 'BURST'),
    'grumpy-cloud': (9, 1, .1, ''),
    'rainbow-tunnel': (2, 0, .3, 'TUNNEL'),
    'whistle-stop': (12, 0, 3.5, '() => { for (const i of [0, 1]) document.querySelectorAll(".train")[i].click(); document.getElementById("stage").style.gridTemplateColumns = "1fr"; for (const id of ["counts", "pad"]) document.getElementById(id).style.display = "none"; }'),
    'caterpillar-twist-3d': (19, 0, 1.5, ''),
    'word-wreath': (8, 0, 1, 'WREATH'),
    'glass-tower': (2, 0, .5, 'TOWER'),
    'wishing-well': (2, 0, .5, 'WELL'),
    'backgammon': (6, 0, 1.6, 'BACKGAMMON'),
    'caterpillar-cube': (22, 0, 1.5, ''),
    'gone-fishing-3d': (5, 0, 5, '() => document.getElementById("hint").click()'),
    'garden-golf-3d': (4, 0, 6, ''),
    'garden-golf': (18, 0, .8, '() => { const e = (t, x, y) => (t === "pointerdown" ? document.getElementById("app") : window).dispatchEvent(new PointerEvent(t, { clientX: x, clientY: y, pointerId: 5, bubbles: true })); e("pointerdown", 300, 250); e("pointermove", 235, 262); }'),
    'cloud-breaker': (3, 0, .1, 'BREAKER'),
    'checkers': (6, 0, .5, 'CHECKERS'),
    'gone-fishing': (20, 0, .1, 'FISH'),
    'colouring': (12, 0, .5, 'COLOUR'),
    'dot-to-dot': (17, 22, .3, ''),
    'animal-lines': (13, 4, .9, ''),
    'log-jam': (150, 3, .6, ''),
    'one-thread': (12, 0, .6, '() => { for (let i = 0; i < 22; i++) document.getElementById("hint").click(); }'),
    'reversi': (6, 0, .9, '() => { let list = []; for (let i = 0; i < 27; i++) { const { board, turn } = Logic.replay(list); list.push(Logic.think(board, turn, { depth: 3, random: () => .3 }).move); } for (const p of list) document.querySelectorAll("#board button")[p].click(); }'),
    'garden-snake': (7, 0, .1, 'SNAKE'),
    'four-in-a-row': (6, 0, .8, '() => { for (const c of [3, 3, 2, 4, 3, 2, 4, 4, 1, 3, 2, 5, 5, 0, 1, 2, 5, 1]) document.querySelectorAll("#board button")[c].click(); }'),
    'caterpillar-twist': (48, 1, .5, ''),
    'hidden-things': (13, 0, 1, ''),
    'umbrella-flight': (12, 0, .1, 'FLIGHT'),
    'train-yard': (60, 5, 2.4, ''),
    'garden-cafe': (14, 0, .1, 'CAFE'),
    'gem-digger': (33, 22, .6, ''),
    'solitaire': (4, 80, .5, ''),
    'picture-logic': (132, 14, .5, ''),
    'four-hedges': (1, 0, 1.0, 'HEDGES'), 'peekaboo': (2, 0, .3, 'PEEK'), 'darts': (3, 0, .5, 'DARTS'),
    'picture-swap': (5, 18, .5, ''), 'sliding-tiles': (14, 56, .5, ''),
    'chess': (6, 0, .6, 'CHESS'),
    'sunny-spots': (46, 9, .9, ''),
    'puddle-blocks-deluxe': (15, 4, 1.2, ''),
    'rain-chain-deluxe': (44, 5, 1.2, ''),
    'wizard-beads': (12, 5, .3, ''),
    'stained-glass': (18, 14, .7, ''),
    'water-sort': (16, 6, 1.2, ''), 'puddle-blocks': (6, 2, .8, ''), 'montana': (5, 8, .8, ''), 'rain-pipes': (9, 14, 1.2, ''),
    '2048': (0, 0, .5, "KEYS:" + 'dl' * 140 + 'rdl' * 60), 'sun-shower': (12, 1, .6, ''), 'mossy-stones': (6, 40, .6, ''),
    'rainy-rails': (8, 9, .6, ''), 'sudoku': (12, 24, .6, ''), 'cabbage-patrol': (14, 7, .5, ''), 'duckling-march': (24, 1, .4, ''),
    'dry-feet': (12, 23, .6, ''), 'rain-chain': (24, 5, .9, ''), 'mahjong': (7, 5, .7, ''), 'night-train': (30, 0, 7, 'CLICK'),
    'pinball': (1, 0, 2.4, 'HOLD'), 'rain-barrel': (1, 0, .4, 'BARREL'), 'lanterns': (14, 19, .6, ''),
    'umbrella-code': (20, 0, .5, 'GUESS'), 'drip-drop': (2, 0, .6, "document.querySelectorAll('.pot')[2].classList.add('hit')"),
    'lettuce-watch': (9, 0, 7, 'WATCH'), 'marble-run': (20, 0, 2.6, "document.getElementById('go').click()"), 'table-tennis': (3, 0, .7, 'CLICK'),
}
# Games wider than the picture: how far to zoom out.
WIDE = {'amoeba': 1.5, 'dice-garden': 1.62, 'hidden-boats': 1.3, 'dominoes': 1.25, 'mill': 1.4, 'race-home': 1.02, 'spider': 1.12, 'snapszer': 1.1, 'zsirozas': 1.1, 'makao': 1.1, 'hearts': 1.1, 'tarokk': 1.1, 'water-sort': 1.45, 'montana': 1.4, 'cabbage-patrol': 1.14, 'wizard-beads': 1.14, 'rain-chain-deluxe': 1.13, 'puddle-blocks-deluxe': 1.0, 'darts': 1.42, 'garden-cafe': 1.0, 'lettuce-watch': 1.1, 'night-train': 1.1, 'drip-drop': 1.15}
SIZE = (480, 360)


def serve():
    handler = lambda *a, **k: Quiet(*a, directory=str(ROOT), **k)
    server = http.server.ThreadingHTTPServer(('127.0.0.1', 0), handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    return server


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def copyfile(self, source, outputfile):
        try:
            super().copyfile(source, outputfile)
        except OSError:  # the browser has moved on
            pass

    def handle(self):
        try:
            super().handle()
        except OSError:
            pass


def play(page, extra):
    """Gets a game going that needs more than hints."""
    box = page.locator('#stage').bounding_box()
    x, y = box['x'] + box['width'] / 2, box['y'] + box['height'] / 2
    if extra.startswith('KEYS:'):
        names = {'l': 'ArrowLeft', 'r': 'ArrowRight', 'u': 'ArrowUp', 'd': 'ArrowDown'}
        for key in extra[5:]:
            page.keyboard.press(names[key])
    elif extra == 'CLICK':
        page.mouse.click(x, y)
        page.wait_for_timeout(100)
        page.mouse.click(x, y)
    elif extra == 'HOLD':
        page.mouse.move(x, y)
        page.mouse.down()
        page.wait_for_timeout(500)
        page.mouse.up()
    elif extra == 'BARREL':
        page.evaluate("""() => { const s = Logic.newGame(0, 12); for (let i = 0; i < 25; i++) { const b = Logic.bestPlace(s); s.piece.turn = b.turn; s.piece.x = b.x; Logic.drop(s, []); }
          s.piece.y = 4; localStorage['rain-barrel-v1-test'] = JSON.stringify({ current: { level: 1, state: s } }); window.onpagehide = null; }""")
        state = page.evaluate("localStorage['rain-barrel-v1-test']")
        page.add_init_script(f"localStorage['rain-barrel-v1-test'] = {json.dumps(state)}")
        page.reload()
    elif extra == 'CAFE':
        page.set_viewport_size({'width': 560, 'height': 900})
        page.mouse.click(280, 300)
        for _ in range(40):  # waits until all seats are taken
            page.wait_for_timeout(250)
            page.keyboard.press('a')
            page.keyboard.press('s')
            if page.evaluate("document.getElementById('live').textContent.includes('seat 3')"):
                break
        for key in 'qw':
            page.keyboard.press(key)
        page.wait_for_timeout(700)
    elif extra == 'BREAKER':
        page.set_viewport_size({'width': 620, 'height': 720})
        page.wait_for_timeout(600)
        page.evaluate('''() => { const step = Logic.step; Logic.step = (level, state, events) => { state.aim = Logic.robot(state); step(level, state, events);
          if (state.t > 7 && state.suns[0].y > 9 && state.suns[0].y < 10) window.requestAnimationFrame = () => 0; }; }''')
        page.keyboard.press(' ')
        page.wait_for_timeout(16000)
    elif extra == 'FISH':
        page.set_viewport_size({'width': 620, 'height': 620})
        page.wait_for_timeout(400)
        page.evaluate('''() => { const step = Logic.step; Logic.step = (level, state, events) => { [state.aimX, state.aimY] = Logic.robot(level, state); step(level, state, events);
          if (state.t > 4 && state.hook >= 0 && !state.fish[state.hook].junk && Math.abs(state.y - level.d * .45) < .3) window.requestAnimationFrame = () => 0; }; }''')
        page.keyboard.press('ArrowDown')
        page.wait_for_timeout(15000)
    elif extra == 'COLOUR':
        page.wait_for_timeout(1500)
        page.evaluate("() => { const b = document.getElementById('hint'); for (let i = 0; i < 19 && !b.disabled; i++) b.click(); }")
        page.wait_for_timeout(700)
    elif extra == 'FLIGHT':
        page.set_viewport_size({'width': 620, 'height': 620})
        page.evaluate('''() => { const step = Logic.step; let where = null; Logic.step = (level, state, events) => { where = where || Logic.plan(level); state.aim = where(state.t); step(level, state, events);
          if (state.t > 9 && level.clouds.some((c) => Math.abs((c.at - state.t) * c.v) < 3)) window.requestAnimationFrame = () => 0; }; }''')
        page.keyboard.press(' ')
        page.wait_for_timeout(14000)
    elif extra in ('XIANGQI', 'SHOGI', 'BURST', 'TUNNEL', 'HEDGES', 'PEEK', 'DARTS', 'SNAKE', 'CHECKERS', 'BACKGAMMON', 'TOWER', 'WELL', 'WREATH', 'GO'):
        # Resumes a game in the middle; one tap ends the break.
        store, script = {
            'BURST': ('cloudburst', '''() => { const s = Logic.newGame(1, 11); for (let i = 0; i < 900; i++) { if (i % 20 === 0 && !s.balls.length) { const r = Logic.robot(s); if (r.swap) Logic.swap(s); Logic.shoot(s, r.angle); } Logic.tick(s, .1, []); } return JSON.stringify({ current: { level: 1002, state: { ...s, balls: [] } } }); }'''),
            'TUNNEL': ('rainbow-tunnel', '''() => { const s = Logic.newGame(1, 4); for (let i = 0; i < 330; i++) { if (i % 24 === 0 && !s.ball) { const r = Logic.robot(s); if (r.swap) Logic.swap(s); Logic.shoot(s, r.d); } Logic.tick(s, .1, []); } return JSON.stringify({ current: { level: 1002, state: { ...s, ball: null } } }); }'''),
            'XIANGQI': ('chinese-chess', '''() => { const s = [Logic.start()]; const moves = []; let k = 7; const luck = () => (k = (k * 48271) % 2147483647) / 2147483647; while (moves.length < 18) { const p = s[s.length - 1]; const { move } = Logic.think(p, { depth: 2, ms: 9000, noise: 50, luck }); moves.push(move); s.push(Logic.play(p, move)); } return JSON.stringify({ current: { level: 6, you: 1, moves, hints: 0 } }); }'''),
            'SHOGI': ('shogi', '''() => { const s = [Logic.start()]; const moves = []; let k = 7; const luck = () => (k = (k * 48271) % 2147483647) / 2147483647; while (moves.length < 40) { const p = s[s.length - 1]; const { move } = Logic.think(p, { depth: 2, ms: 9000, noise: 50, luck }); moves.push(move); s.push(Logic.play(p, move)); } return JSON.stringify({ current: { level: 6, you: 1, moves, hints: 0 } }); }'''),
            'GO': ('go', '''() => { const s = [Logic.start()]; const moves = []; let k = 9; const luck = () => (k = (k * 48271) % 2147483647) / 2147483647; while (moves.length < 34) { const p = s[s.length - 1]; const { move } = Logic.think(p, { games: 300, ms: 9000, luck }); moves.push(move); s.push(Logic.play(p, move)); } return JSON.stringify({ current: { level: 6, you: 1, moves, hints: 0 } }); }'''),
            'HEDGES': ('four-hedges', '''() => { const s = Logic.newGame(0, 5); while (s.score < 27 || !s.star || Math.hypot(s.balls[0]?.x || 0, s.balls[0]?.y || 0) > .8) { for (const b of s.balls) { const a = Logic.ahead(s, b); if (a.time < .15) Logic.raise(s, a.side); } Logic.step(s, []); }
              s.walls[Logic.ahead(s, s.balls[0]).side] = Logic.UP + Logic.REST - .1; return JSON.stringify({ current: { level: 1, state: s } }); }'''),
            'BACKGAMMON': ('backgammon', '''() => { const net = Logic.unpack(Brain); const turns = [[]]; while (turns.length < 22) { const s = Logic.replay(77, turns); if (s.steps.length) for (const x of Logic.think(s.sides[s.who], s.sides[-s.who], s.left, { net }).steps) turns[turns.length - 1].push([x.from, x.die]); turns.push([]); } return JSON.stringify({ current: { level: 6, seed: 77, turns, hints: 0 } }); }'''),
            'WREATH': ('word-wreath', '''() => { const l = Logic.createLevel(8); return JSON.stringify({ current: { level: 8, found: l.words.slice(0, 3).map((e) => e.word), shown: [], extra: [], hints: 0 } }); }'''),
            'TOWER': ('glass-tower', '''() => { const s = Logic.newGame(1, 5); for (let i = 0; i < 34; i++) { const { cells, x, z } = Logic.robot(s); Object.assign(s.piece, { cells, x, z, y: s.high + 1 }); Logic.drop(s, []); } s.piece.y = 7; return JSON.stringify({ current: { level: 2, state: s } }); }'''),
            'WELL': ('wishing-well', '''() => { const s = Logic.newGame(1, 5); for (let i = 0; i < 30; i++) { const { cells, x, z } = Logic.robot(s); Object.assign(s.piece, { cells, x, z, y: s.high + 1 }); Logic.drop(s, []); } s.piece.y = 6; return JSON.stringify({ current: { level: 2, state: s } }); }'''),
            'CHECKERS': ('checkers', '''() => { const list = []; let k = 3; for (let i = 0; i < 30; i++) { const { board, turn } = Logic.replay(list, false); list.push(Logic.think(board, turn, { depth: 3, random: () => (k = (k * 48271) % 2147483647) / 2147483647 }).move.path); } return JSON.stringify({ current: { level: 6, you: 1, far: false, moves: list, hints: 0 } }); }'''),
            'SNAKE': ('garden-snake', '''() => { const s = Logic.newGame(6, 21); while (s.eaten < 9 || !s.treat) { Logic.turn(s, Logic.robot(s)); Logic.step(s, []); } return JSON.stringify({ current: { level: 7, state: s } }); }'''),
            'PEEK': ('peekaboo', '''() => { const s = Logic.newGame(1, 9); s.time = 30; s.score = 84; s.caught = 31; s.streak = 12; s.leaves = 4; s.next = 9; [[0, 'frog'], [4, 'owl'], [5, 'hedgehog'], [7, 'mouse'], [9, 'mole'], [2, 'duck']].forEach(([h, kind]) => { s.holes[h] = { kind, t: .2, stay: 9, hit: false }; }); return JSON.stringify({ current: { level: 2, state: s } }); }'''),
            'DARTS': ('darts', '''() => { let s = Logic.newGame(2); s = Logic.throwDart(s, ...Logic.middleOf(20, 3)).state; s = Logic.throwDart(s, .06, -.72).state; return JSON.stringify({ current: { level: 3, state: s } }); }'''),
        }[extra]
        page.add_init_script(f"localStorage['{store}-v1-test'] = {json.dumps(page.evaluate(script))}")
        page.reload()
        page.wait_for_timeout(500)
        if extra == 'WREATH':
            page.set_viewport_size({'width': 620, 'height': 620})
            page.wait_for_timeout(500)
        if extra == 'WELL':
            page.add_style_tag(content='#info, #turns { display: none !important }')
        if extra not in ('DARTS', 'SNAKE', 'CHECKERS', 'BACKGAMMON', 'WREATH', 'XIANGQI', 'SHOGI', 'GO'):
            page.mouse.click(x, y - 60 if extra == 'HEDGES' else y)
            page.wait_for_timeout(60)
            page.evaluate("window.requestAnimationFrame = () => 0")
    elif extra == 'CHESS':
        # Resumes a famous game, played in Paris in 1858, just before its last sacrifice.
        state = page.evaluate('''() => { let p = Logic.newGame(); const moves = 'e4 e5 Nf3 d6 d4 Bg4 dxe5 Bxf3 Qxf3 dxe5 Bc4 Nf6 Qb3 Qe7 Nc3 c6 Bg5 b5 Nxb5 cxb5 Bxb5+ Nbd7 O-O-O Rd8 Rxd7 Rxd7 Rd1 Qe6 Bxd7+ Nxd7'.split(' ').map((t) => {
          const m = Logic.moves(p).find((o) => Logic.write(p, o) === t); p = Logic.play(p, m); return m; });
          return JSON.stringify({ current: { level: 6, you: 1, moves, hints: 0, before: null } }); }''')
        page.add_init_script(f"localStorage['chess-v1-test'] = {json.dumps(state)}")
        page.reload()
    elif extra == 'GUESS':
        for guess in ([0, 1, 2, 3], [1, 0, 4, 2], [3, 2, 1, 5], [2, 4]):
            for colour in guess:
                page.locator('#palette button').nth(colour).click()
            if len(guess) == 4:
                page.click('#check')
    elif extra == 'WATCH':
        for _ in range(9):
            page.click('#hint')
        page.click('#go')
    elif extra:
        page.evaluate(extra)


def main():
    wanted = sys.argv[1:] or list(SHOTS)
    server = serve()
    with sync_playwright() as p:
        browser = p.chromium.launch()
        for game in wanted:
            level, hints, seconds, extra = SHOTS[game]
            page = browser.new_context(viewport={'width': 940, 'height': 430}, device_scale_factor=1.5).new_page()
            page.add_init_script(f"""localStorage['rainy-day-games-tester'] = 'true';
              if (!localStorage['{game}-v1-test']) localStorage['{game}-v1-test'] = JSON.stringify({{ unlocked: {max(level, 1)}, current: {{ level: {max(level, 1)} }} }});""")
            page.goto(f'http://127.0.0.1:{server.server_port}/games/{game}/index.html')
            page.add_style_tag(content='#pad { display: none !important; }')
            page.wait_for_timeout(1300)
            for _ in range(hints):
                page.click('#hint')
                page.wait_for_timeout(330)
            play(page, extra)
            page.wait_for_timeout(int(seconds * 1000))
            page.evaluate("document.activeElement.blur()")
            box = page.locator('#stage').bounding_box()
            height = box['height']
            zoom = WIDE.get(game, 1)
            width = min(box['width'], height * SIZE[0] / SIZE[1] * zoom)
            if game == 'garden-cafe':  # stands upright: the upper part tells enough
                height = width * SIZE[1] / SIZE[0]
            clip = {'x': box['x'] + (box['width'] - width) / 2, 'y': box['y'], 'width': width, 'height': height}
            shot = Image.open(io.BytesIO(page.screenshot(clip=clip))).convert('RGB')
            shot = shot.resize((SIZE[0], round(SIZE[1] / zoom)), Image.LANCZOS)
            picture = Image.new('RGB', SIZE, '#e4edeb')
            picture.paste(shot, (0, (SIZE[1] - shot.height) // 2))
            path = ROOT / 'games' / game / 'icons' / 'picture.webp'
            picture.save(path, quality=74, method=6)
            print(game, path.stat().st_size // 1024, 'KB')
            page.close()
    server.shutdown()


main()
