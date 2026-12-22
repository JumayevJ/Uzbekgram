"""Exercise the published release APK on a disposable Android emulator."""
import json
import hashlib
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
    keyboards = [n for n in tree.findall('node') if n.get('package') in ('com.google.android.inputmethod.latin', 'com.android.inputmethod.latin')]
    assert keyboards, 'Soft keyboard not visible'
    tops = [int(n.get('bounds').split('][')[0].split(',')[1]) for n in keyboards]
    assert bounds['bottom'] <= min(tops), label + ' overlaps keyboard'
    print(label, 'visible above keyboard', bounds, flush=True)

def talkback_activate(label, screenshot=None):
    bounds = item(label).info['bounds']
    x = str((bounds['left'] + bounds['right']) // 2)
    y = str((bounds['top'] + bounds['bottom']) // 2)
    # Shell touchscreen events go through TalkBack touch exploration. The
    # observer's injected clicks can activate controls directly on this image.
    adb('shell', 'input', 'touchscreen', 'tap', x, y)
    time.sleep(1)
    if screenshot:
        snapshot(screenshot)
    adb('shell', f'input touchscreen tap {x} {y}; input touchscreen tap {x} {y}')
    time.sleep(1)


adb('shell', 'settings', 'put', 'secure', 'show_ime_with_hard_keyboard', '1')
adb('shell', 'wm', 'size', os.environ.get('SCREEN_SIZE', '640x1300'))
adb('shell', 'cmd', 'uimode', 'night', os.environ.get('NIGHT_MODE', 'no'))
adb('shell', 'wm', 'density', '320')
adb('install', '-r', 'apk/Uzbekgram.apk')
d = u2.connect()
d.implicitly_wait(10)
# UIAutomation otherwise suppresses screen-reader services.
config = d.jsonrpc.getConfigurator()
config['uiAutomationFlags'] = 1  # FLAG_DONT_SUPPRESS_ACCESSIBILITY_SERVICES
d.jsonrpc.setConfigurator(config)
results = {'apk_sha256': hashlib.sha256(Path('apk/Uzbekgram.apk').read_bytes()).hexdigest()}
try:
    d.app_start(APP)
    assert item('Server sozlamalari').exists(timeout=30)
    item('Server sozlamalari').click()
    item('HTTPS server manzili').set_text(os.environ['FIXTURE_ORIGIN'])
    d.press('back')
    item('Server sozlamalarini yopish').click()
    time.sleep(2)
    item('Email manzili').click()
    time.sleep(2)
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
    item('Kirish kodi').set_text('999999')
    item('Kodni tasdiqlash').click()
    assert d(text='Kod noto‘g‘ri.').exists(timeout=15)
    item('Kirish kodi').click()
    time.sleep(2)
    snapshot('code-error-keyboard')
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
    item('Ism').set_text('Android Sinov')
    item('Profilni saqlash').click()
    assert d(text='Profil saqlandi.').exists(timeout=15)
    item('Profil').click()
    assert item('Ism').get_text() == 'Android Sinov'
    item('Profilni yopish').click()
    item('Sinov Suhbat, Yangi suhbat').click()
    item('Xabar matni').click()
    time.sleep(2)
    item('Xabar matni').set_text('Klaviatura sinovi')
    time.sleep(1)
    snapshot('chat-keyboard')
    visible_above_keyboard('Xabar matni')
    visible_above_keyboard('Xabar yuborish')
    item('Suhbatlarga qaytish').click()
    results['keyboard'] = 'passed'

    item('Profil').click()
    time.sleep(1)  # Wait for the native profile sheet animation/layout.
    for _ in range(5):
        if item('Hisobdan chiqish').exists and item('Hisobdan chiqish').info['bounds']['bottom'] - item('Hisobdan chiqish').info['bounds']['top'] >= 90:
            break
        d.swipe(0.5, 0.72, 0.5, 0.35, duration=0.4)
        time.sleep(0.5)
    snapshot('profile-logout')
    item('Hisobdan chiqish').click()
    assert item('Email manzili').exists(timeout=15)
    item('Email manzili').click()
    time.sleep(2)
    item('Email manzili').set_text('android@example.test')
    item('Kod yuborish').click()
    assert item('Kirish kodi').exists(timeout=30)
    item('Kirish kodi').set_text('012345')
    d.press('back')

    # Actual installed TalkBack, not only a UIAutomator accessibility-tree check.
    service = 'com.google.android.marvin.talkback/com.google.android.marvin.talkback.TalkBackService'
    adb('shell', 'settings', 'put', 'secure', 'enabled_accessibility_services', service)
    adb('shell', 'settings', 'put', 'secure', 'accessibility_enabled', '1')
    time.sleep(5)
    snapshot('talkback-onboarding')
    # Bring our existing task in front of the first-run tutorial.
    adb('shell', 'am', 'start', '-n', APP + '/.MainActivity')
    time.sleep(3)
    state = adb('shell', 'dumpsys', 'accessibility')
    assert 'touchExplorationEnabled=true' in state, 'TalkBack touch exploration not enabled'
    (OUT / 'talkback-enabled.txt').write_text(state)
    talkback_activate('Kirish kodi')
    time.sleep(2)
    snapshot('talkback-code-keyboard')
    visible_above_keyboard('Kirish kodi')
    visible_above_keyboard('Kodni tasdiqlash')
    talkback_activate('Kodni tasdiqlash', 'talkback-code-confirm-focus')
    assert item('Profil').exists(timeout=15)
    results['talkback_code_activation'] = 'passed'
    talkback_activate('Profil', 'talkback-profile-focus')
    assert item('Ism').exists(timeout=10)
    talkback_activate('Ism')
    time.sleep(2)
    snapshot('talkback-name-keyboard')
    visible_above_keyboard('Profilni saqlash')
    # TalkBack's one-finger right swipe moves accessibility focus to the next item.
    d.swipe(0.2, 0.4, 0.8, 0.4, duration=0.15)
    time.sleep(1)
    snapshot('talkback-next-item')
    talkback_activate('Profilni saqlash', 'talkback-save-focus')
    assert d(text='Profil saqlandi.').exists(timeout=15)
    results['talkback_profile_activation'] = 'passed'
    (OUT / 'talkback-service.txt').write_text(adb('shell', 'dumpsys', 'activity', 'service', 'TalkBackService'))

finally:
    snapshot('last-screen')
    packages = adb('shell', 'pm', 'list', 'packages')
    results['talkback_installed'] = 'com.google.android.marvin.talkback' in packages
    (OUT / 'accessibility.txt').write_text(adb('shell', 'dumpsys', 'accessibility'))
    (OUT / 'packages.txt').write_text(packages)
    (OUT / 'logcat.txt').write_text(adb('logcat', '-d', '-t', '1500'))
    (OUT / 'results.json').write_text(json.dumps(results, indent=2))
    print(json.dumps(results), flush=True)
