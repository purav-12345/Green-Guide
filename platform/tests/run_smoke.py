"""Start a dedicated API and worker for the integration test."""

from contextlib import ExitStack
from datetime import datetime, timedelta, timezone
import os
from pathlib import Path
import secrets
import subprocess
import sys
import tempfile
import time
from urllib.request import urlopen

from pymongo import MongoClient

root = Path(__file__).resolve().parents[2]
port = os.getenv("GREEN_GUIDE_SMOKE_PORT", "5120")
private = tempfile.mkdtemp(prefix="gg-smoke-")
env = {
    **os.environ,
    "GREEN_GUIDE_DB": "green_guide_smoke_" + secrets.token_hex(6),
    "GREEN_GUIDE_OPS_TOKEN": secrets.token_hex(24),
    "OBJECT_DIR": private,
    "API_PORT": port,
    "GREEN_GUIDE_SMOKE_URL": "http://127.0.0.1:" + port,
    "GREEN_GUIDE_SECURE_COOKIE": "0",
    "OTEL_TRACES_EXPORTER": "none",
    "OTEL_METRICS_EXPORTER": "none",
}
commands = [
    (["node", "platform/server/index.mjs"], "api"),
    ([sys.executable, "platform/worker.py"], "worker"),
]


def verify_expired_leases(db):
    current = datetime.now(timezone.utc)
    shared = {
        "type": "optimize",
        "owner": "smoke",
        "status": "running",
        "leaseToken": "lost-worker",
        "leaseUntil": current - timedelta(seconds=10),
        "nextAt": current,
        "createdAt": current,
        "payload": {
            "budget": 100,
            "maxChanges": 0,
            "goal": "lowest",
            "revision": 0,
            "groups": [[{"code": "smoke", "packs": 1, "cents": 100, "change": False}]],
        },
    }
    db.jobs.insert_many(
        [
            {**shared, "_id": "lease-can-recover", "attempts": 1},
            {**shared, "_id": "lease-limit-reached", "attempts": 3},
        ]
    )
    for _ in range(40):
        recovered = db.jobs.find_one({"_id": "lease-can-recover"})
        exhausted = db.jobs.find_one({"_id": "lease-limit-reached"})
        if recovered["status"] == "completed" and exhausted["status"] == "dead":
            assert recovered["attempts"] == 2 and exhausted["attempts"] == 3
            print("Lease recovery and exhausted-job cleanup verified.")
            return
        time.sleep(0.25)
    raise RuntimeError("Expired job leases did not reach terminal states")


with ExitStack() as stack:
    client = stack.enter_context(
        MongoClient(
            os.getenv(
                "MONGO_URL",
                "mongodb://127.0.0.1:27017/?replicaSet=rs0&directConnection=true",
            ),
            serverSelectionTimeoutMS=5000,
        )
    )
    processes = []
    for command, label in commands:
        log = stack.enter_context(
            open(Path(private) / (label + ".log"), "w+", encoding="utf-8")
        )
        process = subprocess.Popen(command, cwd=root, env=env, stdout=log, stderr=log)
        processes.append((process, log))
    try:
        for _ in range(70):
            try:
                with urlopen(
                    env["GREEN_GUIDE_SMOKE_URL"] + "/api/v1/health", timeout=2
                ) as response:
                    if response.status == 200:
                        break
            except OSError:
                if any(p.poll() is not None for p, _ in processes):
                    raise RuntimeError("A smoke service failed to start")
                time.sleep(0.2)
        else:
            raise RuntimeError("Timed out waiting for health")
        subprocess.run(
            [sys.executable, "platform/tests/smoke.py"], cwd=root, env=env, check=True
        )
        verify_expired_leases(client[env["GREEN_GUIDE_DB"]])
    except Exception:
        for process, log in processes:
            log.flush()
            log.seek(0)
            print(log.read(), file=sys.stderr)
        raise
    finally:
        for process, _ in processes:
            if process.poll() is None:
                process.terminate()
        for process, _ in processes:
            try:
                process.wait(timeout=6)
            except subprocess.TimeoutExpired:
                process.kill()
        client.drop_database(env["GREEN_GUIDE_DB"])
