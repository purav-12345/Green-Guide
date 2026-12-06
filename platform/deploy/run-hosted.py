"""Keep the two application processes in one free Render web service."""

import os
import signal
import subprocess
import sys
import time


def main():
    if not os.getenv("MONGO_URL"):
        sys.exit("Configure MONGO_URL in Render before starting the hosted service.")
    env = os.environ.copy()
    env.setdefault("GREEN_GUIDE_GIT_REV", env.get("RENDER_GIT_COMMIT", "unknown"))
    if env.get("RENDER_EXTERNAL_HOSTNAME"):
        env["GREEN_GUIDE_PUBLIC_HOST"] = ",".join(
            filter(
                None,
                [env.get("GREEN_GUIDE_PUBLIC_HOST"), env["RENDER_EXTERNAL_HOSTNAME"]],
            )
        )
    processes = []
    stopping = False

    def stop(*_):
        nonlocal stopping
        stopping = True
        for process in processes:
            if process.poll() is None:
                process.terminate()

    signal.signal(signal.SIGTERM, stop)
    signal.signal(signal.SIGINT, stop)
    try:
        for command in (
            ["node", "platform/server/index.mjs"],
            [sys.executable, "platform/worker.py"],
        ):
            processes.append(subprocess.Popen(command, env=env))
        while not stopping:
            for process in processes:
                if process.poll() is not None:
                    return process.returncode or 1
            time.sleep(0.25)
        return 0
    finally:
        stop()
        for process in processes:
            try:
                process.wait(timeout=8)
            except subprocess.TimeoutExpired:
                process.kill()
                process.wait()


if __name__ == "__main__":
    sys.exit(main())
