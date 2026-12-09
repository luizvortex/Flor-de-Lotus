"""One excursion request, nineteen rooms, one atomic action; synthetic data only."""
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import expect
source=Path(__file__).with_name('test-category-booking-browser.py').read_text().split('with sync_playwright() as p:')[0]
ns={'__file__':str(Path(__file__).with_name('test-category-booking-browser.py'))};exec(source,ns)
eid='00000000-0000-4000-8000-000000000777'
bookings=[dict(id=200+i,excursion_id=eid,status='pendente',guest='Synthetic organizer',phone='00000000000',guests=2,room_name=str(i),room_id=i,room_floor='terreo',room_assigned=True,total=20000,start='2027-01-10',end='2027-01-12',created='2026-12-08T10:00:00Z') for i in range(1,20)]
ns['state']['bookings']=bookings
writes=[];fail=False
original=ns['route']
def group():
 active=[b for b in bookings if b['status']!='cancelada'];status='cancelada' if not active else 'confirmada' if all(b['status']=='confirmada' for b in active) else 'pendente'
 return dict(id=eid,name='Synthetic excursion',guest='Synthetic organizer',phone='00000000000',start='2027-01-10',end='2027-01-12',total=sum(b['total'] for b in active),guest_count=len(active)*2,room_count=len(active),status=status,rooms=[dict(booking_id=b['id'],room_name=b['room_name'],floor=b['room_floor'],room_assigned=True,status=b['status'],people=[dict(name=f'Synthetic guest {b["id"]}',age=None)]) for b in bookings])
def route(r):
 path=urlparse(r.request.url).path
 if path=='/api/admin-excursions':return r.fulfill(json={'groups':[group()]})
 if path.startswith('/api/admin-excursions/') and path.endswith('/manifest'):return r.fulfill(json=group())
 if path.startswith('/api/admin-excursions/'):
  writes.append(path)
  if fail:return r.fulfill(status=409,json={'error':'Defina todos os quartos antes de confirmar.'})
  for b in bookings:b['status']='confirmada' if path.endswith('/confirm') else 'cancelada'
  return r.fulfill(json=group())
 return original(r)
with ns['sync_playwright']() as p:
 browser=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox']);page=browser.new_page();page.route('**/*',route);errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 page.goto('http://qa.test/admin');expect(page.locator('.stat').filter(has_text='Aguardando confirmação').locator('strong')).to_have_text('1')
 expect(page.locator('[data-excursion-row]')).to_have_count(1)
 page.locator('[data-tab="bookings"]').click()
 pending=page.locator('[data-booking-status="pendente"]')
 expect(pending.locator('tbody tr')).to_have_count(1);expect(pending.locator('.booking-status-count')).to_have_text('1')
 expect(pending).to_contain_text('19 quartos');expect(pending).to_contain_text('38 hóspede(s)');expect(pending).to_contain_text('3.800,00')
 pending.locator('[data-booking-select]').check();expect(page.locator('[data-bulk-count]')).to_contain_text('19 reservas')
 page.locator('[data-booking-clear]').click();expect(pending.locator('[data-booking-select]')).not_to_be_checked()
 page.locator('.booking-bulk [data-booking-select-all]').check();expect(page.locator('[data-bulk-count]')).to_contain_text('19 reservas');page.locator('[data-booking-clear]').click()
 pending.locator('[data-excursion-open]').click();dialog=page.locator('#excursion-details-dialog');expect(dialog).to_be_visible();expect(dialog.locator('tbody tr')).to_have_count(19)
 expect(dialog).to_contain_text('Synthetic guest 219')
 expect(dialog.locator('[data-excursion-action="manifest"]')).to_have_count(0)
 for width in [390,1440]:
  page.set_viewport_size({'width':width,'height':900});assert dialog.bounding_box()['width']<=width;assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
 # Failed group confirmation preserves all rooms and keeps a useful error in details.
 fail=True;dialog.locator('[data-excursion-action="confirm"]').click();page.locator('#lotus-dialog [data-dialog-confirm]').click()
 expect(dialog.locator('[data-excursion-error]')).to_contain_text('Defina todos');assert all(b['status']=='pendente' for b in bookings)
 fail=False;dialog.locator('[data-excursion-action="confirm"]').click();page.locator('#lotus-dialog [data-dialog-confirm]').click();expect(dialog).not_to_be_visible()
 confirmed=page.locator('[data-booking-status="confirmada"]');expect(confirmed.locator('[data-excursion-row]')).to_have_count(1)
 assert all(b['status']=='confirmada' for b in bookings);assert writes==[f'/api/admin-excursions/{eid}/confirm']*2
 confirmed.locator('[data-excursion-open]').click();expect(dialog.locator('tbody tr')).to_have_count(19);expect(dialog.locator('[data-excursion-action="confirm"]')).to_have_count(0)
 with page.expect_popup() as popup_info:
  dialog.locator('[data-excursion-action="manifest"]').click()
 preview=popup_info.value;expect(preview.locator('tbody tr')).to_have_count(19)
 expect(preview.locator('h2')).to_have_text('Synthetic excursion');expect(preview.locator('body')).to_contain_text('Synthetic guest 219')
 assert preview.locator('[data-assign],[data-excursion-action]').count()==0
 preview.evaluate('window.print=()=>window.printRequested=true');preview.locator('#print-list').click();assert preview.evaluate('window.printRequested')
 preview.emulate_media(media='print');expect(preview.locator('#print-list')).not_to_be_visible()
 assert preview.locator('thead').evaluate('(el)=>getComputedStyle(el).display')=='table-header-group'
 assert preview.locator('tbody tr').first.evaluate('(el)=>getComputedStyle(el).breakInside')=='avoid'
 preview.close()
 dialog.locator('[data-excursion-action="cancel"]').click();page.locator('#lotus-dialog [data-dialog-confirm]').click();expect(dialog).not_to_be_visible()
 expect(page.locator('[data-booking-status="cancelada"] [data-excursion-row]')).to_have_count(1);assert all(b['status']=='cancelada' for b in bookings)
 assert not errors,errors
 browser.close();print('PASS: one request for 19 rooms, full roster, totals, grouped selection, atomic confirm/cancel, conflict preservation, status transitions and mobile.')
