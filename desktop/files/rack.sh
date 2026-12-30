# Tells the game's window after each command that it can look at the blade, and passes hint and ssh to it.
if [ -n "$BASH_VERSION" ] && [ "$(tty 2>/dev/null)" = /dev/hvc0 ]; then
  __rack_tell() { printf '\033]7770;%s\007' "$1"; }
  __rack_prompt() { local e=$?; __rack_tell "done;$e;$(HISTTIMEFORMAT= history 1 | sed 's/^ *[0-9]* *//' | head -c 400 | base64 -w0)"; return $e; }
  hint() { __rack_tell hint; }
  ssh() { case "${1#root@}" in gw-01|app-02|db-03|vault-04) if [ $# -eq 1 ]; then __rack_tell "ssh;${1#root@}"; return; fi;; esac; command ssh "$@"; }
  HISTCONTROL= HISTSIZE=1000
  PROMPT_COMMAND=__rack_prompt
fi
