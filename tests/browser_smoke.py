"""Optional browser smoke test. Requires Playwright + Chromium (test-only)."""
import functools
import http.server
from pathlib import Path
import plistlib
import tempfile
import threading
import os
import json
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
VERSION = json.loads((ROOT/"package.json").read_text())["version"]

class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass

with http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(QuietHandler, directory=ROOT/'docs')) as server:
    thread=threading.Thread(target=server.serve_forever,daemon=True);thread.start()
    try:
        url=f'http://127.0.0.1:{server.server_port}/'
        with sync_playwright() as p:
            browser=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH') or None)
            for viewport in [{'width':390,'height':844},{'width':1280,'height':900}]:
                page=browser.new_page(viewport=viewport,accept_downloads=True)
                errors=[]; requests=[]
                page.on('pageerror',lambda e: errors.append(str(e)))
                page.on('request',lambda r: requests.append(r.url))
                page.goto(url);page.locator('#version').wait_for();page.wait_for_function("v => document.getElementById('version').textContent === 'v' + v", arg=VERSION)
                assert page.evaluate('document.documentElement.scrollWidth === innerWidth')
                page.locator('#source').set_input_files(ROOT/'examples/example.ovpn')
                page.wait_for_function("document.getElementById('text').value.includes('remote backup')")
                page.locator('#ssid').fill('Home & <WiFi>\nOffice, 5G')
                page.locator('#generate').click()
                assert page.locator('#preview').is_visible()
                assert 'Home & <WiFi>' in page.locator('#summary').inner_text()
                with page.expect_download() as event: page.locator('#download').click()
                with tempfile.TemporaryDirectory() as temp:
                    path=Path(temp)/'test.mobileconfig';event.value.save_as(path);profile=plistlib.loads(path.read_bytes())
                    assert event.value.suggested_filename=='example-ovpn.mobileconfig'
                    vpn=profile['PayloadContent'][0];assert vpn['VPN']['OnDemandRules'][0]['SSIDMatch']==['Home & <WiFi>','Office, 5G'];assert 'remote.2' in vpn['VendorConfig']
                page.locator('input[value=off]').check();assert page.locator('#ssid').is_disabled()
                assert page.locator('#download').is_hidden()
                page.locator('#generate').click()
                with page.expect_download() as event:page.locator('#download').click()
                assert plistlib.loads(event.value.path().read_bytes())['PayloadContent'][0]['VPN']['OnDemandEnabled']==0
                page.locator('#text').fill('invalid');page.locator('#generate').click();assert 'remote' in page.locator('#status').inner_text()
                page.locator('#clear').click();assert page.locator('#text').input_value()=='';assert page.locator('#share').is_hidden();assert page.locator('#download').is_hidden();assert page.locator('#preview').is_hidden()
                assert not errors,errors
                assert all(r.startswith(url) or r.startswith('blob:'+url) for r in requests),requests
                page.close()
            browser.close()
        print('Chromium smoke tests passed: mobile and desktop viewports.')
    finally:
        server.shutdown()
