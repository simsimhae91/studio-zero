#!/usr/bin/env python3
"""Prepare the local Chrome base once, without changing the Electron base."""
import argparse
from pathlib import Path
import shutil
import subprocess as sp
import tempfile

from offline_vm import boot, guard_lifetime, SHARED, TART


def prepare(node):
    home = (Path.home() / ".config/sz/electron-vm").resolve(strict=True)
    if (home / "vms/sz-web-base/config.json").is_file():
        print("sz-web-base is ready")
        return
    # An archive preserves Chrome's signed framework symlinks across VirtioFS.
    with tempfile.TemporaryDirectory(prefix="web-setup-", dir=home) as folder:
        shutil.copy2(node, Path(folder) / "node")
        archive = Path(folder) / "chrome.tar"
        sp.run(["/usr/bin/tar", "-cf", str(archive), "-C", "/Applications", "Google Chrome.app"],
               timeout=150, check=True)
        with boot(home, [f"--dir=setup:{folder}:ro,tag=sz-input"], publish="sz-web-base") as vm:
            run = [TART, "exec", vm]
            sp.run(run + ["/usr/bin/sudo", "-n", "/usr/bin/tar", "-xf", f"{SHARED}/setup/chrome.tar",
                          "-C", "/Applications"], check=True, timeout=180)
            sp.run(run + ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "--version"],
                   check=True, timeout=20)
            sp.run(run + ["/usr/bin/sudo", "-n", "/bin/mkdir", "-p", "/usr/local/bin"], check=True)
            sp.run(run + ["/usr/bin/sudo", "-n", "/usr/bin/install", "-m", "755",
                          f"{SHARED}/setup/node", "/usr/local/bin/sz-web-node"], check=True)
            sp.run(run + ["/usr/local/bin/sz-web-node", "--version"], check=True, timeout=15)
            sp.run(run + ["/bin/sync"], check=True)
    print("sz-web-base is ready")


if __name__ == "__main__":
    guard_lifetime()
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--node", default=shutil.which("node"), help="standalone macOS arm64 Node binary")
    prepare(parser.parse_args().node)
