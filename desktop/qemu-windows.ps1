# Collects the parts of an installed QEMU that the Windows app needs. Usage: desktop/qemu-windows.ps1 <output directory>
param([string]$Out)
$ErrorActionPreference = 'Stop'
$from = 'C:\Program Files\qemu'
New-Item -ItemType Directory -Force "$Out\share" | Out-Null
Copy-Item "$from\qemu-system-x86_64.exe", "$from\qemu-img.exe" $Out
Copy-Item "$from\*.dll" $Out
Copy-Item "$from\COPYING*" $Out -ErrorAction SilentlyContinue
foreach ($f in 'bios-256k.bin', 'vgabios-stdvga.bin', 'kvmvapic.bin', 'linuxboot_dma.bin') { Copy-Item "$from\share\$f" "$Out\share" }
& "$Out\qemu-system-x86_64.exe" --version
'{0:N0} MB' -f ((Get-ChildItem $Out -Recurse | Measure-Object Length -Sum).Sum / 1MB)
