"""Spanish romantic copy through compiled Next and isolated editorial APIs."""
import sys,json,unicodedata
from playwright.sync_api import sync_playwright,expect
base=sys.argv[1]
with sync_playwright() as p:
 browser=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
 context=browser.new_context(viewport={'width':1440,'height':1000});context.add_cookies([{'name':'lotus_access','value':'admin-test','url':base}]);context.route('https://**',lambda r:r.abort())
 context.add_init_script("try{if(!localStorage.getItem('lotus-language'))localStorage.setItem('lotus-language','es')}catch{}")
 page=context.new_page();errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 data=context.request.get(base+'/api/site-content').json();content=data['content']
 content['romance'].update(visible=True,title='Decoração romântica',pageTitle=unicodedata.normalize('NFD','Decoração romântica'),description='Surpreenda quem você ama com uma experiência especial, preparada para tornar sua estadia ainda mais inesquecível.',pageDescription='Surpreenda quem você ama com uma experiência especial, preparada para tornar sua estadia ainda mais inesquecível.',photos=[{'url':'/img casal/casal.jpg','alt':'Fotos da decoração romântica'}])
 response=context.request.put(base+'/api/site-content',data={'content':content,'revision':data['revision']});assert response.ok,response.text()
 page.route(base+'/api/romance/catalog',lambda r:r.fulfill(json={'products':[]}))
 page.route(base+'/api/catalog*',lambda r:r.fulfill(json={'rooms':[],'packages':[],'showcases':[],'starting_rates':[]}))
 page.route(base+'/api/guest/session',lambda r:r.fulfill(json={'google_enabled':True,'user':None}))
 page.goto(base+'/quartos');page.wait_for_function('document.documentElement.lang.startsWith("es")')
 for selector,expected in [('.experience-heading h2','Momentos que merecen ser vividos'),('.experience-heading>p','FLOR DE LÓTUS · EXPERIENCIAS EXCLUSIVAS'),('#romance-title','Decoración romántica')]:expect(page.locator(selector)).to_have_text(expected)
 expect(page.locator('.romance-description')).to_contain_text('Sorprende a quien amas')
 page.locator('[data-romance-photo]').first.click();expect(page.locator('.romance-dialog h2')).to_have_text('Decoración romántica');page.locator('[data-romance-close]').click()
 page.goto(base+'/experiencias/decoracao-romantica');page.wait_for_function('document.documentElement.lang.startsWith("es")')
 expect(page.locator('#rx-title')).to_have_text('El amor merece un escenario inolvidable.')
 expect(page.locator('.rx-hero .rx-eyebrow')).to_have_text('FLOR DE LÓTUS · MOMENTOS ESPECIALES')
 expect(page.locator('#hospedagem')).to_contain_text('Los niños de hasta 5 años no pagan')
 for width in [1440,390]:
  page.set_viewport_size({'width':width,'height':1000});assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
 page.set_viewport_size({'width':1440,'height':1000})
 page.goto(base+'/');page.locator('.home-language summary').click();page.locator('.home-language [data-language="pt"]').click()
 page.goto(base+'/quartos');expect(page.locator('.experience-heading h2')).to_have_text('Momentos que merecem ser vividos')
 expect(page.locator('#romance-title')).to_have_text(content['romance']['pageTitle'])
 assert page.locator('script[src^="/site-language.js"]').count()==1
 assert not errors,errors
 browser.close();print('PASS: Spanish experience heading/card, Unicode editorial title, gallery, romantic page headings/children guidance, saved preference, Portuguese restoration, responsive layout and no duplicate language script.')
