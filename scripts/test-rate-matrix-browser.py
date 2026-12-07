"""Rate editor with synthetic API records; never accesses production."""
from pathlib import Path
import copy
from urllib.parse import urlparse
from playwright.sync_api import expect
source=Path(__file__).with_name('test-category-booking-browser.py').read_text().split('with sync_playwright() as p:')[0]
ns={'__file__':str(Path(__file__).with_name('test-category-booking-browser.py'))};exec(source,ns)
rates=[dict(id=i,revision=1,floor=f,guests=g,amount=g*10000,example=False,start=None,end=None) for i,(f,g) in enumerate([(f,g) for f in ['terreo','superior'] for g in range(1,7)],1)]
original=ns['route'];calls=[];fail=False;reads=[]
def route(r):
 if urlparse(r.request.url).path=='/api/admin':reads.append(1)
 if urlparse(r.request.url).path=='/api/rates':
  if r.request.method!='GET':
   data=r.request.post_data_json;calls.append(data)
   if fail:return r.fulfill(status=409,json={'error':'Já existe um preço nesse período. Revise as datas.'})
   if 'active' in data and 'entries' not in data:
    old=next(x for x in rates if x['id']==data['id']);old.update(active=data['active'],revision=old['revision']+1)
   for entry in data.get('entries',[]):
    old=next((x for x in rates if x['id']==entry.get('id')),None)
    if r.request.method=='DELETE':rates.remove(old)
    elif old:old.update(entry,revision=old['revision']+1)
    else:rates.append(dict(entry,id=max(x['id'] for x in rates)+1,revision=1))
  return r.fulfill(json={'rates':rates})
 return original(r)
with ns['sync_playwright']() as p:
 browser=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
 page=browser.new_page(viewport={'width':1440,'height':1000});page.route('**/*',route);errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 page.goto('http://qa.test/admin');page.locator('[data-tab="rates"]').click();page.locator('[data-edit-base]').wait_for()
 assert page.locator('.rate-summary tbody tr').count()==5
 assert '6 pessoas' not in page.locator('#content').inner_text()
 page.screenshot(path=str(ns['ROOT']/'work/rate-matrix-desktop.png'),full_page=True)
 page.locator('[data-edit-base]').click();dialog=page.locator('#rate-dialog')
 assert dialog.locator('[data-rate-input]').count()==10
 assert dialog.locator('[data-rate-input="terreo:1"]').input_value()=='100'
 before=len(reads);page.evaluate("document.dispatchEvent(new Event('lotus:admin-refresh'))");page.wait_for_timeout(100);assert len(reads)==before
 dialog.locator('[data-rate-input="terreo:1"]').fill('155.50');dialog.locator('[type="submit"]').click();expect(dialog).not_to_be_visible()
 assert calls[-1]['entries'][0]['amount']==15550
 assert next(x for x in rates if x['floor']=='terreo' and x['guests']==6)['amount']==60000
 page.locator('[data-new-season]').first.click();dialog.locator('[type="submit"]').click();assert len(calls)==1
 # Calendar and typed values enforce the lower bound, including a year change.
 first=dialog.locator('[name="start"]');last=dialog.locator('[name="last"]')
 first.fill('2027-01-01');expect(last).to_have_attribute('min','2027-01-01')
 last.fill('2026-12-01');assert last.evaluate('(el)=>el.validity.rangeUnderflow')
 dialog.locator('[type="submit"]').click();assert len(calls)==1
 last.fill('2027-01-01');assert last.evaluate('(el)=>el.validity.valid'),'Same-day period is one night'
 first.fill('2027-01-05');expect(last).to_have_value('');expect(last).to_have_attribute('min','2027-01-05')
 first.fill('2095-12-28');last.fill('2096-01-05')
 dialog.locator('[type="submit"]').click();expect(dialog.locator('[role="alert"]')).to_contain_text('pelo menos um valor')
 for key,value in [('terreo:4','650'),('terreo:5','750'),('superior:4','850'),('superior:5','950')]:dialog.locator(f'[data-rate-input="{key}"]').fill(value)
 dialog.locator('[type="submit"]').click();expect(dialog).not_to_be_visible()
 assert len(calls[-1]['entries'])==4 and all(x['end']=='2096-01-06' for x in calls[-1]['entries'])
 season=page.locator('.rate-season');expect(season.locator('h3')).to_have_text('28/12/2095 a 05/01/2096')
 assert '650,00' in season.inner_text() and '950,00' in season.inner_text() and 'Usa a diária padrão' in season.inner_text()
 # Each seasonal price toggles independently and survives editing.
 target=next(x for x in rates if x.get('start') and x['floor']=='terreo' and x['guests']==4)
 switch=page.locator(f'[data-toggle-rate="{target["id"]}"]')
 expect(switch).to_have_attribute('aria-checked','true');switch.click()
 expect(page.locator(f'[data-toggle-rate="{target["id"]}"]')).to_have_attribute('aria-checked','false')
 assert 'Aplicando diária padrão: R$ 400,00' in season.locator('[data-rate-cell="terreo:4"]').inner_text().replace('\xa0',' ')
 assert target['amount']==65000 and next(x for x in rates if x.get('start') and x['floor']=='superior' and x['guests']==4).get('active',True)
 fail=True;page.locator(f'[data-toggle-rate="{target["id"]}"]').click();page.locator('#lotus-dialog [data-dialog-confirm]').click()
 assert target['active']==False
 fail=False;page.locator(f'[data-toggle-rate="{target["id"]}"]').click()
 expect(page.locator(f'[data-toggle-rate="{target["id"]}"]')).to_have_attribute('aria-checked','true')
 page.locator('[data-edit-period="0"]').click();assert dialog.locator('[name="last"]').input_value()=='2096-01-05'
 expect(dialog.locator('[name="last"]')).to_have_attribute('min','2095-12-28')
 assert dialog.locator('[data-rate-input="superior:5"]').input_value()=='950'
 fail=True;dialog.locator('[type="submit"]').click();expect(dialog.locator('[role="alert"]')).to_contain_text('Revise as datas')
 assert dialog.is_visible() and dialog.locator('[data-rate-input="superior:5"]').input_value()=='950'
 fail=False
 for width in [320,390,768,1440]:
  page.set_viewport_size({'width':width,'height':1000});assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
  box=dialog.bounding_box();assert box['x']>=0 and box['x']+box['width']<=width
  if width==390:dialog.screenshot(path=str(ns['ROOT']/'work/rate-matrix-mobile.png'))
 dialog.locator('[data-close]').last.click()
 page.locator('[data-delete-period="0"]').click();page.locator('#lotus-dialog [data-keep-booking]').click();assert len([r for r in rates if r.get('start')])==4
 page.locator('[data-delete-period="0"]').click();page.locator('#lotus-dialog [data-dialog-confirm]').click();expect(page.locator('.rate-season')).to_have_count(0)
 assert len(calls[-1]['entries'])==4 and all(r['start'] is None for r in rates)
 assert not errors,errors
 browser.close();print('PASS: 10 occupancy prices, batch save, current values, date inclusivity/year crossing, grouped periods, 4/5 family prices, blank fallback, error preservation, delete/keep, polling and mobile.')
