"""告知動画の録画（ヘッドレス Chrome の画面を mp4 にする）

使い方：
  python tools/promo/record.py <台本.js> <秒数> [出力名]

- ゲームを http://127.0.0.1:8792/ で開き、縦 1080×1920 で録画する（音は録らない。--mute-audio）
- 台本.js はページの中で実行される JavaScript（ボタンを押す・待つなど）。録画は台本が始まった時点から <秒数> 秒
- できた動画は originals/promo/<出力名>.mp4（Git には上げない）
- 音（BGM・効果音）は、あとで add_audio.py で重ねる
"""
import http.server, threading, subprocess, sys, os, json, time, base64, shutil, tempfile, urllib.request
import websocket, imageio_ffmpeg

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
OUT_DIR = os.path.join(ROOT, "originals", "promo")
PORT, DEBUG_PORT = 8792, 9333
W, H, SCALE = 432, 768, 2.5  # 1080×1920
FPS = 30
SYNC_ANIMATIONS = """(() => { const now = performance.now();
  for (const a of document.getAnimations()) {
    if (a.__vt0 === undefined) { a.__vt0 = now - Math.min(a.currentTime || 0, 34); }
    a.currentTime = now - a.__vt0;
  } })()"""


class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **k):
        super().__init__(*a, directory=ROOT, **k)

    def log_message(self, *a):
        pass


def find_chrome():
    for path in [r"C:\Program Files\Google\Chrome\Application\chrome.exe", r"C:\Program Files (x86)\Google\Chrome\Application\chrome.exe"]:
        if os.path.exists(path):
            return path
    raise SystemExit("Chrome が見つかりません")


class CDP:
    def __init__(self, ws_url):
        self.ws = websocket.create_connection(ws_url, max_size=None)
        self.next_id = 0
        self.events = []

    def send(self, method, params=None):
        self.next_id += 1
        my_id = self.next_id
        self.ws.send(json.dumps({"id": my_id, "method": method, "params": params or {}}))
        while True:
            msg = json.loads(self.ws.recv())
            if msg.get("id") == my_id:
                return msg.get("result", {})
            self.events.append(msg)

    def poll(self, timeout=0.05):
        self.ws.settimeout(timeout)
        try:
            return json.loads(self.ws.recv())
        except websocket.WebSocketTimeoutException:
            return None
        finally:
            self.ws.settimeout(None)


