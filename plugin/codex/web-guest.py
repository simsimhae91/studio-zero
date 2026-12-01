"""Bridge one Playwright connection into an offline Mac. Only trusted runtime files are shared."""
from pathlib import Path
import re
import subprocess as sp
import sys

from offline_vm import boot, guard_lifetime, SHARED, TART


def connect(home, runtime):
    with boot(home, [f"--dir=runtime:{runtime}:ro,tag=sz-input"], base="sz-web-base") as vm:
        node = "/usr/local/bin/sz-web-node"
        cli = f"{SHARED}/runtime/cli.js"
        server = sp.Popen([TART, "exec", "-i", vm, node, cli, "run-server", "--host", "127.0.0.1",
                           "--port", "0", "--max-clients", "1"], stdin=sp.PIPE, stdout=sp.PIPE)
        try:
            line = server.stdout.readline(1024)
            endpoint = re.fullmatch(rb"Listening on ws://(?:localhost|127\.0\.0\.1):(\d+)/?\s*", line)
            if not endpoint:
                raise RuntimeError("guest Playwright did not start: " + repr(line))
            # The guest agent's stdio is a virtualization socket. Its network
            # interface stays offline, including while page traffic is relayed.
            return sp.run([TART, "exec", "-i", vm, "/usr/bin/nc", "127.0.0.1",
                           endpoint[1].decode()], timeout=300).returncode
        finally:
            server.stdin.close()
            server.terminate()
            server.wait(timeout=15)


if __name__ == "__main__":
    guard_lifetime()
    try:
        sys.exit(connect(Path(sys.argv[1]), Path(sys.argv[2])))
    except (OSError, RuntimeError, sp.SubprocessError) as err:
        sys.exit(f"Local browser VM: {err}")
