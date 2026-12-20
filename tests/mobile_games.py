"""Playwright checks against local game assets with a fake word service."""
import os
from pathlib import Path
from urllib.parse import urlparse

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
HTML = """<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width">
<div id="atlas-app"><div id="atlas-page-games" class="active"><div id="atlasGamesRoot"></div></div></div>
<script>
window.ATLAS_CURRENT_SESSION={user:{id:'fixture'}};
window.ATLAS_SUPABASE={rpc:async(name,args)=>{
  window.lastGuess=args.p_guess;
  return {data:{id:1,status:'playing',length:5,max_attempts:6,guesses:[],marks:[]}};
}};
</script><script src="/assets/atlas-games-loader.js"></script>"""


def serve(route):
    path = urlparse(route.request.url).path
    if path == '/':
        return route.fulfill(content_type='text/html', body=HTML)
    if path.startswith('/assets/') and '..' not in path:
        return route.fulfill(path=ROOT / path[1:])
    route.abort()


def check(browser):
    page = browser.new_page(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True)
    def swipe(points):
        if browser.browser_type.name == 'chromium':
            session = page.context.new_cdp_session(page)
            for i, (x, y) in enumerate(points):
                session.send('Input.dispatchTouchEvent', {
                    'type': 'touchMove' if i else 'touchStart',
                    'touchPoints': [dict(x=x, y=y)]
                })
            session.send('Input.dispatchTouchEvent', dict(type='touchEnd', touchPoints=[]))
            session.detach()
        else:
            page.mouse.move(*points[0])
            page.mouse.down()
            for point in points[1:]:
                page.mouse.move(*point)
            page.mouse.up()

    page.set_default_timeout(4000)
    page.route('**/*', serve)
    page.goto('http://localhost/')
    page.wait_for_selector('canvas')
    assert page.locator('.games-pad button:visible').count() == 1
    page.evaluate("""()=>{
      window.moves=[]; window.turns=[];
      for(const key of ['fits','rotate','snakeStep']){
        const orig=AtlasGamesEngine[key];
        AtlasGamesEngine[key]=(...args)=>{
          if(key==='fits')moves.push(args[1].x);
          if(key==='rotate')window.rotated=true;
          if(key==='snakeStep')turns.push(args[0].direction);
          return orig(...args);
        };
      }
    }""")
    page.tap('[data-game-action=start]')
    page.tap('canvas')
    assert page.evaluate('window.rotated')
    page.evaluate('moves.length=0')
    canvas = page.locator('canvas')
    box = canvas.bounding_box()
    x, y = box['x'] + box['width']/2, box['y'] + 90
    swipe([(x,y), (x-65,y)])
    assert page.evaluate('Math.min(...moves)<=1')
    page.tap('[data-game-action=drop]')
    page.tap('[data-game=snake]')
    assert not page.locator('.games-pad').is_visible()
    page.tap('[data-game-action=start]')
    box = canvas.bounding_box()
    x, y = box['x']+150, box['y']+150
    swipe([(x,y), (x,y-45), (x-45,y-45)])
    page.wait_for_function('turns.some(d=>d.x===-1)')
    assert page.evaluate('turns.some(d=>d.y===-1)')
    page.locator('[data-game=word]').scroll_into_view_if_needed()
    page.wait_for_timeout(350)
    page.tap('[data-game=word]')
    page.wait_for_selector('.word-keyboard')
    assert not page.locator('#atlasWordGamesRoot input, #atlasWordGamesRoot textarea').count()
    page.evaluate("document.body.dispatchEvent(new KeyboardEvent('keydown',{key:'я',bubbles:true}))")
    assert not page.locator('.word-tile').first.text_content()
    for key in ['я', 'Backspace', *'слово', 'Enter']:
        page.tap(f'[data-word-letter="{key}"]')
    assert page.evaluate('lastGuess') == 'слово'
    print(browser.browser_type.name, 'PASS')


with sync_playwright() as pw:
    for engine, path in [(pw.chromium, os.getenv('CHROMIUM_PATH', '/usr/bin/chromium')),
                         (pw.webkit, os.getenv('WEBKIT_PATH'))]:
        browser = engine.launch(executable_path=path)
        check(browser)
        browser.close()
