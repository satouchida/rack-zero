// Exam 102-500 questions. All of them are our own text. The format is described in game/exam/exam.js.
window.RACK_EXAM_TEXT = [...(window.RACK_EXAM_TEXT || []), String.raw`
# 105.1
? login-files | Which file does a Bash login shell read first?
+ /etc/profile
- ~/.bashrc
- ~/.bash_logout
- /etc/bash.conf
= After /etc/profile it reads the first of ~/.bash_profile, ~/.bash_login and ~/.profile that exists.
? bashrc-when | When does Bash read ~/.bashrc by itself?
+ When it starts as an interactive shell that is not a login shell
- When it runs any script
- When the user logs out
- When it starts as a login shell, before /etc/profile
= A new terminal window on a desktop is a typical case. Most ~/.bash_profile files also load ~/.bashrc.
? alias-make | Which command creates the alias ll for ls -l?
+ alias ll='ls -l'
- alias ll 'ls -l'
- alias 'ls -l' ll
- set alias ll='ls -l'
= There must be no spaces around the = sign. The alias lasts until the shell ends, unless it is in ~/.bashrc.
? unalias | Type the full command that removes the alias ll.
> unalias ll
= unalias -a removes all aliases. A backslash in front, as in \ll, skips an alias once.
? skel | New users should find the file welcome.txt in their home directory. Where do you put it?
+ /etc/skel
- /home/default
- /usr/share/home
- /etc/profile.d
= useradd -m copies the content of /etc/skel into the new home directory. Existing users do not get it.
? source-dot | You changed ~/.bashrc. How do you use the change in the current shell?
+ source ~/.bashrc
- bash ~/.bashrc
- export ~/.bashrc
- chmod +x ~/.bashrc
= source, or a dot, runs the file in the current shell. bash ~/.bashrc would run it in a new shell that ends at once.
? function-def | Which line defines a Bash function?
+ hi() { echo hello; }
- hi = { echo hello; }
- def hi: echo hello
- function = hi echo hello
= "function hi { echo hello; }" works as well. A function can use arguments as $1, $2 and so on, and an alias cannot.
? export-cmd | Type the command that gives a shell variable to the programs started from the shell. (Command only.)
> export || declare -x || typeset -x
= export EDITOR=vi sets the variable and exports it in one step.
? logout-file | Which file does Bash run when a login shell ends?
+ ~/.bash_logout
- ~/.bash_exit
- ~/.profile
- /etc/skel/logout
= It is a good place to clear the screen on a shared console.
? profile-d | What is the directory /etc/profile.d for?
+ Small scripts that /etc/profile runs for all users
- The profile pictures of the users
- Copies of old profiles
- Settings of the firewall profiles
= On most distributions, /etc/profile loads every *.sh file in it. Packages can add settings without changing /etc/profile.
? path-add | Which line adds /opt/tools/bin to the search path and keeps the old entries?
+ PATH=$PATH:/opt/tools/bin
- PATH=/opt/tools/bin
- PATH+/opt/tools/bin
- $PATH=/opt/tools/bin
= The second line would hide nearly all commands. A name with $ cannot stand on the left side of an assignment.
? env-clean | Which command starts a program with an EMPTY environment?
+ env -i
- env -u
- set -e
- unset -a
= env -i ignores the inherited environment. env -u NAME removes a single variable.
? env-two | Which two commands show the environment variables that programs inherit? (Choose two.)
+ env
+ printenv
- alias
- type
= set shows them too, but mixed with variables that are not exported.

# 105.2
? shebang | What must be the first line of a script that Bash should run? Type it with the usual path.
> #!/bin/bash || #!/usr/bin/bash || #!/usr/bin/env bash || #! /bin/bash
= The kernel reads this line, called the shebang, to find the interpreter.
? exit-status | Which variable holds the exit status of the last command?
> $? || ?
= 0 means success and every other value an error.
? args-count | Which variable holds the number of arguments given to a script?
+ $#
- $*
- $0
- $$
= $0 is the name of the script, $* all arguments and $$ the PID of the shell.
? test-file | Which test is true when /etc/motd exists and is an ordinary file?
+ [ -f /etc/motd ]
- [ -d /etc/motd ]
- [ -z /etc/motd ]
- [ -x /etc/motd ]
= -d is for directories, -z for an empty string and -x for execute permission.
? test-number | Which test compares two NUMBERS and is true when $a is greater than $b?
+ [ "$a" -gt "$b" ]
- [ "$a" > "$b" ]
- [ "$a" -ge "$b" ]
- [ "$a" -lt "$b" ]
= Inside [ ], the > sign would redirect output to a file. -ge also accepts equal numbers.
? for-loop | Which words frame the body of a for loop in Bash?
+ do and done
- then and fi
- begin and end
- case and esac
= if uses then and fi, and case ends with esac.
? if-end | Which word closes an if block in Bash?
> fi
= The parts of the block are if, then, elif, else and fi.
? read-cmd | A script should wait for input and store it in the variable name. Which command?
+ read name
- input name
- read $name
- get name
= read -p 'Name: ' name also prints a prompt. With $name, the shell would use the VALUE as the name of the variable.
? seq-use | What does seq 2 5 print?
+ The numbers 2, 3, 4 and 5
- The numbers 2 and 5
- The number 2 five times
- The number 5 two times
= Each number stands on its own line. seq 2 2 8 counts in steps of two.
? exec-path | The script run.sh is in the current directory and may be executed. Why does typing run.sh usually not work?
+ The current directory is not in PATH
- Scripts need the ending .bash
- Only root may start scripts
- The script needs a manual page first
= ./run.sh names the path. Leaving the current directory out of PATH is a safety measure.
? or-list | What does this line do: mkdir /srv/data || exit 1
+ It ends the script if mkdir fails
- It ends the script if mkdir succeeds
- It runs both commands in any case
- It gives the output of mkdir to exit
= || runs the second command only after a failure.
? exec-builtin | What happens in a script after the line exec /usr/bin/app?
+ The program takes the place of the shell, so later lines do not run
- The script goes on while app runs in the background
- The script waits and then goes on with the next line
- The script starts again from the top
= exec does not create a new process. If the program cannot be started, a script normally ends with an error.
? run-two | The file job.sh has no execute permission. Which two commands run it anyway? (Choose two.)
+ bash job.sh
+ source job.sh
- ./job.sh
- exec ./job.sh
= bash job.sh only has to read the file. source runs it in the current shell.

# 106.1
? xorg-conf | Which section of xorg.conf describes a keyboard or a mouse?
+ InputDevice
- Screen
- Files
- ServerLayout
= Screen joins a graphics card with a monitor, and ServerLayout joins the screens with the input devices.
? display-var | Which variable tells an X program which X server and screen to use?
> DISPLAY
= DISPLAY=:0 is the first local server. pc5:0 means the server on the host pc5.
? xhost-minus | What does xhost +192.168.1.20 do?
+ It lets programs from that host use your X server
- It opens a window on that host
- It sends your screen to that host
- It changes the address of the X server
= xhost works by host and is not very safe. xauth with a cookie, or ssh -X, is better.
? xorg-log | Where does the X server usually write its log when it runs as root?
+ /var/log/Xorg.0.log
- /var/log/messages.x11
- /etc/X11/xorg.log
- /var/log/display/0
= Lines with (EE) are errors and (WW) warnings. Without root rights, the log is in ~/.local/share/xorg/.
? xorg-conf-d | Where do you put a small file that changes only the keyboard layout of X?
+ /etc/X11/xorg.conf.d/
- /etc/xinit/
- /usr/lib/keyboard/
- /etc/X11/fonts/
= The server reads *.conf files there together with xorg.conf. A complete xorg.conf is seldom needed today.
? wayland | What is Wayland?
+ A display protocol that is meant to replace X11
- A desktop like GNOME
- A login screen
- A driver for graphics cards
= XWayland lets X programs run in a Wayland session.

# 106.2
? remote-desktop | Which protocol belongs to the Remote Desktop service of Windows?
+ RDP
- VNC
- XDMCP
- SPICE
= VNC works on many systems and uses the RFB protocol. SPICE is used for virtual machines.
? desktops | Which two of these are desktop environments? (Choose two.)
+ KDE Plasma
+ Xfce
- LightDM
- CUPS
= LightDM is a display manager, which shows the login screen. CUPS is the printing system.
? xdmcp | What does XDMCP make possible?
+ A graphical login on another computer over the network
- Sharing a printer between X servers
- Copying files between two desktops
- Encrypting the traffic of X programs
= A display manager can offer login screens to remote X servers. The protocol is not encrypted.

# 106.3
? orca | What is Orca?
+ A screen reader
- A screen keyboard
- A screen magnifier only
- A high-contrast theme
= Orca reads the screen aloud or sends it to a braille display.
? sticky-keys | A user can press only one key at a time. Which setting helps with shortcuts like Ctrl+C?
+ Sticky keys
- Slow keys
- Bounce keys
- Mouse keys
= Modifier keys stay active until the next key. Bounce keys ignore fast repeats of the same key.
? slow-keys | A user often touches wrong keys for a short moment. Which setting accepts a key only after it is held down for a while?
+ Slow keys
- Sticky keys
- Mouse keys
- Toggle keys
= Mouse keys move the pointer with the number pad. Toggle keys give a sound when Caps Lock or Num Lock changes.

# 107.1
? passwd-fields | What does the third field of a line in /etc/passwd hold?
+ The user ID (UID)
- The group ID (GID)
- The home directory
- The encrypted password
= The order is name, x, UID, GID, comment, home directory and shell.
? shadow-perm | Why are the password hashes in /etc/shadow and not in /etc/passwd?
+ Because every user can read /etc/passwd
- Because /etc/passwd is limited to 100 lines
- Because /etc/shadow is encrypted as a whole
- Because hashes may not contain colons
= Many programs need the names and UIDs in /etc/passwd, so it must stay readable. /etc/shadow is only for root.
? useradd-m | Which command creates the user ken with a home directory and the shell /bin/bash?
+ useradd -m -s /bin/bash ken
- useradd -d -b /bin/bash ken
- useradd -M -s /bin/bash ken
- usermod -m -s /bin/bash ken
= -m creates the home directory, and -M prevents it. usermod changes a user who already exists.
? usermod-append | Which command adds ken to the group docker and keeps ken in the other groups?
+ usermod -aG docker ken
- usermod -G docker ken
- usermod -g docker ken
- groupadd docker ken
= Without -a, -G replaces the list of extra groups. -g changes the main group.
? userdel-r | Which command deletes the user ken together with the home directory?
> userdel -r ken || sudo userdel -r ken || userdel --remove ken
= Without -r, the home directory and the mail stay on the disk.
? passwd-lock | Which command locks the password of ken?
+ passwd -l ken
- passwd -d ken
- passwd -u ken
- passwd -S ken
= -u unlocks, -d deletes the password and -S shows the status. A login with an SSH key may still work.
? chage-list | Which command shows when ken's password will expire?
+ chage -l ken
- passwd -e ken
- id ken
- lastlog -u ken
= chage -l lists all dates. passwd -e makes the password expire now.
? chage-max | Which command makes ken change the password at least every 90 days?
+ chage -M 90 ken
- chage -m 90 ken
- chage -W 90 ken
- chage -I 90 ken
= -M is the maximum age and -m the minimum age. -W warns, and -I locks the account some days after the end.
? groupmod-n | Which command renames the group dev to devel?
+ groupmod -n devel dev
- groupmod -g devel dev
- groupadd -r dev devel
- mvgroup dev devel
= First the new name, then the old one. -g changes the GID.
? getent-use | Which command shows the entry of ken, even when the account comes from a network directory such as LDAP?
+ getent passwd ken
- grep ken /etc/passwd
- cat /etc/passwd ken
- find -user ken
= getent asks all sources that are listed in /etc/nsswitch.conf.
? id-cmd | Type the command that shows the UID, the GID and all groups of a user. (Command only.)
> id
= id ken shows them for ken. groups ken prints only the names of the groups.
? group-file | In which file are the members of extra groups listed? Type the full path.
> /etc/group
= The last field holds the members, separated by commas. The main group stands in /etc/passwd instead.
? login-defs | Which file sets the first UID for new users and the default maximum age of passwords?
+ /etc/login.defs
- /etc/default/login
- /etc/security/uid.conf
- /etc/skel/defaults
= UID_MIN and PASS_MAX_DAYS are in it. The file counts for new users, not for existing ones.
? nologin | Why does a service user such as www-data have the shell /usr/sbin/nologin?
+ So that nobody can log in as this user
- So that the service starts without a password
- So that the user has no home directory
- So that its files belong to root
= The service still runs under this user. nologin prints a message and ends.
? shadow-excl | In /etc/shadow, the second field of ken starts with an exclamation mark. What does it mean?
+ The password is locked
- The password is empty
- The password expires today
- The user has never logged in
= No password can match such a value. usermod -U or passwd -u takes the mark away.
? group-add-two | Which two commands add the user ken to the group web as an extra group? (Choose two.)
+ usermod -aG web ken
+ gpasswd -a ken web
- groupadd web ken
- newgrp web ken
= groupadd creates a group. newgrp starts a shell with another main group.

# 107.2
? crontab-fields | What is the order of the five time fields in a crontab?
+ Minute, hour, day of month, month, day of week
- Hour, minute, day of month, month, day of week
- Minute, hour, day of week, day of month, month
- Second, minute, hour, day, month
= After them comes the command, or in /etc/crontab first the user and then the command.
? cron-weekday | When does "30 6 * * 1" run a job?
+ Every Monday at 06:30
- On the first day of each month at 06:30
- Every day at 06:30 in January
- Every Sunday at 06:30
= The last field is the day of the week: 0 and 7 are Sunday, and 1 is Monday.
? cron-step | Which entry runs a job every 15 minutes?
+ */15 * * * *
- 15 * * * *
- * */15 * * *
- 0 15 * * *
= 15 * * * * runs once an hour, 15 minutes after the full hour.
? crontab-list | Type the full command that shows your own crontab.
> crontab -l
= crontab -e edits it, and crontab -r deletes the whole table without asking.
? crontab-user | How does root edit the crontab of ken?
+ crontab -u ken -e
- crontab -e /home/ken
- crontab -l ken
- cron ken -e
= The files lie in /var/spool/cron, but should be changed only with crontab, which checks the syntax.
? system-crontab | What does a line in /etc/crontab have that a line in a user crontab does not have?
+ The name of the user who runs the command
- The year
- The exit status
- The path of the shell
= Files in /etc/cron.d have this field too. In a user crontab, the owner is already known.
? cron-allow | /etc/cron.allow exists and holds only the name ana. Who may use crontab?
+ ana, and root in practice
- Everyone except ana
- Everyone who is not in /etc/cron.deny
- Nobody except the cron service
= When cron.allow exists, cron.deny is not used. How root is treated can differ between cron versions.
? at-queue | Which command lists the waiting at jobs?
+ atq
- atrm
- at -c
- batch
= at -l does the same. atrm 3 deletes job 3.
? at-time | How do you run a script once, today at 23:00?
+ at -f script.sh 23:00
- cron 23:00 script.sh
- at -t script.sh 23:00
- sleep 23:00 script.sh
= -f names the file with the commands. Without -f, at reads them from standard input.
? anacron-why | Which computers profit most from anacron?
+ Those that are often switched off
- Those that run without a break
- Those without a hard disk
- Those with more than one user
= anacron runs daily, weekly and monthly jobs later when the computer was off at the planned time.
? timer-list | Which command shows the systemd timers and their next run?
+ systemctl list-timers
- systemctl show timers
- timedatectl timers
- journalctl --timers
= A timer unit name.timer normally starts the service with the same name.
? timer-calendar | Which line in a timer unit starts the job every day at 04:00?
+ OnCalendar=*-*-* 04:00:00
- OnBootSec=04:00
- ExecStart=04:00
- OnUnitActiveSec=4
= OnCalendar uses the wall clock. OnBootSec and OnUnitActiveSec count from an event.
? once-two | Which two tools run a job a single time at a later moment? (Choose two.)
+ at
+ systemd-run --on-active
- anacron
- crontab -e
= cron and anacron are made for jobs that repeat.

# 107.3
? tz-file | Which file decides the time zone of the whole system? Type the full path.
> /etc/localtime
= It is usually a link to a file in /usr/share/zoneinfo. Debian also has the name in /etc/timezone.
? tz-var | A user wants another time zone only for one command. Which variable helps?
> TZ
= For example: TZ=Asia/Tokyo date. The system setting does not change.
? tzselect | What does tzselect do?
+ It asks where you are and prints the name of the time zone
- It sets the hardware clock
- It lists the users in each time zone
- It downloads new time zone files
= It does not change the system. Use the printed name with TZ or timedatectl.
? timedatectl-tz | Which command sets the system time zone to Europe/Berlin?
+ timedatectl set-timezone Europe/Berlin
- timedatectl set-time Europe/Berlin
- localectl set-timezone Europe/Berlin
- hwclock --set Europe/Berlin
= timedatectl list-timezones shows all names.
? lc-all | Which variable overrides all other LC_ variables and LANG?
+ LC_ALL
- LC_MESSAGES
- LANGUAGE
- LC_CTYPE
= LANG is the weakest: it counts only where no LC_ variable is set.
? lang-c | Why do scripts often set LANG=C or LC_ALL=C?
+ To get the same output and sort order everywhere
- To make the script run as compiled C code
- To switch on colours
- To store texts as UTF-16
= C is the default locale with English messages and sorting by byte value.
? locale-a | Which command lists the locales that the system can use?
+ locale -a
- locale -m
- localectl status
- echo $LANG
= locale without options shows the settings in use, and -m the character maps.
? iconv-use | Which command turns the ISO-8859-1 file old.txt into UTF-8?
+ iconv -f ISO-8859-1 -t UTF-8 old.txt
- iconv -t ISO-8859-1 -f UTF-8 old.txt
- locale -f ISO-8859-1 old.txt
- recode-utf8 old.txt
= -f is from and -t is to. The result goes to standard output or, with -o, to a file.
? utf8-ascii | How are plain ASCII characters stored in UTF-8?
+ As the same single bytes as in ASCII
- As two bytes each
- As four bytes each
- As numbers in text form
= So every ASCII file is also a valid UTF-8 file. Other characters take two to four bytes.

# 108.1
? hwclock-w | Which command writes the system time to the hardware clock?
+ hwclock --systohc
- hwclock --hctosys
- hwclock --show
- date --systohc
= The short form is hwclock -w. --hctosys (-s) goes the other way.
? epoch | What does date +%s print?
+ The seconds since 1 January 1970, 00:00 UTC
- The seconds of the current minute
- The seconds since the last boot
- The time in the short form
= %S with a capital letter prints the seconds of the current minute.
? ntp-port | Which UDP port does NTP use? Type the number.
> 123
= The port must be open in the firewall for a time server.
? chrony-sources | Which command shows the time servers that chrony uses?
+ chronyc sources
- chronyd --list
- ntpq -s
- timedatectl servers
= chronyc tracking shows how far the clock is off. ntpq -p is the similar command for ntpd.
? ntpq-p | In the output of ntpq -p, what does the star in front of a line mean?
+ This server is used for the clock at the moment
- This server cannot be reached
- This server is the local host
- This server needs a password
= Lines with + are good candidates, and lines with - were not chosen.
? stratum | What does stratum 1 mean in NTP?
+ The server is connected directly to a reference clock
- The server is one second off
- The server gets its time from stratum 0 over the internet
- The server is the first line of ntp.conf
= A client of a stratum 1 server is stratum 2. A lower number does not always mean a better clock.
? timesyncd | Which command switches network time synchronisation on, on a systemd system?
+ timedatectl set-ntp true
- timedatectl set-time now
- systemctl set-ntp on
- hwclock --ntp
= It enables the installed time service, such as systemd-timesyncd or chronyd.
? ntp-drift | What is stored in the drift file of ntpd?
+ How much the local clock runs too fast or too slow
- The list of the best servers
- The time of the last boot
- The time zone
= With this value, ntpd can correct the clock at once after a restart.
? ntp-pool | What is pool.ntp.org?
+ A large group of public time servers behind one name
- The company that develops ntpd
- A time zone database
- A tool that tests time servers
= DNS hands out changing servers, often near you, and shares the load.

# 108.2
? log-priority | Which syslog priority is the MOST serious?
+ emerg
- crit
- alert
- err
= From high to low: emerg, alert, crit, err, warning, notice, info, debug.
? rsyslog-rule | What does this rsyslog line do: mail.err /var/log/mail.err
+ It stores mail messages with priority err and higher
- It stores only mail messages with exactly the priority err
- It stores mail messages below err
- It mails all errors to root
= Exactly one priority is written with an equals sign: mail.=err.
? rsyslog-remote | How do you send all messages to the host logs over TCP in rsyslog?
+ *.* @@logs
- *.* @logs
- *.* tcp:logs
- *.* >logs
= Two @ signs mean TCP, and one means UDP. The usual port is 514.
? logger-cmd | Type the command that writes a message from a script to the system log. (Command only.)
> logger
= logger -p local0.notice "Backup done" also sets facility and priority.
? logrotate-conf | Where do packages put their logrotate rules?
+ /etc/logrotate.d/
- /var/log/rotate/
- /etc/cron.d/logs/
- /etc/rsyslog.d/
= The main file /etc/logrotate.conf includes this directory.
? logrotate-rotate | A logrotate rule has the lines weekly and rotate 4. What do they mean?
+ Rotate once a week and keep four old files
- Rotate four times a week
- Rotate every fourth week
- Rotate at 4 KB
= The oldest file is deleted. compress packs the old files, and size 10M rotates by size.
? logrotate-postrotate | Why does a logrotate rule often have a postrotate script?
+ To make the service open its new log file
- To delete the new log file
- To restart the computer
- To mail the log to the vendor
= A service keeps writing to the old, renamed file until it opens the log again.
? journal-unit | Which command shows the messages of the service sshd from today?
+ journalctl -u sshd --since today
- journalctl -b sshd --today
- journalctl -p sshd --since today
- systemctl log sshd --today
= -u chooses the unit, -p the priority and -b the boot.
? journal-persist | Which directory must exist for the journal to survive a restart when Storage=auto is set?
+ /var/log/journal
- /run/log/journal
- /etc/systemd/journal
- /var/spool/journal
= /run is in memory and is lost at shutdown. Storage=persistent creates the directory by itself.
? journal-priority | Which command shows only messages with the priority err or worse?
+ journalctl -p err
- journalctl -u err
- journalctl -e err
- journalctl -n err
= -e jumps to the end, and -n sets the number of lines.
? journal-vacuum | The journal takes 3 GB. Which command cuts the old files down to about 500 MB?
+ journalctl --vacuum-size=500M
- journalctl --disk-usage=500M
- journalctl --rotate=500M
- logrotate -s 500M
= --disk-usage only shows the size. SystemMaxUse= in journald.conf sets a permanent limit.
? systemd-cat | What does "ls | systemd-cat" do?
+ It writes the output of ls to the journal
- It shows the journal with cat
- It shows the unit file of ls
- It runs ls as a service at boot
= systemd-cat does for the journal what logger does for syslog.
? log-tools-two | Which two commands show the last messages of the system journal? (Choose two.)
+ journalctl -e
+ journalctl -n 20
- journalctl --disk-usage
- journalctl --list-boots
= -e opens the pager at the end, and -n 20 prints the last 20 lines.

# 108.3
? aliases-db | You added a line to /etc/aliases. What do you run next? (Command only.)
> newaliases || postalias /etc/aliases || sendmail -bi
= Without it, mail servers such as Postfix keep using the old database.
? forward-file | A user without root rights wants all mail sent on to another address. Which file do they create?
+ ~/.forward
- ~/.mailrc
- /etc/aliases
- ~/.aliases
= The file holds the target address. /etc/aliases can only be changed by root.
? mailq-cmd | Type the command that shows the mails waiting in the queue. (Command only.)
> mailq || postqueue -p || sendmail -bp
= It works with Postfix, sendmail and Exim, because all of them offer the old sendmail commands.
? smtp-port | Which TCP port do mail servers use to pass mail to each other?
+ 25
- 110
- 143
- 80
= 110 is POP3 and 143 IMAP. Mail programs hand in new mail on port 587 or 465.
? mta-what | Which program is an MTA (mail transfer agent)?
+ Postfix
- Thunderbird
- Mutt
- Dovecot
= Thunderbird and Mutt are mail programs for users. Dovecot lets users read their mail over IMAP and POP3.
? alias-line | Which line in /etc/aliases sends the mail for webmaster to ken?
+ webmaster: ken
- ken: webmaster
- webmaster=ken
- webmaster -> ken
= The left side is the address that receives, and the right side the target. Several targets are separated by commas.
? mail-cmd | How do you send the file report.txt to ken with the subject Report from the shell?
+ mail -s Report ken < report.txt
- mail -f Report ken < report.txt
- mail ken Report > report.txt
- mailq -s Report ken report.txt
= -s sets the subject, and the text comes from standard input.
? local-mbox | Where does local mail often arrive when it is stored in one file for each user?
+ /var/mail or /var/spool/mail
- /etc/mail
- /home/mail
- /var/log/mail
= /var/log/mail.log holds the log of the mail server, not the mail.
? mta-aliases-user | Why do most systems have a line such as "root: ana" in /etc/aliases?
+ So that a person reads the mail for root
- So that ana can log in as root
- So that ana's mail goes to root
- So that root cannot send mail
= cron and other services write to root, and nobody should work as root every day only to read mail.

# 108.4
? cups-port | On which port does the web page of CUPS run? Type the number.
> 631
= http://localhost:631 shows printers, jobs and the administration pages.
? lpr-printer | Which command prints notes.txt on the printer office?
+ lpr -P office notes.txt
- lpr -d office notes.txt
- lp -P office notes.txt
- lpq office notes.txt
= The BSD command lpr uses -P for the printer. The System V command lp uses -d instead.
? lpq-cmd | Type the BSD-style command that shows the print queue. (Command only.)
> lpq
= lpstat -o is the System V form. lpq -a shows the queues of all printers.
? lprm-job | Which command removes job 27 from the queue?
+ lprm 27
- lpq -r 27
- lpr -d 27
- cupsdisable 27
= cancel 27 does the same in System V style.
? lpstat-default | What does lpstat -d show?
+ The default printer
- The jobs that are done
- The disabled printers
- The drivers
= lpoptions -d office sets a default printer for yourself, and lpadmin -d office one for the system.
? cups-access | Which file sets who may reach the CUPS server over the network?
+ /etc/cups/cupsd.conf
- /etc/cups/printers.conf
- /etc/printcap
- /etc/cups/ppd/access.conf
= Listen and the Location blocks control the access. printers.conf holds the queues.

# 109.1
? private-net | Which address is private according to RFC 1918?
+ 172.20.5.1
- 172.15.5.1
- 192.169.1.1
- 11.0.0.1
= The private ranges are 10.0.0.0/8, 172.16.0.0/12 (172.16 to 172.31) and 192.168.0.0/16.
? hosts-26 | How many hosts fit in an IPv4 network with the prefix /26? Type the number.
> 62
= 6 bits are left for hosts: 64 addresses, minus the network and the broadcast address.
? mask-20 | Which netmask belongs to the prefix /20?
+ 255.255.240.0
- 255.255.255.0
- 255.255.224.0
- 255.255.248.0
= /16 covers two numbers, and four more bits give 240 in the third.
? broadcast | What is the broadcast address of 192.168.10.0/25? Type the address.
> 192.168.10.127
= A /25 has 128 addresses, here from .0 to .127. The last one is the broadcast address.
? same-net | Which address is in the same network as 10.1.5.200/26?
+ 10.1.5.194
- 10.1.5.190
- 10.1.5.65
- 10.1.6.200
= /26 networks have 64 addresses. This one goes from .192 to .255.
? port-https | Which port does HTTPS use by default?
+ 443
- 80
- 22
- 993
= 80 is HTTP, 22 SSH and 993 IMAP over TLS.
? port-dns | Which service uses port 53?
+ DNS
- DHCP
- SNMP
- Telnet
= DNS uses UDP and TCP. DHCP uses 67 and 68, SNMP 161 and 162, and Telnet 23.
? udp-tcp | What is true about UDP compared with TCP?
+ It sends without a connection and does not check delivery
- It is slower but safer
- It has no port numbers
- It works only inside one network
= DNS questions, time synchronisation and live media often use UDP, because it needs little overhead.
? ipv6-length | How many bits does an IPv6 address have? Type the number.
> 128
= They are written as eight groups of four hexadecimal digits. An IPv4 address has 32 bits.
? ipv6-short | Which is a correct short form of 2001:0db8:0000:0000:0000:0000:0000:0001?
+ 2001:db8::1
- 2001:db8:1
- 2001:db8::0::1
- 2001:0db8:::1
= :: replaces one row of zero groups and may be used only once in an address.
? ipv6-link-local | How does an IPv6 link-local address begin?
+ fe80
- 2001
- ff02
- ::1
= Every active IPv6 interface normally has one. ff02 is multicast and ::1 the loopback address.
? etc-services | Which file connects port numbers with service names? Type the full path.
> /etc/services
= A line looks like: ssh 22/tcp. Tools such as ss use it to print names in place of numbers.
? tcp-two | Which two statements about TCP are true? (Choose two.)
+ It sets up a connection before it sends data
+ It sends lost data again
- It has no port numbers
- It replaces IP addresses
= UDP also has ports, but no connection. Both of them run on top of IP.

# 109.2
? hostnamectl | Which command sets the host name web1 permanently on a systemd system?
+ hostnamectl set-hostname web1
- hostname web1
- systemctl hostname web1
- nmcli hostname --add web1
= hostname web1 lasts only until the restart. The permanent name is in /etc/hostname.
? resolv-ns | Which line in /etc/resolv.conf names a DNS server?
+ nameserver 192.168.1.1
- dns 192.168.1.1
- server=192.168.1.1
- search 192.168.1.1
= search lists domains that are added to short names.
? nsswitch-order | /etc/nsswitch.conf has the line "hosts: files dns". What does it mean?
+ /etc/hosts is asked before DNS
- DNS is asked before /etc/hosts
- Only one of the two is used, chosen at random
- DNS answers are written to /etc/hosts
= The order from left to right counts. files stands for /etc/hosts here.
? hosts-line | Which line in /etc/hosts gives 10.0.0.5 the names db1.example.com and db1?
+ 10.0.0.5 db1.example.com db1
- db1.example.com db1 10.0.0.5
- db1 = 10.0.0.5
- host 10.0.0.5 { db1; db1.example.com; }
= The address comes first, then the full name and after it any short names.
? nmcli-devices | Which command shows the state of all network devices in NetworkManager?
+ nmcli device status
- nmcli connection add
- nmcli radio
- nmcli general hostname
= nmcli con show lists the saved connections, which are not the same as devices.
? nmcli-up | Which command activates the saved connection office?
+ nmcli connection up office
- nmcli device office up
- ip link set office up
- nmcli connection reload office
= con is a short form of connection. ip works with interfaces and knows nothing about saved connections.
? ip-link-up | Which command switches the interface eth1 on?
+ ip link set eth1 up
- ip addr up eth1
- ip route add eth1
- ip link show eth1
= ifup eth1 is something else: it applies the settings from the configuration files.
? debian-interfaces | Which file holds the network settings of the classic Debian tools ifup and ifdown?
> /etc/network/interfaces
= A typical entry is: iface eth0 inet dhcp, together with auto eth0.
? interfaces-static | In /etc/network/interfaces, which word gives an interface a fixed address?
+ static
- fixed
- manual
- permanent
= iface eth0 inet static is followed by address, netmask and gateway. manual does not set an address.
? networkd | What does systemd-networkd do?
+ It sets up network interfaces from .network files
- It resolves names over DNS
- It filters packets
- It shows a menu for wireless networks
= The files are in /etc/systemd/network. Resolving names is the job of systemd-resolved.
? hostname-file | Which file holds the permanent host name? Type the full path.
> /etc/hostname
= systemd reads it at boot. hostnamectl changes the file and the running system together.
? default-gw-file | A server reaches its own network but nothing beyond it. Which setting is most likely missing?
+ The default gateway
- The loopback interface
- The broadcast address
- The host name
= Packets to other networks go to the gateway. ip route shows whether a line with default exists.

# 109.3
? ip-addr | Which command shows the IP addresses of all interfaces?
+ ip addr show
- ip link show
- ip neigh show
- ip route show
= ip link shows the interfaces with their MAC addresses, and ip neigh the neighbours on the network.
? ip-addr-add | Which command adds the address 10.0.0.9/24 to eth0 until the next restart?
+ ip addr add 10.0.0.9/24 dev eth0
- ip addr set eth0 10.0.0.9/24
- ip link add 10.0.0.9/24 eth0
- ip route add 10.0.0.9/24 dev eth0
= Changes made with ip are lost at a restart. For a permanent address, use the configuration of the distribution.
? route-default | Which command sets 10.0.0.1 as the default gateway?
+ ip route add default via 10.0.0.1
- ip route add 10.0.0.1 default
- ip addr add default 10.0.0.1
- route default 10.0.0.1 --set
= The old form is route add default gw 10.0.0.1.
? ss-listen | Which command shows the listening TCP ports with numbers and programs?
+ ss -tlnp
- ss -uan
- ss -s
- ss -x
= t is TCP, l listening, n numbers and p programs. netstat -tlnp gives a similar list.
? ping-count | Type the full command that sends exactly 3 pings to host1.
> ping -c 3 host1 || ping -c3 host1
= Without -c, ping on Linux goes on until you press Ctrl+C.
? traceroute-use | What does traceroute show?
+ The routers on the way to a host
- The open ports of a host
- The DNS servers of a domain
- The speed of the network card
= It sends packets with a growing TTL, and each router on the way answers in turn. tracepath works in a similar way.
? tracepath-mtu | Which tool shows the path to a host together with the path MTU, and needs no root rights?
+ tracepath
- netcat
- ifconfig
- hostname
= The MTU is the largest packet that fits through the path without being split.
? ping-name | ping 9.9.9.9 works, but ping www.example.com says that the name is not known. Where do you look first?
+ At the DNS settings
- At the default gateway
- At the network cable
- At the netmask
= The way to the internet works, so only the name resolution is broken. Look at /etc/resolv.conf.
? netcat-test | Which command tests whether TCP port 25 on mail1 answers?
+ nc -zv mail1 25
- ping -p 25 mail1
- nc -l mail1 25
- traceroute mail1:25
= -z only tests and sends no data. -l would open a listening port on your own computer.
? ifdown-legacy | Which old command does "ip neigh" replace?
+ arp
- route
- ifconfig
- netstat
= ip route replaces route, ip addr and ip link replace ifconfig, and ss replaces netstat.
? route-metric | Two default routes exist. Which one does the kernel prefer?
+ The one with the lower metric
- The one with the higher metric
- The one that was added last
- The one with the shorter name
= The metric is like a cost. Before that, the more specific route always wins, for example /24 over /8.
? no-route-host | The address is right, but ip link shows the interface "state DOWN" with NO-CARRIER. What do you check first?
+ The cable or the switch port
- The DNS server
- The firewall rules
- The default gateway
= NO-CARRIER means that the card gets no signal. All higher layers must wait for that.
? route-two | Which two commands show the routing table? (Choose two.)
+ ip route
+ netstat -r
- ip neigh
- ss -r
= The old command route does it as well. In ss, -r only turns on name resolution.

# 109.4
? dig-mx | Which command asks for the mail servers of example.com?
+ dig example.com MX
- dig example.com A
- dig -x example.com
- host -a mail example.com
= MX records name the mail servers with a preference number. The lowest number is tried first.
? dig-server | Which command sends the question to the DNS server 9.9.9.9 instead of the default one?
+ dig @9.9.9.9 example.com
- dig example.com -x 9.9.9.9
- dig -s 9.9.9.9 example.com
- dig example.com > 9.9.9.9
= With host, the server comes last: host example.com 9.9.9.9.
? dig-reverse | Which dig option finds the name that belongs to an IP address? Type the option.
> -x
= dig -x 9.9.9.9 asks for the PTR record. host 9.9.9.9 does the same by itself.
? aaaa | Which DNS record type holds an IPv6 address?
> AAAA || aaaa
= An A record holds an IPv4 address, and CNAME is another name for a host.
? resolv-search | /etc/resolv.conf has "search example.com". What happens when you type ping db1?
+ The resolver also tries db1.example.com
- The resolver asks only the server db1
- The resolver looks for db1 in a web search
- The name example.com is pinged
= The search list completes short names. domain is an older keyword for one domain.
? getent-hosts | A name in /etc/hosts is wrong, but dig shows the right address. Why does dig not see the mistake?
+ dig asks DNS directly and does not read /etc/hosts
- dig reads /etc/hosts last
- dig keeps old answers for one day
- dig works only with full names
= getent hosts NAME follows /etc/nsswitch.conf and shows what most programs really get.

# 110.1
? suid-find | Which command finds all files with the SUID bit?
+ find / -perm -4000
- find / -perm -2000
- find / -type s
- find / -user suid
= -2000 finds SGID files, and -type s finds sockets. Unknown SUID files that belong to root are a risk.
? sudo-visudo | Why should you edit /etc/sudoers with visudo?
+ It checks the syntax before it saves
- It encrypts the file
- It is the only editor that root may use
- It restarts the sudo service
= A mistake in the file can stop sudo for everybody. visudo also locks the file against two editors at once.
? sudoers-line | What does this line allow: ana ALL=(root) /usr/bin/systemctl
+ ana may run systemctl as root on all hosts
- ana may run every command as root
- Everybody may run systemctl as ana
- root may run systemctl as ana
= The order is user, host, target user and command.
? su-dash | What is the difference between su and "su -"?
+ su - starts a login shell with the environment of the new user
- su - does not ask for a password
- su - works only for normal users
- su - runs one command and ends
= With plain su, the current directory and most of the old environment stay.
? ulimit-files | Which command shows how many files the current shell may have open?
+ ulimit -n
- ulimit -u
- lsof -n
- quota -f
= ulimit -u shows the number of processes, and ulimit -a all limits. Permanent limits are in /etc/security/limits.conf.
? lsof-port | Which command shows the process that uses TCP port 80?
+ lsof -i :80
- lsof -p 80
- lsof -u 80
- lsof /80
= -p takes a PID and -u a user. fuser 80/tcp gives the PID too.
? last-cmd | Which command shows earlier logins, taken from /var/log/wtmp?
+ last
- who
- w
- id
= who and w show the users who are logged in now. lastb shows failed logins.
? nmap-use | What does nmap do?
+ It finds open ports on hosts in the network
- It draws a map of the local disks
- It lists the rules of the firewall
- It assigns names to network cards
= Scan only computers that you are allowed to test. ss shows the same from inside a host.
? chage-expire | A contractor's account must no longer work from 30 June 2027 on. Which command?
+ chage -E 2027-06-30 ben
- chage -M 2027-06-30 ben
- chage -W 2027-06-30 ben
- passwd -x 2027-06-30 ben
= -E sets the date on which the ACCOUNT stops working. -M and passwd -x set the maximum age of the password in days.
? open-ports-two | Which two commands show programs that listen on network ports of this host? (Choose two.)
+ ss -tulpn
+ lsof -i
- last
- find / -perm -4000
= Run them as root to see the programs of all users.

# 110.2
? etc-nologin | What happens while the file /etc/nologin exists?
+ Only root can log in
- Nobody can log in, not even root
- Users can log in without a password
- The login screen is hidden, but SSH works for all
= The text in the file is shown to users who are turned away. This is useful during maintenance.
? systemd-disable | Which command stops the service cups now AND keeps it off at the next boot?
+ systemctl disable --now cups
- systemctl disable cups
- systemctl stop cups
- systemctl reload cups
= disable alone does not stop a service that is running, and stop alone does not last over a restart.
? tcp-wrapper-order | Which file do TCP wrappers read first?
+ /etc/hosts.allow
- /etc/hosts.deny
- /etc/hosts
- /etc/services
= The first match counts. If neither file matches, access is allowed.
? tcp-wrapper-deny | Which line in /etc/hosts.deny blocks everything that is not allowed in /etc/hosts.allow?
+ ALL: ALL
- * *
- deny all
- DROP: 0.0.0.0
= The format is service: client. It works only for programs that support TCP wrappers.
? socket-unit | What does a systemd .socket unit do?
+ It listens on a port and starts the service when it is needed
- It encrypts the traffic of a service
- It closes all ports that are not used
- It stores the password of a service
= This takes over the job of xinetd. The service itself does not have to run all the time.
? xinetd-disable | How do you switch off a service in its file in /etc/xinetd.d?
+ disable = yes
- enable = false
- service = off
- state = closed
= xinetd must read its configuration again after the change.
? shadow-why | What does an x in the second field of /etc/passwd mean?
+ The password hash is in /etc/shadow
- The account is locked
- The user has no password
- The password must be changed
= pwconv moves the hashes to /etc/shadow.
? unused-ports | You find an unknown open port on a server. What is the best first step?
+ Find out which program opened it
- Restart the server
- Delete /etc/services
- Change the IP address of the server
= ss -tlnp or lsof -i shows the program. Then decide whether the service is needed.
? inittab-services | On a system with SysVinit, what do the links with S in /etc/rc3.d do?
+ They start services in runlevel 3
- They stop services in runlevel 3
- They show the status of services
- They protect services from users
= Links with K stop services. The number after the letter sets the order.

# 110.3
? ssh-keygen-type | Which command creates a new SSH key pair of the type Ed25519?
+ ssh-keygen -t ed25519
- ssh-add -t ed25519
- ssh-keygen -b ed25519
- ssh-copy-id ed25519
= -t is the type and -b the number of bits. ssh-add gives an existing key to the agent.
? authorized-keys | In which file on the SERVER is your public key stored for the login? Give the path from the home directory.
> .ssh/authorized_keys || ~/.ssh/authorized_keys || $HOME/.ssh/authorized_keys
= ssh-copy-id adds the key there. The file and the directory must not be writable for others.
? private-key | Which key may you give to other people?
+ Only the public key
- Only the private key
- Both keys
- Neither of the two
= The private key stays with you and should have a passphrase. The public key ends in .pub.
? ssh-agent | What does ssh-agent do?
+ It keeps unlocked private keys in memory
- It copies public keys to servers
- It encrypts the disk with an SSH key
- It accepts logins on port 22
= You type the passphrase once for ssh-add, and the agent then answers for you.
? known-hosts | ssh warns that the key of a host has changed. Where is the old key stored?
+ In ~/.ssh/known_hosts
- In ~/.ssh/authorized_keys
- In /etc/ssh/sshd_config
- In ~/.ssh/id_rsa.pub
= First find out why it changed. If the server was installed again, ssh-keygen -R HOST removes the old key.
? sshd-root | Which line in sshd_config forbids the login of root?
+ PermitRootLogin no
- AllowRoot no
- DenyLogin root
- RootLogin disabled
= The value prohibit-password allows root with a key, but not with a password.
? ssh-local-forward | What does ssh -L 8080:localhost:80 web1 do?
+ Port 8080 on your computer leads to port 80 on web1
- Port 80 on your computer leads to port 8080 on web1
- Port 8080 on web1 leads to port 80 on your computer
- Port 80 on web1 is closed
= -L opens a local port, and -R one on the other side. "localhost" is seen from web1.
? ssh-x | Which ssh option lets you use graphical programs from the server on your own X screen?
+ -X
- -L
- -v
- -N
= X11Forwarding must be allowed in sshd_config on the server. -v shows more messages.
? gpg-encrypt | You want to send ana a file that only ana can read. Which key do you encrypt it with?
+ ana's public key
- ana's private key
- Your own private key
- Your own public key
= Only ana's private key opens it. To sign a file, you use your own private key.
? gpg-import | Type the full gpg command that adds the key in the file ana.asc to your keyring.
> gpg --import ana.asc || gpg2 --import ana.asc
= gpg --list-keys shows the keys. Compare the fingerprint with ana before you trust the key.
? gpg-verify | Which command checks the signature file app.tar.gz.sig?
+ gpg --verify app.tar.gz.sig app.tar.gz
- gpg --sign app.tar.gz
- gpg --decrypt-files app.tar.gz
- gpg --check-key app.tar.gz.sig
= You need the public key of the signer. A good signature shows who signed it, and that the file was not changed.
? gpg-revoke | Why do you create a revocation certificate?
+ To declare your key invalid if you lose it
- To renew your key each year
- To hide your key from others
- To make your key longer
= Keep it in a safe place. Once published, it tells others not to use the key any more.
? ssh-harden-two | Which two lines in sshd_config allow only logins with keys? (Choose two.)
+ PasswordAuthentication no
+ PubkeyAuthentication yes
- PermitEmptyPasswords yes
- X11Forwarding no
= On systems with PAM, the keyboard-interactive login must be off as well. Test a key login before you close the old session.
`];
