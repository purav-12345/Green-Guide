"""Download small benchmark selections from public dataset viewers into a local cache."""
import hashlib
from pathlib import Path
import json
from urllib.parse import urlencode
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parents[1]
CACHE = ROOT / "benchmark-cache"


def read(url):
    request = Request(url, headers={"User-Agent": "GreenGuide-public-data-pilot/1.0"})
    with urlopen(request, timeout=35) as response:
        return response.read()


def rows(repository, split, offset=0, length=30):
    params = urlencode({"dataset": repository, "config": "default", "split": split,
                        "offset": offset, "length": length})
    return json.loads(read("https://datasets-server.huggingface.co/rows?" + params))["rows"]


def asset(group, key, url):
    path = CACHE / group / str(key)
    path.parent.mkdir(parents=True, exist_ok=True)
    if not path.exists():
        path.write_bytes(read(url))
    data = path.read_bytes()
    return data, hashlib.sha256(data).hexdigest()
