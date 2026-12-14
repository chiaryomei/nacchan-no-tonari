"""告知動画（縦 1080×1920）をつなぐ

  0〜6秒   黒い背景にタイトルロゴ（フェードイン・フェードアウト）
  6〜20秒  ゲームの場面（cuts.py の11場面を時系列順に。なっちゃんの衣装をネタバレなしで全部）
  20秒〜   タイトル画面（ボタンなし）がドーンと出て、最後にフェードアウト
  音       originals/promo/恋音スレイベル告知用.mp3（動画の長さ＝音源の長さ）

先に record_cuts.py で場面を、record.py で clips/title.js（clip_title）を録っておく。
使い方：python tools/promo/make_promo.py
"""
import os, subprocess
import imageio_ffmpeg
from add_audio import duration_of
from cuts import CUTS

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
P = os.path.join(ROOT, "originals", "promo")
FFMPEG = imageio_ffmpeg.get_ffmpeg_exe()
AUDIO = os.path.join(P, "恋音スレイベル告知用.mp3")  # 告知用の音源（ゲームでは使わないので originals に置く）
LOGO_SEC, SCENES_END = 6.0, 20.0


def main():
    total = duration_of(AUDIO)
    clips = [(c[0], c[1]) for c in CUTS]
    scale = (SCENES_END - LOGO_SEC) / sum(sec for _, sec in clips)  # 合計が14秒になるように
    title_sec = total - SCENES_END
    inputs = ["-loop", "1", "-t", str(LOGO_SEC), "-i", os.path.join(P, "logo_frame.png")]
    for c in [name for name, _ in clips] + ["clip_title"]:
        inputs += ["-i", os.path.join(P, c + ".mp4")]
    inputs += ["-i", AUDIO]
    n = len(clips)
    parts = [f"[0:v]fps=30,format=yuv420p,fade=t=in:st=0.5:d=1.2,fade=t=out:st={LOGO_SEC - 1.4}:d=1.2,setsar=1[v0]"]
    for i in range(n):
        parts.append(f"[{i + 1}:v]trim=0:{clips[i][1] * scale:.3f},setpts=PTS-STARTPTS,setsar=1[v{i + 1}]")
    parts.append(f"[{n + 1}:v]trim=0:{title_sec},setpts=PTS-STARTPTS,fade=t=out:st={title_sec - 1.5}:d=1.5,setsar=1[v{n + 1}]")
    parts.append("".join(f"[v{i}]" for i in range(n + 2)) + f"concat=n={n + 2}:v=1:a=0[v]")
    parts.append(f"[{n + 2}:a]afade=t=out:st={total - 1.5}:d=1.5[a]")
    out = os.path.join(P, "promo.mp4")
    subprocess.run([FFMPEG, "-y", "-loglevel", "error", *inputs, "-filter_complex", ";".join(parts),
                    "-map", "[v]", "-map", "[a]", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "18",
                    "-c:a", "aac", "-b:a", "192k", "-t", str(total), "-movflags", "+faststart", out], check=True)
    print(out, f"{total:.2f}秒")


if __name__ == "__main__":
    main()
