import subprocess,time,re,sys,xml.etree.ElementTree as T
P='io.github.satouchida.rackzero'
def sh(c): return subprocess.run('adb shell '+c,shell=True,capture_output=True,text=True).stdout
def nodes():
    for _ in range(8):
        sh('uiautomator dump /sdcard/u.xml'); x=sh('cat /sdcard/u.xml')
        try: return [n.attrib for n in T.fromstring(x).iter('node')]
        except Exception: time.sleep(2)
    return []
def texts(): return [(n['text'] or n['content-desc'],n['bounds']) for n in nodes() if n['text'] or n['content-desc']]
def wait(t,n=15):
    for _ in range(n):
        for s,b in texts():
            if t.lower() in s.lower(): return b
        time.sleep(2)
    print('MISSING',t,[s for s,_ in texts()][:60]); shot('missing'); return None
def tap(t):
    b=wait(t)
    if b:
        a=list(map(int,re.findall(r'-?\d+',b))); sh(f'input tap {(a[0]+a[2])//2} {(a[1]+a[3])//2}'); time.sleep(3)
def shot(n): subprocess.run(f'adb exec-out screencap -p > shots/{n}.png',shell=True)
def back(): sh('input keyevent 4'); time.sleep(3)
def focus(): return sh('dumpsys activity activities | grep -m1 -i resumedactivity').strip()
def check(name,ok): print('PASS' if ok else 'FAIL',name,flush=True)
import base64,glob,io
from PIL import Image
import atexit
def dump():
    for f in sorted(glob.glob('shots/*.png')):
        i=Image.open(f).convert('RGB'); i.thumbnail((560,1000)); b=io.BytesIO(); i.save(b,'JPEG',quality=60); d=base64.b64encode(b.getvalue()).decode()
        for k in range(0,len(d),4000): print('IMG',f[6:-4],d[k:k+4000])
atexit.register(dump)
def start(): sh(f'am start -W -n {P}/.MainActivity'); time.sleep(6)
sh('wm density 420'); sh('wm size 1080x2520'); subprocess.run('mkdir -p shots; adb install old.apk',shell=True)
start(); check('old app has the shifts',wait('Start Shift',3)); tap('Drills'); tap('Exam 101-500')
if wait('Show Answer',1): tap('Show Answer')
else:
    b=[n for n in nodes() if n['class'].endswith('Button') and n['text'] not in ('Close','Stop') and not n['text'].startswith('Hint')]
    print([n['text'] for n in b]); tap(b[0]['text'])
back(); tap('Exam Mode'); tap('Short Exam'); shot('0-old-exam'); sh('am force-stop '+P)
print(subprocess.run('adb install -r new.apk; adb logcat -c',shell=True,capture_output=True,text=True))
start(); shot('1-cover-start'); check('new start page',wait('Short hands-on',3)); t=str(texts()); check('no shift',not re.search('shift|terminal|ssh',t,re.I)); print(t)
tap('Drills'); shot('2-cover-drills'); print([x for x in texts() if 'tried' in x[0]]); check('update kept the drill',wait('1 of 176 drills tried',3))
back(); check('back closes drills',wait('Exam Mode',3)); tap('Exam Mode'); check('update kept the open exam',wait('Continue Exam',3)); check('link text',wait('Back to Start',1))
back(); shot('2b-back-from-exam'); check('back to start page',wait('My Progress',3))
if not any('My Progress' in x for x,_ in texts()):
    print([(n['class'],n['text'],n['content-desc'],n['bounds']) for n in nodes()])
    sh('input tap 540 2150'); time.sleep(3); shot('2c-tapped'); print('after tap',texts()[:12]); check('buttons work by touch',wait('Weakest objectives',2))
else: tap('My Progress')
shot('3-cover-progress')
for _ in range(14): sh('input swipe 500 1500 500 500 120')
time.sleep(2); sh('input tap 187 2341'); time.sleep(3); shot('3a-tapped')
for _ in range(10):
    time.sleep(2); b=[x for x in texts() if x[0].lower()=='save']
    if b: break
shot('3b-export'); print(b,focus())
if b: a=list(map(int,re.findall(r'\d+',b[0][1]))); sh(f'input tap {(a[0]+a[2])//2} {(a[1]+a[3])//2}'); time.sleep(4)
f=sh('cat /sdcard/*/rack-zero-progress.json'); check('export file',f.startswith('{') and 'attempts' in f)
sh('input tap 496 2341'); time.sleep(4); shot('3c-import'); tap('rack-zero-progress.json'); time.sleep(2); shot('3d-imported'); check('import',wait('Imported and joined',3)); back()
sh('am force-stop '+P); sh('wm size 1968x2184'); start(); sh("settings put global display_features 'fold-[984,0,984,2184]-flat'"); time.sleep(8); shot('4-inner-start')
b=wait('Short hands-on',3); check('open: choices right of the crease',b and int(re.findall(r'\d+',b)[0])>=984)
tap('Drills'); shot('5-inner-drills'); back(); sh('wm size 1080x2520'); sh("settings put global display_features ''"); time.sleep(4)
back(); check('back leaves the app',P not in focus()); 
sh('input keyevent 3'); time.sleep(3); sh('input swipe 540 2000 540 500 200'); time.sleep(3); shot('6-launcher')
print(subprocess.run('adb logcat -d | grep -iE "chromium.*(error|uncaught)|AndroidRuntime" | head -30',shell=True,capture_output=True,text=True).stdout)
