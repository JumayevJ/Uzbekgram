"""Exercise the published release APK on a disposable Android emulator."""
import json
import os
from pathlib import Path
import subprocess
import time
import xml.etree.ElementTree as ET
import uiautomator2 as u2

OUT = Path('emulator-evidence')
OUT.mkdir(exist_ok=True)
APP = 'uz.uzbekgram.mobile'

def adb(*args):
    return subprocess.check_output(['adb', *args], text=True)

def snapshot(label):
    d.screenshot(str(OUT / (label + '.png')))
    (OUT / (label + '.xml')).write_text(d.dump_hierarchy(), encoding='utf-8')
    (OUT / (label + '-ime.txt')).write_text(adb('shell', 'dumpsys', 'input_method'))

def item(label):
    return d(description=label)

def visible_above_keyboard(label):
    node = item(label)
    assert node.exists(timeout=10), label + ' missing'
    bounds = node.info['bounds']
    tree = ET.fromstring(d.dump_hierarchy())
    keyboards = [n for n in tree.iter('node') if n.get('package') in ('com.google.android.inputmethod.latin', 'com.android.inputmethod.latin')]
    assert keyboards, 'Soft keyboard not visible'
    tops = [int(n.get('bounds').split('][')[0].split(',')[1]) for n in keyboards]
    assert bounds['bottom'] <= min(tops), label + ' overlaps keyboard'
    print(label, 'visible above keyboard', bounds, flush=True)

adb('shell', 'settings', 'put', 'secure', 'show_ime_with_hard_keyboard', '1')
adb('shell', 'wm', 'size', '640x1300')
adb('shell', 'wm', 'density', '320')
adb('install', '-r', 'apk/Uzbekgram.apk')
d = u2.connect()
results = {}
try:
    d.app_start(APP)
    assert item('Server sozlamalari').exists(timeout=30)
    item('Server sozlamalari').click()
    item('HTTPS server manzili').set_text(os.environ['FIXTURE_ORIGIN'])
    d.press('back')
    item('Server sozlamalarini yopish').click()
    item('Email manzili').set_text('android@example.test')
    time.sleep(2)
    snapshot('email-keyboard')
    visible_above_keyboard('Email manzili')
    visible_above_keyboard('Kod yuborish')
    item('Kod yuborish').click()
    assert item('Kirish kodi').exists(timeout=30)
    item('Kirish kodi').click()
    time.sleep(2)
    snapshot('code-keyboard')
    visible_above_keyboard('Kirish kodi')
    visible_above_keyboard('Kodni tasdiqlash')
    item('Kirish kodi').set_text('012345')
    item('Kodni tasdiqlash').click()
    assert item('Profil').exists(timeout=30)
    item('Profil').click()
    item('Ism').click()
    time.sleep(2)
    snapshot('profile-keyboard')
    visible_above_keyboard('Ism')
    visible_above_keyboard('Profilni saqlash')
    results['keyboard'] = 'passed'
finally:
    snapshot('last-screen')
    packages = adb('shell', 'pm', 'list', 'packages')
    results['talkback_installed'] = 'com.google.android.marvin.talkback' in packages
    (OUT / 'accessibility.txt').write_text(adb('shell', 'dumpsys', 'accessibility'))
    (OUT / 'packages.txt').write_text(packages)
    (OUT / 'logcat.txt').write_text(adb('logcat', '-d', '-t', '1500'))
    (OUT / 'results.json').write_text(json.dumps(results, indent=2))
    print(json.dumps(results), flush=True)
