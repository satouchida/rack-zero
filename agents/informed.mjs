// Informed LPIC-1 systems engineer policy: reads ONLY public observation & legal actions.
export function act({ observation: o, legal }) {
  const has = (id) => legal.some((a) => a.id === id);
  const current = o.blades[o.selectedBlade];
  const slaCategories = new Set(['systemd-boot', 'pkg-mgmt', 'proc-io', 'net-route']);

  if (current && current.hasFault && (!current.osProbed || !current.diagProbed) && has('probe-host')) {
    return 'probe-host';
  }
  if (o.freeOpsLeft >= 4) {
    for (let i = 0; i < o.blades.length; i++) {
      if (i !== o.selectedBlade && o.blades[i].hasFault && (!o.blades[i].osProbed || !o.blades[i].diagProbed) && has(`ssh-${i}`)) {
        return `ssh-${i}`;
      }
    }
  }
  if (current && current.hasFault) {
    const fam = current.distroFamily;
    const code = current.faultCode;
    if (code === 'K1' && has('act-k1-mask-nofail')) return 'act-k1-mask-nofail';
    if (code === 'K2') {
      if (fam === 'deb' && has('act-pkg-deb')) return 'act-pkg-deb';
      if (fam === 'rhel' && has('act-pkg-rhel')) return 'act-pkg-rhel';
      if (fam === 'suse' && has('act-pkg-suse')) return 'act-pkg-suse';
    }
    if (code === 'K3' && has('act-k3-graceful-stream')) return 'act-k3-graceful-stream';
    if (code === 'K4' && has('act-k4-fd-sgid')) return 'act-k4-fd-sgid';
    if (code === 'K5') {
      if (fam === 'deb' && has('act-k5-deb-sudo')) return 'act-k5-deb-sudo';
      if ((fam === 'rhel' || fam === 'suse') && has('act-k5-rpm-wheel')) return 'act-k5-rpm-wheel';
    }
    if (code === 'K6' && has('act-k6-ntp-sync')) return 'act-k6-ntp-sync';
    if (code === 'K7' && has('act-k7-cidr-nss')) return 'act-k7-cidr-nss';
    if (code === 'K8') {
      if (fam === 'deb' && has('act-k8-harden-deb')) return 'act-k8-harden-deb';
      if ((fam === 'rhel' || fam === 'suse') && has('act-k8-harden-rpm')) return 'act-k8-harden-rpm';
    }
  }

  // Prioritize SLA-heavy vs Security-heavy faults based on whichever metric is tighter
  const wantSla = o.sla <= o.security;
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < o.blades.length; i++) {
      if (i === o.selectedBlade || !o.blades[i].hasFault || !has(`ssh-${i}`)) continue;
      const isSlaCat = slaCategories.has(o.blades[i].symptomCategory);
      if (pass === 1 || isSlaCat === wantSla) return `ssh-${i}`;
    }
  }

  if (current && (!current.osProbed || !current.diagProbed) && has('probe-host')) {
    return 'probe-host';
  }
  for (let i = 0; i < o.blades.length; i++) {
    if (i !== o.selectedBlade && (!o.blades[i].osProbed || !o.blades[i].diagProbed) && has(`ssh-${i}`)) {
      return `ssh-${i}`;
    }
  }

  return has('wait') ? 'wait' : legal[0].id;
}
