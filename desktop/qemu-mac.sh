#!/bin/bash
# Builds a small QEMU for the Mac app: one system, no windows, no sound, only what machine.mjs uses.
# Usage: desktop/qemu-mac.sh <output directory>. Needs Xcode's tools, meson, ninja, pkgconf, glib, zstd and libslirp,
# from Homebrew or from an active conda environment.
set -euo pipefail
version=10.1.2
out=$(mkdir -p "$1" && cd "$1" && pwd); work=$(mktemp -d)
[ "$(uname -m)" = arm64 ] && target=aarch64 || target=x86_64
cd "$work"
curl -fsSL --retry 3 -o qemu.tar.xz "https://download.qemu.org/qemu-$version.tar.xz"
tar xf qemu.tar.xz; cd "qemu-$version"
./configure --target-list=$target-softmmu --prefix="$out" --without-default-features --enable-hvf --enable-tcg --enable-zstd --enable-slirp --enable-tools --enable-system --disable-docs --disable-install-blobs >configure.log 2>&1 || { tail -40 configure.log; exit 1; }
make -j"$(sysctl -n hw.ncpu)" >make.log 2>&1 || { tail -40 make.log; exit 1; }
mkdir -p "$out/lib" "$out/share"
# macOS builds give the program another name until it is signed, which happens below.
ls build/qemu-*
cp "$(ls build/qemu-system-$target-unsigned build/qemu-system-$target 2>/dev/null | head -1)" "$out/qemu-system-$target"
cp build/qemu-img "$out/"
if [ $target = x86_64 ]; then cp pc-bios/{bios-256k.bin,vgabios-stdvga.bin,kvmvapic.bin,linuxboot_dma.bin} "$out/share/"
else bunzip2 -kc pc-bios/edk2-aarch64-code.fd.bz2 >"$out/share/edk2-aarch64-code.fd"; fi
cp COPYING "$out/QEMU-LICENSE.txt"
# Every library that is not part of macOS moves next to the programs.
copy() { otool -L "$1" | awk 'NR>1{print $1}' | { grep -v '^/usr/lib\|^/System\|^@executable_path' || true; } | while read -r lib; do
  name=$(basename "$lib"); from=${lib/#@rpath/${CONDA_PREFIX:-}/lib}
  if [ ! -e "$out/lib/$name" ]; then cp -L "$from" "$out/lib/$name"; chmod u+w "$out/lib/$name"; install_name_tool -id "@executable_path/lib/$name" "$out/lib/$name"; copy "$out/lib/$name"; fi
  install_name_tool -change "$lib" "@executable_path/lib/$name" "$1"
done; }
printf '<?xml version="1.0" encoding="UTF-8"?><!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd"><plist version="1.0"><dict><key>com.apple.security.hypervisor</key><true/></dict></plist>' >"$work/hv.plist"
for f in qemu-system-$target qemu-img; do copy "$out/$f"; done
for f in "$out"/lib/*; do codesign -f -s - "$f"; done
codesign -f -s - "$out/qemu-img"; codesign -f -s - --entitlements "$work/hv.plist" "$out/qemu-system-$target"
du -sh "$out"; ls "$out" "$out/lib"; "$out/qemu-system-$target" --version; "$out/qemu-system-$target" -accel help
