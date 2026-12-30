#!/bin/bash
# Builds the rack's four services as real packages, for both package families. Usage: desktop/packages.sh <output directory>
# Next to that directory it makes seed.iso, which a cloud image reads on its first start.
# Needs dpkg-dev, rpm, createrepo-c and genisoimage.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd); out=$(mkdir -p "$1" && cd "$1" && pwd); work=$(mktemp -d); trap 'rm -rf "$work"' EXIT
mkdir -p "$out/deb" "$out/rpm"; cp "$here"/files/* "$out/"
for name in app-worker edge-proxy queue-agent metrics-relay; do
  p=$work/$name; mkdir -p "$p/DEBIAN" "$p/usr/sbin" "$p/usr/lib/systemd/system"
  install -m 755 "$here/files/rack-service" "$p/usr/sbin/$name"
  cat > "$p/usr/lib/systemd/system/$name.service" <<U
[Unit]
Description=$name service of the rack

[Service]
ExecStart=/usr/sbin/$name
Restart=on-failure
LogsDirectory=$name
KillMode=mixed
TimeoutStopSec=10

[Install]
WantedBy=multi-user.target
U
  cat > "$work/$name.spec" <<U
Name: $name
Version: 1.4
Release: 1
Summary: $name service of the rack
License: MIT
BuildArch: noarch
AutoReqProv: no
%description
$name service of the rack.
%install
cp -r $p/usr %{buildroot}/
%files
/usr/sbin/$name
/usr/lib/systemd/system/$name.service
%post
systemctl daemon-reload >/dev/null 2>&1 || :
U
  rpmbuild --quiet -bb --define "_rpmdir $out/rpm" --define "_topdir $work/rpm" --define '_build_name_fmt %%{NAME}-%%{VERSION}-%%{RELEASE}.%%{ARCH}.rpm' "$work/$name.spec"
  printf 'Package: %s\nVersion: 1.4-1\nArchitecture: all\nMaintainer: Rack Zero <root@localhost>\nDescription: %s service of the rack\n' $name $name > "$p/DEBIAN/control"
  printf '#!/bin/sh\nset -e\nif [ -d /run/systemd/system ]; then systemctl daemon-reload; fi\n' > "$p/DEBIAN/postinst"; chmod 755 "$p/DEBIAN/postinst"
  (cd "$p" && find usr -type f -exec md5sum {} + > DEBIAN/md5sums)
  dpkg-deb --root-owner-group -Zxz -b "$p" "$out/deb" >/dev/null
done
(cd "$out/deb" && dpkg-scanpackages -m . 2>/dev/null > Packages)
createrepo_c --quiet "$out/rpm"
cp "$here/seed.yaml" "$out/user-data"; echo 'instance-id: blade' > "$out/meta-data"
genisoimage -quiet -o "$out/../seed.iso" -V cidata -J -r "$out"
