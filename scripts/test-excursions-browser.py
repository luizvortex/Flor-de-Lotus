"""Group planning and administrative manifests with synthetic HTTP fixtures."""
from pathlib import Path
from urllib.parse import urlparse
import copy
source=Path(__file__).with_name('test-category-booking-browser.py').read_text().split('with sync_playwright() as p:')[0]
ns={'__file__':str(Path(__file__).with_name('test-category-booking-browser.py'))};exec(source,ns)
rooms=[dict(id=i,name=str(i),floor='terreo' if i<=7 or i in [16,17,18,19] else 'superior',capacity=5 if i in [15,19] else 2 if i in [16,17] else 4 if i==18 else 3,available=True) for i in range(1,20)]
fail_rooms=False
quoted=[];groups=[];submitted=[];session={'user':{'name':'Synthetic organizer'},'google_enabled':True};original=ns['route']
def route(r):
 path=urlparse(r.request.url).path
 if path=='/grupos':return r.fulfill(body=(ns['ROOT']/'grupos.html').read_text().replace('</head>','<link rel="stylesheet" href="/public-header.css"></head>'),content_type='text/html')
 if path=='/api/guest/session':return r.fulfill(json=session)
 if path=='/api/excursions/rooms':
  if fail_rooms:return r.fulfill(status=503,json={'error':'Consulta temporariamente indisponível.'})
  return r.fulfill(json={'rooms':rooms})
 if path=='/api/excursions/quote':
  data=r.request.post_data_json;quoted.append(data);return r.fulfill(json={'rooms':[dict(x,guests=len(x['people'])) for x in data['rooms']],'nights':1,'total':sum(sum(p['age'] is None or p['age']>5 for p in x['people']) for x in data['rooms'])*10000})
 if path=='/api/excursions' and r.request.method=='POST':
  data=r.request.post_data_json;submitted.append(data);g=dict(id=data['request_id'],name=data['name'],guest=data['guest'],phone=data['phone'],start=data['start'],end=data['end'],status='pendente',guest_count=sum(len(x['people']) for x in data['rooms']),room_count=len(data['rooms']),rooms=[dict(x,room_name=str(x['room_id']),floor=rooms[x['room_id']-1]['floor'],booking_id=i+900,status='pendente',room_assigned=True) for i,x in enumerate(data['rooms'])]);groups.append(g);return r.fulfill(status=201,json=g)
 if path in ['/api/excursions/mine','/api/admin-excursions']:return r.fulfill(json={'groups':groups})
 if path.startswith('/api/admin-excursions/'):
  if path.endswith('/confirm'):
   groups[0]['status']='confirmada'
   for room in groups[0]['rooms']:room['status']='confirmada'
   return r.fulfill(json=groups[0])
  if path.endswith('/manifest'):return r.fulfill(json=groups[0])
 if path.startswith('/api/excursions/') and path.endswith('/manifest'):return r.fulfill(json=groups[0])
 if path=='/api/reports':return r.fulfill(json={'start':'2026-01-01','end':'2026-10-26','operation_start':None,'stats':{'confirmed_bookings':2,'unique_rooms':2,'room_nights':2,'booking_total':20000,'received_total':10000},'bookings':[],'receipts':[]})
 if path in ['/api/reports/receipt','/api/reports/settings','/api/reports/void']:return r.fulfill(json={'ok':True})
 return original(r)
