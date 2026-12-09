"""Occupancy limit explains blocked plus buttons without adding guests."""
from pathlib import Path
from urllib.parse import urlencode
import json
from playwright.sync_api import expect
source=Path(__file__).with_name('test-category-booking-browser.py').read_text().split('with sync_playwright() as p:')[0]
ns={'__file__':str(Path(__file__).with_name('test-category-booking-browser.py'))};exec(source,ns)
with ns['sync_playwright']() as p:
 browser=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox']);page=browser.new_page();page.route('**/*',ns['route'])
 for party in [[{'adults':5,'children_ages':[]}],[{'adults':4,'children_ages':[5]}]]:
  page.goto('http://qa.test/quartos?'+urlencode({'party':json.dumps(party)}));page.locator('#guests-trigger').click()
  for field in ['adults','children']:
   button=page.locator(f'[data-party-field="{field}"][data-party-step="1"]');button.click(force=True)
   expect(page.locator('#party-error')).to_contain_text('Quantidade máxima atingida: 5 pessoas por quarto.')
   expect(page.locator('#party-error')).to_contain_text('Adicione um novo quarto')
   assert page.evaluate('window.stayParty.get()')==party
  button.focus();page.keyboard.press('Enter');expect(page.locator('#party-error')).to_be_visible()
  page.locator('[data-party-field="rooms"][data-party-step="1"]').click()
  assert len(page.evaluate('window.stayParty.get()'))==2;expect(page.locator('#party-error')).not_to_be_visible()
  page.locator('[data-party-room="1"][data-party-field="adults"][data-party-step="1"]').click()
  assert page.evaluate('window.stayParty.get()[1].adults')==2
 for width in [390,1440]:
  page.set_viewport_size({'width':width,'height':900});assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
 browser.close();print('PASS: five-person limit notices on adult/child plus, children aged five count toward capacity, mouse/keyboard feedback, unchanged counts and adding another room.')
