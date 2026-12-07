"""Booking status panels and numeric room ordering; synthetic records only."""
from pathlib import Path
from urllib.parse import urlparse
import re
source=Path(__file__).with_name('test-category-booking-browser.py').read_text().split('with sync_playwright() as p:')[0]
ns={'__file__':str(Path(__file__).with_name('test-category-booking-browser.py'))};exec(source,ns)
rooms=[dict(id=i,name=str(i),floor='terreo',capacity=3,price=10000,active=1,type='casal') for i in range(1,19)]
def booking(id,status,name,room_id,start='2027-01-10',assigned=True):
 return dict(id=id,status=status,guest=f'Guest {id}',phone='00000000000',guests=2,room_name=name,room_id=room_id,room_floor='terreo',room_assigned=assigned,total=20000,start=start,end=start[:-2]+str(int(start[-2:])+1).zfill(2))
bookings=[booking(201,'pendente','A definir',1,'2027-01-01',False),booking(202,'pendente','3',3,'2027-01-03'),booking(401,'confirmada','10',10),booking(402,'confirmada','2',2),booking(403,'confirmada','Quarto 1',1),booking(404,'confirmada','18',18),booking(405,'confirmada','02',2,'2027-02-01'),booking(301,'cancelada','4',4),booking(501,'bloqueio','7',7,'2027-01-05')]
bookings[0].update(guest='Hóspede sintético com nome completo para conferir a reserva',romance_id='00000000-0000-4000-8000-000000000099',romance_stay_total=15000,romance_decoration_total=5000,romance_operational='aguardando_confirmacao',party_adults=1,children_ages=[5],paying_guests=1,total_guests=2,requested_category='duplo')
bookings[0]['created']='2026-12-07T18:00:00Z'
bookings[1]['created']='2026-12-01T18:00:00Z'
ns['rooms']=rooms;ns['state'].update(rooms=rooms,bookings=bookings)
original=ns['route']
read_alert=False
reject_status=False
status_writes=[]
admin_reads=0
def route(r):
 global read_alert,admin_reads
 path=urlparse(r.request.url).path
 if path=='/api/admin':admin_reads+=1
 if path=='/api/admin-alerts':
  if r.request.method=='POST':read_alert=True
  return r.fulfill(json={'viewer':'synthetic-admin','unread_count':0 if read_alert else 1,'alerts':[dict(booking_id=201,room_name='A definir',room_floor='terreo',start='2027-01-01',end='2027-01-02',guests=2,is_read=read_alert)]})
 match=re.fullmatch('/api/bookings/(\\d+)(/assignment)?',path)
 if match and r.request.method=='PUT':
  row=next(b for b in bookings if b['id']==int(match[1]));data=r.request.post_data_json
  if match[2]:
   room=next(x for x in rooms if x['id']==data['room_id']);row.update(room_id=room['id'],room_name=room['name'],room_assigned=True)
  else:
   status_writes.append(data)
   if reject_status:return r.fulfill(status=409,json={'error':'A reserva foi alterada. Atualize antes de confirmar.'})
   row['status']=data['status']
  return r.fulfill(json={'ok':True})
 return original(r)
