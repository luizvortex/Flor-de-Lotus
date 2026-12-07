"""Shared dialog behavior with local assets and no production traffic."""
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
root=Path(__file__).resolve().parents[1]
with sync_playwright() as p:
 browser=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
 page=browser.new_page();page.set_content('<button id="trigger">Abrir</button>')
 page.add_style_tag(content=(root/'site-dialog.css').read_text());page.add_script_tag(content=(root/'site-dialog.js').read_text())
 errors=[];page.on('pageerror',lambda e:errors.append(str(e)));page.on('dialog',lambda d:(_ for _ in ()).throw(AssertionError('Native dialog opened')))
 for width in [320,375,768,1440]:
  page.set_viewport_size({'width':width,'height':900});page.locator('#trigger').focus()
  page.evaluate("window.answer=null;void window.lotusDialog.confirm('Texto <img src=x onerror=alert(1)>',{title:'Confirmar alteração?',danger:true}).then(value=>window.answer=value)")
  dialog=page.get_by_role('dialog',name='Confirmar alteração?');expect(dialog).to_be_visible()
  assert dialog.locator('img').count()==0
  box=dialog.bounding_box();assert abs(box['x']+box['width']/2-width/2)<2 and abs(box['y']+box['height']/2-450)<2
  expect(dialog.locator('[data-keep-booking]')).to_be_focused()
  page.keyboard.press('Escape');page.wait_for_function('window.answer===false');expect(page.locator('#trigger')).to_be_focused()
 page.evaluate("window.answer=null;void window.lotusDialog.confirm('Confirmar?').then(value=>window.answer=value)")
 page.locator('[data-dialog-confirm]').click();page.wait_for_function('window.answer===true')
 page.evaluate("void window.lotusDialog.alert('Verifique as datas.')")
 expect(page.locator('[data-keep-booking]')).not_to_be_visible();expect(page.locator('[data-dialog-confirm]')).to_be_focused()
 page.locator('[data-dialog-confirm]').click()
 page.evaluate("window.answers=[];void window.lotusDialog.confirm('Primeiro').then(v=>answers.push(v));void window.lotusDialog.confirm('Segundo').then(v=>answers.push(v))")
 expect(page.locator('#lotus-dialog-message')).to_have_text('Primeiro');page.locator('[data-dialog-confirm]').click()
 expect(page.locator('#lotus-dialog-message')).to_have_text('Segundo');page.locator('[data-keep-booking]').click()
 page.wait_for_function('JSON.stringify(window.answers)==="[true,false]"')
 assert not errors,errors
 browser.close();print('PASS: responsive center, safe text, accessible focus, escape/cancel/confirm, alert and sequential prompts.')
