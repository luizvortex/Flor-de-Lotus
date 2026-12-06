"""Synthetic admin occupancy fixtures; no production requests or mutations."""
from pathlib import Path
source=Path(__file__).with_name('test-category-booking-browser.py').read_text().split('with sync_playwright() as p:')[0]
ns={'__file__':str(Path(__file__).with_name('test-category-booking-browser.py'))};exec(source,ns)
rooms=[dict(id=i,name=str(i),floor=f,capacity=c,active=1,price=10000,type='casal') for i,(f,c) in enumerate([('terreo',2),('terreo',3),('superior',3),('terreo',4),('terreo',5),('superior',5),('terreo',3),('superior',3),('terreo',3)],1)]
rooms[6]['active']=0
booking=dict(id=101,room_id=1,room_name='1',room_floor='terreo',room_assigned=False,requested_category='duplo',status='pendente',guest='Synthetic guest',phone='00000000000',guests=2,total_guests=2,party_adults=1,children_ages=[5],paying_guests=1,start='2095-01-01',end='2095-01-03',total=12345)
occupied=dict(booking,id=102,room_id=8,room_assigned=True,status='confirmada')
adjacent=dict(booking,id=103,room_id=9,room_assigned=True,status='confirmada',start='2095-01-03',end='2095-01-04')
ns['state'].update(rooms=rooms,bookings=[booking,occupied,adjacent])
original=ns['route']
def route(r):
 if r.request.url.endswith('/api/bookings/101/assignment'):
  room=next(x for x in rooms if x['id']==r.request.post_data_json['room_id'])
  booking.update(room_id=room['id'],room_name=room['name'],room_floor=room['floor'],room_assigned=True,requested_category='triplo')
  return r.fulfill(json={'ok':True})
 return original(r)
with ns['sync_playwright']() as p:
 browser=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
 page=browser.new_page();page.route('**/*',route);errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 for n,expected,groups in [(1,[1,2,9,3],['Standard','Superior']),(2,[1,2,9,3],['Standard','Superior']),(3,[2,9,3],['Triplo Standard','Triplo Superior']),(4,[4,5,6],['Família','Família Superior']),(5,[5,6],['Família','Família Superior']),(6,[],[])]:
  booking.update(guests=n,total_guests=n)
  page.goto('http://qa.test/admin');page.locator('[data-tab="bookings"]').click();page.locator('[data-assign="101"]').click()
  dialog=page.locator('#assignment-dialog')
  ids=dialog.locator('option[value]:not([value=""])').evaluate_all('(els)=>els.map(e=>Number(e.value))')
  assert ids==expected,(n,ids)
  assert dialog.locator('optgroup').evaluate_all('(els)=>els.map(e=>e.label)')==groups
  assert dialog.locator('[type="submit"]').is_disabled()==(n==6)
  if expected:assert all(f'para {n} pessoa' in t for t in dialog.locator('option').all_text_contents())
  dialog.locator('[data-close]').click()
 booking.update(guests=2,total_guests=2)
 page.reload();page.locator('[data-tab="bookings"]').click();page.locator('[data-booking-details="101"]').click()
 page.locator('#booking-details-dialog [data-assign]').click();page.locator('#assignment-dialog select').select_option('3');page.locator('#assignment-dialog [type="submit"]').click()
 page.locator('#booking-details-dialog').wait_for(state='visible')
 assert booking['room_floor']=='superior' and booking['total']==12345 and booking['status']=='pendente'
 assert 'Superior' in page.locator('#booking-details-dialog').inner_text()
 assert not errors,errors
 browser.close()
 print('PASS: 1–5 total guests, both floors, accurate labels, children, inactive/occupied exclusion, adjacent dates, empty state, assignment and quote preservation.')
