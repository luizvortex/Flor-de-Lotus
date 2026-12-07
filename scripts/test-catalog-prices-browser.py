"""Authoritative catalogue pricing; synthetic tariff fixtures, no production calls."""
from pathlib import Path
from urllib.parse import urlparse,parse_qs,urlencode
import json
from playwright.sync_api import expect
source=Path(__file__).with_name('test-category-booking-browser.py').read_text().split('with sync_playwright() as p:')[0]
ns={'__file__':str(Path(__file__).with_name('test-category-booking-browser.py'))};exec(source,ns)
amounts={'terreo':[10390,19920,25670,38150,47680],'superior':[11490,20920,26670,39150,48680]}
base=[dict(floor=f,guests=i+1,amount=a) for f,values in amounts.items() for i,a in enumerate(values)]
original=ns['route'];season=True;missing=False
categories={'duplo':('terreo',1),'triplo':('superior',1),'triplo-standard':('terreo',3),'triplo-superior':('superior',3),'familia':('terreo',4),'familia-superior':('superior',4)}
def route(r):
 path=urlparse(r.request.url).path
 if path=='/api/catalog':return r.fulfill(json={'rooms':ns['rooms'],'packages':[],'showcases':ns['showcases'],'starting_rates':base})
 if path=='/api/availability':
  q=parse_qs(urlparse(r.request.url).query);party=json.loads(q['party'][0]);paying=sum(x['adults']+sum(a>5 for a in x['children_ages']) for x in party)
  floor=q['floor'][0];starting=amounts[floor][paying-1]
  total=None if missing else 65000 if season else starting*2
  return r.fulfill(json={'nights':2,'rooms':[dict(category_slug=slug,floor=f,total=total,starting_price=starting,quote_example=False,room_count=len(party)) for slug,(f,g) in categories.items() if f==floor]})
 return original(r)
with ns['sync_playwright']() as p:
 browser=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
 page=browser.new_page();page.route('**/*',route);errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 page.goto('http://qa.test/quartos');page.locator('.catalog-room').first.wait_for()
 for slug,(floor,g) in categories.items():
  card=page.locator(f'[data-slug="{slug}"]');value=f'{amounts[floor][g-1]/100:.2f}'.replace('.',',')
  expect(card.locator('.room-price')).to_contain_text(value)
  expect(card.locator('.room-price-context')).to_contain_text(f'{g} pessoa')
 def search(n=2):
  params=dict(start='2027-01-10',end='2027-01-12',floor='terreo',guests=n,party=json.dumps([{'adults':n,'children_ages':[]}]))
  page.goto('http://qa.test/quartos?'+urlencode(params));page.wait_for_function("document.querySelector('#result-count').textContent.startsWith('Opções para')")
 search();card=page.locator('[data-slug="duplo"]')
 expect(card.locator('.room-price')).to_contain_text('650,00');expect(card.locator('.room-cost>small')).to_have_text('Total da estadia');expect(card.locator('.room-price-context')).to_contain_text('2 noites')
 card.locator('[data-options]').click();expect(page.locator('#details-options .starting-price p').first).to_contain_text('650,00')
 page.locator('[data-book-category="duplo"]').click();page.locator('#guest').fill('Synthetic price guest');page.locator('#phone').fill('00000000000');page.locator('#booking-form [type="submit"]').click();page.locator('#booking-success').wait_for(state='visible')
 assert ns['payloads'][-1]['expected_total']==65000
 season=False;search();expect(page.locator('[data-slug="duplo"] .room-price')).to_contain_text('398,40')
 search(3);expect(page.locator('[data-slug="triplo-standard"] .room-price')).to_contain_text('513,40')
 search(4);expect(page.locator('[data-slug="familia"] .room-price')).to_contain_text('763,00')
 search(5);expect(page.locator('[data-slug="familia"] .room-price')).to_contain_text('953,60')
 missing=True;search();expect(page.locator('[data-slug="duplo"] .room-price')).to_contain_text('Valor sob consulta')
 for width in [320,390,768,1440]:
  page.set_viewport_size({'width':width,'height':1000});assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
 assert not errors,errors
 browser.close();print('PASS: category-specific base prices matching panel, explicit occupancy, exact seasonal total instead of starting/base rate, booking quote identity, inactive season/base fallback, family 4/5, no legacy fallback and mobile.')
