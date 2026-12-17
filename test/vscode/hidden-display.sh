#!/bin/sh
# Runs a command on an invisible display, so that its windows neither appear on the desktop nor take the focus:
#   test/vscode/hidden-display.sh npm run test:vscode
# For Linux computers with sway and wtype but without xvfb-run. Draws in software and passes nothing of the real
# session on.
set -eu
runtime=$(mktemp -d "${TMPDIR:-/tmp}/hidden-XXXXXX")
chmod 700 "$runtime"
unset DISPLAY WAYLAND_DISPLAY SWAYSOCK HYPRLAND_INSTANCE_SIGNATURE DBUS_SESSION_BUS_ADDRESS
export XDG_RUNTIME_DIR="$runtime"
printf 'xwayland disable\noutput HEADLESS-1 resolution 1600x900\n' > "$runtime/sway.conf"
WLR_BACKENDS=headless WLR_LIBINPUT_NO_DEVICES=1 WLR_RENDERER=pixman sway -c "$runtime/sway.conf" > "$runtime/sway.log" 2>&1 &
sway=$!
keyboard=
trap 'kill $keyboard "$sway" 2>/dev/null || true; wait "$sway" 2>/dev/null || true; rm -rf "$runtime"' EXIT
trap 'exit 130' INT TERM
for _ in $(seq 50); do
  [ -S "$runtime/wayland-1" ] && break
  sleep 0.1
done
[ -S "$runtime/wayland-1" ] || { cat "$runtime/sway.log" >&2; exit 1; }
export WAYLAND_DISPLAY=wayland-1 XDG_SESSION_TYPE=wayland ELECTRON_OZONE_PLATFORM_HINT=wayland
# A keyboard that presses nothing: without any keyboard no window ever gets the focus.
wtype -s 36000000 &
keyboard=$!
"$@"
