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
print(subprocess.run('mkdir -p shots; adb install rack-zero.apk; adb logcat -c',shell=True,capture_output=True,text=True).stdout)
print('webview',re.findall(r'Current WebView.*',sh('dumpsys webviewupdate')), sh('getprop ro.build.version.release'))
sh(f'am start -W -n {P}/.MainActivity'); time.sleep(8)
check('start screen',wait('Start Shift')); shot('start')
tap('Drills'); shot('drills'); back(); check('back closes drills, app stays', wait('Start Shift') and P in focus())
tap('My Progress'); shot('progress')
for _ in range(12): sh('input swipe 500 1500 500 500 150')
time.sleep(2); shot('progress-end'); print([x for x in texts() if 'File' in x[0]])
tap('Export File'); time.sleep(3); shot('export'); print(focus())
tap('Save'); time.sleep(3); shot('saved'); f=sh('cat /sdcard/Download/rack-zero-progress.json'); print('file:',f[:200]); check('export file',f.startswith('{'))
tap('Import File'); time.sleep(3); shot('import'); tap('rack-zero-progress'); time.sleep(2); shot('imported'); check('import', wait('Imported and joined'))
back(); check('back to start',wait('Exam Mode')); 
tap('Exam Mode'); shot('exam'); tap('Short Exam'); shot('question'); check('question',wait('Flag',3)); back(); check('back to exam home',wait('Continue Exam')); 
sh('am force-stop '+P); sh(f'am start -W -n {P}/.MainActivity'); time.sleep(6); tap('Exam Mode'); check('exam survives app kill',wait('Continue Exam'))
back(); check('back to game',wait('Start Shift')); tap('Start Shift'); shot('shift')
b=[n for n in nodes() if 'EditText' in n['class']]; print(len(b),'inputs')
if b:
    a=list(map(int,re.findall(r'\d+',b[-1]['bounds']))); sh(f'input tap {(a[0]+a[2])//2} {(a[1]+a[3])//2}'); time.sleep(3); sh("input text 'df%s-h'"); time.sleep(1); shot('keyboard'); sh('input keyevent 66'); time.sleep(2); shot('typed'); check('typed command',wait('Filesystem',4))
back(); back(); print(focus()); check('back leaves app',P not in focus())
print(subprocess.run('adb logcat -d | grep -iE "chromium.*(error|uncaught)|AndroidRuntime" | head -30',shell=True,capture_output=True,text=True).stdout)

exec(open('android/tmp/dump.py').read())
