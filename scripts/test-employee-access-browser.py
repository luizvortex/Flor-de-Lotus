"""Employee menu, owner access management, audit and first access; synthetic only."""
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import expect
source=Path(__file__).with_name('test-category-booking-browser.py').read_text().split('with sync_playwright() as p:')[0]
ns={'__file__':str(Path(__file__).with_name('test-category-booking-browser.py'))};exec(source,ns)
role='employee';authenticated=True;enroll=[];employees=[];writes=[];unread=1
ns['state']['packages']=[dict(id=1,name='Synthetic package',type='casal',start='2027-01-01',end='2027-02-01',nights=2,price=50000,active=1)]
original=ns['route']
def route(r):
 global authenticated,unread
 path=urlparse(r.request.url).path
 if path=='/api/session':return r.fulfill(json={'authenticated':authenticated,'role':role if authenticated else None})
 if path=='/api/admin':return r.fulfill(json=dict(ns['state'],role=role))
 if path=='/api/admin-menu':return r.fulfill(json={'order':[],'revision':1})
 if path=='/api/admin-alerts':return r.fulfill(json={'alerts':[],'unread_count':0})
 if path=='/api/employee-credentials':
  data=r.request.post_data_json;writes.append(data)
  if data['action']=='create':employees.append(dict(id='bbbbbbbb-0000-4000-8000-000000000002',name=data['name'],username=data['username'],email='internal@example.invalid',active=True,revision=1))
  else:employees[0]['revision']+=1
  return r.fulfill(json={'ok':True,'username':data.get('username')},status=201 if data['action']=='create' else 200)
 if path=='/api/employees':
  if r.request.method=='POST':
   data=r.request.post_data_json;employees.append(dict(data,id='staff-1',active=True,revision=1));writes.append(data)
  if r.request.method=='PUT':employees[0]['active']=r.request.post_data_json['active'];employees[0]['revision']+=1
  return r.fulfill(json={'employees':employees})
 if path=='/api/activity':
  if r.request.method=='POST':unread=0
  return r.fulfill(json={'latest':1,'unread_count':unread,'events':[dict(id=1,occurred_at='2026-12-08T15:00:00Z',actor_name='Reception <One>',actor_email='staff@example.invalid',actor_role='employee',entity='bookings',record_id='5',operation='UPDATE',reference='Reserva #5 · Quarto 5',changes={'total':{'before':20000,'after':25000}})]})
 if path=='/api/employee-enroll':enroll.append(r.request.post_data_json);return r.fulfill(json={'ok':True,'message':'Confirme seu e-mail e entre com sua senha.'})
 return original(r)
with ns['sync_playwright']() as p:
 browser=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox']);page=browser.new_page();page.route('**/*',route);errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 page.goto('http://qa.test/admin');expect(page.locator('#app')).to_be_visible()
 assert set(page.locator('.sidebar [data-tab]:visible').evaluate_all('(els)=>els.map(el=>el.dataset.tab)'))=={'overview','bookings','calendar','rates','packages'}
 expect(page.locator('[data-staff-manager]')).not_to_be_visible();expect(page.locator('[data-admin-menu-open]')).not_to_be_visible();expect(page.locator('[data-activity-open]').first).not_to_be_visible()
 page.locator('[data-tab="packages"]').click();expect(page.locator('[data-edit-package]')).to_be_visible();expect(page.locator('[data-package-toggle]')).to_be_visible();expect(page.locator('[data-package-delete]')).not_to_be_visible()
 page.locator('[data-tab="rates"]').click();expect(page.locator('[data-edit-base]')).to_be_visible()
 page.locator('[data-tab="bookings"]').click();expect(page.locator('[data-booking-bulk="delete"]')).not_to_be_visible()
 # An owner still has the full editor menu and can manage employee accounts.
 role='admin';page.reload();expect(page.locator('[data-tab="site"]')).to_be_visible();expect(page.locator('[data-tab="reports"]')).to_be_visible()
 page.locator('[data-staff-manager]').click();dialog=page.locator('#admin-access-dialog');expect(dialog).to_be_visible()
 dialog.locator('[name="name"]').fill('Reception One');dialog.locator('[name="username"]').fill('joao');dialog.locator('[name="password"]').fill('synthetic-password-only');dialog.locator('[name="confirmation"]').fill('synthetic-password-only');dialog.locator('[data-employee-form] [type="submit"]').click();expect(dialog).to_contain_text('Usuário: joao')
 assert writes==[dict(name='Reception One',username='joao',password='synthetic-password-only',action='create')]
 dialog.locator('[data-employee-reset]').click();reset=page.locator('#employee-password-dialog');reset.locator('[name="password"]').fill('synthetic-reset-password');reset.locator('[name="confirmation"]').fill('synthetic-reset-password');reset.locator('[type="submit"]').click();expect(reset).not_to_be_visible();assert writes[-1]['action']=='reset'
 dialog.locator('[data-employee-toggle]').click();page.locator('#lotus-dialog [data-dialog-confirm]').click();expect(dialog).to_contain_text('Acesso desativado')
 dialog.locator('[data-access-close]').click();page.locator('[data-activity-open]').first.click();expect(dialog).to_contain_text('Reception <One>');expect(dialog).to_contain_text('Quarto 5');expect(dialog).to_contain_text('200,00');expect(dialog).to_contain_text('250,00')
 assert dialog.locator('one').count()==0
 for width in [390,1440]:
  page.set_viewport_size({'width':width,'height':900});assert dialog.bounding_box()['width']<=width;assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
 dialog.locator('[data-access-close]').click()
 authenticated=False;page.reload();expect(page.locator('#login')).to_be_visible();page.locator('.employee-first-access summary').click();form=page.locator('[data-employee-enroll]');form.locator('[name="email"]').fill('staff@example.invalid');form.locator('[name="password"]').fill('synthetic-password-only');form.locator('[type="submit"]').click();expect(form.locator('[data-enroll-message]')).to_contain_text('Confirme seu e-mail');assert form.locator('[name="password"]').input_value()==''
 assert enroll==[dict(email='staff@example.invalid',password='synthetic-password-only')]
 assert not errors,errors
 browser.close();print('PASS: limited employee menu, editable rates/packages, owner-only access/history, unique enrollment without stored passwords, audit before/after, revocation, escaped actor names and mobile.')
