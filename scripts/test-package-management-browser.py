"""Package controls with synthetic fixtures; never sends production requests."""
from pathlib import Path
from urllib.parse import urlparse
import re
from playwright.sync_api import expect
source=Path(__file__).with_name('test-category-booking-browser.py').read_text().split('with sync_playwright() as p:')[0]
ns={'__file__':str(Path(__file__).with_name('test-category-booking-browser.py'))};exec(source,ns)
packages=[dict(id=i,name=f'Synthetic package {i}',type='casal',start='2095-01-01',end='2095-01-10',nights=4,price=123456,active=1) for i in [1,2]]
ns['state']['packages']=packages;original=ns['route'];calls=[];fail=False
ns['state']['bookings']=[dict(ns['state']['bookings'][0],package_id=2,total=123456)]
def route(r):
 path=urlparse(r.request.url).path;m=re.fullmatch(r'/api/packages/(\d+)(/status)?',path)
 if m:
  pid=int(m[1]);data=r.request.post_data_json;calls.append((r.request.method,pid,data));p=next(x for x in packages if x['id']==pid)
  if fail:return r.fulfill(status=409,json={'error':'A situação do pacote mudou. Atualize o painel.'})
  if m[2]:p['active']=data['active']
  elif pid==2:return r.fulfill(status=409,json={'error':'Este pacote está vinculado a reservas. Para preservar o histórico, use Desativar pacote.'})
  else:packages.remove(p)
  return r.fulfill(json={'ok':True})
 return original(r)
with ns['sync_playwright']() as p:
 browser=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
 page=browser.new_page();page.route('**/*',route);errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 page.goto('http://qa.test/admin');page.locator('[data-tab="packages"]').click()
 toggle=page.locator('[data-package-toggle="1"]');expect(toggle).to_have_text('Desativar pacote');toggle.click();expect(toggle).to_have_text('Ativar pacote')
 assert packages[0]['active']==0 and packages[0]['price']==123456 and packages[0]['name']=='Synthetic package 1'
 toggle.click();expect(toggle).to_have_text('Desativar pacote');assert packages[0]['active']==1
 fail=True;toggle.click();page.locator('#lotus-dialog [data-dialog-confirm]').click();expect(toggle).to_have_text('Desativar pacote');assert packages[0]['active']==1
 fail=False;count=len(calls)
 page.locator('[data-package-delete="1"]').click();page.keyboard.press('Escape');expect(page.locator('#lotus-dialog')).to_have_count(0);assert len(calls)==count
 page.locator('[data-package-delete="1"]').click();page.locator('#lotus-dialog [data-dialog-confirm]').click();expect(page.locator('[data-package-delete="1"]')).to_have_count(0)
 assert len(packages)==1
 page.locator('[data-package-delete="2"]').click();page.locator('#lotus-dialog [data-dialog-confirm]').click();expect(page.locator('#lotus-dialog-message')).to_contain_text('preservar o histórico');page.locator('#lotus-dialog [data-dialog-confirm]').click()
 assert len(packages)==1 and ns['state']['bookings'][0]['total']==123456
 page.locator('[data-package-toggle="2"]').click();expect(page.locator('[data-package-toggle="2"]')).to_have_text('Ativar pacote')
 for width in [320,390,768,1440]:
  page.set_viewport_size({'width':width,'height':1000});assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
  for button in page.locator('.package-actions button').all():
   box=button.bounding_box();assert box['x']>=0 and box['x']+box['width']<=width
 assert not errors,errors
 browser.close();print('PASS: activate/deactivate, price/fields preserved, server error, delete confirmation/escape, unused deletion, linked protection, historical totals and responsive actions.')
