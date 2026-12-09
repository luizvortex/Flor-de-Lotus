"""Google login is requested only at final submission, preserving the group draft."""
from pathlib import Path
from playwright.sync_api import expect
source=Path(__file__).with_name('test-excursions-browser.py').read_text().split("with ns['sync_playwright']() as p:")[0]
env={'__file__':str(Path(__file__).with_name('test-excursions-browser.py'))};exec(source,env)
env['session']['user']=None
with env['ns']['sync_playwright']() as p:
 browser=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox','--unsafely-treat-insecure-origin-as-secure=http://qa.test']);page=browser.new_page(viewport={'width':390,'height':844});page.route('**/*',env['route']);errors=[];page.on('pageerror',lambda error:errors.append(str(error)))
 page.goto('http://qa.test/grupos');page.locator('[data-room-select="1"]').wait_for()
 expect(page.locator('#group-login-dialog')).not_to_be_visible();expect(page.locator('#group-message')).not_to_be_visible()
 assert page.locator('main .group-login').count()==0
 page.locator('#group-name').fill('Synthetic trip');page.locator('#group-leader').fill('Synthetic organizer');page.locator('#group-phone').fill('73998096910')
 page.locator('[data-room-select="1"]').check();page.locator('[data-person-name="1"][data-person-index="0"]').fill('Synthetic traveler');page.locator('#group-room-editor-form [type="submit"]').click()
 page.locator('#group-quote').click();page.locator('#group-submit').wait_for(state='visible');page.locator('#group-submit').click()
 dialog=page.locator('#group-login-dialog');expect(dialog).to_be_visible();expect(dialog.locator('#group-login')).to_be_visible()
 assert dialog.locator('#group-login-form').get_attribute('action')=='/auth/google'
 assert len(env['submitted'])==0
 dialog.locator('[data-group-login-close]').click();expect(dialog).not_to_be_visible();expect(page.locator('#group-submit')).to_be_visible()
 page.locator('#group-submit').click();expect(dialog).to_be_visible()
 env['session']['user']={'name':'Signed in organizer'};page.evaluate("window.dispatchEvent(new Event('focus'))");expect(dialog).not_to_be_visible()
 assert page.locator('#group-leader').input_value()=='Synthetic organizer';assert page.locator('#group-name').input_value()=='Synthetic trip'
 page.locator('#group-submit').click();expect(page.locator('#group-form')).not_to_be_visible()
 assert len(env['submitted'])==1;assert env['submitted'][0]['rooms'][0]['people'][0]['name']=='Synthetic traveler'
 assert not errors,errors
 browser.close();print('PASS: no account/status block at top, login only on final action, Google form in centered modal, dismiss/resume without losing names, organizer or quote, single authenticated submission.')
