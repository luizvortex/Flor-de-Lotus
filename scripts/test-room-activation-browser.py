"""Room maintenance controls with synthetic records, no production calls."""
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import expect
source=Path(__file__).with_name('test-category-booking-browser.py').read_text().split('with sync_playwright() as p:')[0]
ns={'__file__':str(Path(__file__).with_name('test-category-booking-browser.py'))};exec(source,ns)
room=dict(id=1,name='1',type='casal',price=12345,active=1,capacity=3,floor='terreo',family_enabled=False,showcase_slug='duplo',presentation_slug='duplo')
booking=dict(id=101,room_id=1,room_name='1',room_floor='terreo',room_assigned=True,status='confirmada',guest='Synthetic maintenance guest',phone='00000000000',guests=2,start='2095-01-01',end='2095-01-03',total=24690)
ns['state'].update(rooms=[room],bookings=[booking]);original=ns['route'];calls=[];fail=False;reads=[]
def route(r):
 path=urlparse(r.request.url).path
 if path=='/api/admin':reads.append(1)
 if path=='/api/rooms/1' and r.request.method=='PUT':
  data=r.request.post_data_json;calls.append(data)
  if fail:return r.fulfill(status=409,json={'error':'Não foi possível atualizar o quarto.'})
  room.update(data);return r.fulfill(json={'id':1})
 return original(r)
with ns['sync_playwright']() as p:
 browser=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
 page=browser.new_page();page.route('**/*',route);errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 page.goto('http://qa.test/admin');page.locator('[data-tab="rooms"]').click()
 assert page.locator('.sidebar [data-tab="rooms"]').count()==1 and page.locator('.sidebar [data-tab="showcases"]').count()==0
 expect(page.locator('#admin-room-content [data-edit-showcase]')).to_have_count(6)
 assert page.locator('#admin-room-units .card').count()==1
 assert page.locator('#admin-room-units .showcase-admin-preview').get_attribute('src')==ns['showcases'][0]['photos'][0]['url']
 page.locator('[data-room-section="admin-room-units"]').click();expect(page.locator('#admin-room-units>h2')).to_be_focused()
 page.locator('[data-room-section="admin-room-content"]').click();expect(page.locator('#admin-room-content>h2')).to_be_focused()
 page.locator('[data-edit-showcase="duplo"]').click();page.locator('#showcase-title').fill('Standard atualizado')
 page.locator('#showcase-save').click();expect(page.locator('#showcase-editor')).not_to_be_visible()
 expect(page.locator('#admin-room-units')).to_contain_text('Standard atualizado')
 toggle=page.locator('[data-room-toggle="1"]');expect(toggle).to_have_text('Desativar quarto')
 toggle.click();expect(page.locator('#lotus-dialog-message')).to_contain_text('Há 1 reserva(s)')
 before=len(reads);page.evaluate("document.dispatchEvent(new Event('lotus:admin-refresh'))");page.wait_for_timeout(100);assert len(reads)==before
 page.keyboard.press('Escape');expect(page.locator('#lotus-dialog')).to_have_count(0);assert calls==[]
 toggle.click();page.locator('#lotus-dialog [data-dialog-confirm]').click();expect(toggle).to_have_text('Ativar quarto')
 assert room['active']==0 and booking['total']==24690 and booking['status']=='confirmada'
 assert calls[-1]==dict(name='1',type='casal',capacity=3,price=12345,active=0,floor='terreo',family_enabled=False,showcase_slug='duplo')
 expect(page.locator('.room-inactive-note')).to_contain_text('Indisponível para novas reservas')
 page.locator('[data-tab="calendar"]').click();page.locator('#calendar-month').fill('2095-01');page.locator('#calendar-month').dispatch_event('change')
 expect(page.locator('[data-calendar-booking="101"]')).to_be_visible()
 page.locator('[data-tab="rooms"]').click();fail=True
 toggle.click();page.locator('#lotus-dialog [data-dialog-confirm]').click();assert room['active']==0;expect(toggle).to_have_text('Ativar quarto')
 fail=False;toggle.click();expect(toggle).to_have_text('Desativar quarto');assert room['active']==1 and room['price']==12345
 for width in [320,390,768,1440]:
  page.set_viewport_size({'width':width,'height':1000});assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),str(width)+str(page.evaluate('Array.from(document.querySelectorAll("body *")).filter(e=>!e.closest(".sidebar nav")&&e.getBoundingClientRect().right>innerWidth+1).map(e=>[e.tagName,e.className,e.getBoundingClientRect().right]).slice(0,12)'))
  for button in page.locator('.room-actions button').all():
   box=button.bounding_box();assert box['x']>=0 and box['x']+box['width']<=width
 page.screenshot(path=str(ns['ROOT']/'work/admin-unified-rooms.png'),full_page=True)
 assert not errors,errors
 browser.close();print('PASS: maintenance warning, cancel/confirm, exact room/fields preserved, inactive history in calendar, reactivation, error/polling and responsive actions.')
