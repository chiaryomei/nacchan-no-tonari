"""録画した動画に音を重ねる

使い方：
  python tools/promo/add_audio.py <動画.mp4> <音源> [音源の開始秒] [出力名]

- 音源（mp3・wav など）を動画の長さに合わせて切り、最後の1.5秒でフェードアウトする
- 音源の開始秒を指定すると、曲の途中（サビなど）から使える
- できた動画は originals/promo/<出力名>.mp4（省略すると「元の名前_audio.mp4」）
"""
import os, subprocess, sys
import imageio_ffmpeg

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
OUT_DIR = os.path.join(ROOT, "originals", "promo")
FFMPEG = imageio_ffmpeg.get_ffmpeg_exe()
FADE = 1.5


def duration_of(path):
    # ffmpeg の出力から長さを読む（ffprobe は入っていないため）
    info = subprocess.run([FFMPEG, "-i", path], capture_output=True, text=True, encoding="utf-8", errors="ignore").stderr
    h, m, s = info.split("Duration: ")[1].split(",")[0].split(":")
    return int(h) * 3600 + int(m) * 60 + float(s)


def main():
    video, audio = sys.argv[1], sys.argv[2]
    start = float(sys.argv[3]) if len(sys.argv) > 3 else 0.0
    name = sys.argv[4] if len(sys.argv) > 4 else os.path.splitext(os.path.basename(video))[0] + "_audio"
    length = duration_of(video)
    out = os.path.join(OUT_DIR, name + ".mp4")
    subprocess.run([FFMPEG, "-y", "-loglevel", "error", "-i", video, "-ss", str(start), "-i", audio,
                    "-filter_complex", f"[1:a]atrim=0:{length},afade=t=out:st={max(length - FADE, 0)}:d={FADE}[a]",
                    "-map", "0:v", "-map", "[a]", "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-shortest", out], check=True)
    print(out)


if __name__ == "__main__":
    main()
