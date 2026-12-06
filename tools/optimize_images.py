"""画像を軽くする（assets/images）。新しい画像を入れたら、また実行する。

使い方（プロジェクトのフォルダで）： python tools/optimize_images.py

- PNG → WebP に変換（見た目はほぼそのまま。透明な部分も残る）。長い辺が 2400px を超えるものは 2400px に縮める
  変換したら、プロジェクトの中の参照（.html / .css / .js / .json / .md）の「〇〇.png」を「〇〇.webp」に書き換える
- JPG（500KB 超）→ 同じ名前のまま、画質 82 で保存し直す（小さくなったときだけ）
- 元の画像は originals/images/ に移す（Git には上げない。.gitignore）
- assets/icons（ホーム画面のアイコン）は対象外
"""

import os
import shutil
import sys
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
IMAGES = ROOT / "assets" / "images"
ORIGINALS = ROOT / "originals" / "images"
MAX_SIDE = 2400
WEBP_QUALITY = 85
JPG_QUALITY = 82
JPG_LIMIT = 500 * 1024
TEXT_EXT = {".html", ".css", ".js", ".json", ".md"}
SKIP_DIRS = {".git", "originals", "node_modules"}


def keep_original(path: Path) -> None:
    ORIGINALS.mkdir(parents=True, exist_ok=True)
    target = ORIGINALS / path.name
    if not target.exists():
        shutil.copy2(path, target)


def shrink(image: Image.Image) -> Image.Image:
    if max(image.size) <= MAX_SIDE:
        return image
    ratio = MAX_SIDE / max(image.size)
    size = (round(image.width * ratio), round(image.height * ratio))
    return image.resize(size, Image.LANCZOS)


def png_to_webp(path: Path) -> Path:
    image = Image.open(path)
    image.load()
    if image.mode not in ("RGB", "RGBA"):
        image = image.convert("RGBA")
    if image.mode == "RGBA" and image.getchannel("A").getextrema() == (255, 255):
        image = image.convert("RGB")  # 透明な部分がなければ RGB にする
    image = shrink(image)
    out = path.with_suffix(".webp")
    image.save(out, "WEBP", quality=WEBP_QUALITY, method=6)
    keep_original(path)
    path.unlink()
    return out


def recompress_jpg(path: Path) -> bool:
    if path.stat().st_size <= JPG_LIMIT:
        return False
    image = Image.open(path)
    image.load()
    image = shrink(image.convert("RGB"))
    temp = path.with_name(path.stem + ".tmp.jpg")
    image.save(temp, "JPEG", quality=JPG_QUALITY, optimize=True, progressive=True)
    if temp.stat().st_size >= path.stat().st_size * 0.9:
        temp.unlink()
        return False
    keep_original(path)
    os.replace(temp, path)
    return True


def replace_references(renames: dict) -> None:
    for dirpath, dirnames, filenames in os.walk(ROOT):
        dirnames[:] = [d for d in dirnames if d not in SKIP_DIRS]
        for name in filenames:
            file = Path(dirpath) / name
            if file.suffix not in TEXT_EXT or file.name == "optimize_images.py":
                continue
            text = file.read_bytes().decode("utf-8")
            new = text
            for old, renamed in renames.items():
                new = new.replace(old, renamed)
            if new != text:
                file.write_bytes(new.encode("utf-8"))
                print(f"  参照を書き換え: {file.relative_to(ROOT)}")


def main() -> None:
    total_before = total_after = 0
    renames = {}
    for path in sorted(IMAGES.iterdir()):
        suffix = path.suffix.lower()
        if suffix not in (".png", ".jpg", ".jpeg"):
            continue
        before = path.stat().st_size
        if suffix == ".png":
            out = png_to_webp(path)
            renames[path.name] = out.name
        elif recompress_jpg(path):
            out = path
        else:
            continue
        after = out.stat().st_size
        total_before += before
        total_after += after
        print(f"{path.name}: {before // 1024}KB → {out.name}: {after // 1024}KB")
    if renames:
        replace_references(renames)
    if total_before:
        print(f"合計 {total_before // 1024}KB → {total_after // 1024}KB")
    else:
        print("軽くする画像はありませんでした。")


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    main()