def main():
    script_path, seconds = sys.argv[1], float(sys.argv[2])
    name = sys.argv[3] if len(sys.argv) > 3 else os.path.splitext(os.path.basename(script_path))[0]
    script = open(script_path, encoding="utf-8").read()
    # 台本の「//---RECORD---」より前は準備（ふつうの速さで実行し、録画しない）。lib.js の道具を先に読み込む
    lib = open(os.path.join(os.path.dirname(__file__), "lib.js"), encoding="utf-8").read()
    setup, _, script = script.rpartition("//---RECORD---")
    os.makedirs(OUT_DIR, exist_ok=True)

    server = http.server.ThreadingHTTPServer(("127.0.0.1", PORT), Handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    profile = tempfile.mkdtemp(prefix="promo_")
    chrome = subprocess.Popen([find_chrome(), "--headless=new", "--mute-audio", "--no-first-run",
                               "--autoplay-policy=no-user-gesture-required", f"--remote-debugging-port={DEBUG_PORT}",
                               f"--user-data-dir={profile}", f"--window-size={W},{H}", "about:blank"],
                              stderr=subprocess.DEVNULL, stdout=subprocess.DEVNULL)
    frames_dir = tempfile.mkdtemp(prefix="frames_")
    try:
        for _ in range(100):
            try:
                targets = json.load(urllib.request.urlopen(f"http://127.0.0.1:{DEBUG_PORT}/json"))
                page = next(t for t in targets if t["type"] == "page")
                break
            except Exception:
                time.sleep(0.2)
        cdp = CDP(page["webSocketDebuggerUrl"])
        print("[connected]", flush=True)
        cdp.send("Page.enable")
        cdp.send("Emulation.setDeviceMetricsOverride", {"width": W, "height": H, "deviceScaleFactor": SCALE, "mobile": True})
        cdp.send("Emulation.setTouchEmulationEnabled", {"enabled": True})
        cdp.send("Page.navigate", {"url": f"http://127.0.0.1:{PORT}/index.html"})
        time.sleep(3)  # 読み込み待ち
        print("[loaded]", flush=True)

        cdp.send("Runtime.evaluate", {"expression": lib.replace("const ", "var ") + "\nwindow.__promoReady = true;", "awaitPromise": False})
        if setup.strip():
            r = cdp.send("Runtime.evaluate", {"expression": f"(async()=>{{{setup}}})()", "awaitPromise": True, "timeout": 120000})
            if "exceptionDetails" in r:
                raise SystemExit(f"準備でエラー：{r['exceptionDetails']}")
        print("[setup done]", flush=True)
        # 時計を止めて、1/30秒ずつ進めては高画質のスクリーンショットを撮る（コマ落ちしない・くっきり）
        cdp.send("Emulation.setVirtualTimePolicy", {"policy": "pause"})
        cdp.send("Runtime.evaluate", {"expression": f"(async()=>{{{script}}})()", "awaitPromise": False})
        frames = []
        step_ms = 1000 / FPS
        for i in range(int(seconds * FPS)):
            cdp.send("Emulation.setVirtualTimePolicy", {"policy": "advance", "budget": step_ms})
            waited = time.time()
            while True:
                msg = cdp.events.pop(0) if cdp.events else cdp.poll(5)
                if msg and msg.get("method") == "Emulation.virtualTimeBudgetExpired":
                    break
                if time.time() - waited > 20:
                    raise SystemExit(f"{i}コマ目で時計が進まなくなりました")
            # CSS のアニメーション（フェード・ドーン・ぐいっ）は本当の時間で進むので、録画の時計に合わせて止めて進める
            cdp.send("Runtime.evaluate", {"expression": SYNC_ANIMATIONS})
            shot = cdp.send("Page.captureScreenshot", {"format": "jpeg", "quality": 95, "captureBeyondViewport": False})
            path = os.path.join(frames_dir, f"{i:06d}.jpg")
            open(path, "wb").write(base64.b64decode(shot["data"]))
            frames.append((path, i / FPS))
            if i % 30 == 0:
                print(f"[frame {i}]", flush=True)
        if os.environ.get("PROMO_DEBUG"):
            print(cdp.send("Runtime.evaluate", {"expression": "document.title"}))

        # 届いたコマを、それぞれ次のコマまでの長さで並べて 30fps の mp4 にする
        concat = os.path.join(frames_dir, "list.txt")
        with open(concat, "w", encoding="utf-8") as f:
            for i, (path, t) in enumerate(frames):
                end = frames[i + 1][1] if i + 1 < len(frames) else seconds
                f.write(f"file '{path.replace(os.sep, '/')}'\nduration {max(end - t, 0.001):.4f}\n")
            f.write(f"file '{frames[-1][0].replace(os.sep, '/')}'\n")
        out = os.path.join(OUT_DIR, name + ".mp4")
        subprocess.run([imageio_ffmpeg.get_ffmpeg_exe(), "-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", concat,
                        "-vf", f"scale=1080:1920:force_original_aspect_ratio=decrease,pad=1080:1920:(ow-iw)/2:(oh-ih)/2,fps={FPS}",
                        "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "18", out], check=True)
        print(f"{out}（{len(frames)}コマ・{seconds:.0f}秒）")
    finally:
        chrome.kill()
        server.shutdown()
        shutil.rmtree(frames_dir, ignore_errors=True)
        shutil.rmtree(profile, ignore_errors=True)


if __name__ == "__main__":
    main()
