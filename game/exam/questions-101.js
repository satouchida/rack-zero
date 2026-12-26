// Exam 101-500 questions. All of them are our own text. The format is described in game/exam/exam.js.
window.RACK_EXAM_TEXT = [...(window.RACK_EXAM_TEXT || []), String.raw`
# 101.1
? usb-list | Which command lists the devices on the USB buses?
+ lsusb
- lspci
- lsblk
- lsmod
= lsusb lists USB devices, lspci PCI devices, lsblk block devices and lsmod kernel modules.
? module-info | You want to know which parameters the kernel module e1000e accepts, without loading it. Which command shows them?
+ modinfo e1000e
- lsmod e1000e
- insmod e1000e
- depmod e1000e
= modinfo reads the module file and prints its description, author and parameters. lsmod only lists modules that are loaded.
? irq-file | Which file shows the interrupts in use and how often each one was raised?
+ /proc/interrupts
- /proc/ioports
- /proc/dma
- /sys/irq
= /proc/interrupts lists the IRQ lines for each processor. ioports shows I/O port ranges and dma the DMA channels.
? modprobe-config | Where do you put a file that gives a kernel module permanent options?
+ /etc/modprobe.d/
- /etc/modules.conf.d/
- /lib/modules/
- /proc/modules
= modprobe reads the *.conf files in /etc/modprobe.d/. /lib/modules/ holds the modules themselves.
? loaded-modules | Type the command that lists the kernel modules that are loaded now. (Command only, no options.)
> lsmod
= lsmod prints the content of /proc/modules in a readable form, with the size and the users of each module.
? proc-sys | What is true about /proc and /sys on a running system?
+ The kernel creates them in memory
- They are backed up to disk at shutdown
- They exist only in rescue mode
- They hold the boot loader files
= Both are virtual filesystems. Their files show, and partly change, the state of the kernel, and take no space on the disk.
? hw-tools-two | Which two commands show information about hardware? (Choose two.)
+ lspci
+ lsusb
- lsattr
- lsof
= lsattr shows file attributes of a filesystem, and lsof open files.

# 101.2
? dmesg | Which command shows the messages in the ring buffer of the kernel?
+ dmesg
- lastlog
- uname -a
- syslogd -k
= The kernel keeps its messages in a ring buffer. dmesg prints it, and journalctl -k shows the kernel messages from the journal.
? bios-first | A computer with a classic BIOS boots from a disk with an MBR. Where does the BIOS find the first boot loader code?
+ In the first sector of the disk
- In the file /boot/grub/grub.cfg
- In the EFI System Partition
- In the initramfs
= The first 512 bytes hold boot code and the partition table. The EFI System Partition is used by UEFI instead.
? initramfs-why | What is the main job of the initramfs?
+ To give the kernel the drivers it needs to mount the real root filesystem
- To store the kernel messages of the last boot
- To hold the user accounts for rescue mode
- To replace the boot loader on UEFI systems
= The initramfs is a small temporary root filesystem in memory. When the real root is mounted, it is no longer needed.
? cmdline | Which file shows the options that the running kernel was started with?
+ /proc/cmdline
- /etc/default/grub
- /boot/cmdline.txt
- /var/log/boot
= /proc/cmdline shows what the kernel really received. /etc/default/grub holds only settings for the next grub.cfg.
? single-word | You add the word single to the kernel line in the boot menu. What happens on a systemd system?
+ It starts in rescue mode
- It uses only one processor
- It boots without a network card driver
- It asks for the root filesystem
= For compatibility, systemd reads single, s, S and 1 as rescue.target. The number of processors is limited with maxcpus=.
? pid-one | What is the PID of the init process?
> 1
= The kernel starts init (today mostly systemd) as the first process. All other user processes come from it.
? journal-boot | Which command shows only the journal of the current boot?
+ journalctl -b
- journalctl -k 1
- journalctl --since boot
- journalctl -f
= -b without a number means this boot, -b -1 the one before. -f follows new messages.
? journal-list-boots | Which journalctl option lists the boots that the journal knows?
+ --list-boots
- --boots-all
- --show-boots
- --history
= Each line has a number such as -1 or 0, the boot ID and the first and last time. The number can be used with -b.
? init-systems | Which of these programs is NOT an init system?
+ udev
- SysVinit
- Upstart
- systemd
= udev manages device files. SysVinit, Upstart and systemd all start and stop the services of the system.

# 101.3
? get-default | Which command shows the target that systemd boots into by default?
+ systemctl get-default
- systemctl show-target
- systemctl list-default
- runlevel --default
= It prints the target behind the link default.target. set-default changes it.
? isolate | You want to change to multi-user.target now, without a restart. Which command?
+ systemctl isolate multi-user.target
- systemctl set-default multi-user.target
- systemctl enable multi-user.target
- systemctl mask graphical.target
= isolate starts one target and stops everything that does not belong to it. set-default counts only from the next boot.
? shutdown-reboot | Which command restarts the system in ten minutes and warns the users?
+ shutdown -r +10
- shutdown -h 10
- reboot -t 10
- halt -r +10
= -r means restart and -h halt or power off. The time is +minutes or hh:mm.
? shutdown-cancel | Which shutdown option cancels a planned shutdown?
+ -c
- -k
- -x
- -r
= shutdown -c cancels it. -k only sends the warning and does not shut down.
? runlevel-zero | What does runlevel 0 mean on a SysVinit system?
+ The system halts
- Single user
- The system restarts
- The graphical login
= 0 halts, 1 is single user and 6 restarts. Setting 0 or 6 as the default would make the system useless.
? inittab | Which file holds the default runlevel on a SysVinit system? Type the full path.
> /etc/inittab
= The line looks like id:3:initdefault:. systemd does not use this file.
? telinit | Type the command that tells SysVinit to go to another runlevel. It is often a link to init. (Command only.)
> telinit || init
= telinit 3 or init 3 changes to runlevel 3. telinit q reads /etc/inittab again.
? unit-dir | Where do administrators put their own systemd unit files?
+ /etc/systemd/system
- /usr/lib/systemd/system
- /run/systemd/units
- /var/lib/systemd
= Files in /etc/systemd/system win over those from packages in /usr/lib/systemd/system, and updates do not touch them.
? wall | What does the wall command do?
+ It sends a message to the terminals of the logged-in users
- It switches the firewall on
- It locks all terminals
- It shows how long the system has been running
= wall is useful before maintenance. shutdown sends such a warning by itself.
? unit-two | Which two lines start the service nginx again after its configuration changed, by stopping and starting it? (Choose two.)
+ systemctl restart nginx
+ systemctl stop nginx; systemctl start nginx
- systemctl enable nginx
- systemctl status nginx
= systemctl reload is gentler where the service supports it. enable only counts for the next boot.

# 102.1
? swap-purpose | What is swap space for?
+ To hold memory pages that do not fit in RAM
- To keep a copy of the boot loader
- To store temporary files of the users
- To mirror the root filesystem
= The kernel moves pages that are seldom used to swap. Swap can be a partition or a file.
? boot-partition | Why do some systems have a separate /boot partition?
+ Because the boot loader may be unable to read the root filesystem
- Because the kernel must be on a disk without a partition table
- Because the FHS does not allow /boot on the root filesystem
- Because swap must follow directly after it
= For example, the root filesystem may be encrypted or on LVM. A small, simple /boot can still be read early.
? lvm-extend | An LVM system runs out of space in /home. Which part of LVM do you make bigger to give /home more room?
+ The logical volume
- The physical extent
- The partition table
- The boot sector
= The filesystem lies on a logical volume. After lvextend the filesystem itself must be enlarged too.
? lvm-vg | What is a volume group in LVM?
+ A pool of space made of one or more physical volumes
- A set of users who may mount a volume
- A list of filesystems in /etc/fstab
- A mirror of two logical volumes
= Physical volumes put their space into the group, and logical volumes are cut from it.
? esp-mount | Where is the EFI System Partition normally mounted on Linux? Type the full path.
> /boot/efi || /boot/efi/
= The boot loader files are below /boot/efi/EFI. The partition has a FAT filesystem.
? home-separate | What is the main benefit of a separate /home partition?
+ The system can be installed again without touching the files of the users
- Users can log in when the root filesystem is broken
- Files in /home are encrypted
- Programs start faster
= It also stops users from filling the root filesystem.

# 102.2
? grub-defaults | Which file do you edit to change the timeout and the kernel options of GRUB 2?
+ /etc/default/grub
- /boot/grub/grub.cfg
- /etc/grub.conf
- /boot/grub/menu.lst
= grub.cfg is generated and your changes would be lost. After you edit /etc/default/grub, run grub-mkconfig or update-grub.
? grub-timeout | Which setting in /etc/default/grub controls how many seconds the menu waits?
> GRUB_TIMEOUT
= GRUB_TIMEOUT=5 waits five seconds, 0 boots at once and -1 waits for ever.
? grub-custom | You want to add your own entry to the GRUB 2 menu, and it must survive the next grub-mkconfig. Which file?
+ /etc/grub.d/40_custom
- /boot/grub/grub.cfg
- /etc/default/custom
- /boot/grub/menu.lst
= grub-mkconfig runs the scripts in /etc/grub.d in order. 40_custom is made for your own entries.
? grub-part | How does GRUB 2 name the first partition of the first disk with an MBR?
+ (hd0,msdos1)
- (hd1,msdos0)
- (hd0,0)
- (sda,1)
= GRUB 2 counts disks from 0 and partitions from 1. GRUB Legacy called the same partition (hd0,0).
? grub-cmdline | Which setting in /etc/default/grub gives options to every normal and recovery entry?
+ GRUB_CMDLINE_LINUX
- GRUB_DEFAULT
- GRUB_TERMINAL
- GRUB_KERNEL_ARGS
= GRUB_CMDLINE_LINUX_DEFAULT is used only for normal entries. GRUB_DEFAULT chooses the entry that starts by itself.
? grub-install | What does the command grub-install /dev/sda do?
+ It installs GRUB on the disk
- It copies a new kernel to /boot
- It creates the menu file grub.cfg
- It formats the boot partition
= The menu file is written by grub-mkconfig. Both steps are needed for a new boot disk.

# 102.3
? ld-path | Which environment variable adds directories to the search path for shared libraries?
> LD_LIBRARY_PATH
= It is handy for tests. For a permanent change, add the directory to /etc/ld.so.conf.d/ and run ldconfig.
? so-cache | What must you do after you add a directory to /etc/ld.so.conf?
+ Run ldconfig
- Run ldd on the directory
- Restart the system
- Run depmod -a
= ldconfig builds the cache /etc/ld.so.cache again. The dynamic linker looks in the cache, not in the configuration file.
? static-lib | What is true about a statically linked program?
+ It contains a copy of the library code it uses
- It needs its libraries in /lib at every start
- It cannot be started by root
- It is smaller than a dynamically linked one
= It runs without the shared libraries, but it is bigger, and a fix in the library reaches it only when it is built again.

# 102.4
? sources-list | Which file or directory tells APT where to get packages?
+ /etc/apt/sources.list
- /etc/dpkg/origins
- /var/cache/apt/archives
- /etc/apt/packages.conf
= More files can lie in /etc/apt/sources.list.d/. /var/cache/apt/archives keeps the packages that were downloaded.
? dpkg-install | Type the full command that installs the local file tool.deb with dpkg. Use the short option.
> dpkg -i tool.deb || sudo dpkg -i tool.deb || dpkg -i ./tool.deb || sudo dpkg -i ./tool.deb
= dpkg installs a file but does not fetch what it depends on. apt-get install -f can repair that afterwards.
? apt-update | What does apt-get update do?
+ It downloads new package lists
- It installs newer versions of all packages
- It moves the system to the next release
- It removes packages that are not needed
= apt-get upgrade installs the newer versions. Run update first, or upgrade works with old lists.
? dpkg-content | Which command lists the files that the installed package cron put on the system?
+ dpkg -L cron
- dpkg -S cron
- dpkg -l cron
- dpkg -c cron
= -L lists the files of an installed package. -S goes from a file to its package, -l shows one line about the package and -c reads a .deb file.
? deb-info | You downloaded tool.deb. Which command shows its version and dependencies before you install it?
+ dpkg -I tool.deb
- dpkg -s tool.deb
- dpkg -L tool.deb
- dpkg -r tool.deb
= -I (--info) reads the package file. -s and -L work with the names of installed packages.
? apt-cache-show | Which command finds packages that have the word editor in their name or description?
+ apt-cache search editor
- apt-get find editor
- dpkg -l editor
- apt-file show editor
= apt-cache search looks through the package lists. apt search does the same.
? dist-upgrade | What may apt-get dist-upgrade do that apt-get upgrade does not?
+ Remove installed packages
- Install security updates
- Use the package lists
- Restart the system
= upgrade never removes a package. dist-upgrade (full-upgrade in apt) may add and remove packages to solve changed dependencies.
? apt-file | You need the program nslookup, but do not know the package. Which tool searches the files of packages that are NOT installed?
+ apt-file
- dpkg-query
- dpkg-reconfigure
- apt-mark
= apt-file search nslookup looks in the lists of the repositories. dpkg -S knows only installed packages.
? apt-clean | The disk is almost full. Which command deletes the downloaded .deb files?
+ apt-get clean
- apt-get remove
- apt-get autoremove
- dpkg --purge
= clean empties /var/cache/apt/archives. autoremove removes packages that were installed only as dependencies and are no longer needed.
? deb-remove-two | Which two commands remove the package vsftpd together with its configuration files? (Choose two.)
+ apt-get purge vsftpd
+ dpkg -P vsftpd
- apt-get remove vsftpd
- dpkg -r vsftpd
= remove and -r keep the configuration files, so that a later installation finds them again.

# 102.5
? rpm-install | Which rpm options install a new package or upgrade an old version, with a progress bar and names?
+ -Uvh
- -qvh
- -Vvh
- -evh
= -U upgrades or installs, -i only installs, -e removes, -q asks and -V verifies. -v and -h give more output.
? rpm-list-all | Type the full command that lists all installed RPM packages. Use short options.
> rpm -qa || rpm -q -a || rpm -aq || sudo rpm -qa
= -q asks the RPM database and -a means all packages. rpm -qa | grep ssh narrows the list.
? rpm-files | Which command lists the files of the installed package bash?
+ rpm -ql bash
- rpm -qf bash
- rpm -qi bash
- rpm -qR bash
= -ql lists files, -qf finds the package of a file, -qi shows information and -qR the requirements.
? rpm-config | Which command lists only the configuration files of the installed package openssh-server?
+ rpm -qc openssh-server
- rpm -qd openssh-server
- rpm -qs openssh-server
- rpm -qp openssh-server
= -qc is for configuration files and -qd for documentation.
? yum-repo-dir | Where do the repository files of YUM and DNF lie?
+ /etc/yum.repos.d/
- /etc/rpm/repos/
- /var/lib/rpm/
- /etc/yum/sources.list
= Each .repo file has sections with a name, a baseurl or mirrorlist and enabled=1 or 0.
? rpm2cpio | What does rpm2cpio tool.rpm write to standard output?
+ The files of the package as a cpio archive
- A list of the dependencies
- The checksum of the package
- The package in the .deb format
= rpm2cpio tool.rpm | cpio -idmv unpacks the files without installing them. alien converts between package formats.
? rpm-remove | Which command removes the installed package telnet?
+ rpm -e telnet
- rpm -r telnet
- rpm -d telnet
- rpm -F telnet
= -e means erase. rpm refuses when other packages depend on it.
? zypper-install | Which command installs the package vim on openSUSE?
+ zypper install vim
- zypper get vim
- zypper -i vim
- zypper -U vim
= zypper in is the short form. zypper se searches and zypper rm removes. YaST can install from the shell too: yast -i vim.
? yum-local | What does yum do that rpm alone does not?
+ It fetches missing dependencies from repositories
- It installs packages in the RPM format
- It can remove packages
- It uses the RPM database
= rpm only tells you what is missing. yum and dnf find and install it.
? rpm-owner-two | Which two commands name the package that the file /etc/hosts belongs to? (Choose two.)
+ rpm -qf /etc/hosts
+ dnf provides /etc/hosts
- rpm -ql hosts
- dnf info hosts
= rpm looks only at installed packages. dnf provides (or yum provides) also searches the repositories.

# 102.6
? guest-agent | A virtual machine has slow disk and network access. What usually helps most?
+ Paravirtualized drivers such as virtio in the guest
- A larger swap partition in the guest
- A second graphics card
- A longer GRUB timeout
= A paravirtualized guest knows that it is virtual and talks to the hypervisor directly, without emulated hardware.
? cloud-init | What is cloud-init used for?
+ To set up a virtual machine at its first boot
- To move a running machine to another host
- To compress the disk image of a machine
- To count the cost of a cloud machine
= It sets the host name, creates users, installs SSH keys and runs commands from the data that the cloud provider passes in.
? machine-id | Which file holds the ID that must be different on every clone of a systemd machine? Type the full path.
> /etc/machine-id
= An empty /etc/machine-id in the template makes systemd create a new one at the first boot. D-Bus uses the same ID.

# 103.1
? echo-single | The variable x has the value 5. What does echo '$x' print?
+ $x
- 5
- x
- '$x'
= Single quotes protect every character. With double quotes, the shell would print 5.
? unset | Which command removes the variable NAME from the shell?
+ unset NAME
- NAME=
- export -n NAME
- env -u NAME
= NAME= leaves an empty variable. export -n only takes it out of the environment, and env -u works for one command only.
? env-vs-set | Which command shows the shell variables that are NOT exported, together with the exported ones?
+ set
- env
- printenv
- export
= set shows all variables of the shell. env, printenv and export show only the environment.
? type-builtin | How do you find out whether cd is a program or a part of the shell?
+ type cd
- which -s cd
- file cd
- ls -l cd
= type names aliases, functions, builtins and files. which looks only for files in PATH.
? histfile | In which file does Bash save the history of a user by default? Give the name of the file only.
> .bash_history || ~/.bash_history
= The variable HISTFILE names it. Bash writes it when the shell ends.
? history-n | history shows line 214 as "systemctl restart cron". How do you run it again?
+ !214
- !-214
- $214
- history 214
= !n runs line n. !-2 runs the last line but one, and history 214 only shows 214 lines.
? uname-r | Which option makes uname print the release of the running kernel?
+ -r
- -m
- -n
- -o
= -m prints the machine type, -n the host name and -a all of them.
? man-five | How do you open the manual page about the FORMAT of the file /etc/passwd, not about the command?
+ man 5 passwd
- man 1 passwd
- man -k passwd
- man -f passwd
= Section 5 describes files. man -k searches, and man -f shows one line for each section.
? path-echo | Which command prints the list of directories that the shell searches for programs?
+ echo $PATH
- echo PATH
- set PATH
- which PATH
= PATH holds directories separated by colons. Without the $ sign, echo prints only the word.
? semicolon | What is the difference between "a; b" and "a && b"?
+ With &&, b runs only when a succeeds
- With ;, both run at the same time
- With &&, b gets the output of a
- With ;, b runs only when a fails
= && looks at the exit status of a. ; runs b in any case, and || runs b only after a failure.
? backslash | Which command creates one file with the name "my file"?
+ touch my\ file
- touch my file
- touch my/file
- touch (my file)
= The backslash takes away the special meaning of the space. Quotes do the same.
? env-one | You want to run the script report with the variable MODE=test for this one run only. What do you type?
+ MODE=test ./report
- MODE=test; ./report
- set MODE=test ./report
- ./report MODE=test
= An assignment in front of a command goes only into the environment of that command. After a semicolon, the variable is set in the shell but not exported.
? quote-two | The variable f holds the text "my file". Which two commands print my file, exactly as it is stored? (Choose two.)
+ echo "$f"
+ printf '%s\n' "$f"
- echo '$f'
- echo \$f
= Single quotes and the backslash protect the $ sign, so these two commands print $f.

# 103.2
? wc-lines | Type the full command that prints the number of lines of the file log.txt. Use the short option.
> wc -l log.txt || wc -l < log.txt || cat log.txt | wc -l
= wc counts lines with -l, words with -w and bytes with -c.
? tail-follow | Which command shows new lines of /var/log/syslog as they are written?
+ tail -f /var/log/syslog
- head -f /var/log/syslog
- tail -n 0 /var/log/syslog
- cat -n /var/log/syslog
= -f follows the file. tail -F also notices when logrotate replaces the file.
? cut-fields | Which command prints the names and the shells (fields 1 and 7) from /etc/passwd?
+ cut -d: -f1,7 /etc/passwd
- cut -f: -d1,7 /etc/passwd
- cut -c1,7 /etc/passwd
- paste -d: -f1,7 /etc/passwd
= -d sets the separator and -f the fields. -c would cut single characters.
? sed-replace | Which command prints conf with every "http" on every line changed to "https"?
+ sed 's/http/https/g' conf
- sed 's/http/https/' conf
- sed 'g/http/https/' conf
- tr http https conf
= Without g, only the first match on each line changes. tr works on single characters, not on words.
? od-use | Which tool shows the bytes of a file in octal or hexadecimal form?
+ od
- nl
- pr
- fmt
= od -x shows hexadecimal and od -c characters. nl numbers lines.
? sort-numeric | sort prints 10 before 9. Which option puts numbers in the right order?
+ -n
- -r
- -u
- -k
= Without -n, sort compares characters. -r reverses the order, -u drops equal lines and -k chooses a column.

# 103.3
? cp-preserve | Which cp option copies directories and keeps owner, mode and times?
+ -a
- -r
- -i
- -u
= -a is the archive mode. -r copies directories, but new files get the current time.
? mkdir-parents | Which command creates /srv/a/b/c when /srv/a does not exist yet?
+ mkdir -p /srv/a/b/c
- mkdir -r /srv/a/b/c
- mkdir -m /srv/a/b/c
- mkdir /srv/a /srv/a/b/c
= -p creates the missing directories above it, and does not complain when they exist.
? glob-question | A directory has the files a1, a2, a10 and b1. Which files does ls a? show?
+ a1 and a2
- a1, a2 and a10
- a10 only
- all four files
= The question mark stands for exactly one character. The star would stand for any number of characters.
? glob-range | Which pattern matches file1, file2 and file3, but not file4?
+ file[1-3]
- file{1-3}
- file(1-3)
- file[!1-3]
= Square brackets stand for one character from a set. [!1-3] matches every other character.
? find-name | Which command finds all files below /etc whose names end in .conf?
+ find /etc -name '*.conf'
- find /etc '*.conf'
- find -name /etc/*.conf
- locate -d /etc .conf
= The quotes keep the shell from expanding the star before find sees it.
? find-mtime | Which find test matches files that were changed less than 24 hours ago?
+ -mtime 0
- -mtime +1
- -atime 1
- -newer 1d
= find counts full days, so 0 means less than one day. +1 means at least two full days.
? tar-list | Type the full command that lists the contents of backup.tar, without unpacking it. Use short options and no v.
> tar -tf backup.tar || tar tf backup.tar || tar -t -f backup.tar
= t lists, x extracts and c creates. f must be followed by the name of the archive.
? tar-xz | Which command creates an archive that is compressed with xz?
+ tar -cJf a.tar.xz dir
- tar -czf a.tar.xz dir
- tar -cjf a.tar.xz dir
- tar -cxf a.tar.xz dir
= J is xz, j is bzip2 and z is gzip.
? gunzip | Which command restores the file notes from notes.gz?
+ gunzip notes.gz
- gzip -l notes.gz
- zcat -d notes
- bunzip2 notes.gz
= gzip -d does the same. gzip -l only shows the sizes.
? file-type | A file has no ending. Which command tells you whether it is a text, an image or a program?
+ file
- stat
- type
- touch
= file looks at the content. stat shows size, times and mode.
? rm-dir | Which command deletes the directory old, but only when it is empty?
+ rmdir old
- rm -r old
- rm -f old
- unlink old
= rmdir refuses when something is left inside. rm -r deletes the directory with its content.
? cpio-copy | Which command writes the files named on standard input into an archive on standard output?
+ cpio -o
- cpio -i
- tar -x
- dd if=-
= cpio -o makes an archive and cpio -i unpacks one. find . | cpio -o > a.cpio is a typical use.
? unpack-two | Which two commands unpack web.tar.gz? (Choose two.)
+ tar -xzf web.tar.gz
+ gunzip -c web.tar.gz | tar -xf -
- tar -czf web.tar.gz
- tar -tzf web.tar.gz
= t only lists the files. GNU tar also finds the compression by itself: tar -xf web.tar.gz.

# 103.4
? stderr-file | How do you send only the error messages of make to the file err.log?
+ make 2> err.log
- make > err.log
- make 1> err.log
- make < err.log
= Channel 2 is standard error, 1 is standard output and 0 is standard input.
? both-file | Which line writes the output AND the errors of make to all.log?
+ make > all.log 2>&1
- make 2>&1 > all.log
- make > all.log < 2
- make 2> all.log
= The shell reads redirections from left to right. In "2>&1 > all.log" the errors still go to the old place, the screen.
? devnull | What happens to data that is written to /dev/null?
+ It is thrown away
- It is written to the system log
- It is kept until the next restart
- It is printed on the console
= command > /dev/null 2>&1 is the usual way to make a command silent.
? pipe-meaning | What does the pipe in "a | b" do?
+ It connects the output of a with the input of b
- It runs b only when a has ended well
- It writes the output of a to the file b
- It gives the errors of a to b as arguments
= Only standard output goes through the pipe. To send the errors as well, write 2>&1 | or |& in Bash.
? tee-append | You want to see the output of a command and ADD it to log.txt. What comes after the pipe?
+ tee -a log.txt
- tee log.txt
- cat >> log.txt
- tee > log.txt
= Without -a, tee overwrites the file. cat >> writes to the file, but shows nothing.
? xargs-use | What does xargs do with the words it reads from standard input?
+ It uses them as arguments for a command
- It sorts them and removes doubles
- It writes them to a temporary file
- It runs each of them as a command in the background
= find . -name '*.bak' | xargs rm hands the names to rm. Many commands do not read names from standard input themselves.
? xargs-null | File names may have spaces. Which pair is safe?
+ find -print0 with xargs -0
- find -print with xargs -n 1
- find -ls with xargs -s
- find -name with xargs -r
= Both use the null byte as the separator, which cannot be part of a file name.
? append-sign | Which operator adds the output of a command to the end of a file? Type the operator only.
> >>
= One > sign empties the file first. Two add to it.
? here-string | Which line gives the word hello to the standard input of tr in Bash?
+ tr a-z A-Z <<< hello
- tr a-z A-Z << hello
- tr a-z A-Z < hello
- tr a-z A-Z | hello
= <<< passes a string, << starts a here document that ends at the word hello, and < opens a file with that name.
? noclobber | A file exists and you type "date > file". What happens in Bash with its default settings?
+ The old content is lost
- Bash asks before it overwrites the file
- The date is added at the end
- The command fails
= The shell empties the file before the command starts. set -o noclobber makes Bash refuse.
? stdin-file | Which operator makes a command read its standard input from a file? Type the operator only.
> < || 0<
= sort < names.txt reads the file through standard input. sort then does not know the name of the file.
? command-sub | What does echo "Today is $(date +%A)" do?
+ It prints the weekday that date returns
- It prints the text $(date +%A)
- It starts date in the background
- It writes the day into a file
= The shell runs the command in $( ) and puts its output in that place, also inside double quotes.

# 103.5
? kill-default | Which signal does kill send when you give no signal?
+ SIGTERM (15)
- SIGKILL (9)
- SIGHUP (1)
- SIGINT (2)
= SIGTERM asks the process to end, so that it can save its work. SIGKILL cannot be caught.
? ctrl-z | What does Ctrl+Z do to the program in the foreground?
+ It stops it, so that it can go on later
- It ends it at once
- It moves it to another terminal
- It undoes the last input
= The job is stopped. fg continues it in the foreground and bg in the background.
? jobs-cmd | Type the command that lists the background jobs of the current shell. (Command only.)
> jobs
= Each job has a number for fg %1, bg %1 or kill %1. ps shows processes of other shells too.
? uptime-load | What do the three numbers of the load average in uptime stand for?
+ The last 1, 5 and 15 minutes
- User, system and idle time
- The three busiest processes
- Today, yesterday and last week
= Compare them with the number of processors. A load of 4 on four processors means that they are all busy.
? free-mem | Which command shows how much memory and swap is free, in units that people can read?
+ free -h
- df -h
- du -h
- vmstat -d
= df shows disk space and du the size of directories.
? pgrep-user | Which command prints the PIDs of all processes of the user ana?
+ pgrep -u ana
- pidof ana
- kill -u ana
- ps -p ana
= pgrep searches by name, user and more. pkill takes the same options and sends a signal.
? killall-name | Which command sends SIGTERM to every process with the name httpd?
+ killall httpd
- kill httpd
- killall -l httpd
- fuser httpd
= kill needs PIDs. killall and pkill work with names.
? screen-detach | Which keys detach you from a screen session with the default settings, and leave the programs running?
+ Ctrl+A, then d
- Ctrl+B, then d
- Ctrl+C
- Ctrl+D
= tmux uses Ctrl+B, then d. screen -r and tmux attach bring you back.
? tmux-list | Which command shows the running tmux sessions?
+ tmux ls
- tmux -r
- screen -ls
- tmux show
= tmux ls is short for list-sessions. screen -ls does the same for screen.
? ps-all | Which command shows every process on the system with its owner?
+ ps aux
- ps
- jobs -l
- ps T
= ps alone and ps T show only processes of your terminal. ps -ef gives a similar full list.
? watch-cmd | You want to see the output of df -h again every five seconds. What do you type?
+ watch -n 5 df -h
- repeat 5 df -h
- df -h --watch 5
- tail -n 5 df -h
= watch runs a command again and again and shows the result on the full screen. The default is two seconds.
? nohup-out | A program is started with nohup and no redirection. Where does its output go?
+ To the file nohup.out
- To /dev/null
- To the system log
- To the mailbox of root
= nohup makes the program ignore SIGHUP, so it goes on after the terminal is closed.
? hup-two | Which two of these keep a program running after you log out? (Choose two.)
+ Starting it with nohup and & at the end
+ Starting it inside tmux and detaching
- Stopping it with Ctrl+Z
- Starting it with nice -n 19
= nice changes only the priority. A stopped job does no work and is normally ended at logout.

# 103.6
? nice-default | What nice value does a program get when you start it normally from the shell?
+ 0
- 10
- 19
- -20
= The new process takes the value of the shell, which is normally 0. nice without a number adds 10.
? nice-range | Which nice value gives a process the LOWEST priority? Type the number.
> 19 || +19
= The range goes from -20 (first in line) to 19 (last in line).
? nice-root | Who may start a program with nice -n -5?
+ Only root
- Every user
- Only the owner of the file
- Members of the group users
= Normal users can only make their programs nicer. Negative values need root.
? renice-cmd | The process 812 is running. Which command sets its nice value to 5?
+ renice -n 5 -p 812
- nice -n 5 812
- nice -p 812 5
- kill -5 812
= nice starts a new program. renice changes one that is running. kill -5 would send signal 5.
? top-ni | In top, which column shows the nice value?
+ NI
- PR
- RES
- S
= PR is the priority that the kernel uses, RES the memory in RAM and S the state.
? top-renice | Which key in top changes the nice value of a process?
+ r
- n
- k
- q
= top asks for the PID and the new value. k sends a signal, and q quits.

# 103.7
? regex-start | Which regular expression finds lines that begin with the word Error?
+ ^Error
- Error^
- $Error
- *Error
= ^ is the start of the line and $ the end.
? regex-dot | What does the dot mean in a regular expression?
+ Exactly one character of any kind
- Any number of characters
- The end of the line
- A plain dot
= A plain dot is written \. or [.]. Any number of characters is .* together.
? grep-invert | Which grep option prints the lines that do NOT match?
+ -v
- -i
- -n
- -c
= -i ignores upper and lower case, -n shows line numbers and -c counts the lines.
? grep-recursive | Type the grep option (short form) that searches all files below a directory.
> -r || -R
= grep -r ssh /etc searches every file below /etc. -l prints only the names of the files.
? regex-class | Which lines does grep '[^0-9]' file print?
+ Lines with at least one character that is not a digit
- Lines that start with a digit
- Lines without any digit
- Lines with only digits
= Inside the brackets, ^ turns the set around. A line such as a1 matches too, because of the letter a.
? sed-delete | Which command prints the file without its empty lines?
+ sed '/^$/d' file
- sed 's/^$//' file
- sed '/$^/p' file
- grep '^$' file
= ^$ is a line with nothing between start and end, and d deletes it. s/^$// leaves the empty line as it is.
? ere-plus | Which command finds one or more digits, with + used as an operator?
+ grep -E '[0-9]+' file
- grep '[0-9]+' file
- grep -F '[0-9]+' file
- grep -v '[0-9]+' file
= In a basic expression, + is a plain character. -E switches to extended expressions, and -F looks for fixed text.
? grep-count | How do you print only the NUMBER of lines in access.log that contain 404?
+ grep -c 404 access.log
- grep -n 404 access.log
- grep -l 404 access.log
- grep -o 404 access.log
= -c counts lines. -n numbers them, -l prints file names and -o prints only the matching parts.
? regex-optional | Which extended regular expression matches both color and colour, and nothing else?
+ ^colou?r$
- ^colou*r$
- ^colo[u]r$
- ^colou+r$
= ? means zero or one. The star would also allow colouur, and + needs at least one u.
? regex-tools-two | Which two commands use extended regular expressions? (Choose two.)
+ grep -E
+ sed -E
- grep -F
- grep -i
= egrep is an old name for grep -E. grep -F looks for fixed text.

# 103.8
? vi-save | What do you type in vi's command mode to save the file and quit?
+ :wq
- :q!
- :w!
- :e!
= ZZ and :x do the same. :q! quits without saving.
? vi-insert | Which key in vi starts insert mode BEFORE the cursor?
+ i
- a
- o
- x
= a inserts after the cursor, o opens a new line below and x deletes a character.
? vi-delete-line | What do you type in vi to delete three lines, starting with the current one?
> 3dd || d3d || d2j
= dd deletes one line. A number in front repeats the command. p puts the lines back.
? vi-yank | Which keys copy the current line in vi, without deleting it?
+ yy
- cc
- dd
- pp
= y means yank. p puts the copied line below the current one. cc deletes the line and starts insert mode.
? vi-search | How do you search for the word port forwards in vi?
+ /port
- ?port
- :port
- fport
= ? searches backwards. n goes to the next match and N to the one before.
? vi-end | Which key goes to the last line of the file in vi?
+ G
- g
- $
- L
= $ goes to the end of the line, and L to the last line of the screen. 5G goes to line 5.
? vi-undo | Which key undoes the last change in vi?
+ u
- z
- r
- U!
= In vim, Ctrl+R does the change again. r replaces one character.
? vi-left | Which keys move the cursor left, down, up and right in vi?
+ h, j, k, l
- a, s, d, f
- w, a, s, d
- j, k, l, h
= h is left, j is down, k is up and l is right.
? vi-editor-var | A tool always opens nano. Which variable makes most tools open another editor? Type its name.
> EDITOR || VISUAL
= export EDITOR=vi in ~/.bashrc keeps the setting. Many tools read VISUAL first.

# 104.1
? fdisk-type | Which partition type (hex code) does an MBR Linux swap partition have?
+ 82
- 83
- 8e
- ef
= 83 is a Linux filesystem, 8e Linux LVM and ef an EFI System Partition.
? mkfs-xfs | Type the command that creates an XFS filesystem. (Command only, without device.)
> mkfs.xfs || mkfs -t xfs
= mkfs -t xfs calls mkfs.xfs. The old content of the partition is lost.
? swap-activate | You created a swap partition with mkswap. Which command starts to use it?
+ swapon
- mount -t swap
- mkswap -a
- sync
= swapon /dev/sdb2 activates it now. A line in /etc/fstab does it at every boot.
? parted-diff | What is a difference between parted and fdisk?
+ parted writes changes at once
- parted works only with MBR
- fdisk works only with USB disks
- fdisk cannot delete partitions
= fdisk keeps the changes in memory until you type w. In parted, each command takes effect immediately.
? fat-use | A USB stick must work on Linux, Windows and cameras, with files below 4 GB. Which filesystem fits best?
+ VFAT
- ext4
- XFS
- Btrfs
= FAT is read almost everywhere. For files above 4 GB, use exFAT.
? extended-part | Why do MBR disks have extended partitions?
+ To have more than four partitions
- To have partitions larger than 2 TB
- To store the boot loader
- To encrypt a partition
= An MBR has room for four primary partitions. One of them can be an extended partition that holds logical ones, which start at number 5.

# 104.2
? df-inodes | "No space left on device", but df -h shows free space. Which command checks the likely cause?
+ df -i
- du -sh
- free -h
- fsck -N
= A filesystem can run out of inodes when it holds very many small files.
? du-depth | Which command shows the size of /var and of each directory directly below it, and no deeper?
+ du -h --max-depth=1 /var
- du -hs /var
- df -h /var
- du -ha /var
= -s gives only one total, and -a lists every file. -d 1 is the short form.
? fsck-auto | Which column in /etc/fstab decides whether fsck checks a filesystem at boot?
+ The sixth
- The first
- The fourth
- The fifth
= 1 is for the root filesystem, 2 for others and 0 for no check. The fifth column belongs to dump.
? e2fsck-force | The ext4 filesystem on /dev/sdb1 is marked clean and not mounted. How do you check it anyway?
+ e2fsck -f /dev/sdb1
- e2fsck -n /dev/sdb1
- tune2fs -f /dev/sdb1
- mount -o check /dev/sdb1
= e2fsck normally skips a clean filesystem. -f forces the check.
? xfs-tools | Which command repairs an XFS filesystem?
> xfs_repair
= fsck.xfs does nothing. xfs_repair needs an unmounted filesystem.
? tune2fs-list | Which command shows the settings of an ext4 filesystem, such as the mount count and the features?
+ tune2fs -l
- mkfs.ext4 -n
- e2label
- blkid -s
= dumpe2fs -h shows about the same. e2label only reads or changes the label.

# 104.3
? fstab-order | In which order do the first four fields of an /etc/fstab line stand?
+ Device, mount point, type, options
- Mount point, device, options, type
- Device, type, mount point, options
- Type, device, mount point, options
= Then come the fields for dump and for the order of fsck.
? mount-all | You added a line to /etc/fstab. Which command mounts everything in the file that is not mounted yet?
+ mount -a
- mount -r
- mount -l
- mount --fstab
= A mistake in the file shows up now and not at the next boot. Entries with noauto are left out.
? uuid-find | Which command shows the UUID of the filesystem on /dev/sda2?
+ blkid /dev/sda2
- fdisk -l /dev/sda2
- uuidgen /dev/sda2
- mount /dev/sda2
= lsblk -f shows it too. uuidgen makes a new random UUID.
? noauto | What does the option noauto in /etc/fstab do?
+ The filesystem is not mounted at boot
- The filesystem cannot be mounted by hand
- The filesystem type is not detected
- The filesystem is mounted read-only
= mount /mnt/usb still works with the line. This is typical for removable media.
? remount-rw | The root filesystem is mounted read-only. Which command makes it writable without a restart?
+ mount -o remount,rw /
- mount -w -a /
- umount / and mount /
- fsck -w /
= remount changes the options of a mounted filesystem. The root filesystem cannot be unmounted while it is in use.
? umount-word | Type the command that unmounts a filesystem. (Command only.)
> umount
= The name has no n after the u. It takes the device or the mount point.
? proc-mounts | Which file shows what the kernel has mounted now?
+ /proc/mounts
- /etc/fstab
- /etc/mtab.conf
- /var/run/fstab
= /etc/fstab says what should be mounted. The command mount without arguments also shows what is mounted.
? lsblk-use | What does lsblk show?
+ Block devices with their partitions and mount points
- All open files on a filesystem
- Free inodes of each filesystem
- The blocks of a single file
= It prints a tree, such as sda with sda1 and sda2. lsof lists open files.
? systemd-mount | You write a systemd mount unit for the mount point /srv/data. What must its file name be?
+ srv-data.mount
- data.mount
- /srv/data.mount
- srv_data.mount
= systemd builds the name from the path: the first slash goes away and the others become dashes.
? mount-id-two | Which two forms in the first field of /etc/fstab still work when the disk gets another device name? (Choose two.)
+ UUID=...
+ LABEL=...
- /dev/sdb1
- sdb1
= Names such as /dev/sdb1 can change when disks are added. blkid shows the UUID and the label.

# 104.5
? chmod-755 | Which rights does mode 755 give?
+ rwxr-xr-x
- rw-r--r--
- rwxrwxr-x
- rwx--x--x
= 7 is rwx, 5 is r-x, 4 is r-- and 1 is --x. The digits stand for owner, group and others.
? umask-022 | The umask is 022. Which mode does a new ordinary file get? Type three digits.
> 644 || 0644
= New files start from 666 and directories from 777. The umask takes away the write bit of group and others.
? sticky-tmp | Why does /tmp have the sticky bit?
+ So that users cannot delete the files of others
- So that files stay after a restart
- So that all files belong to root
- So that programs in it run faster
= Everybody may write in /tmp. With the sticky bit (mode 1777), only the owner of a file, the owner of the directory or root can delete it.
? chgrp-cmd | Type the command that changes only the group of a file. (Command only.)
> chgrp
= chown :web file does the same as chgrp web file.
? sgid-dir | A directory has the mode 2775 and the group web. Which group do new files in it get?
+ web
- The main group of the user who creates them
- root
- users
= SGID on a directory passes its group on to new files, so that a team can share them.
? chmod-letters | Which command takes the write right away from group and others, and changes nothing else?
+ chmod go-w file
- chmod go=w file
- chmod a-w file
- chmod o-w file
= g and o are named, and - removes a right. a-w would take it from the owner as well.
? suid-number | Which octal number stands for the SUID bit?
+ 4000
- 2000
- 1000
- 0777
= 2000 is SGID and 1000 the sticky bit. chmod 4755 sets SUID together with rwxr-xr-x.
? dir-x | What does the execute bit on a directory allow?
+ To enter it and reach the files inside
- To list the names in it
- To delete the directory
- To run all files inside
= Listing the names needs r. Creating and deleting files needs w and x together.
? capital-s | ls -l shows -rwSr--r--. What does the capital S tell you?
+ SUID is set, but the owner has no execute right
- SGID and SUID are both set
- The file is a socket
- The sticky bit is set
= A small s means that the x below it is set too. A socket has an s as the very first character.
? chmod-two | The file run.sh has the mode 644. Which two commands give it the mode 755? (Choose two.)
+ chmod 755 run.sh
+ chmod a+x run.sh
- chmod u+x run.sh
- chmod 557 run.sh
= u+x would give 744.

# 104.6
? ln-s-order | Which command creates the symbolic link /usr/local/bin/app that points to /opt/app/run?
+ ln -s /opt/app/run /usr/local/bin/app
- ln -s /usr/local/bin/app /opt/app/run
- ln /opt/app/run /usr/local/bin/app
- link -s /opt/app/run /usr/local/bin/app
= First the target, then the new name, just as with cp.
? hard-inode | Two names are hard links to the same file. What do they share?
+ The inode
- Only the name
- Only the directory
- Nothing after the first change
= A change through one name is seen through the other, because it is the same file. ls -i shows the inode number.
? delete-target | You delete the file that a symbolic link points to. What happens?
+ The link stays, but it is broken
- The link is deleted too
- The link turns into a copy of the file
- The file stays until the link is deleted
= A symbolic link stores only a path. With a hard link, the data would still be there.
? link-count | In "-rw-r--r-- 3 ana users 120 notes", what does the 3 mean?
+ The file has three hard links
- The file has three owners
- The file was changed three times
- Three processes use the file
= The data is freed when the count is 0 and no process has the file open.
? ls-link | Which letter does ls -l show as the first character of a symbolic link?
> l
= d is a directory, - an ordinary file, b a block device and c a character device.
? find-samefile | How do you find all names of the file with the inode number 4711 on one filesystem?
+ find / -xdev -inum 4711
- find / -links 4711
- ls -l 4711
- stat -i 4711
= Inode numbers count only inside one filesystem, so -xdev keeps find from entering others.

# 104.7
? which-cmd | Which command prints the full path of the program that runs when you type vim?
+ which vim
- locate vim
- find vim
- file vim
= which searches the directories in PATH. locate would show every file with vim in its path.
? fhs-etc | What belongs in /etc according to the FHS?
+ Configuration files of this machine
- Programs for all users
- Log files
- Temporary files
= /usr/bin holds programs, /var/log logs and /tmp temporary files.
? fhs-var | Which directory is for data that changes all the time, such as logs, mail and print queues?
> /var || /var/
= var stands for variable. /usr, on the other hand, can be mounted read-only.
? fhs-opt | A vendor delivers a large program in one directory of its own. Where does the FHS put it?
+ /opt
- /srv
- /bin
- /media
= /srv is for data that the server offers, and /media for removable media.
? locate-old | locate shows a file that was deleted an hour ago. Why?
+ locate reads a database that is not up to date
- locate reads the trash of the user
- Deleted files keep their inode for one day
- locate finds only hard links
= updatedb renews the database, often once a day. find looks at the real filesystem.
? updatedb-conf | Which file says which directories updatedb skips? Type the full path.
> /etc/updatedb.conf
= PRUNEPATHS lists directories and PRUNEFS filesystem types that are left out.
`];
