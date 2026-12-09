"""Portrait and landscape carousel images must not resize the desktop result."""
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import expect
source=Path(__file__).with_name('test-room-filters-browser.py').read_text().split("with ns['sync_playwright']() as p:")[0]
env={'__file__':str(Path(__file__).with_name('test-room-filters-browser.py'))};exec(source,env)
room=next(row for row in env['ns']['showcases'] if row['slug']=='triplo')
room['photos']=[dict(url='/images/qa-landscape.jpg',alt='Landscape test'),dict(url='/images/qa-portrait.jpg',alt='Portrait test'),dict(url='/images/qa-square.jpg',alt='Square test')]
original=env['route']
def route(r):
 path=urlparse(r.request.url).path
 sizes={'/images/qa-landscape.jpg':(1600,800),'/images/qa-portrait.jpg':(600,1400),'/images/qa-square.jpg':(900,900)}
 if path in sizes:
  width,height=sizes[path];return r.fulfill(content_type='image/svg+xml',body=f'<svg xmlns="http://www.w3.org/2000/svg" width="{width}" height="{height}"><rect width="100%" height="100%" fill="#718d86"/></svg>')
 return original(r)
with env['ns']['sync_playwright']() as p:
 browser=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox']);page=browser.new_page(viewport={'width':1440,'height':1000},reduced_motion='reduce');page.route('**/*',route)
 page.goto('http://qa.test/quartos?start=2027-01-10&end=2027-01-11&guests=2&floor=superior');card=page.locator('.catalog-room');expect(card).to_have_count(1);card.hover()
 heights=[];gallery=[]
 for width in [1600,600,900,1600]:
  page.wait_for_function('(width)=>document.querySelector(".card-photo img")?.naturalWidth===width',arg=width)
  heights.append(card.bounding_box()['height']);gallery.append(card.locator('.card-gallery').bounding_box()['height'])
  expect(card.locator('[data-options]')).to_be_visible()
  card.locator('[data-photo-next]').click()
 assert max(heights)-min(heights)<1,heights
 assert max(gallery)-min(gallery)<1,gallery
 assert heights[0]<700,heights
 for width in [390,768,1440]:
  page.set_viewport_size({'width':width,'height':1000});assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
 browser.close();print('PASS: landscape, tall portrait and square photos keep identical compact card height; booking action remains visible and mobile has no overflow.')