with ns['sync_playwright']() as p:
 browser=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
 page=browser.new_page(viewport={'width':1440,'height':1100});page.route('**/*',route);errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 page.goto('http://qa.test/admin')
 overview=page.locator('.panel').filter(has=page.get_by_role('heading',name='Reservas para acompanhar',exact=True))
 overview.locator('[data-booking-details]').first.wait_for()
 ids=overview.locator('[data-booking-details]').evaluate_all('(items)=>items.map(item=>Number(item.dataset.bookingDetails))')
 assert ids==[201,202,501,405,404,403,402,401],ids
 page.locator('[data-tab="bookings"]').click()
 panels=page.locator('[data-booking-status]')
 assert panels.evaluate_all('(els)=>els.map(el=>el.dataset.bookingStatus)')==['pendente','confirmada','cancelada']
 def group(status):return page.locator('[data-booking-status="'+status+'"]')
 def row_ids(status):return group(status).locator(':scope > .table-wrap [data-booking-row]').evaluate_all('(els)=>els.map(el=>Number(el.dataset.bookingRow))')
 assert row_ids('pendente')==[201,202]
 assert row_ids('confirmada')==[403,402,405,401,404]
 assert row_ids('cancelada')==[301]
 assert group('confirmada').locator('.booking-status-count').inner_text()=='5'
 # Each panel's master checkbox affects only its own table; global master includes all reservations.
 group('pendente').locator('[data-booking-select-all]').check()
 assert page.locator('[data-booking-select]:checked').count()==2
 group('cancelada').locator('[data-booking-select-all]').check()
 assert page.locator('[data-booking-select]:checked').count()==3
 group('pendente').locator('[data-booking-select-all]').uncheck()
 assert page.locator('[data-booking-select]:checked').count()==1
 assert group('cancelada').locator('[data-booking-select]').is_checked()
 page.locator('.booking-bulk [data-booking-select-all]').check()
 assert page.locator('[data-booking-select]:checked').count()==8
 page.locator('[data-booking-clear]').click()
 assert page.locator('[data-link-guest]').count()==0
 page.screenshot(path=str(ns['ROOT']/'work/booking-status-panels.png'))
 # The exact alert opens the complete booking, with usable actions and no implicit status change.
 page.locator('[data-admin-alert-open]').click();page.locator('[data-alert-booking="201"]').click()
 details=page.locator('#booking-details-dialog');details.wait_for(state='visible')
 assert details.locator('h2').inner_text()=='Reserva #201'
 assert 'Hóspede sintético com nome completo' in details.inner_text()
 assert '5 ano(s)' in details.inner_text() and 'Pagantes' in details.inner_text()
 assert details.locator('[data-confirm]').count()==0 and status_writes==[]
 assert 'Defina o quarto para confirmar.' in details.inner_text()
 reads_before=admin_reads;page.evaluate("document.dispatchEvent(new Event('lotus:admin-refresh'))");page.wait_for_timeout(100);assert admin_reads==reads_before
 assert details.locator('[data-assign]').inner_text()=='Definir quarto'
 # Assignment returns to the same booking and unlocks confirmation only after saving.
 details.locator('[data-assign]').click();page.locator('#assignment-dialog [data-close]').click()
 details.wait_for(state='visible');assert details.locator('[data-confirm]').count()==0
 details.locator('[data-assign]').click();page.locator('#assignment-dialog select').select_option('1')
 page.locator('#assignment-dialog [type="submit"]').click();details.locator('[data-confirm="201"]').wait_for()
 assert bookings[0]['room_assigned'] and bookings[0]['status']=='pendente'
 assert details.locator('[data-assign]').inner_text()=='Alterar quarto'
 details.locator('[data-assign]').click();assert page.locator('#assignment-dialog h2').inner_text()=='Alterar quarto · reserva #201'
 page.locator('#assignment-dialog [data-close]').click();details.wait_for(state='visible')
 page.keyboard.press('Escape');assert not details.evaluate('(d)=>d.open')
 page.wait_for_function("document.querySelector('[data-booking-details=\"201\"]')===document.activeElement")
 # Actions stay inside the viewport, without scrolling a wide reservation table sideways.
 for width in [320,390,1024,1440,1600]:
  page.set_viewport_size({'width':width,'height':1100})
  assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
  for button in group('pendente').locator('[data-booking-details],[data-assign],[data-confirm],[data-cancel]').all():
   box=button.bounding_box();assert box['x']>=0 and box['x']+box['width']<=width+1,(width,box)
  page.locator('[data-booking-details="201"]').click();details.wait_for(state='visible')
  box=details.bounding_box();assert box['x']>=0 and box['x']+box['width']<=width+1
  for button in details.locator('button').all():
   box=button.bounding_box();assert box['x']>=0 and box['x']+box['width']<=width+1 and box['y']>=0 and box['y']+box['height']<=1101
  if width in [390,1440]:details.screenshot(path=str(ns['ROOT']/f'work/booking-details-{width}.png'))
  details.locator('[data-booking-close]').click()
  if width==1440:group('pendente').screenshot(path=str(ns['ROOT']/'work/bookings-accessible-actions-desktop.png'))
  if width==390:group('pendente').screenshot(path=str(ns['ROOT']/'work/bookings-accessible-actions-mobile.png'))
 page.set_viewport_size({'width':1440,'height':1100})
 # Reassigning a confirmed reservation immediately moves it to the correct numeric position.
 page.locator('[data-assign="404"]').click();page.locator('#assignment-dialog select').select_option('4');page.locator('#assignment-dialog [type="submit"]').click()
 page.wait_for_function("document.querySelector('[data-booking-row=\"404\"] [data-label=Quarto]').textContent.startsWith('4')")
 assert row_ids('confirmada')==[403,402,405,404,401]
 assert group('confirmada').locator('[data-booking-row="404"] td').nth(2).inner_text().startswith('4')
 # Confirmation and cancellation move the same reservation to the right panel after refresh.
 page.locator('[data-booking-select][value="202"]').check();page.locator('[data-booking-details="202"]').click()
 reject_status=True;details.locator('[data-confirm="202"]').click()
 page.wait_for_function("document.querySelector('#booking-details-dialog [role=alert]').textContent.includes('A reserva foi alterada')")
 assert bookings[1]['status']=='pendente' and not details.locator('[data-confirm]').is_disabled()
 reject_status=False;details.locator('[data-confirm="202"]').click()
 page.wait_for_function("document.querySelector('[data-booking-status=confirmada] [data-booking-row=\"202\"]')!==null")
 assert row_ids('pendente')==[201]
 assert row_ids('confirmada')==[403,402,405,202,404,401]
 assert group('confirmada').locator('[data-booking-select][value="202"]').is_checked()
 assert details.locator('.badge').inner_text()=='confirmada'
 for width in [1440,375]:
  page.set_viewport_size({'width':width,'height':900})
  details.locator('[data-cancel="202"]').click();popup=page.locator('#booking-cancel-dialog');expect_box=popup.bounding_box()
  assert abs(expect_box['x']+expect_box['width']/2-width/2)<2
  assert abs(expect_box['y']+expect_box['height']/2-450)<2
  assert 'Reserva #202' in popup.inner_text()
  assert bookings[1]['status']=='confirmada'
  page.keyboard.press('Escape');page.wait_for_function("!document.querySelector('#booking-cancel-dialog')")
 page.set_viewport_size({'width':1440,'height':1100})
 details.locator('[data-cancel="202"]').click();page.locator('#booking-cancel-dialog [data-keep-booking]').last.click();assert bookings[1]['status']=='confirmada'
 details.locator('[data-cancel="202"]').click();page.locator('#booking-cancel-dialog [data-confirm-cancellation]').click()
 page.wait_for_function("document.querySelector('[data-booking-status=cancelada] [data-booking-row=\"202\"]')!==null")
 assert 202 not in row_ids('confirmada') and 202 in row_ids('cancelada')
 details.locator('[data-booking-close]').click()
 # Stock blocks remain separately labelled and cancellable, without being listed as confirmed reservations.
 assert 501 not in row_ids('confirmada')
 page.locator('.booking-blocks summary').click();page.locator('[data-cancel="501"]').click();page.locator('#booking-cancel-dialog [data-confirm-cancellation]').click()
 page.wait_for_function("document.querySelector('[data-booking-status=cancelada] [data-booking-row=\"501\"]')!==null")
 assert page.locator('.booking-blocks').count()==0
 for width in [320,390,1024,1440]:
  page.set_viewport_size({'width':width,'height':1000});assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),str(width)+': '+str(page.evaluate('document.documentElement.scrollWidth'))
 bookings.clear();page.locator('#refresh').click()
 page.wait_for_function("document.querySelectorAll('[data-booking-row]').length===0")
 assert panels.count()==3 and panels.locator('.empty').count()==3
 assert page.locator('.booking-bulk [data-booking-select-all]').is_disabled()
 assert errors==[],errors
 browser.close();print('PASS: three status panels, numeric rooms 1/2/10/18, same-room date order, per-panel/global selection, reassignment, status transitions, stock blocks, alert-to-details navigation, popup assignment/confirmation/cancellation/conflict, accessible actions without horizontal scroll, empty and mobile states.')
