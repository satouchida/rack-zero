# Linux man-pages Reference Snapshot (LPIC-1 Core Semantics)

## signal(7) and kill(2)
- SIGHUP (1): Hangup detected on controlling terminal or death of controlling process; daemons commonly reload configuration files upon receipt.
- SIGTERM (15): Termination signal allowing processes to catch, flush dirty buffers/WAL journals, and clean up locks before exit.
- SIGKILL (9): Cannot be caught, blocked, or ignored; terminates immediately without cleanup and cannot reap an already-terminated Z (zombie) child whose exit status remains in the parent's process table.

## df(1), lsof(8), and chmod(2)
- df -i reports filesystem inode usage (IUsed/IFree/IUse%) separate from 1K-block capacity reported by df -h.
- lsof +L1 lists open files whose link count is zero (deleted/unlinked paths whose storage blocks stay allocated until the process closes the descriptor or truncates /proc/<pid>/fd/<n>).
- chmod(2) octal special bits: 4000 (setuid), 2000 (setgid — new files in directory inherit group), 1000 (sticky bit — only file owner or root may unlink files inside directory).

## systemd.unit(5), bash(1), usermod(8), ip-route(8), ss(8)
- systemd.unit(5): Masking links <unit>.service to /dev/null so activation fails even when required by another unit; disabling only removes Wants=/RequiredBy= install symlinks.
- bash(1): Redirections are evaluated left to right; 2>&1 redirects stderr to whatever stdout currently refers to at that point in the command line.
- usermod(8): -G replaces supplementary group membership unless paired with -a (--append).
- ip-route(8): Next-hop gateway addresses (via <addr>) must be directly reachable on an attached local subnet prefix.
- ss(8): -tulnp displays listening TCP/UDP sockets, numeric ports, and owning processes to distinguish 127.0.0.1 loopback bindings from external interface bindings.
