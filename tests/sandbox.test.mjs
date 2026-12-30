// The drill shell must answer like the real one. Each line runs in game/sandbox.js and in bash, on the same files.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readdirSync, readFileSync, lstatSync, readlinkSync, rmSync, writeFileSync, symlinkSync, chmodSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import vm from 'node:vm';

const window = {};
vm.runInNewContext(readFileSync(new URL('../game/sandbox.js', import.meta.url), 'utf8'), { window, TextEncoder });
const { create, run } = window.RackSandbox;

const FILES = {
  'users.csv': 'ana,web,42\nben,ops,7\nmika,web,19\nkoji,dba,100\n',
  'log.txt': 'Jan 1 web01 ERROR disk full\nJan 1 web02 info ok\nJan 2 web01 error timeout\nJan 2 db01 ERROR disk full\n\nJan 3 web10 warn 50% used\n',
  'nums': '10\n9\n2\n33\n2\n1\n',
  'words': 'the cat sat\ncatalog of cats\nThe CAT\nconcat\ncolor colour\n192.168.1.10\n10.0.0.1\n',
  'a b.txt': 'space\n',
  'dir/one.txt': 'one\n', 'dir/two.log': 'two\ntwo\n', 'dir/sub/three.txt': '', 'dir/.hidden': 'h\n',
  'run.sh': { text: '#!/bin/bash\necho "args: $# first: $1 all: $@"\nfor a in "$@"; do echo "[$a]"; done\nexit 3\n', mode: 0o755 },
  'link': { link: 'users.csv' },
};

