"""Bounded image decoding and local line OCR shared by the pilot features."""
import csv
from io import BytesIO, StringIO
import os
import subprocess

from PIL import Image, ImageOps, UnidentifiedImageError

MAX_PIXELS = 16_000_000


def open_image(content):
    if not content or len(content) > 8 * 1024 * 1024:
        raise ValueError("Supply a nonempty image up to 8 MiB.")
    try:
        with Image.open(BytesIO(content)) as source:
            if source.format not in {"JPEG", "PNG", "WEBP"} or source.width * source.height > MAX_PIXELS:
                raise ValueError("Use JPEG, PNG or WebP smaller than 16 megapixels.")
            return ImageOps.exif_transpose(source).convert("RGB")
    except (UnidentifiedImageError, OSError, Image.DecompressionBombError) as error:
        raise ValueError("The image could not be decoded.") from error


def read_lines(image, mode=6):
    prepared = ImageOps.autocontrast(ImageOps.grayscale(image))
    if prepared.width < 900:
        scale = min(3, 900 / prepared.width)
        prepared = prepared.resize((round(prepared.width * scale), round(prepared.height * scale)))
    prepared.thumbnail((1900, 1900))
    buffer = BytesIO()
    prepared.save(buffer, format="PNG")
    try:
        result = subprocess.run(
            ["tesseract", "stdin", "stdout", "--psm", str(mode), "tsv"],
            input=buffer.getvalue(), stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, check=True,
            timeout=12, env={**os.environ, "OMP_THREAD_LIMIT": "1"},
        )
    except (OSError, subprocess.SubprocessError) as error:
        raise ValueError("Local OCR is unavailable or timed out. Try a smaller image or enter text.") from error
    groups = {}
    for word in csv.DictReader(StringIO(result.stdout.decode(errors="replace")), delimiter="\t"):
        if not (word.get("text") or "").strip():
            continue
        key = tuple(word[field] for field in ("block_num", "par_num", "line_num"))
        groups.setdefault(key, []).append(word)
    lines = []
    for words in groups.values():
        left = min(int(w["left"]) for w in words)
        top = min(int(w["top"]) for w in words)
        right = max(int(w["left"]) + int(w["width"]) for w in words)
        bottom = max(int(w["top"]) + int(w["height"]) for w in words)
        lines.append({
            "text": " ".join(w["text"] for w in words),
            "box": [round(x / size, 5) for x, size in ((left, prepared.width), (top, prepared.height),
                    (right, prepared.width), (bottom, prepared.height))],
        })
    return lines
