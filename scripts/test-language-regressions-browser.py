"""Local translations, private account fixtures and RTL gallery geometry."""
import sys
from playwright.sync_api import sync_playwright,expect
base=sys.argv[1]
with sync_playwright() as p:
 browser=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
 for lang,title in [('en','My account'),('es','Mi cuenta'),('he','החשבון שלי')]:
  context=browser.new_context(viewport={'width':1440,'height':1000});context.add_init_script(f"try{{localStorage.setItem('lotus-language','{lang}')}}catch{{}}")
  context.route('https://**',lambda r:r.abort());page=context.new_page();errors=[];requests=[]
  page.on('pageerror',lambda e:errors.append(str(e)));page.on('request',lambda r:requests.append(r.url))
  private_name='Total da reserva';private_message='Escolher meu quarto';phone='(73) 9 9809-6910'
  booking=dict(id=112,presentation='Quarto Superior',room_name='8',floor='superior',guest=private_name,phone=phone,start='2027-01-01',end='2027-01-08',nights=7,guests=2,adults=2,children_ages=[],status='confirmada',total=171500,romance={'stay_total':140000,'decoration_total':31500})
  page.route(base+'/api/guest/session',lambda r:r.fulfill(json={'google_enabled':True,'user':{'name':'Minha conta','email':'hospedagem@example.invalid','avatar_url':None}}))
  page.route(base+'/api/guest/bookings',lambda r:r.fulfill(json={'now':'2026-12-07T12:00:00Z','today':'2026-12-07','bookings':[booking,dict(booking,id=110,status='pendente',start='2026-11-01',end='2026-11-03',romance=None)],'notifications':[]}))
  order=dict(id='synthetic-order',booking_id=112,instructions=private_message,photos=[],items=[],stay_total=140000,decoration_total=31500,total=171500,operational='preparado')
  page.route(base+'/api/romance/mine',lambda r:r.fulfill(json={'orders':[order]}))
  page.goto(base+'/minha-conta',wait_until='networkidle');expect(page.locator('.account-page-intro h1')).to_have_text(title)
  expect(page.locator('.guest-booking')).to_have_count(2)
  expect(page.locator('[data-account-name]')).to_have_text('Minha conta');expect(page.locator('[data-account-email]')).to_have_text('hospedagem@example.invalid')
  first=page.locator('.guest-booking').first
  assert private_name in first.locator('bdi[translate="no"]').all_text_contents()
  expect(first.locator('bdi').filter(has_text=phone)).to_have_attribute('dir','ltr')
  assert '1.715,00' in first.inner_text()
  if lang=='en':expect(first.locator('h4')).to_have_text('Upper Floor Room');expect(page.locator('.guest-reservation-title h3')).to_have_text('Upcoming stays')
  page.locator('[data-refresh-bookings]').click();expect(page.locator('.guest-booking')).to_have_count(2)
  first.locator('[data-decoration-booking]').click();expect(page.locator('.guest-decoration-notes')).to_have_text(private_message)
  expect(page.locator('.guest-decoration-notes')).to_have_attribute('translate','no');page.keyboard.press('Escape')
  showcases=context.request.get(base+'/api/showcases').json()['showcases']
  page.route(base+'/api/catalog*',lambda r:r.fulfill(json={'rooms':[],'packages':[],'showcases':showcases,'starting_rates':[]}))
  page.goto(base+'/quartos',wait_until='networkidle')
  if lang=='en':
   expect(page.locator('.experience-heading h2')).to_have_text('Moments worth experiencing')
   expect(page.locator('[data-slug="triplo-standard"] .room-features')).to_contain_text('Space for your belongings.')
   expect(page.locator('[data-slug="triplo-standard"] .room-features')).to_contain_text('Keep drinks and food chilled.')
   page.goto(base+'/',wait_until='networkidle');expect(page.locator('.showcase-features').filter(has_text='Space for your belongings.').first).to_be_visible();expect(page.locator('#room-title-triplo-standard')).to_have_text('Upper Floor Triple Room')
  if lang=='he':
   page.goto(base+'/',wait_until='networkidle')
   for width in [1440,390]:
    page.set_viewport_size({'width':width,'height':1000});gallery=page.locator('.pousada-gallery');gallery.scroll_into_view_if_needed()
    page.wait_for_function('''()=>{const v=document.querySelector('.pousada-gallery-viewport').getBoundingClientRect();return [...document.querySelectorAll('.pousada-gallery-slide img')].some(img=>{const r=img.getBoundingClientRect();return img.naturalWidth>0&&r.right>v.left+2&&r.left<v.right-2})}''')
    assert gallery.locator('.pousada-gallery-viewport').evaluate('(el)=>getComputedStyle(el).direction')=='ltr'
    before=gallery.locator('.pousada-gallery-track').get_attribute('style');gallery.locator('[data-gallery-next]').click()
    page.wait_for_function("old=>document.querySelector('.pousada-gallery-track').getAttribute('style')!==old",arg=before)
    phone_text=page.locator('.lotus-footer-contact[href^="tel:"] bdi');expect(phone_text).to_have_attribute('dir','ltr');expect(phone_text).to_have_text('+55 (73) 9972-8505')
    assert page.locator('html').get_attribute('dir')=='rtl' and page.evaluate('document.documentElement.scrollWidth<=innerWidth')
  assert not errors,errors
  assert not any('translate.googleapis' in url or 'translate.google.com' in url for url in requests)
  context.close()
 browser.close();print('PASS: EN/ES/HE account interface and dynamic records, private names/phone/messages unchanged, room features, RTL gallery visibility/navigation, phone order and mobile.')
