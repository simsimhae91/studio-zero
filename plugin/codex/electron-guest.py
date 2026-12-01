"""Run a project observation in a disposable offline Mac."""
import json
from pathlib import Path
import re
import subprocess as sp
import sys

from offline_vm import boot, guard_lifetime, SHARED, OUT, TART

PER_PICTURE = 16 * 1024 * 1024
TOTAL = 64 * 1024 * 1024


def bounded(argv, limit):
    with sp.Popen(argv, stdout=sp.PIPE) as proc:
        try:
            data = proc.stdout.read(limit + 1)
            if len(data) > limit:
                raise ValueError("guest evidence exceeds the size limit")
            if proc.wait() != 0:
                raise RuntimeError("could not read guest evidence")
            return data
        finally:
            if proc.poll() is None:
                proc.kill()


def pictures(vm, job):
    # Read only a bounded list of flat PNGs. All guest output, including names,
    # is untrusted. Never unpack guest archives or follow a link on the host.
    run = [TART, "exec", vm]
    listing = 'const fs=require("node:fs"); console.log(JSON.stringify(fs.readdirSync(process.argv[1],{withFileTypes:true}).filter(e=>e.isFile() && e.name.endsWith(".png")).map(e=>e.name)))'
    names = json.loads(bounded(run + [f"{SHARED}/runtime/node", "-e", listing, OUT], 32768))
    if not isinstance(names, list) or len(names) > 128:
        raise ValueError("invalid guest evidence list")
    remaining = TOTAL
    for name in names:
        if not isinstance(name, str) or not re.fullmatch(r"[\w-][\w .-]{0,160}\.png", name):
            raise ValueError("invalid guest picture name")
        data = bounded(run + ["/bin/cat", f"{OUT}/{name}"], min(PER_PICTURE, remaining))
        if not data.startswith(b"\x89PNG\r\n\x1a\n"):
            raise ValueError("invalid PNG from guest")
        with (job / "pictures" / name).open("xb") as out:
            out.write(data)
        remaining -= len(data)


def observe(home, job, args):
    shares = [f"--dir=project:{job}/project:ro,tag=sz-input",
              f"--dir=runtime:{job}/runtime:ro,tag=sz-input"]
    with boot(home, shares) as vm:
        run = [TART, "exec", vm]
        # argv remains opaque to the host and to the guest shell. The
        # project's Node script and Electron children all run inside the VM.
        script = 'cd "$1" || exit; shift; PATH="$1:$PATH"; export PATH; shift; exec /usr/bin/env "$@"'
        result = sp.run(run + ["/bin/sh", "-c", script, "sz", f"{SHARED}/project",
                               f"{SHARED}/runtime", *args], timeout=600)
        pictures(vm, job)
        return result.returncode


if __name__ == "__main__":
    guard_lifetime()
    try:
        sys.exit(observe(Path(sys.argv[1]), Path(sys.argv[2]), sys.argv[3:]))
    except (OSError, ValueError, RuntimeError, sp.SubprocessError) as err:
        sys.exit(f"Local Electron VM: {err}")