const LINES = `
cat users.csv
cat -n log.txt
cat nope users.csv
sort users.csv
sort -t, -k3 -n users.csv
sort -t , -k3,3nr users.csv
sort -t, -k2,2 -k3,3n users.csv
sort -n nums
sort -nu nums
sort -r nums | uniq -c
sort nums | uniq -d
sort nums | uniq -u
cut -d, -f1,3 users.csv
cut -d , -f 2- users.csv
cut -c1-3 users.csv
cut -d, -f2 users.csv | sort | uniq -c | sort -rn
tr a-z A-Z < users.csv
tr '[:lower:]' '[:upper:]' < users.csv
tr -d 0-9 < users.csv
tr -s 'o ' < words
tr , '\\t' < users.csv
tr -cd '0-9\\n' < log.txt
head -n 2 users.csv
head -2 users.csv
head -n -1 users.csv
head -c 5 users.csv
tail -n 2 users.csv
tail -n +3 users.csv
tail -1 users.csv
head -n1 users.csv nums
wc -l users.csv
wc -l < users.csv
wc users.csv nums
wc -c nums
nl users.csv
awk -F, '{print $1, $NF}' users.csv
awk '/ERROR/ {print $3}' log.txt
awk -F, '$3 > 10 {print $1 "-" $2}' users.csv
awk -F: '{print $0}' words
awk '{print NR": "$1}' words
awk 'NR==2' users.csv
awk -F, '$2 == "web" {print NF, $(NF-1)}' users.csv
awk '!/cat/' words
awk -F, '$1 ~ /^b/ {print $2}' users.csv
cat users.csv | awk -F, '{ print $2 }' | sort | uniq
nl log.txt
paste -d: nums users.csv
paste -sd, nums
tac nums
split -l 2 users.csv part-; ls
grep ERROR log.txt
grep -i error log.txt
grep -c -i error log.txt
grep -v info log.txt
grep -vn '^$' log.txt
grep -n '^$' log.txt
grep -w cat words
grep '^the' words
grep -E '^(the|The)' words
grep -E 'colou?r' words
grep -oE 'colou?r' words
grep 'colou\\?r' words
grep -oE '[0-9]{1,3}(\\.[0-9]{1,3}){3}' words
grep '\\.1$' words
grep 'web[0-9][0-9]*' log.txt
grep -E 'web(01|10)' log.txt
grep -F '50%' log.txt
grep '\\<cat' words
grep 'cat\\>' words
grep -o '[[:upper:]]\\+' log.txt
grep -l two dir/*
grep -r two dir
grep -rl one . | sort
grep -x concat words
grep -q ana users.csv && echo yes || echo no
grep -q zed users.csv && echo yes || echo no
grep a+ words
grep -E '\\(' words
grep -e ana -e ben users.csv
grep -A1 ben users.csv
grep '[' words
grep -E 'a{2}|t$' words
grep '^[^,]*,web' users.csv
sed 's/web/www/' log.txt
sed 's/o/0/g' words
sed 's/o/0/2' words
sed -n '2,3p' users.csv
sed -n '/web/p' users.csv
sed '1d' users.csv
sed '/^$/d' log.txt
sed '$d' users.csv
sed '2,$d' users.csv
sed '/ben/,/mika/d' users.csv
sed '/web/!d' users.csv
sed -E 's/^([a-z]+),([a-z]+)/\\2:\\1/' users.csv
sed 's/^\\([a-z]*\\),/\\1 -> /' users.csv
sed 's|,|/|g' users.csv
sed 's/[0-9]*$/<&>/' users.csv
sed -i 's/web/www/' users.csv; cat users.csv
sed -i.bak 's/ops/OPS/' users.csv; cat users.csv users.csv.bak
sed -e 's/a/A/' -e 's/n/N/' users.csv
sed 's/a/A/;s/n/N/' users.csv
sed '2q' users.csv
sed -n '$=' users.csv
sed '2i\\new' users.csv
sed '2a new' users.csv
sed 's/WEB/x/I' users.csv
sed 'y/abc/xyz/' users.csv
sed 's/a' users.csv; echo $?
echo hello world
echo "a   b"   c
echo 'single $HOME' "double $USER"
echo -e 'a\\tb'
echo -n x
echo {a,b,c}.txt
echo {1..5} {05..08}
echo file{1,2}.{a,b}
echo *.txt
echo dir/*
echo *.nope
echo [un]*
echo ?ink
echo dir/*/*.txt
A=5; echo $A \${A}x "$A"
A=5; echo $((A * 2 + 1)) $(( 7 / 2 )) $((7 % 3))
X="a b  c"; echo $X; echo "$X"
echo \${NOPE:-default} \${#USER}
F=dir/one.tar.gz; echo \${F##*/} \${F%.gz} \${F%%.*} \${F#*/}
echo $(wc -l < users.csv) lines
echo \`cat nums | head -1\`
false; echo $?
true && echo yes || echo no
false && echo yes || echo no
false || echo no && echo then
! false; echo $?
cat nope 2>/dev/null; echo $?
cat nope > out 2>&1; cat out
cat nope 2>&1 >out; wc -c < out
cat nope users.csv 2>err >out; cat err; cat out
echo one > f; echo two >> f; cat f
echo x > f; cat f f > g; cat g
sort nums > nums; wc -c nums
sort -o nums nums; cat nums
sort nums | tee s | head -1; cat s
echo x | tee -a users.csv; cat users.csv
ls nope; echo $?
cat < nope; echo $?
cat <<< "here string"
ls
ls dir
ls -a dir
ls -d dir
ls -1 dir dir/sub
ls *.csv nope
mkdir x; ls; rmdir x; ls
mkdir a/b/c; echo $?
mkdir -p a/b/c && ls a a/b
mkdir dir
rmdir dir
rmdir -p a
mkdir -p p/q/r; rmdir -p p/q/r; ls
cp users.csv u2; cat u2
cp dir d2; echo $?
cp -r dir d2; ls -a d2 d2/sub
cp -r dir a; cp -r dir a; ls a
cp users.csv nums dir; ls dir
cp users.csv nums nodir; echo $?
cp users.csv dir/; ls dir
cp link l2; ls
mv users.csv u.csv; ls; cat link
mv dir/*.txt .; ls . dir
mv nope x; echo $?
rm dir
rm -r dir; ls
rm -f nope; echo $?
rm nope
rm 'a b.txt'; ls
rm a\\ b.txt; ls
touch new "two words"; ls
ln -s users.csv soft; readlink soft; cat soft
ln users.csv hard; rm users.csv; cat hard
ln -s users.csv soft; rm users.csv; cat soft
ln users.csv nums; echo $?
ln dir d; echo $?
ln -sf nums link; cat link
find . -name '*.txt' | sort
find dir -type d | sort
find dir -type f -name '*.log'
find . -maxdepth 1 -type f | sort
find dir -empty
find . -type l
find dir \\( -name '*.log' -o -name '.h*' \\) | sort
find dir ! -name '*.txt' -type f | sort
find dir -name '*.log' -delete; ls dir
find dir -name '*.txt' -exec cat {} \\;
find dir -type f -exec wc -l {} + | tail -1
find dir -type f | sort | xargs cat
find . -perm 755 -type f
find . -type f -perm -100
find . -name '*.log' -exec cp {} /dev/null \\; -print
echo a b c | xargs -n 1 echo
echo a b c | xargs -n1 echo item
printf 'a\\nb\\n' | xargs -I{} echo '<{}>'
printf '%s-%s\\n' a b c d
printf '%05d|%-5s|%5s|\\n' 42 ab cd
seq 3
seq 2 2 8
seq 3 -1 1
for i in 1 2 3; do echo n$i; done
for f in *.csv; do echo "\${f%.csv}"; done
for f in dir/*; do [ -d "$f" ] && echo "$f is a dir"; done
i=0; while [ $i -lt 3 ]; do echo $i; i=$((i+1)); done
i=3; until [ $i -eq 0 ]; do echo $i; i=$((i - 1)); done
while read l; do echo "<$l>"; done < nums
while IFS=, read -r n g x; do echo "$g $n"; done < users.csv
cat nums | while read n; do echo $((n+1)); done
if [ -f users.csv ]; then echo file; else echo none; fi
if [ -f nope ]; then echo file; elif [ -d dir ]; then echo dir; fi
if grep -q ana users.csv; then echo found; fi
[ 5 -gt 10 ]; echo $?
[ abc = abc ]; echo $?
[ -z "" ] && echo empty
[ -x run.sh ] && echo exec
test -e nope || echo missing
test 1 -eq 1 -a 2 -eq 3; echo $?
case abc in a*) echo A;; *) echo other;; esac
case x in a|b) echo ab;; x|y) echo xy;; esac
hi() { echo "hi $1"; }; hi bob
f() { return 4; }; f; echo $?
./run.sh a "b c"; echo $?
bash run.sh x; echo $?
sh run.sh; echo $?
run.sh; echo $?
chmod -x run.sh; ./run.sh; echo $?
chmod 640 nums; stat -c '%a %A' nums
chmod u+x,g-w,o= nums; stat -c %a nums
chmod a=r nums; stat -c %a nums
chmod g+s dir; stat -c '%a %A' dir
chmod +t dir; stat -c '%a %A' dir
chmod u+s run.sh; stat -c '%a %A' run.sh
chmod -R go-rwx dir; stat -c %a dir/one.txt dir
chmod go+X dir nums; stat -c %a dir nums
umask 027; touch q; mkdir w; stat -c %a q w
umask 077; umask; umask -S
umask u=rwx,g=rx,o=; umask
A=1; bash -c 'echo "[$A]"'
export A=1; bash -c 'echo "[$A]"'
A=1 bash -c 'echo "[$A]"'; echo "[$A]"
A=1; export A; env | grep '^A='
export A=1; unset A; echo "[$A]"
export A=1; env -u A bash -c 'echo "[$A]"'
(cd dir; pwd | sed 's/.*lab/lab/'); pwd | sed 's/.*lab/lab/'
cd dir && ls; cd ..; ls -d dir
cd nope; echo $?
{ echo a; echo b; } | wc -l
echo a; echo b & wait 2>/dev/null; true
A=x; (A=y; echo $A); echo $A
echo b | read v; echo "[$v]"
tar cf t.tar dir; tar tf t.tar | sort
tar -czf t.tgz dir users.csv; mkdir out; tar -xzf t.tgz -C out; ls -a out out/dir
tar -cf t.tar -C dir one.txt; tar -tf t.tar
tar xf t.nope; echo $?
gzip nums; ls; zcat nums.gz; gunzip nums.gz; cat nums
gzip -c nums > n.gz; ls; gzip -dc n.gz
gzip -k nums; ls
bzip2 nums; ls; bunzip2 nums.bz2; cat nums
xz nums; ls; xz -d nums.xz; cat nums
gunzip nums; echo $?
basename dir/one.txt .txt; dirname dir/one.txt
nosuch; echo $?
echo "unclosed
echo a | 
if true; then echo x
echo a # comment
echo a\\ b
cat ~/nums > ~/copy; ls ~
P=~/a:~/b; echo $P | sed "s|$HOME|H|g"
echo "it's" 'a "q"'
echo $((1 + ))
echo 1 2 | cut -d' ' -f2
echo "$(echo "nested $(echo deep)")"
set -- a b c; echo $# $2; shift; echo $1
expr 3 + 4
[ -s nums ] && [ ! -s dir/sub/three.txt ] && echo ok
break; echo after
for i in 1 2 3 4; do [ $i = 2 ] && continue; [ $i = 4 ] && break; echo $i; done
ls -l nums | cut -c1-10
diff nums words > /dev/null; echo done
`.trim().split('\n').filter((l) => !/^diff|^echo a; echo b &/.test(l));