with ns['sync_playwright']() as p:
 browser=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox','--unsafely-treat-insecure-origin-as-secure=http://qa.test']);context=browser.new_context(viewport={'width':1440,'height':1000});context.route('**/*',route);page=context.new_page();errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 rooms[-1]['available']=False
 page.goto('http://qa.test/grupos');page.locator('[data-room-select="18"]').wait_for();assert page.locator('[data-room-select]').count()==19
 assert page.locator('#group-refresh-session').is_hidden() and page.locator('#group-login-form').is_hidden()
 assert page.locator('[data-room-select="19"]').is_disabled();assert 'Indisponível' in page.locator('.group-room.is-unavailable').inner_text()
 assert page.locator('#group-login-dialog').is_hidden()
 assert page.locator('main .group-login').count()==0
 assert page.locator('#group-organizer-name').inner_text()=='Synthetic organizer'
 page.locator('#dates-trigger').click();page.locator('#dates-picker').wait_for(state='visible')
 assert page.locator('.calendar-month').count()==2
 assert page.locator('[data-calendar-prev]').is_disabled()
 page.locator('[data-calendar-next]').click()
 days=page.locator('.calendar-month').first.locator('[data-day]:not([disabled])')
 first=days.nth(4).get_attribute('data-day');last=days.nth(7).get_attribute('data-day')
 page.locator('[data-day="'+first+'"]').first.click();assert page.locator('#apply-dates').is_disabled()
 page.locator('[data-day="'+last+'"]').first.click();assert page.locator('#apply-dates').inner_text()=='Buscar 3 noites'
 page.locator('#apply-dates').click();assert page.locator('#dates-picker').is_hidden()
 assert page.locator('#group-start').input_value()==first and page.locator('#group-end').input_value()==last
 page.locator('[data-room-select="18"]').wait_for()
 assert page.locator('#group-message').is_hidden()
 for width in [360,390,430,768,1024,1440]:
  page.set_viewport_size({'width':width,'height':1000});page.locator('#dates-trigger').click()
  assert page.locator('#dates-picker').is_visible()
  assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),str(width)
  bounds=page.locator('#dates-picker').bounding_box();assert bounds['x']>=0 and bounds['x']+bounds['width']<=width, (width,bounds)
  page.keyboard.press('Escape');assert page.locator('#dates-picker').is_hidden()
 # Visual regression coverage with a selected room and a child; no real requests.
 page.locator('[data-room-select="1"]').check();field=page.locator('[data-room-count="1"]');field.fill('2');field.press('Tab')
 page.locator('[data-person-type="1"][data-person-index="1"]').select_option('child')
 for width in [360,390,430,768,1024,1440]:
  page.set_viewport_size({'width':width,'height':1000})
  assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),width
  for control in ['#group-name','#group-phone','[data-person-name="1"][data-person-index="0"]','[data-person-age="1"]']:
   assert page.locator(control).bounding_box()['height']>=48,control
  if width in [390,1440]:
   page.evaluate('scrollTo(0,0)');page.screenshot(path=str(ns['ROOT']/f'work/groups-redesign-{width}.png'))
   page.locator('#group-room-editor').screenshot(path=str(ns['ROOT']/f'work/groups-editor-{width}.png'))
 # Close with Escape: fields stay in memory, cards remain compact, focus returns.
 page.locator('[data-person-name="1"][data-person-index="0"]').fill('Preserved draft')
 page.keyboard.press('Escape');assert page.locator('#group-room-editor').is_hidden()
 page.wait_for_function('document.activeElement?.dataset.roomEdit==="1"')
 assert page.locator('.group-room.is-selected').first.bounding_box()['height']<300
 assert page.locator('#group-rooms [data-person-name]').count()==0
 page.locator('[data-room-edit="1"]').click();assert page.locator('[data-person-name="1"][data-person-index="0"]').input_value()=='Preserved draft'
 assert page.locator('[data-person-type="1"][data-person-index="1"]').input_value()=='child'
 page.locator('[data-room-count="1"]').fill('4');page.locator('#group-room-editor-form [type="submit"]').click();assert page.locator('#group-room-editor').is_visible()
 page.locator('[data-room-count="1"]').fill('2');page.locator('[data-room-count="1"]').press('Tab')
 page.locator('[data-person-name="1"][data-person-index="1"]').fill('Child draft')
 page.locator('[data-person-type="1"][data-person-index="0"]').select_option('child')
 page.locator('[data-person-age="1"][data-person-index="0"]').select_option('6')
 page.locator('[data-person-age="1"][data-person-index="1"]').select_option('5')
 page.locator('#group-room-editor-form [type="submit"]').click();page.locator('#group-editor-error:not([hidden])').wait_for()
 page.locator('[data-person-type="1"][data-person-index="0"]').select_option('adult')
 page.locator('[data-person-type="1"][data-person-index="1"]').select_option('adult')
 page.locator('#group-room-editor-form [type="submit"]').click();page.locator('#group-room-editor').wait_for(state='hidden')
 page.locator('[data-room-select="1"]').uncheck()
 fail_rooms=True;page.locator('#group-availability').click();page.locator('#group-message.error').filter(has_text='temporariamente indisponível').wait_for()
 assert page.locator('#group-availability').is_enabled()
 fail_rooms=False;rooms[-1]['available']=True;page.locator('#group-availability').click();page.locator('[data-room-select="19"]:enabled').wait_for()
 phone=page.locator('#group-phone')
 phone.fill('safdsdj');assert phone.input_value()=='' and not phone.evaluate('(el)=>el.checkValidity()')
 phone.fill('739123');assert not phone.evaluate('(el)=>el.checkValidity()')
 phone.fill('7333334444');assert phone.input_value()=='(73) 3333-4444' and phone.evaluate('(el)=>el.checkValidity()')
 phone.fill('73912345678');assert phone.input_value()=='(73) 9 1234-5678' and phone.evaluate('(el)=>el.checkValidity()')
 phone.fill('(73) 9 1234-5678');assert phone.input_value()=='(73) 9 1234-5678'
 phone.fill('73abc912345678');assert phone.input_value()=='(73) 9 1234-5678'
 page.locator('#group-name').fill('Synthetic excursion')
 # The 19 active rooms have exactly 60 places at the current capacities.
 total=0
 for room in rooms:
  count=min(room['capacity'],60-total)
  if not count:break
  page.locator(f'[data-room-select="{room["id"]}"]').check();field=page.locator(f'[data-room-count="{room["id"]}"]');field.fill(str(count));field.press('Tab')
  for index in range(count):page.locator(f'[data-person-name="{room["id"]}"][data-person-index="{index}"]').fill(f'Person {room["id"]} {index}')
  page.locator('#group-room-editor-form [type="submit"]').click();page.locator('#group-room-editor').wait_for(state='hidden')
  total+=count
 assert total==60
 assert page.locator('.group-room.is-selected').count()==19
 assert all(h<300 for h in page.locator('.group-room.is-selected').evaluate_all('(cards)=>cards.map(c=>c.getBoundingClientRect().height)'))
 page.locator('#group-step-rooms').screenshot(path=str(ns['ROOT']/'work/groups-compact.png'))
 # A five-year-old still occupies one of the 60 places, while the quote excludes that child.
 page.locator('[data-room-edit="1"]').click()
 page.locator('[data-person-type="1"][data-person-index="1"]').select_option('child')
 page.keyboard.press('Escape');before=len(quoted);page.locator('#group-quote').click();page.locator('#group-room-editor').wait_for(state='visible');assert len(quoted)==before
 page.locator('[data-person-age="1"][data-person-index="1"]').select_option('5')
 page.locator('#group-room-editor-form [type="submit"]').click();page.locator('#group-room-editor').wait_for(state='hidden')
 assert '60 pessoas' in page.locator('#group-counter').inner_text();page.locator('#group-quote').click();page.locator('#group-submit').wait_for(state='visible');assert '5.900,00' in page.locator('#group-quote-summary').inner_text()
 page.locator('.group-quote-metrics').wait_for();assert page.locator('.group-quote-metrics dd').all_text_contents()==['1','60','19']
 page.locator('.group-review').screenshot(path=str(ns['ROOT']/'work/groups-review.png'))
 for width in [360,390,430,768,1024,1440]:
  page.set_viewport_size({'width':width,'height':1000});assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),width
  if width==390:page.locator('.group-review').screenshot(path=str(ns['ROOT']/'work/groups-review-mobile.png'))
 # Changing a name invalidates the previous quote.
 page.locator('[data-room-edit="1"]').click();page.locator('[data-person-name="1"][data-person-index="0"]').fill('<img src=x onerror=alert(1)>');assert page.locator('#group-submit').is_hidden();page.locator('#group-room-editor-form [type="submit"]').click();page.locator('#group-room-editor').wait_for(state='hidden');page.locator('#group-quote').click();page.locator('#group-submit').click();page.locator('#group-form').wait_for(state='hidden');assert len(submitted)==1 and len(submitted[0]['rooms'])==19
 assert submitted[0]['rooms'][0]['people'][1]['age']==5 and submitted[0]['expected_total']==590000
 assert any(rooms[x['room_id']-1]['floor']=='superior' for x in submitted[0]['rooms'])
 assert page.locator('[data-group-print]').count()==0
 assert page.locator('#group-mine img').count()==0,'Names must be escaped'
 assert page.evaluate("localStorage.length")==0,'Participant names must not be persisted in browser storage'
 # Confirmation makes the private printable list available.
 page.goto('http://qa.test/admin');page.locator('[data-tab="excursions"]').click();page.locator('[data-excursion-action="confirm"]').wait_for();page.locator('[data-excursion-action="confirm"]').click();page.locator('#lotus-dialog [data-dialog-confirm]').click();page.locator('[data-excursion-action="manifest"]').wait_for()
 with page.expect_popup() as event:page.locator('[data-excursion-action="manifest"]').click()
 popup=event.value;popup.locator('#print-list').wait_for();assert 'Person 15' in popup.locator('body').inner_text();assert popup.locator('img').count()==0;popup.close()
 page.locator('[data-tab="reports"]').click();page.locator('[data-report-receipt]').wait_for();assert 'R$ 100,00' in page.locator('.stats').inner_text().replace('\u00a0',' ');assert 'R$ 200,00' in page.locator('.stats').inner_text().replace('\u00a0',' ')
 form=page.locator('[data-report-receipt]');form.locator('[name="booking_id"]').fill('900');form.locator('[name="amount"]').fill('50.25');form.locator('[type="submit"]').click();page.locator('#message').filter(has_text='Salvo com sucesso.').wait_for()
 page.goto('http://qa.test/grupos');page.locator('[data-group-print]').wait_for(state='attached');page.locator('.group-mine-card summary').click();page.locator('[data-group-print]').wait_for()
 for width in [320,390,1440]:
  page.set_viewport_size({'width':width,'height':1000});assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),str(width)
 session['user']=None;page.dispatch_event('body','click');page.evaluate("window.dispatchEvent(new Event('focus'))");page.wait_for_timeout(200)
 assert page.locator('#group-login-dialog').is_hidden()
 page.evaluate("document.querySelector('#group-login-dialog').showModal()");page.locator('#group-login-form').wait_for(state='visible')
 assert page.locator('#group-refresh-session').is_visible() and page.locator('#group-account').is_hidden()
 assert page.locator('#group-organizer-name').is_hidden() and page.locator('#group-organizer-name').inner_text()==''
 assert page.locator('#group-mine').is_hidden()
 page.screenshot(path=str(ns['ROOT']/'work/excursions-page.png'),full_page=True)
 assert errors==[],errors
 browser.close();print('PASS: 60 guests, mixed floors, child capacity/free rate, quote invalidation, atomic payload, escaped private roster, confirmation, printable list, separate financial totals and mobile widths.')
