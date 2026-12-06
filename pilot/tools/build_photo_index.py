"""Build reference descriptors and different-upload tests from public OFF images."""
import json
from urllib.error import HTTPError
from green_guide._ocr import open_image
from green_guide.catalog import DATA, family, products
from green_guide.photo import descriptor, visual_similarity
from public_assets import asset


def image_url(code, image_id):
    path = f"{code[:3]}/{code[3:6]}/{code[6:9]}/{code[9:]}" if len(code) == 13 else code
    return f"https://images.openfoodfacts.org/images/products/{path}/{image_id}.400.jpg"


def entry(code, image_id):
    url = image_url(code, image_id)
    try:
        image, sha = asset("pack-photos", f"{code}-{image_id}", url)
    except HTTPError as error:
        if error.code == 404:
            return None
        raise
    return {"image_id": image_id, "url": url, "sha256": sha,
            "descriptor": descriptor(open_image(image))}


def build():
    refs, queries = {}, []
    for code, row in products().items():
        ids = row["raw_image_ids"]
        if len(ids) < 5 or not family(row) or len(code) != 13:
            continue
        references = [photo for i in ids[:3] if (photo := entry(code, i))]
        if not references:
            continue
        refs[code] = references
        for image_id in ids[-3:]:
            sample = entry(code, image_id)
            if not sample or any(ref["sha256"] == sample["sha256"] or
                                visual_similarity(ref["descriptor"], sample["descriptor"]) >= 0.985
                                for ref in references):
                continue
            queries.append({"code": code, **{k: v for k, v in sample.items() if k != "descriptor"}})
    data = {"source": "https://registry.opendata.aws/openfoodfacts-images/",
            "image_terms": "Keep source attribution and check upstream CC BY-SA terms for images.",
            "selection": "Three early reference uploads, up to three distinct late query uploads, by barcode.",
            "references": refs, "queries": queries}
    for path, content in ((DATA / "photo_gallery.json", data),):
        path.write_text(json.dumps(content, ensure_ascii=False, separators=(",", ":")) + "\n")
    print(f"{len(refs)} reference variants; {len(queries)} independent upload IDs")


if __name__ == "__main__":
    build()
