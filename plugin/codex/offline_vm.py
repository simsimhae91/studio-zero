"""A disposable, logged-in Tart guest with no external network."""
from contextlib import contextmanager
import fcntl
import os
import signal
import socket
import subprocess as sp
import sys
import threading
import time
import uuid

SHARED = "/private/tmp/sz-input"
OUT = "/tmp/sz-evidence"
TART = "/opt/homebrew/bin/tart"


@contextmanager
def boot(home, shares, *, base="sz-electron-base", publish=None):
    vm = "sz-" + uuid.uuid4().hex[:16]
    os.environ.update(TART_HOME=str(home), TART_NO_AUTO_PRUNE="1")
    # The VM sees an Ethernet device with no peer that forwards traffic. The
    # guest agent uses a separate virtualization socket and needs no network.
    nic, isolated = socket.socketpair(socket.AF_UNIX, socket.SOCK_DGRAM)
    with nic, isolated, (home / "sz-electron.lock").open("a") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        if publish and (home / "vms" / publish).exists():
            raise FileExistsError(f"{publish} already exists")
        proc = None
        try:
            sp.run([TART, "clone", base, vm], check=True, timeout=90, stdout=sys.stderr)
            cmd = [TART, "run", "--no-graphics", "--no-audio", "--no-usb-accessories", "--no-clipboard",
                   f"--net-fd={nic.fileno()}", *shares, vm]
            proc = sp.Popen(cmd, pass_fds=(nic.fileno(),), stdin=sp.DEVNULL, stdout=sys.stderr)
            run = [TART, "exec", vm]
            until = time.monotonic() + 180
            while True:
                if proc.poll() is not None:
                    raise RuntimeError(f"local VM exited before login ({proc.returncode})")
                try:
                    ready = sp.run(run + ["/bin/sh", "-c",
                        'test "$(stat -f %Su /dev/console)" = "$(id -un)"'],
                        stderr=sp.DEVNULL, timeout=10)
                except sp.TimeoutExpired:
                    ready = None
                if ready and ready.returncode == 0:
                    break
                if time.monotonic() >= until:
                    raise RuntimeError("local macOS guest did not reach a logged-in desktop")
                time.sleep(1)
            # Some native tools treat absolute paths as URIs. Give the guest a
            # real mount point without spaces so paths from realpath() work too.
            sp.run(run + ["/bin/mkdir", "-p", SHARED, OUT], check=True, timeout=15, stdout=sys.stderr)
            sp.run(run + ["/usr/bin/sudo", "-n", "/sbin/mount_virtiofs", "sz-input", SHARED], check=True, timeout=20, stdout=sys.stderr)
            yield vm
            if publish:
                sp.run([TART, "stop", vm, "--timeout", "60"], check=True, timeout=75, stdout=sys.stderr)
                proc.wait(timeout=15)
                sp.run([TART, "rename", vm, publish], check=True, timeout=30, stdout=sys.stderr)
        finally:
            if proc and proc.poll() is None:
                proc.send_signal(signal.SIGINT)
                try:
                    proc.wait(timeout=15)
                except sp.TimeoutExpired:
                    proc.kill()
                    proc.wait()
            if (home / "vms" / vm).exists():
                sp.run([TART, "delete", vm], check=True, timeout=60, stdout=sys.stderr)


def cancel(*_):
    raise RuntimeError("local VM observation interrupted or timed out")


def guard_lifetime():
    for sig in (signal.SIGTERM, signal.SIGINT, signal.SIGALRM):
        signal.signal(sig, cancel)
    signal.alarm(1500)
    parent = os.getppid()

    def watch_worker():
        while os.getppid() == parent and parent != 1:
            time.sleep(2)
        os.kill(os.getpid(), signal.SIGTERM)

    threading.Thread(target=watch_worker, daemon=True).start()
