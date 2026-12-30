#!/bin/sh
# Runs once inside a distro's cloud image while it still has a network. $1 is the directory with the rack's files.
set -e
from=$1; . /etc/os-release
export DEBIAN_FRONTEND=noninteractive
case "$ID $ID_LIKE" in
  *suse*) family=suse; zypper -n -q in --no-recommends perl lsof cronie man vim less openssl curl psmisc chrony iputils iproute2 sudo openssh tar e2fsprogs ;;
  *rhel*|*fedora*) family=rhel; dnf -y -q install perl-interpreter perl-POSIX perl-Socket perl-IO lsof cronie man-db vim-enhanced less openssl curl psmisc chrony iputils iproute sudo openssh-server tar e2fsprogs ;;
  *) family=deb; apt-get -q update; apt-get -q -y install --no-install-recommends perl lsof cron man-db vim-tiny less openssl curl psmisc iputils-ping iproute2 sudo openssh-server ca-certificates bash-completion systemd-timesyncd ;;
esac

# From here on the only package source is the rack's own, on the disk, so that package commands work without a network.
mkdir -p /srv/rack-repo /usr/lib/rack
if [ $family = deb ]; then
  cp "$from"/deb/* /srv/rack-repo/
  rm -rf /etc/apt/sources.list.d/* /var/lib/apt/lists/*
  echo 'deb [trusted=yes] file:/srv/rack-repo ./' >/etc/apt/sources.list
  apt-get clean; apt-get -q update
  apt-get -q -y install app-worker edge-proxy queue-agent metrics-relay
else
  cp -r "$from"/rpm/* /srv/rack-repo/
  dir=/etc/yum.repos.d; [ $family = suse ] && dir=/etc/zypp/repos.d && rm -rf /etc/zypp/services.d/*
  rm -f $dir/*
  printf '[rack]\nname=Rack packages\nbaseurl=file:///srv/rack-repo\nenabled=1\ngpgcheck=0\n' >$dir/rack.repo
  if [ $family = suse ]; then zypper clean -a; zypper -n --no-gpg-checks ref; zypper -n --no-gpg-checks in app-worker edge-proxy queue-agent metrics-relay
  else dnf clean all; dnf -y -q install app-worker edge-proxy queue-agent metrics-relay; fi
fi
for x in app-worker edge-proxy queue-agent metrics-relay; do systemctl disable --now $x; done
install -m 755 "$from/rack-router" /usr/lib/rack/router
install -m 755 "$from/nightly-backup" /usr/local/bin/nightly-backup
install -m 644 "$from/rack.sh" /etc/profile.d/zz-rack.sh

# Time comes from the router at the far end of the blade's cable. Its address is known only when a shift starts.
if [ $family = deb ]; then systemctl enable systemd-timesyncd; else
  printf 'include /run/rack/time.conf\nmakestep 1 -1\ndriftfile /var/lib/chrony/drift\nrtcsync\n' >/etc/chrony.conf
  systemctl enable chronyd
fi
# Nothing may wait for a network or look for updates.
for u in systemd-networkd-wait-online.service NetworkManager-wait-online.service apt-daily.timer apt-daily-upgrade.timer unattended-upgrades.service dnf-makecache.timer man-db.timer motd-news.timer fwupd-refresh.timer e2scrub_all.timer snapd.service; do
  systemctl disable -q $u 2>/dev/null || true; systemctl mask -q $u 2>/dev/null || true
done
systemctl enable $( [ $family = deb ] && echo ssh cron || { [ $family = suse ] && echo sshd cron || echo sshd crond; } )
timedatectl set-timezone UTC
groupadd -f backup
echo "prepared for $family"
