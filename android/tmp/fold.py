import sys; sys.argv=['x']; exec(open('android/tmp/smoke.py').read().split("print(subprocess.run('mkdir")[0])
def emu(c): print(c, subprocess.run('adb emu '+c,shell=True,capture_output=True,text=True).stdout.strip()); time.sleep(6)
def size():
    ns=nodes(); w=[n['bounds'] for n in ns if 'WebView' in n['class']]; print('web',w[:1]); return w
subprocess.run('mkdir -p shots; adb install rack-zero.apk; adb logcat -c',shell=True)
print(sh('cmd device_state print-states'), sh('wm size'), sh('wm density'), re.findall(r'Current WebView.*',sh('dumpsys webviewupdate')))
sh(f'am start -W -n {P}/.MainActivity'); time.sleep(8); size(); shot('open-start')
def where(t):
    b=wait(t,4); a=list(map(int,re.findall(r'-?\d+',b))) if b else None; print(t,a); return a
s=where('Start Shift'); check('open: dialog right of crease', s and s[0]>880)
tap('Start Shift'); shot('open-shift')
for _ in range(1): tap('df -h'); 
time.sleep(2); shot('open-typed'); check('df ran',wait('Filesystem',4))
pid=sh('pidof '+P)
emu('fold'); sh('input keyevent 224'); sh('wm dismiss-keyguard'); time.sleep(2); print(focus()); 
if P not in focus(): sh(f'am start -n {P}/.MainActivity'); time.sleep(3)
size(); shot('cover-shift'); check('fold keeps the shift',wait('Filesystem',4)); check('same process',pid==sh('pidof '+P))
emu('unfold'); time.sleep(2); size(); shot('reopen-shift'); check('unfold keeps the shift',wait('Filesystem',4))
emu('posture 2'); size(); shot('half-book')
sh('settings put system accelerometer_rotation 0'); sh('settings put system user_rotation 1'); time.sleep(5); size(); shot('rotated-1-shift')
emu('unfold'); shot('rotated-1-flat'); 
sh('settings put system user_rotation 0'); time.sleep(4)
sh('am force-stop '+P); sh(f'am start -W -n {P}/.MainActivity'); time.sleep(6)
tap('Exam Mode'); shot('open-exam'); tap('Short Exam'); shot('open-question')
emu('fold'); sh('input keyevent 224'); sh('wm dismiss-keyguard'); time.sleep(2)
if P not in focus(): sh(f'am start -n {P}/.MainActivity'); time.sleep(3)
shot('cover-question'); check('fold keeps the question',wait('Question 1 of 20',4))
print(subprocess.run('adb logcat -d | grep -iE "chromium.*(error|uncaught)|AndroidRuntime" | head -30',shell=True,capture_output=True,text=True).stdout)

exec(open('android/tmp/dump.py').read())