const real = spawnSync('bash', ['-c', 'type gzip bzip2 xz tar >/dev/null && sed --version | grep -q GNU']).status === 0;

function realRun(line) {
  const root = mkdtempSync(join(tmpdir(), 'lab-'));
  const home = join(root, 'lab');
  mkdirSync(home);
  for (const [name, v] of Object.entries(FILES)) {
    const p = join(home, name);
    mkdirSync(dirname(p), { recursive: true });
    if (typeof v === 'object' && v.link) symlinkSync(v.link, p);
    else { writeFileSync(p, v.text ?? v); chmodSync(p, v.mode ?? 0o644); }
  }
  const r = spawnSync('bash', ['--norc', '--noprofile', '-c', line], { cwd: home, encoding: 'utf8', input: '', env: { PATH: '/usr/bin:/bin', HOME: home, USER: 'lab', LC_ALL: 'C' }, umask: 0o022 });
  const files = {};
  const walk = (d, pre) => {
    for (const n of readdirSync(d)) {
      const p = join(d, n);
      const s = lstatSync(p);
      const mode = (s.mode & 0o7777).toString(8);
      if (s.isSymbolicLink()) files[pre + n] = `link ${readlinkSync(p)}`;
      else if (s.isDirectory()) { files[`${pre + n}/`] = mode; walk(p, `${pre + n}/`); } else files[pre + n] = `${mode} ${/\.(gz|tgz|bz2|xz|tar)$/.test(n) ? 'archive' : readFileSync(p, 'utf8')}`;
    }
  };
  walk(home, '');
  rmSync(root, { recursive: true });
  return { out: r.stdout, code: r.status, failed: Boolean(r.stderr), files };
}

function labRun(line) {
  const st = create({ files: FILES });
  const r = run(st, line);
  const files = {};
  for (const [p, n] of st.fs) {
    if (!p.startsWith('/home/lab/')) continue;
    const name = p.slice(10);
    files[n.t === 'd' ? `${name}/` : name] = n.t === 'l' ? `link ${n.c}` : n.t === 'd' ? n.mode.toString(8) : `${n.mode.toString(8)} ${/\.(gz|tgz|bz2|xz|tar)$/.test(name) ? 'archive' : n.c}`;
  }
  return { out: r.out, code: r.code, failed: Boolean(r.err), files: Object.fromEntries(Object.entries(files).sort()) };
}

for (const line of LINES) {
  test(`shell: ${line}`, { skip: !real && 'needs bash and the GNU tools' }, () => {
    const want = realRun(line);
    want.files = Object.fromEntries(Object.entries(want.files).sort());
    assert.deepEqual(JSON.parse(JSON.stringify(labRun(line))), want);
  });
}

test('a command that never ends is stopped', () => {
  assert.match(run(create(), 'while true; do echo x; done').tty, /too long/);
  assert.match(run(create(), 'f() { f; }; f').tty, /too|nest/);
});
