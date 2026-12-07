"""Booking catalog and searches work without newer AbortSignal static methods."""
from pathlib import Path
from playwright.sync_api import expect
source=Path(__file__).with_name('test-category-booking-browser.py').read_text().split('with sync_playwright() as p:')[0]
ns={'__file__':str(Path(__file__).with_name('test-category-booking-browser.py'))};exec(source,ns)
with ns['sync_playwright']() as p:
 browser=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
 for unsupported in ['timeout','any','both']:
  page=browser.new_page(viewport={'width':390,'height':844});page.route('**/*',ns['route'])
  page.add_init_script("for(const key of "+str(['timeout','any'] if unsupported=='both' else [unsupported])+ "){Object.defineProperty(AbortSignal,key,{value:undefined,configurable:true});}")
  page.goto('http://qa.test/quartos');expect(page.locator('.catalog-room').first).to_be_visible(timeout=5000)
  page.goto('http://qa.test/quartos?start=2027-01-10&end=2027-01-12&guests=2&floor=terreo')
  expect(page.locator('#result-count')).to_contain_text('Opções para',timeout=5000)
  expect(page.locator('#message')).not_to_have_class('error')
  page.close()
 browser.close()
 print('PASS: mobile catalog and availability without AbortSignal.timeout, any, or both.')
