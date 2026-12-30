(() => {
  "use strict";

  /* ========================================
     設定
     ======================================== */

  // ゲーム画面の基準サイズ（このサイズで作り、端末に合わせて拡大縮小する）
  const STAGE_WIDTH = 390;
  const STAGE_HEIGHT = 844;

  // フェードの片道の時間（ミリ秒）。暗転と明転でそれぞれこの時間がかかる
  const FADE_DURATION_MS = 300;

  // メンバーを長押しと判定するまでの時間（ミリ秒）
  const LONG_PRESS_MS = 350;

  // お知らせ（セーブしました 等）を出しておく時間（ミリ秒）
  const TOAST_MS = 1600;

  // ゲームの版数（オプション画面の見出しの横に出す。公開のたびに書き換え、Git に同じ名前のタグ v〇.〇.〇 を付ける。2026-12-13 承認 mock/version_option.png C案）
  const GAME_VERSION = "1.7.1";

  // localStorage のキー
  const SAVE_KEY = "nacchan-tonari-save";
  // セーブデータは3つ（2026-12-22）。1つ目は前からのキーのままなので、今までのセーブはそのまま「1」になる
  const SAVE_SLOTS = 3;
  const slotKey = (slot) => (slot === 1 ? SAVE_KEY : `${SAVE_KEY}-${slot}`);
  const SETTINGS_KEY = "nacchan-tonari-settings";

  // 画面名は index.html の data-screen と対応する
  const SCREEN = Object.freeze({
    INSTALL: "install",
    NOTICE: "notice",
    TITLE: "title",
    PROLOGUE: "prologue",
    MAIN: "main",
    ENDROLL: "endroll",
    ENDING: "ending",
  });

  // メンバー（ステータス画面の並び順。なっちゃんは左上）
  // rgb＝テーマカラー、deep＝文字の縁取りなどに使う濃い色
  const MEMBERS = [
    { key: "なっちゃん", full: "島田菜津美", family: "島田", self: "わたし", rgb: "255, 171, 92", deep: "#c03a12", color: "オレンジ" },
    { key: "りおな", full: "笹木里緒菜", family: "笹木", rgb: "108, 196, 138", deep: "#196235", color: "緑" },
    { key: "さおち", full: "濱越さおり", family: "濱越", rgb: "127, 178, 242", deep: "#1f4f9e", color: "青" },
    { key: "ありたん", full: "深江有恵", family: "深江", self: "うち", rgb: "248, 198, 216", deep: "#a33a66", color: "ミルキーピンク" },
    { key: "えむ", full: "吉田笑夢", family: "吉田", rgb: "183, 155, 230", deep: "#5a3796", color: "紫" },
    { key: "あやな", full: "猪狩彩奈", family: "猪狩", natsuCall: "なつみさん", rgb: "242, 125, 125", deep: "#982020", color: "赤" },
    { key: "これい", full: "瑚苓", family: "瑚苓", self: "うち", rgb: "214, 216, 224", deep: "#3a3a4a", color: "白" },
    { key: "ろくちゃん", full: "六六", family: "六六", rgb: "255, 126, 192", deep: "#a50d60", color: "ビビッドピンク" },
  ];
  const MEMBER_BY_KEY = Object.fromEntries(MEMBERS.map((member) => [member.key, member]));

  // なっちゃんの5ステータスの表示順（各最大100）
  const NATSU_STATS = ["好感度", "知名度", "パフォーマンス", "自信", "モチベーション"];
  const NATSU_STAT_MAX = 100;
  // その他メンバーの好感度の最大値
  const OTHER_LIKE_MAX = 500;
  // すいあれぱわーのゲージの最大値（超えた場合は満タンのまま）
  const POWER_GAUGE_MAX = 500;

  // ゲーム開始時の状態（CLAUDE.md「ゲーム開始時の初期値」）
  function createInitialState() {
    return {
      turn: 0,
      money: 150000,
      hp: 100,
      doki: 0,
      oshi: null, // 最推し（初めての特典会で決まるまでは null：ステータスウィンドウはネイビーで名前なし）
      natsu: { 好感度: 0, 知名度: 0, パフォーマンス: 0, 自信: 0, モチベーション: 0 },
      likes: { りおな: 0, さおち: 0, ありたん: 0, えむ: 0, あやな: 0, これい: 0, ろくちゃん: 0 },
      items: [],
      log: [],
      playerName: "",
      tokuten: {}, // メンバーごとの特典会の参加回数（累計。最推しの判定・初対面の判定に使う）
      today: {}, // メンバーごとの、そのターンの特典会の訪問回数（ターンが進むとリセット）
      rampage: 0, // 暴走モードの残りターン（0＝暴走していない）
      rampageNext: false, // ドキドキがMAXになり、次のターンから暴走する
      gifted: {}, // メンバーごとに、これまでに渡したプレゼントの名前（同じ物を渡したかの判定）
      homeSeen: -1,
      eventsSeen: [], // 見た固定イベント（data/scenarios の名前）
      crowdfunding: 0, // クラウドファンディングの支援額（0＝支援なし）
      flags: {}, // イベントで得たもの（offevent＝オフイベ参加権）
      cinderella: { ...CINDERELLA_DEFAULT }, // シンデレラピースの入手フラグ（なっちゃんの5ステータスに1つずつ）
      talks: { done: [], today: [], chain: null, mood: null }, // 特典会の会話の記録（talkState）
      liveBoost: -1, // 推し活（なっちゃん）をした次のターン。そのターンのライブの成功率+50（2026-12-11）
      cinderellaMode: null, // シンデレラモードに入るか（オフイベの最後で1回だけ判定。null＝まだ判定していない）
    };
  }

  // シンデレラピース（2026-12-04）。特典会の会話（tokuten_talks_item.json）で手に入れる（2026-12-08 から未入手で始まる）
  // 古いセーブにフラグがないときもこの値を使う
  const CINDERELLA_DEFAULT = { glassSlipper: false, tiara: false, dress: false, pumpkinCarriage: false, magicWand: false };

  /* ========================================
     カレンダー・ターン
     ・週は月曜始まり。月をまたぐ週は、その週の木曜日がある月に数える
       （例：9/28〜10/4 の週は10月1週、10/26〜11/1 の週は10月5週）
     ・1週＝平日・週末の2ターン
     ======================================== */

  // 開始週の月曜日（ゲーム開始日 2026/9/15(火) の週）
  const FIRST_MONDAY = new Date(2026, 8, 14);
  // 最後の週の月曜日（12/21(月) の週＝12月4週）。ゲームは12月4週末で終わる（12月5週はない）
  const LAST_MONDAY = new Date(2026, 11, 21);

  function buildTurns() {
    const turns = [];
    for (let monday = new Date(FIRST_MONDAY); monday <= LAST_MONDAY; monday.setDate(monday.getDate() + 7)) {
      const thursday = new Date(monday);
      thursday.setDate(monday.getDate() + 3);
      const month = thursday.getMonth() + 1;
      const week = Math.floor((thursday.getDate() - 1) / 7) + 1;
      turns.push({ month, week, half: "平日" });
      turns.push({ month, week, half: "週末" });
    }
    return turns;
  }

  const TURNS = buildTurns();

  function turnOf(index) {
    return TURNS[Math.max(0, Math.min(index, TURNS.length - 1))];
  }

  // 表示例：「9月3週平日」「9月3週週末」
  function dateLabel(index) {
    const turn = turnOf(index);
    return `${turn.month}月${turn.week}週${turn.half}`;
  }

  // 日付のプレートの中身：「9月3週」＋平日（ネイビーの札）・週末（赤の札）（2026-12-09 承認 mock/date_color2.png）
  function dateHtml(label) {
    const match = label.match(/^(.*週)(平日|週末)$/);
    if (!match) {
      return label;
    }
    const kind = match[2] === "平日" ? "weekday" : "weekend";
    return `${match[1]}<span class="date-half date-half--${kind}">${match[2]}</span>`;
  }

  /* ========================================
     共通の小道具
     ======================================== */

  const appElement = document.getElementById("app");
  const fadeElement = document.getElementById("fade");

  const $ = (selector, root = appElement) => root.querySelector(selector);
  const $$ = (selector, root = appElement) => Array.from(root.querySelectorAll(selector));

  function wait(milliseconds) {
    return new Promise((resolve) => setTimeout(resolve, milliseconds));
  }

  // 色を2割明るくした半透明色（ウィンドウの塗りに使う）
  function windowColorOf(rgb) {
    const parts = rgb.split(",").map((value) => Math.round(Number(value) * 0.8 + 255 * 0.2));
    return `rgba(${parts.join(", ")}, 0.9)`;
  }

  function formatYen(value) {
    return `${Number(value).toLocaleString("ja-JP")}円`;
  }

  function formatPrice(value) {
    return `（￥${Number(value).toLocaleString("ja-JP")}）`;
  }

  function readJson(key) {
    try {
      const text = localStorage.getItem(key);
      return text ? JSON.parse(text) : null;
    } catch (error) {
      console.error(`保存データを読み込めませんでした: ${key}`, error);
      return null;
    }
  }

  // セーブデータを読む。あだ名を「えむる」から「えむ」に変えたので（2026-12-20）、古いセーブの中の名前も読み替える
  function readSave(slot = 1) {
    const save = readJson(slotKey(slot));
    if (!save) {
      return save;
    }
    const text = JSON.stringify(save);
    if (!text.includes("えむる")) {
      return save;
    }
    const renamed = JSON.parse(text.replaceAll("えむる", "えむ"));
    if (renamed.state && save.state?.playerName) {
      renamed.state.playerName = save.state.playerName; // プレイヤー名はそのまま
    }
    return renamed;
  }

  function writeJson(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (error) {
      console.error(`保存できませんでした: ${key}`, error);
      return false;
    }
  }

  // data-bind="名前" の要素に文字を入れる
  function setText(name, text) {
    $$(`[data-bind="${name}"]`).forEach((element) => {
      element.textContent = text;
    });
  }

  // data-bind-width="名前" のゲージの長さを変える（0〜100）
  function setGauge(name, percent) {
    const clamped = Math.max(0, Math.min(100, percent));
    $$(`[data-bind-width="${name}"]`).forEach((element) => {
      element.style.width = `${clamped}%`;
    });
    if (name === "hp" || name === "doki") {
      updatePinch(name, clamped);
    }
  }

  // 所持金がマイナスのあいだは、所持金の数字を赤く点滅させる（2026-12-09）
  function updateDebt() {
    $$('[data-bind="money"]').forEach((element) => element.classList.toggle("is-debt", state.money < 0));
  }

  // 体力・ドキドキのピンチ表示
  // 体力は50を切ると少しずつ赤へ・20以下で点滅、ドキドキは50を超えると少しずつマゼンタへ・90以上で点滅
  const PINCH = {
    hp: { color: [216, 32, 58], amount: (value) => (50 - value) / 50, blink: (value) => value <= 20 },
    doki: { color: [224, 24, 122], amount: (value) => (value - 50) / 50, blink: (value) => value >= 90 },
  };
  let themeDeep = "#c03a12";

  function updatePinch(name, value) {
    const pinch = PINCH[name];
    const t = Math.max(0, Math.min(1, pinch.amount(value)));
    const base = [1, 3, 5].map((i) => parseInt(themeDeep.slice(i, i + 2), 16));
    const mixed = base.map((v, i) => Math.round(v + (pinch.color[i] - v) * t));
    $$(`[data-bind-width="${name}"]`).forEach((element) => {
      const gauge = element.closest(".gauge");
      gauge.style.setProperty("--gauge-deep", `rgb(${mixed.join(", ")})`);
      gauge.classList.toggle(`is-pinch-${name}`, pinch.blink(value));
    });
  }

  /* ========================================
     画面サイズ（390×844 を端末に合わせて拡大縮小）
     ======================================== */

  // 画面の大きさ。iPhone のホーム画面から開いたときなどに innerHeight が実際より大きくなることがあるので、
  // 画面いっぱいの見えない枠（.viewport-probe）を測り、ほかの値と比べて小さいほうを使う
  function viewportSize() {
    const rect = document.querySelector(".viewport-probe")?.getBoundingClientRect();
    const sizes = [
      [window.innerWidth, window.innerHeight],
      [document.documentElement.clientWidth, document.documentElement.clientHeight],
    ];
    if (rect) sizes.push([rect.width, rect.height]);
    const pick = (i) => Math.min(...sizes.map((size) => size[i]).filter((v) => v > 0));
    return { width: pick(0), height: pick(1) };
  }

  function fitStage() {
    const { width, height } = viewportSize();
    // キーボードなどで上にずれたままにならないよう、ページの位置を戻す
    if (window.scrollX || window.scrollY) window.scrollTo(0, 0);
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
    const scale = Math.min(width / STAGE_WIDTH, height / STAGE_HEIGHT);
    const left = (width - STAGE_WIDTH * scale) / 2;
    const top = (height - STAGE_HEIGHT * scale) / 2;
    appElement.style.transform = `translate(${left}px, ${top}px) scale(${scale})`;

    // 余白用の背景は、画面全体を覆う大きさにする（ぼかしの端が見えないよう少し大きめ）
    const cover = Math.max(width / STAGE_WIDTH, height / STAGE_HEIGHT) * 1.08;
    const backdropLeft = (width - STAGE_WIDTH * cover) / 2;
    const backdropTop = (height - STAGE_HEIGHT * cover) / 2;
    document.querySelector(".backdrop").style.transform =
      `translate(${backdropLeft}px, ${backdropTop}px) scale(${cover})`;
  }

  // 画面ごとの下地の色（style.css の各画面の background と同じ色）
  const SCREEN_BASE = {
    install: "#000000",
    notice: "#000000",
    title: "#e9c9dc",
    prologue: "#0d0b1e",
    main: "#ece8f6",
    endroll: "#0d0b1e",
    ending: "#000000",
  };

  // 余白の表示を、ゲーム画面の背景とまったく同じ見せ方にそろえる
  // image＝{ src, left, width, dark }（ゲーム画面での置き方と同じ）。null なら画像なし（下地の色だけ）
  // fadeSeconds＝ゲーム画面の背景と同じ切り替え時間（フェードなしなら 0）
  // base＝その画面の下地の色（画像が出る前・フェードの途中に見える色）
  function setBackdrop(image, fadeSeconds = 0, base = "#000000") {
    const backdrop = document.querySelector(".backdrop");
    backdrop.style.backgroundColor = base;
    // ブラウザの上下のバー（theme-color・body の色）も、黒い画面（おすすめ・注意書き）では黒にする
    const pageColor = base === "#000000" ? "#000000" : "#120f26";
    document.body.style.backgroundColor = pageColor;
    document.querySelector('meta[name="theme-color"]').setAttribute("content", pageColor);
    backdrop.style.setProperty("--backdrop-fade", `${fadeSeconds}s`);
    const layers = Array.from(document.querySelectorAll("[data-backdrop-layer]"));
    if (!image) {
      layers.forEach((layer) => layer.classList.toggle("is-on", false));
      void backdrop.offsetWidth; // 消えた状態をいったん確定させ、次の表示でフェードが効くようにする
      return;
    }
    const current = layers.find((layer) => layer.classList.contains("is-on"));
    const key = `${image.src}|${image.left}|${image.width}|${image.dark ?? 0}`;
    if (current && current.dataset.key === key) {
      return;
    }
    const next = layers.find((layer) => layer !== current) ?? layers[0];
    const img = next.querySelector("img");
    img.src = image.src;
    img.style.left = `${image.left}px`;
    img.style.width = `${image.width}px`;
    img.style.filter = image.dark ? `brightness(${darkLevel(image.dark)})` : "";
    next.dataset.key = key;
    layers.forEach((layer) => layer.classList.toggle("is-on", layer === next));
  }

  // ゲーム画面の中を暗くしているあいだは、余白も同じように暗くする
  function syncBackdropDim() {
    const dimmed = appElement.querySelector(".dim.is-on:not(.dim--press-inner)") !== null;
    document.querySelector(".backdrop-dim").classList.toggle("is-on", dimmed);
  }

  /* ========================================
     画面管理
     ======================================== */

  const screenElements = new Map();
  $$("[data-screen]").forEach((element) => {
    screenElements.set(element.dataset.screen, element);
  });

  let currentScreen = null;
  let isTransitioning = false;
  let loadingNext = false; // true なら、次の画面の切り替えでロード画面をはさむ

  // 画面ごとの処理。onEnter は表示直後、onLeave は非表示にする直前に呼ばれる
  const screenHandlers = {
    [SCREEN.TITLE]: {
      onEnter() {
        playBgm("title");
        setStatusHidden(false); // エピローグで隠したステータスウィンドウを戻す
        setBackdrop({ src: "./assets/images/title-bg.webp", left: -42, width: 475 }, 0, SCREEN_BASE.title);
        // なっちゃんの写真を2枚から半々の確率で選ぶ
        const pick = Math.random() < 0.5 ? "1" : "2";
        $$("[data-title-photo]").forEach((element) => {
          element.hidden = element.dataset.titlePhoto !== pick;
        });
        $("[data-continue]").disabled = !hasAnySave();
      },
    },
    [SCREEN.PROLOGUE]: {
      onLeave() {
        closeMenu();
      },
    },
    [SCREEN.MAIN]: {
      onEnter() {
        // メイン画面の基本BGM（シナリオで "bgm" が指定されたらそちらに切り替わる）。
        // シナリオの頭で BGM を指定しているとき（エピローグなど）は、main を一瞬鳴らさずに最初からその曲
        playBgm(enterBgm ?? "main");
        enterBgm = null;
        renderMain();
        updateMainBackdrop();
      },
      onLeave() {
        closeAllOverlays();
        setCharZoom(null, true);
        setCinderellaLook(false);
        $(".screen--main").classList.remove("is-lift");
        appElement.classList.toggle("is-rampage", false); // 暴走中のピンクのフィルターを外す（メイン画面に戻ると renderMain で付け直す）
      },
    },
  };

  // 演出なしで画面を表示する
  function showScreen(name) {
    if (currentScreen !== null) {
      screenHandlers[currentScreen]?.onLeave?.();
    }
    screenElements.forEach((element, elementName) => {
      element.hidden = elementName !== name;
    });
    currentScreen = name;
    screenHandlers[name]?.onEnter?.();
  }

  // フェードしながら画面を切り替える
  // beforeReveal：暗転している間（新しい画面が見える前）に済ませておく準備
  // coverMs：暗くなるまでの時間（ふつうは FADE_DURATION_MS。エンドロール・エンディング表示の前だけ長くする）
  async function changeScreen(name, beforeReveal, coverMs = FADE_DURATION_MS) {
    if (!screenElements.has(name)) {
      console.error(`画面が見つかりません: ${name}`);
      return;
    }
    if (isTransitioning) {
      return;
    }
    isTransitioning = true;
    const withLoadingScreen = loadingNext;
    loadingNext = false;
    if (coverMs !== FADE_DURATION_MS) {
      fadeElement.style.setProperty("--fade-duration", `${coverMs}ms`);
    }
    fadeElement.classList.add("is-blocking", "is-covered");
    try {
      await wait(coverMs);
      fadeElement.style.removeProperty("--fade-duration"); // 明るくなるほうはいつもの速さ
      if (withLoadingScreen) {
        // 次の画面で流す曲の準備ができるまで、ロード画面を出す
        await runLoading(name === SCREEN.TITLE ? "title" : enterBgm ?? "main");
      }
      showScreen(name);
      beforeReveal?.();
      screenElements.get(name).focus({ preventScroll: true });
      fadeElement.classList.remove("is-covered");
      await wait(FADE_DURATION_MS);
    } finally {
      // 途中でエラーが起きても、幕が残って操作不能にならないようにする
      hideLoading();
      fadeElement.classList.remove("is-covered", "is-blocking");
      fadeElement.style.removeProperty("--fade-duration");
      isTransitioning = false;
    }
  }

  /* ========================================
     ロード画面（2026-12-10 承認 mock/loading_tips.html）
     BGM の準備が終わるまで TIPS を出し、無音のまま画面が出ないようにする。
     出す場所：注意書き→タイトル／はじめから／つづきから・ロード／タイトルに戻る／ライブ会場に入る前（シナリオの "loading"）
     ======================================== */

  const LOADING_MIN_MS = 2500; // 最低でも出しておく時間
  const LOADING_MAX_MS = 10000; // 曲が届かなくても先へ進む時間

  // トピック（ここに1行足すだけで増やせる）
  // cat＝カテゴリー（GAME TIPS／CHARACTER／OSHI-KATSU）／art＝下の ART の名前か、顔の画像（face:natsu）／title＝タイトル／text＝説明文
  const TOPICS = [
    { cat: "GAME TIPS", art: "slipper", title: "シンデレラピース", text: "ピースを5つ集めると、なっちゃんに魔法がかかる！？" },
    { cat: "GAME TIPS", art: "heart", title: "推しのことで頭がいっぱい", text: "溺沼中は行動が制限されるが、獲得ポイントが倍増！" },
    { cat: "GAME TIPS", art: "pumpkin", title: "ハロウィンウィーク", text: "獲得できるドキドキポイントが倍増！" },
    { cat: "OSHI-KATSU", art: "video", title: "SNS・動画投稿", text: "次のターンのライブ成功率が上昇！" },
    { cat: "CHARACTER", art: "face:rival", title: "ライバルオタク", text: "お金持ち。本名は羅威張拓雄（らいばる たくお）。" },
    { cat: "OSHI-KATSU", art: "gift", title: "推しへのプレゼント", text: "メンバーの好きなものを贈ると、もっと喜んでもらえるかも？" },
    { cat: "GAME TIPS", art: "calendar", title: "平日・週末", text: "平日と週末で獲得ポイントや消費体力が変わる！？" },
    { cat: "GAME TIPS", art: "budokan", title: "日本武道館", text: "すいあれぱわーを集めて、日本武道館を目指そう！" },
    { cat: "CHARACTER", art: "face:natsu", title: "島田菜津美", text: "世界一可愛い。" },
    // TRUE END のヒント（2026-12-15）
    { cat: "GAME TIPS", art: "face:natsu-cinderella", title: "TRUE END", titleClass: "is-lavender", text: "すべての条件を満たすと、物語の本当の結末が見られる……！？" },
    { cat: "GAME TIPS", art: "talk", title: "最初の出会い", text: "初めての特典会で、誰を選ぶかが運命を分ける……！？" },
    { cat: "GAME TIPS", art: "phone", title: "クラウドファンディング", text: "支援額によって、特別なイベントに参加できるかも？" },
    { cat: "GAME TIPS", art: "heart", title: "一途な想い", text: "最後まで、なっちゃんを推し続けよう。" },
    { cat: "GAME TIPS", art: "face:natsu", title: "好感度MAX", text: "なっちゃんの好感度が最大になると、何かが起きる……！？" },
    // 話題のマーク（シンデレラピース）と上がるステータス（2026-12-15）
    { cat: "GAME TIPS", art: "piece:glassSlipper", title: "ガラスの靴のマーク", text: "なっちゃんの特典会で、このマークの話題を選ぶと好感度が上がりやすい！" },
    { cat: "GAME TIPS", art: "piece:tiara", title: "ティアラのマーク", text: "なっちゃんの特典会で、このマークの話題を選ぶと自信が上がりやすい！" },
    { cat: "GAME TIPS", art: "piece:dress", title: "ドレスのマーク", text: "なっちゃんの特典会で、このマークの話題を選ぶとモチベーションが上がりやすい！" },
    { cat: "GAME TIPS", art: "piece:pumpkinCarriage", title: "かぼちゃの馬車のマーク", text: "なっちゃんの特典会で、このマークの話題を選ぶと知名度が上がりやすい！" },
    { cat: "GAME TIPS", art: "piece:magicWand", title: "魔法の杖のマーク", text: "なっちゃんの特典会で、このマークの話題を選ぶとパフォーマンスが上がりやすい！" },
  ];

  const tipSvg = (body) => `<svg viewBox="0 0 64 64" aria-hidden="true" stroke-linejoin="round" stroke-linecap="round">${body}</svg>`;
  const ART = {
    slipper: tipSvg('<g transform="scale(2.67)"><path d="M2.5 14.5c2.6.2 4.4-.9 6-3.3 1.6 2 3.8 3.4 6.6 3.8l4.6.7c1.3.2 2 1 2 2.1v1.2H9.2l-2.3-2.4-1.3 4.1H3.8l.6-4.4H2.5z" fill="#bfe9ff" stroke="#3f8fc4" stroke-width="1.2"/><path d="M11 13.6l1.2 1.4M14 15l.8 1" stroke="#fff" stroke-width="1.2"/></g><path d="M47 5l2.500 8 8 2.500-8 2.500-2.500 8-2.500-8-8-2.500 8-2.500zM20 9l1.500 5 5 1.500-5 1.500-1.500 5-1.500-5-5-1.500 5-1.500z" fill="#ffe27a" stroke="#b8860b" stroke-width="1.600"/>'),
    heart: tipSvg('<path d="M32 56C9 41 5 29 9.500 19.500c5-10 18-9 22.500 1.500 4.500-10.500 17.500-11.500 22.500-1.500C59 29 55 41 32 56z" fill="#ff5fa8" stroke="#b01f62" stroke-width="3"/><path d="M17 22c1.500-3 4.500-4 7-3" fill="none" stroke="#fff" stroke-width="3.500"/><path d="M8 34h13l4-8 7 18 6-12 3 4h14" fill="none" stroke="#fff" stroke-width="3.500"/>'),
    pumpkin: tipSvg('<path d="M33 16c0-5 2-8 7-10" fill="none" stroke="#4f8a32" stroke-width="5"/><ellipse cx="32" cy="37" rx="25" ry="20" fill="#ffa64d" stroke="#c4601a" stroke-width="3"/><path d="M20 20c-5 8-5 26 0 34M44 20c5 8 5 26 0 34" fill="none" stroke="#e27f2c" stroke-width="2.500"/><path d="M17 34l6-8 6 8zM35 34l6-8 6 8z" fill="#4a2160"/><path d="M15 40c5 3 7 3 8 3v4h5v-3.500h8V47h5v-4c2 0 4-.500 8-3-2 8-9 13-17 13s-15-5-17-13z" fill="#4a2160"/>'),
    gift: tipSvg('<rect x="10" y="28" width="44" height="28" rx="4" fill="#ffb3d9" stroke="#b03a7c" stroke-width="3"/><rect x="6" y="20" width="52" height="11" rx="3.5" fill="#ff8fc4" stroke="#b03a7c" stroke-width="3"/><path d="M28 20h8v36h-8z" fill="#ffe27a" stroke="#b8860b" stroke-width="2.4"/><path d="M32 20c-4-10-15-13-17-7-1.500 5 7 7 17 7zM32 20c4-10 15-13 17-7 1.500 5-7 7-17 7z" fill="#ffe27a" stroke="#b8860b" stroke-width="2.6"/>'),
    calendar: tipSvg('<rect x="8" y="13" width="48" height="43" rx="6" fill="#fff" stroke="#4a4f9e" stroke-width="3"/><path d="M8 19a6 6 0 0 1 6-6h36a6 6 0 0 1 6 6v7H8z" fill="#8f8ae0" stroke="#4a4f9e" stroke-width="3"/><path d="M20 8v9M44 8v9" stroke="#4a4f9e" stroke-width="4.500"/><rect x="15" y="33" width="14" height="16" rx="3" fill="#5e6ca8"/><rect x="35" y="33" width="14" height="16" rx="3" fill="#ff5f7e"/>'),
    budokan: tipSvg('<path d="M32 6l3 5-3 4-3-4z" fill="#ffd95a" stroke="#b8860b" stroke-width="2"/><path d="M32 14C26 23 16 27 5 31l5 6h44l5-6C48 27 38 23 32 14z" fill="#a9b4f2" stroke="#4a4f9e" stroke-width="3"/><path d="M11 37h42v19H11z" fill="#f2efff" stroke="#4a4f9e" stroke-width="3"/><path d="M20 38v17M44 38v17" stroke="#4a4f9e" stroke-width="2.500"/><path d="M26 56V46a6 6 0 0 1 12 0v10z" fill="#ffd95a" stroke="#b8860b" stroke-width="2.500"/>'),
    moon: tipSvg('<path d="M47 39A22 22 0 1 1 27 9a18 18 0 0 0 20 30z" fill="#ffe27a" stroke="#b8860b" stroke-width="3"/><path d="M42 10h10l-10 11h10M50 27h7l-7 8h7" fill="none" stroke="#5d68b8" stroke-width="3.500"/>'),
    phone: tipSvg('<rect x="15" y="5" width="34" height="54" rx="7" fill="#fff" stroke="#8a3f9c" stroke-width="3"/><rect x="20" y="13" width="24" height="34" rx="2.500" fill="#ffd9ec"/><circle cx="32" cy="53" r="2.200" fill="#8a3f9c"/><path d="M32 41c-9-6-9.500-11-7.800-13.500 2-3 6.300-2.300 7.800 1 1.500-3.300 5.800-4 7.800-1C41.500 30 41 35 32 41z" fill="#ff4f9a" stroke="#b01f62" stroke-width="2"/>'),
    video: tipSvg('<rect x="6" y="14" width="52" height="38" rx="8" fill="#fff" stroke="#b01f62" stroke-width="3"/><rect x="12" y="20" width="40" height="26" rx="4" fill="#ff8fc4"/><path d="M27 25.500v15L41 33z" fill="#fff" stroke="#b01f62" stroke-width="2.500"/><path d="M50 6l1.500 5 5 1.500-5 1.500-1.500 5-1.500-5-5-1.500 5-1.500z" fill="#ffe27a" stroke="#b8860b" stroke-width="1.600"/>'),
    talk: tipSvg('<path d="M12 8h32a7 7 0 0 1 7 7v14a7 7 0 0 1-7 7H27l-10 9v-9h-5a7 7 0 0 1-7-7V15a7 7 0 0 1 7-7z" fill="#ff9fce" stroke="#b01f62" stroke-width="3"/><path d="M28 29c-7-4.700-7.500-8.500-6.200-10.500 1.600-2.400 5-1.800 6.200.8 1.200-2.600 4.600-3.200 6.200-.8C35.500 20.500 35 24.300 28 29z" fill="#fff"/><path d="M57 27v15a6 6 0 0 1-6 6v8l-9-8H33" fill="none" stroke="#8a3f9c" stroke-width="3"/>'),
  };
  const TIARA = '<svg class="ld-tiara" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 17.500L4.600 8.500l4 4.200L12 5.500l3.400 7.200 4-4.200L21 17.500z" fill="#ffd95a" stroke="#b8860b" stroke-width="1.300" stroke-linejoin="round"/><rect x="3" y="17.500" width="18" height="2.600" rx="1" fill="#ffd95a" stroke="#b8860b" stroke-width="1.300"/><circle cx="12" cy="13.600" r="1.800" fill="#8fd0ff" stroke="#3f8fc4" stroke-width=".9"/></svg>';
  const SPOTS = [[28, 60, 16], [340, 44, 20], [70, 118, 10], [318, 132, 12], [14, 300, 14], [366, 350, 16], [20, 520, 18], [360, 560, 12], [56, 640, 12], [330, 650, 18], [190, 30, 12], [250, 690, 10]];
  // トピックの顔の画像は先に読み込んでおく
  ["natsu", "natsu-cinderella", "rival"].forEach((name) => {
    new Image().src = `./assets/images/faces/${name}.webp`;
  });

  let lastTopic = null;

  function showTopic() {
    // 同じトピックを続けて出さない
    const rest = TOPICS.filter((topic) => topic !== lastTopic);
    const topic = rest[Math.floor(Math.random() * rest.length)];
    lastTopic = topic;
    const art = topic.art.startsWith("face:")
      ? `<img class="one" src="./assets/images/faces/${topic.art.slice(5)}.webp" alt="">${topic.art === "face:natsu" ? TIARA : ""}`
      : topic.art.startsWith("piece:")
        ? CINDERELLA_PIECES.find((piece) => piece.key === topic.art.slice(6))?.svg ?? "" // 話題のボタンと同じピースのマーク
        : ART[topic.art];
    $("[data-ld-ticket]").innerHTML = `<article class="ld-ticket${topic.text.length > 48 ? " is-long" : ""}" data-cat="${topic.cat}"><div class="ld-ticket-paper">
      <div class="ld-ticket-stub"><div class="ld-ticket-cat"><b>TOPIC</b>${topic.cat}</div><div class="ld-ticket-art">${art}</div></div>
      <div class="ld-ticket-body"><h1 class="ld-ticket-title${topic.titleClass ? ` ${topic.titleClass}` : ""}">${phraseHtml(topic.title)}</h1><p class="ld-ticket-text">${phraseHtml(topic.text)}</p></div>
      </div><div class="ld-ticket-cut"></div></article>`;
  }

  function setLoadingProgress(value) {
    const load = $("[data-ld]");
    const percent = Math.round(value * 100);
    load.style.setProperty("--p", value);
    load.classList.toggle("is-done", value >= 1);
    load.setAttribute("aria-valuenow", percent);
    $("[data-ld-pct]").textContent = `${percent}%`;
  }

  // 画面が暗くなっている間に呼ぶ：ロード画面を出し、key の曲の準備ができるまで待って、また暗くして消す
  async function runLoading(key) {
    const loading = $("[data-loading]");
    unlockAudio();
    if (!$("[data-ld-text]").textContent) {
      $("[data-ld-text]").innerHTML = [..."LOADING..."].map((ch, index) => `<span style="--i:${index}">${ch}</span>`).join("");
      $("[data-ld-sparks]").innerHTML = SPOTS.map(([x, y, size], index) =>
        `<i class="ld-spark" style="left:${x}px;top:${y}px;--s:${size}px;--d:${(index * 0.37) % 3.2}s"></i>`).join("");
    }
    showTopic();
    setLoadingProgress(0);
    setBackdrop({ src: "./assets/images/title-bg.webp", left: -42, width: 475 }, 0, SCREEN_BASE.title);
    loading.hidden = false;
    appElement.classList.add("is-loading");
    fadeElement.classList.remove("is-covered");
    const start = performance.now();
    let ready = false;
    const song = key && bgm.context ? loadBgm(key).catch(() => null) : Promise.resolve(null);
    Promise.race([song, wait(LOADING_MAX_MS)]).then(() => {
      ready = true;
    });
    for (;;) {
      const elapsed = performance.now() - start;
      const value = Math.min(elapsed / LOADING_MIN_MS, ready ? 1 : 0.92);
      setLoadingProgress(value);
      if (value >= 1) {
        break;
      }
      await wait(100);
    }
    await wait(300); // 100% を見せてから消す
    fadeElement.classList.add("is-covered");
    await wait(FADE_DURATION_MS);
    hideLoading();
  }

  function hideLoading() {
    $("[data-loading]").hidden = true;
    appElement.classList.remove("is-loading");
  }

  // 画面はそのままで、ロード画面をはさむ（ライブ・メニューのロード）。beforeReveal：暗い間に済ませる準備
  async function withLoading(key, beforeReveal) {
    while (isTransitioning) {
      await wait(50);
    }
    isTransitioning = true;
    fadeElement.classList.add("is-blocking", "is-covered");
    try {
      await wait(FADE_DURATION_MS);
      await runLoading(key);
      // 前の場面のメッセージ（支払いなど）が、ロード画面のあとに残らないように消す（2026-12-11）
      clearStack();
      setLineSpeaker(lineElements(), null);
      $("[data-line-body]").textContent = "";
      const result = await beforeReveal();
      if (currentScreen === SCREEN.MAIN) {
        updateMainBackdrop();
      }
      fadeElement.classList.remove("is-covered");
      await wait(FADE_DURATION_MS);
      return result;
    } finally {
      hideLoading();
      fadeElement.classList.remove("is-covered", "is-blocking");
      isTransitioning = false;
    }
  }

  /* ========================================
     ゲームの状態と表示
     ======================================== */

  let state = createInitialState();

  // 最推しのテーマカラーをメイン画面に反映する
  function applyOshiTheme() {
    // 最推しが決まるまではプレイヤーのネイビー
    const member = cinderellaLook ? { ...CINDERELLA_COLOR, key: null } : MEMBER_BY_KEY[state.oshi] ?? { ...PLAYER_COLOR, key: null };
    const root = document.documentElement.style;
    root.setProperty("--oshi-rgb", member.rgb);
    root.setProperty("--oshi-deep", member.deep);
    themeDeep = member.deep;
    updatePinch("hp", state.hp);
    updatePinch("doki", state.doki);
    root.setProperty("--oshi-win", windowColorOf(member.rgb));
    // これい（白）は枠が見えにくいので、少し濃いグレーで縁取る
    root.setProperty("--oshi-ring", member.key === "これい" ? "#858795" : "rgba(42, 35, 96, 0.22)");
    root.setProperty("--oshi-pill", member.key === "これい" ? "#9a9caa" : `rgb(${member.rgb})`);
  }

  function groupPower() {
    const natsu = NATSU_STATS.reduce((sum, name) => sum + (state.natsu[name] ?? 0), 0);
    const others = Object.values(state.likes).reduce((sum, value) => sum + value, 0);
    return natsu + others;
  }

  function isWeekday() {
    return turnOf(state.turn).half === "平日";
  }

  function renderMain() {
    applyOshiTheme();
    setText("oshiName", cinderellaLook ? "シンデレラ" : state.oshi ?? "？？？"); // 最推しが決まるまでは ？？？
    renderTurnPlan();
    $$('[data-bind="date"]').forEach((plate) => {
      // 日付が切り替わっている途中は、新しい日付のほうだけを書き換える（全部を書き換えると、札が2段になって崩れる。2026-12-09）
      const changing = plate.classList.contains("is-changing") ? plate.querySelector(".date-new") : null;
      (changing ?? plate).innerHTML = dateHtml(dateLabel(state.turn));
    });
    setText("money", formatYen(state.money));
    updateDebt();
    setText("hp", String(state.hp));
    setText("doki", String(state.doki));
    setGauge("hp", state.hp);
    setGauge("doki", state.doki);

    // 所持金がマイナスのときはバイトと休む（睡眠だけ。整体はお金が足りないので押せない。2026-12-13）しか選べない
    const inDebt = state.money < 0;
    const rampage = isRampage();
    $$(".action-button").forEach((button) => {
      if (rampage) {
        // 暴走中はライブだけ（所持金がマイナスでも行ける）
        button.disabled = button.dataset.detail !== "live";
      } else {
        button.disabled = (inDebt && button.dataset.detail !== "baito" && button.dataset.detail !== "rest")
          || (button.dataset.detail === "live" && isLiveClosedByTaiwan());
      }
    });
    if (!rampage) {
      pinkOff = false;
    }
    appElement.classList.toggle("is-rampage", rampage && !pinkOff && currentScreen === SCREEN.MAIN); // ピンクのフィルターはメイン画面だけ（タイトルなどにかけない）
    $("[data-rampage-badge]").hidden = !rampage;
    // ドキドキは最推しが決まってから表示（ほかの行の位置は変えない）
    $("[data-doki-row]").classList.toggle("is-off", !state.oshi); // 最推しが決まるまでは出さない（最推しならだれでも動く。2026-12-16）

    // バイトの報酬（平日・土日で額が変わる）。体力が足りなくても、ボタンにはふつうの額を出す（もらえるのは残りの体力の割合。2026-12-24）。体力0のときは押せない（2026-12-16）
    Object.entries(BAITO).forEach(([kind, job]) => {
      const pay = isWeekday() ? job.weekday : job.weekend;
      const hp = isWeekday() ? job.hpWeekday : job.hpWeekend;
      setText(`pay-${kind}`, formatPrice(pay));
      setText(`hp-${kind}`, `-${hp}`);
      const button = $(`[data-choice="baito-${kind}"]`);
      if (button) {
        button.disabled = state.hp <= 0;
      }
    });
    // 推し活の体力消費（平日は土日の2倍。プレゼント購入は使わないので 0。2026-12-08 承認 B案 mock/detail_hp.png）
    Object.entries(OSHI_ACTIONS).forEach(([choice, action]) => {
      setText(`hp-${choice}`, `-${action.hp * (isWeekday() ? 2 : 1)}`);
      // 体力0のときは押せない（体力0のままくり返してステータスを上げられないように。2026-12-16）
      const button = $(`[data-choice="${choice}"]`);
      if (button) {
        button.disabled = state.hp <= 0;
      }
    });
    setText("hp-oshi-present", "0");
    // 休む：睡眠（通常の回復量）・整体（体力+100・平日2,000円／土日10,000円。お金が足りないときは押せない）
    setText("hp-rest-sleep", `+${(isWeekday() ? REST_HP.weekday : REST_HP.weekend).restGood}`);
    setText("hp-rest-seitai", `+${SEITAI.hp}`);
    // 金額・体力の札はライブのチケットと同じ書き方（2026-12-10）
    setText("price-sleep", formatPrice(0));
    setText("price-seitai", formatPrice(seitaiPrice()));
    const seitai = $('[data-choice="rest-seitai"]');
    if (seitai) {
      seitai.disabled = state.money < seitaiPrice();
    }
    // ライブの体力消費（チケットのボタン）
    setText("hp-live", `-${liveHpCost()}`);
    renderLiveTicket();
  }

  /* ========================================
     アクションエリア（ウィンドウは常に1つだけ）
     ======================================== */

  function showPanel(name) {
    $$("[data-panel]").forEach((element) => {
      element.hidden = element.dataset.panel !== name;
    });
    updateSkipButton();
    renderTurnPlan(); // イベントの最後でタイトルを消したあと、次に画面が出たところでそのターンの予定を出す
  }

  /* ========================================
     ステータスの増減（数字がカウントし、上昇＝水色・減少＝赤、増減の数字が浮かんで消える）
     ======================================== */

  // ドキドキがMAXになって暴走モードになるときの体力の回復量（2026-12-09）
  const RAMPAGE_HEAL = 50;

  const STAT_LIMITS = {
    hp: { min: 0, max: 100 },
    doki: { min: 0, max: 100 },
    money: { min: -Infinity, max: Infinity },
  };

  function formatStat(key, value) {
    return key === "money" ? formatYen(value) : String(value);
  }

  function formatDelta(key, diff) {
    const sign = diff > 0 ? "+" : "-";
    const amount = Math.abs(diff);
    return key === "money" ? `${sign}${amount.toLocaleString("ja-JP")}円` : `${sign}${amount}`;
  }

  // state の値を変え、ステータスウィンドウに演出付きで反映する。実際に変わった量を返す
  function changeStat(key, diff) {
    const limit = STAT_LIMITS[key];
    const from = state[key];
    const to = Math.max(limit.min, Math.min(limit.max, from + diff));
    state[key] = to;
    const actual = to - from;
    if (actual === 0) {
      return 0;
    }
    noticeFx(() => animateStat(key, from, to)); // スキップ中は、終わりでまとめて見せるときに動かす
    return actual;
  }

  function animateStat(key, from, to) {
    const actual = to - from;
    const valueElement = $(`[data-stat-value="${key}"]`);
    const direction = actual > 0 ? "is-up" : "is-down";
    valueElement.classList.remove("is-up", "is-down");
    valueElement.classList.add(direction);
    if (key !== "money") {
      setGauge(key, to);
    }

    const steps = 16;
    let step = 0;
    const timer = setInterval(() => {
      step += 1;
      const value = step >= steps ? to : Math.round(from + (actual * step) / steps);
      valueElement.textContent = formatStat(key, value);
      if (step >= steps) {
        clearInterval(timer);
        if (key === "money") {
          updateDebt(); // 数え終わったところで、マイナスなら赤く点滅させる
        }
      }
    }, 50);
    setTimeout(() => valueElement.classList.remove(direction), 1400);

    const delta = $(`[data-delta="${key}"]`);
    delta.textContent = formatDelta(key, actual);
    delta.classList.remove("is-showing", "up", "down");
    void delta.offsetWidth; // アニメーションを最初からやり直す
    delta.classList.add("is-showing", actual > 0 ? "up" : "down");
  }

  /* ========================================
     セリフ（色分け・強調・増減メッセージ）
     ・メンバー名（あだ名・本名・別の呼び名）はメンバー色
     ・**強調** は少し大きく、話者の色を薄くした色
     ・{+…} は水色、{-…} は赤（ステータス増減のメッセージ）
     ======================================== */

  const PLAYER_COLOR = { rgb: "94, 108, 168", deep: "#1b2350" };
  // ライバルオタク（メンバー・主人公とかぶらないゴールド。2026-12-02 承認 A案）
  const RIVAL_COLOR = { rgb: "214, 168, 50", deep: "#6e5208" };
  // スタッフ（チャコール）
  const STAFF_COLOR = { rgb: "88, 92, 104", deep: "#26282e" };
  const UP_COLOR = { fill: "#80d0f8", deep: "#0b5a8c" };
  const DOWN_COLOR = { fill: "#f2697a", deep: "#8c1426" };
  // 変化なし（体力が満タンなど）
  const SAME_COLOR = { fill: "#ffd94a", deep: "#8a6a00" };
  // システムメッセージ（心の声と同じ出し方。{~…}。明るいグレーの文字＋濃いチャコールの縁、セリフウィンドウはスタッフと同じチャコール。
  // 2026-12-10 ラベンダーから変更（ラベンダーはシンデレラピースにゆずった））
  const SYSTEM_COLOR = { fill: "#e3e5ea", deep: "#26282e" };
  // シンデレラピースを手に入れた（ラベンダー。{^…}。2026-12-10 承認 mock/piece_get.html）
  const PIECE_COLOR = { fill: "#d9c8ff", deep: "#4a2a8a" };
  // 暴走（ドキドキMAX）
  const PINK_COLOR = { fill: "#ff8cc6", deep: "#a3155f" };

  const NAME_LIST = (() => {
    const list = [];
    MEMBERS.forEach((member) => {
      list.push([member.key, member.key], [member.full, member.key]);
    });
    [["つんた", "りおな"], ["ありえってぃ", "ありたん"], ["これれ", "これい"], ["ろく", "ろくちゃん"]]
      .forEach((pair) => list.push(pair));
    return list.sort((a, b) => b[0].length - a[0].length);
  })();

  // 話者。null＝主人公の心の声。プレイヤーの名前は入力前は「？？？」
  // スタッフの名前プレートは、いったんプレイヤーと同じ色
  // シンデレラの姿のなっちゃん（シンデレラチケットの変身中・卒業の再会）。名前プレート・セリフウィンドウ・ステータスウィンドウをラベンダーにする。
  // シナリオの { "look": "cinderella" } で始まり、{ "look": null } か次のシナリオで元に戻る（セーブはシナリオの頭からなので、状態には持たない。2026-12-11）
  const CINDERELLA_COLOR = { rgb: "179, 168, 227", deep: "#3d3477" };
  const CINDERELLA_SPEAKER = "なっちゃん（シンデレラ）"; // ログに残すときの話者
  let cinderellaLook = false;

  function setCinderellaLook(on) {
    if (cinderellaLook === on) {
      return;
    }
    cinderellaLook = on;
    renderMain();
  }

  function speakerOf(who) {
    if (who === CINDERELLA_SPEAKER || (who === "なっちゃん" && cinderellaLook)) {
      return { ...MEMBER_BY_KEY["なっちゃん"], ...CINDERELLA_COLOR };
    }
    if (who && MEMBER_BY_KEY[who]) {
      return MEMBER_BY_KEY[who];
    }
    if (who === "ライバルオタク") {
      return { ...RIVAL_COLOR, key: who, full: "羅威張拓雄" }; // 名前プレートは名前（らいばる たくお。2026-12-09）
    }
    if (who === "スタッフ") {
      return { ...STAFF_COLOR, key: who, full: who };
    }
    if (who === "？？？（スタッフ）") {
      // 正体を伏せたスタッフ（名前プレート「？？？」・チャコール。シンデレラチケットの「まもなく、お時間でーす！」。2026-12-10）
      return { ...STAFF_COLOR, key: who, full: "？？？" };
    }
    if (who === "？？？") {
      // 正体を伏せた話者（名前プレート「？？？」・シンデレラのラベンダー。卒業シナリオの再会。2026-12-11 オレンジから変更）
      return { ...CINDERELLA_COLOR, key: who, full: who };
    }
    return { ...PLAYER_COLOR, key: "プレイヤー", full: state.playerName || "？？？" };
  }

  function escapeHtml(text) {
    return text.replace(/[&<>"]/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[char]);
  }

  // 文章を色ごとの区切りに分ける
  function richSegments(text, who) {
    const speaker = speakerOf(who);
    const light = `rgb(${speaker.rgb.split(",").map((value) => Math.round(Number(value) * 0.5 + 127.5)).join(", ")})`;
    // シンデレラの見た目（ラベンダー）の間は、なっちゃんの名前をオレンジにしない（2026-12-12）
    const plainNatsu = cinderellaLook || who === CINDERELLA_SPEAKER || who === "？？？";
    const segments = [];
    let strong = false;

    const emit = (part, forced) => {
      let rest = part;
      while (rest.length > 0) {
        let hit = null;
        let at = rest.length;
        NAME_LIST.forEach((name) => {
          const position = rest.indexOf(name[0]);
          if (position !== -1 && position < at) {
            at = position;
            hit = name;
          }
        });
        if (at > 0) {
          segments.push({
            text: rest.slice(0, at),
            fill: forced ? forced.fill : (strong ? light : "#ffffff"),
            deep: forced ? forced.deep : speaker.deep,
            strong,
          });
        }
        if (!hit) {
          break;
        }
        const member = MEMBER_BY_KEY[hit[1]];
        if (plainNatsu && hit[1] === "なっちゃん") {
          segments.push({ text: hit[0], fill: forced ? forced.fill : (strong ? light : "#ffffff"), deep: forced ? forced.deep : speaker.deep, strong });
        } else {
          segments.push({ text: hit[0], fill: `rgb(${member.rgb})`, deep: member.deep, strong });
        }
        rest = rest.slice(at + hit[0].length);
      }
    };

    text.split(/(\*\*|\{[+=!~^_-][^}]*\})/).forEach((token) => {
      if (!token) {
        return;
      }
      if (token === "**") {
        strong = !strong;
        return;
      }
      if (/^\{[+=!~^_-]/.test(token)) {
        if (token[1] === "_") {
          // {_…}：名前の色を付けない（ふつうの文字の色のまま。2026-12-12）
          segments.push({ text: token.slice(2, -1), fill: strong ? light : "#ffffff", deep: speaker.deep, strong });
          return;
        }
        emit(token.slice(2, -1), token[1] === "+" ? UP_COLOR : token[1] === "=" ? SAME_COLOR : token[1] === "!" ? PINK_COLOR
          : token[1] === "~" ? SYSTEM_COLOR : token[1] === "^" ? PIECE_COLOR : DOWN_COLOR);
        return;
      }
      emit(token, null);
    });
    return segments;
  }

  function plainLength(text) {
    return text.replace(/\*\*/g, "").replace(/\{[+=!~^_-]([^}]*)\}/g, "$1").length;
  }

  // 文節の区切り（BudouX の日本語モデル。assets/vendor/budoux-ja-model.js。2026-12-05 承認 mock/wrap_compare.png）。
  // 区切りの位置（文字の番号）の一覧を返す。この位置でだけ折り返す（word-break: keep-all ＋ <wbr>）
  const phraseCache = new Map();
  const KANJI = /^[一-鿿㐀-䶿々]$/; // 漢字（「々」も）
  // 途中で折り返さない言葉（2026-12-10）
  const NO_BREAK_WORDS = /間に合[えわいう]|また来てね|とびきり|盛り上が|いつもどおり|あっという間|当たり前|もう一[回度つ枚]|おはよう|少しずつ|Sweet Alley|しょうが(?:ない|なく)|ゆるむ|目覚まし代わりに|通い始め/g;
  // 行の頭に来てほしくない文字・言葉（前の文節につなげる。「（笑）」「♡」「もん。」「やつ」の「つ」など）
  const NO_BREAK_HEAD = /^(?:[っゃゅょぁぃぅぇぉー〜…、。！？♡）」』]|（笑|（涙|つ[。！？」じ]|もん[。！？」ね]|ずつ|お[！。」]|おう|ほう[がは]|なんで。)/;
  // 前と後ろの組み合わせで、つなげたままにするもの
  const NO_BREAK_JOINS = [
    [/ん$/, /^でき[たて]/], // 睨ん／できた
    [/を$/, /^(?:して|する|した)/], // 背伸びを／して
    [/(?:この|その|あの)$/, /^./],
    [/(?:^|[^ぁ-ん])や$/, /^つ/],
    [/[てで]$/, /^(?:もら|くれ|くだ|いただ|いる|いた(?!ず)|いて|いく|いけ|いっ[たてち]|きた|きて|くる|しま|おい[てた]|ある|あっ|あげ|ほし)/], // 支えて／もらう
    [/[るたいな]$/, /^(?:こと|もの|人(?!々|ひと)|日(?!本)|頃|ところ|とき|ため|くらい|はず|わけ|ほう)/], // 支援した／人
    [/と$/, /^(?:いう|して)/],
    [/に$/, /^(?:いても|した|して|なる|なり|なっ|なれ)/], // 力に／なれる
  ];
  function phraseBreaks(text) {
    const model = window.BUDOUX_JA_MODEL;
    if (!model) {
      return new Set();
    }
    if (phraseCache.has(text)) {
      return phraseCache.get(text);
    }
    const total = Object.values(model).reduce((sum, group) => sum + Object.values(group).reduce((a, b) => a + b, 0), 0);
    const get = (group, key) => model[group]?.[key] ?? 0;
    const chars = [...text];
    const breaks = new Set();
    for (let i = 1; i < chars.length; i += 1) {
      const c = (k) => chars[i + k] ?? "";
      let score = -total;
      if (i > 2) {
        score += 2 * (get("UW1", c(-3)) + get("TW1", c(-3) + c(-2) + c(-1)));
      }
      if (i > 1) {
        score += 2 * (get("UW2", c(-2)) + get("BW1", c(-2) + c(-1)) + get("TW2", c(-2) + c(-1) + c(0)));
      }
      score += 2 * (get("UW3", c(-1)) + get("UW4", c(0)) + get("BW2", c(-1) + c(0)));
      if (i + 1 < chars.length) {
        score += 2 * (get("UW5", c(1)) + get("BW3", c(0) + c(1)) + get("TW3", c(-1) + c(0) + c(1)));
      }
      if (i + 2 < chars.length) {
        score += 2 * (get("UW6", c(2)) + get("TW4", c(0) + c(1) + c(2)));
      }
      // 漢字と漢字の間では区切らない（モデルが「笑/顔」のように熟語の途中で区切ることがあるため。2026-12-06）
      if (score > 0 && !(KANJI.test(c(-1)) && KANJI.test(c(0)))) {
        breaks.add(i);
      }
    }
    // かぎかっこの前では折り返せる（「」の中の途中で切れないように）
    for (let i = 2; i < chars.length; i += 1) {
      if (/[「『]/.test(chars[i]) || chars.slice(i - 4, i).join("") === "代わりに" || (/[でにがは]/.test(chars[i - 1]) && chars.slice(i, i + 4).join("") === "いっぱい")) {
        breaks.add(i);
      }
    }
    // 途中で折り返さない言葉・つながり（NO_BREAK_WORDS・NO_BREAK_JOINS。2026-12-10）
    const offset = []; // 文字列の位置 → 文字の番号
    chars.forEach((ch, index) => {
      for (let k = 0; k < ch.length; k += 1) {
        offset.push(index);
      }
    });
    for (const hit of text.matchAll(NO_BREAK_WORDS)) {
      for (let k = 1; k < hit[0].length; k += 1) {
        breaks.delete(offset[hit.index + k]);
      }
    }
    for (const i of [...breaks]) {
      const before = chars.slice(0, i).join("");
      const after = chars.slice(i).join("");
      if (NO_BREAK_HEAD.test(after) || NO_BREAK_JOINS.some(([left, right]) => left.test(before) && right.test(after))) {
        breaks.delete(i);
      }
    }
    phraseCache.set(text, breaks);
    return breaks;
  }

  // セリフの折り返しの位置を決める（2026-12-10）。行の数はいちばん少ないまま、
  // ・「。」「！」「？」「、」のあとで折り返すのを優先し
  // ・各行の長さをなるべくそろえる（最後の行だけ「よ！」などの数文字にならないように）
  // 返すのは、その前で改行する文字の番号（Set）。測れないとき・1つの文節が1行に入らないときは空（<wbr> に任せる）
  const layoutCache = new Map();
  const layoutCanvas = document.createElement("canvas").getContext("2d");
  function lineLayout(segments, el) {
    const none = new Set();
    const width = el?.clientWidth ?? 0;
    const style = width ? getComputedStyle(el) : null;
    const size = style ? parseFloat(style.fontSize) : 0;
    if (!size || !layoutCanvas) {
      return none;
    }
    const spacing = parseFloat(style.letterSpacing) || 0;
    const fonts = document.fonts?.status ?? "";
    const key = [width, style.fontWeight, size, spacing, fonts, ...segments.map((segment) => (segment.strong ? "*" : "") + segment.text)].join("|");
    if (layoutCache.has(key)) {
      return layoutCache.get(key);
    }
    const chars = [];
    for (const segment of segments) {
      const em = segment.strong ? size * 1.15 : size;
      layoutCanvas.font = `${style.fontWeight} ${em}px ${style.fontFamily}`;
      for (const ch of segment.text) {
        chars.push({ ch, width: layoutCanvas.measureText(ch).width + spacing });
      }
    }
    const breaks = phraseBreaks(chars.map((item) => item.ch).join(""));
    const result = new Set();
    let from = 0;
    while (from < chars.length) {
      let to = from;
      while (to < chars.length && chars[to].ch !== "\n") {
        to += 1;
      }
      const picked = layoutParagraph(chars, from, to, breaks, width - 2);
      if (!picked) {
        layoutCache.set(key, none);
        return none;
      }
      picked.forEach((i) => result.add(i));
      from = to + 1;
    }
    layoutCache.set(key, result);
    return result;
  }

  // 1つの段落（from 以上 to 未満）の折り返し。入りきらない文節があれば null
  function layoutParagraph(chars, from, to, breaks, max) {
    const points = [from];
    for (let i = from + 1; i < to; i += 1) {
      if (breaks.has(i)) {
        points.push(i);
      }
    }
    points.push(to);
    const sums = [0];
    for (let i = from; i < to; i += 1) {
      sums.push(sums[i - from] + chars[i].width);
    }
    const widthOf = (a, b) => sums[points[b] - from] - sums[points[a] - from];
    const last = points.length - 1;
    // いちばん少ない行の数
    let count = 1;
    for (let a = 0, b = 1; b <= last; b += 1) {
      if (widthOf(b - 1, b) > max) {
        return null;
      }
      if (widthOf(a, b) > max) {
        count += 1;
        a = b - 1;
      }
    }
    if (count === 1) {
      return [];
    }
    const target = widthOf(0, last) / count;
    const penalty = (index) => {
      const before = chars[points[index] - 1].ch;
      if (/[「『]/.test(chars[points[index]].ch)) {
        return -0.1;
      }
      return /[。！？」♡…]/.test(before) ? -0.22 : /[、，]/.test(before) ? -0.13 : /[のな]/.test(before) ? 0.04 : 0;
    };
    // best[k][b]＝ b 番目の区切りまでを k 行にしたときの、いちばんよい分け方
    let best = [{ 0: { cost: 0, path: [] } }];
    for (let k = 1; k <= count; k += 1) {
      const row = {};
      for (let b = k; b <= last; b += 1) {
        for (let a = b - 1; a >= 0; a -= 1) {
          if (widthOf(a, b) > max) {
            break;
          }
          const prev = best[k - 1][a];
          if (!prev) {
            continue;
          }
          const cost = prev.cost + ((widthOf(a, b) - target) / max) ** 2 + (a > 0 ? penalty(a) : 0)
            + (widthOf(a, b) < max * 0.3 ? 0.08 : 0); // 「うん、」だけの行などは、なるべく作らない
          if (!row[b] || cost < row[b].cost) {
            row[b] = { cost, path: a > 0 ? [...prev.path, points[a]] : prev.path };
          }
        }
      }
      best[k] = row;
    }
    return best[count][last]?.path ?? null;
  }

  // 区切りを HTML にする（limit 文字まで見せる）
  // まだ出ていない文字も透明で置いておき、1文字ずつ出す途中で折り返しの位置が動かないようにする。
  // 折り返しは文節の区切り（<wbr>）だけ。el（表示する行の要素）を渡すと、lineLayout で決めた位置で改行する
  function segmentsToHtml(segments, limit = Infinity, el = null) {
    const layout = lineLayout(segments, el);
    const breaks = phraseBreaks(segments.map((segment) => segment.text).join(""));
    let index = 0;
    let html = "";
    for (const segment of segments) {
      const style = `color:${segment.fill};text-shadow:${outlineOf(segment.deep)};font-size:${segment.strong ? "1.15em" : "1em"}`;
      let shown = "";
      let hidden = "";
      for (const ch of segment.text) {
        const piece = (layout.has(index) ? "<br>" : breaks.has(index) ? "<wbr>" : "") + escapeHtml(ch);
        if (index < limit) {
          shown += piece;
        } else {
          hidden += piece;
        }
        index += 1;
      }
      if (shown) {
        html += `<span style="${style}">${shown}</span>`;
      }
      if (hidden) {
        html += `<span style="${style};visibility:hidden">${hidden}</span>`;
      }
    }
    return html;
  }

  // ふつうの文字列を文節の区切りで折り返す HTML にする（選択肢のボタン。2026-12-10）
  function phraseHtml(text) {
    const breaks = phraseBreaks(text);
    return [...text].map((ch, index) => (breaks.has(index) ? "<wbr>" : "") + escapeHtml(ch)).join("");
  }

  /* ========================================
     セリフの表示
     ・1文字ずつ表示（表示中のタップで全文、全文のあとのタップで次へ）
     ・ステータス増減のメッセージ（status: true）は一度に表示し、下へ積み重ねる（最大3行）
       1つ目＝中央、2つ目＝上へずれて中央、3つ目＝3段目に下から、4つ目以降＝全体が上へ
     ・表示先は「メイン画面のセリフウィンドウ」か「プロローグ画面」
     ======================================== */

  const TYPE_INTERVAL_MS = 70; // 文字送りの「ふつう」。文字の音（4・8・12文字用）はこの速さに合わせて作ってある
  const TEXT_SPEEDS = { slow: 105, normal: TYPE_INTERVAL_MS, fast: 35 }; // オプションの「文字の速さ」（1文字の ms。2026-12-20）

  function typeInterval() {
    return TEXT_SPEEDS[settings.textSpeed] ?? TYPE_INTERVAL_MS;
  }
  const MAX_STACK_ROWS = 3;
  const LOG_LIMIT = 40;

  const line = {
    view: "main", // main / prologue
    current: null,
    shown: 0,
    total: 0,
    timer: null,
    resolve: null,
    nextSeAt: 0, // 次に文字の音を鳴らす文字数
    skipWait: null, // シナリオの "wait" 中にタップしたら待つのをやめる
    stack: [],
    stackCount: 0,
  };

  function lineElements() {
    if (line.view === "prologue") {
      return { body: $("[data-prologue-text]"), next: $("[data-prologue-next]"), win: null, plate: null };
    }
    return { body: $("[data-line-body]"), next: $("[data-line-next]"), win: $(".line-window"), plate: $("[data-line-plate]") };
  }

  // 文中の {name} などを置き換える
  function fillText(text, vars = {}) {
    return text.replace(/\{([A-Za-z]\w*)\}/g, (whole, key) => {
      if (key in vars && key !== "pick") {
        return String(vars[key]);
      }
      if (key in COMPUTED) {
        return String(COMPUTED[key](vars));
      }
      if (!["name", "pick", "pickCall", "oshi"].includes(key)) {
        return whole;
      }
      if (key === "name") {
        return state.playerName || "";
      }
      if (key === "oshi") {
        return state.oshi ?? "";
      }
      if (key === "pick") {
        return vars.pick ?? "";
      }
      return callNameOf(vars.pick);
    });
  }

  // セリフを1つ表示し、プレイヤーが次へ進めたら終わる
  // item: { who: null（心の声）| メンバー名 | "プレイヤー" | "スタッフ", text, status, shutter }
  function say(item) {
    // セリフの数を数える（会話の1行ごとのセーブ）。ロード直後に一気に進めている間は、ログに残すだけで表示しない
    if (!item.noCount && countLine()) {
      addToLog(item);
      return Promise.resolve();
    }
    if (isSkipping()) {
      // スキップ中の増減メッセージ（ヒントも）は止まらずにためておき、スキップの終わりでまとめて出す（2026-12-20）
      skipNotices.push({ item, fx: noticeFxQueue });
      noticeFxQueue = [];
      skippedLine = null; // ステータス変動があったら、それより前のセリフは最後に出さない
      return Promise.resolve();
    }
    setSkipView(false); // 何かを表示するときは、スキップ中に隠していた立ち絵・セリフを戻す
    return new Promise((resolve) => {
      line.resolve = resolve;
      displayLine(item);
    });
  }

  // 2人並び（オフイベ）の前後：基本はなっちゃんが手前、あやながしゃべっている間だけあやなを手前に。後ろのほうは明るさ50%（2026-12-04）
  // 重なり順は要素の並び順で決める（後ろの要素が手前）
  function updatePairFront(who) {
    const ayana = $('[data-char="pair-ayana"]');
    const nacchan = $('[data-char="pair-nacchan"]');
    if (!ayana || !nacchan) {
      return;
    }
    const ayanaFront = who === "あやな";
    const isAyanaFront = Boolean(nacchan.compareDocumentPosition(ayana) & Node.DOCUMENT_POSITION_FOLLOWING);
    if (ayanaFront !== isAyanaFront) {
      (ayanaFront ? nacchan : ayana).after(ayanaFront ? ayana : nacchan);
    }
    // 後ろにいる（しゃべっていない）ほうは暗くする
    ayana.classList.toggle("is-back", !ayanaFront);
    nacchan.classList.toggle("is-back", ayanaFront);
  }

  const FINAL_FADE_MS = 2000; // style.css の .is-final-fade と合わせる

  function showFinalLine(text) {
    $(".screen--main").classList.toggle("is-final-line", text !== null);
    if (text !== null) {
      $("[data-final-line]").textContent = text;
      // 文字が出きるまで、タップで先へ進まないようにする
      const tap = $(".line-tap");
      tap.style.pointerEvents = "none";
      setTimeout(() => { tap.style.pointerEvents = ""; }, 1600);
    } else {
      $(".screen--main").classList.toggle("is-final-fade", false);
    }
  }

  function displayLine(item) {
    clearInterval(line.timer);
    updateSkipButton();
    renderTurnPlan(); // イベントの最後でタイトルを消したあと、次のセリフが出たところでそのターンの予定を出す
    line.current = item;
    addToLog(item);
    const els = lineElements();

    setLineSpeaker(els, item.who, item.thought, item.plate);
    if (!item.who && /^\{~/.test(item.text)) {
      setLineSpeaker(els, "スタッフ", true); // システムメッセージはスタッフと同じチャコールのウィンドウ（2026-12-10）
    }
    updatePairFront(item.who);
    // "final": true なら、セリフウィンドウを消して画面の真ん中に文字だけを出す（卒業シナリオの最後。2026-12-11）
    showFinalLine(item.final ? item.text : null);
    // "center": true なら、名前プレートがあっても心の声と同じく上下中央に置く（SNSの投稿など）
    els.win?.classList.toggle("is-center", Boolean(item.center || item.plate));

    // 増減メッセージは増減メッセージ同士だけ積み重ねる（心の声・セリフとは一緒に出さない）
    if (item.status && !item.who && line.stack.length > 0 && line.stack.every((row) => row.status && !row.who)) {
      line.stack.push(item);
      line.stackCount += 1;
    } else {
      line.stack = [item];
      line.stackCount = 1;
    }
    const count = line.stackCount;
    const rows = line.stack.slice(-MAX_STACK_ROWS);
    const pushClass = count === 2 || count >= 4 ? (count % 2 ? "push-a" : "push-b") : "";
    const padding = count === 2 ? "1.7em" : "0";
    els.body.innerHTML =
      `<div class="line-rows ${pushClass}" style="padding-bottom:${padding}">` +
      // 増減メッセージの1行目も、3行目と同じく下から出てくる（2行目・4行目以降は全体を押し上げる）
      rows.map((_, index) => `<p class="line-row${(count === 3 || (count === 1 && item.status && !item.who)) && index === rows.length - 1 ? " row-in" : ""}"></p>`).join("") +
      "</div>";
    const rowElements = $$(".line-row", els.body);
    rows.slice(0, -1).forEach((row, index) => {
      rowElements[index].innerHTML = segmentsToHtml(richSegments(row.text, row.who), Infinity, rowElements[index]);
    });

    line.total = plainLength(item.text);
    line.startedAt = performance.now(); // オートの最低の表示時間を数える
    line.shown = item.status || item.instant ? line.total : 0;
    renderCurrentRow();
    if (line.shown < line.total) {
      if (!item.voice) {
        playTypingSe(); // 声の効果音があるセリフでは、文字の音は鳴らさない
      }
      line.timer = setInterval(() => {
        line.shown += 1;
        renderCurrentRow();
        if (line.shown >= line.total) {
          clearInterval(line.timer);
        } else if (!item.voice && line.shown >= line.nextSeAt) {
          playTypingSe();
        }
      }, typeInterval());
    }
  }

  // 文字の音：残りが4文字以下なら4文字用、8文字以下なら8文字用、それより長ければ12文字用を鳴らし、
  // 12文字を超えるセリフは12文字ごとに続きの音を鳴らす。
  // 「文字の速さ」を変えたときは、文字が出る時間に合う音を使う（はやい＝8・16・24文字、ゆっくり＝2・5・8文字が区切り。2026-12-20）
  function playTypingSe() {
    const rest = line.total - line.shown;
    const interval = typeInterval();
    const time = (rest * interval) / TYPE_INTERVAL_MS; // 「ふつう」なら何文字ぶんの時間か
    playSe(time <= 4 ? SE.typing4 : time <= 8 ? SE.typing8 : SE.typing12, { typing: true });
    line.nextSeAt = line.shown + Math.round((12 * TYPE_INTERVAL_MS) / interval);
  }

  function stopTypingSe() {
    try {
      typingSource?.stop();
    } catch (error) {
      // すでに止まっている
    }
    typingSource = null;
  }

  // セリフウィンドウの話者（名前プレート・ウィンドウの色）。who が null なら心の声の見た目
  // thought＝メンバーの心の声（名前プレートなし・文字は上下中央・そのメンバーの色。恋愛エピローグのなっちゃん。2026-12-05）
  // plate＝名前プレートに話者の名前の代わりに出す文字（SNSの投稿の「なっちゃんのSNS」など。2026-12-14）
  function setLineSpeaker(els, who, thought = false, plate = null) {
    if (!els.win) {
      return;
    }
    const speaker = speakerOf(who);
    els.win.style.setProperty("--line-win", windowColorOf(speaker.rgb));
    els.win.style.setProperty("--line-plate", `rgb(${speaker.rgb})`);
    els.win.style.setProperty("--ol", speaker.deep);
    const showPlate = Boolean(plate) || (Boolean(who) && !thought);
    els.win.classList.toggle("has-plate", showPlate);
    els.plate.hidden = !showPlate;
    els.plate.textContent = plate || (who ? speaker.full : "");
  }

  const CAMERA_SVG = '<svg class="line-shutter-icon" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg>';

  function renderCurrentRow() {
    const els = lineElements();
    const rows = $$(".line-row", els.body);
    const last = rows[rows.length - 1];
    last.innerHTML = (line.current.shutter ? CAMERA_SVG : "") +
      segmentsToHtml(richSegments(line.current.text, line.current.who), line.shown, line.current.shutter ? null : last);
    // SVG 要素は .hidden が効かないので属性で切り替える
    els.next.toggleAttribute("hidden", line.shown < line.total || performance.now() < (line.holdUntil ?? 0));
  }

  // タップ：表示中なら全文を出す。全文が出ていれば次へ
  function tapLine() {
    if (autoOn && !showingNotices) {
      setAuto(false); // オート中に画面をタップしたら、オートを切る（そのタップでは進まない。2026-12-19）
      return;
    }
    if (line.skipWait) {
      line.skipWait();
      return;
    }
    if (performance.now() < (line.holdUntil ?? 0)) {
      return; // セリフの "wait" の間は進めない
    }
    if (line.lockUntil && performance.now() < line.lockUntil) {
      return; // シンデレラピースの演出が終わるまでは進めない
    }
    if (!line.current) {
      return;
    }
    if (line.shown < line.total) {
      // タップで全文を出したら、文字の音も止める
      clearInterval(line.timer);
      line.shown = line.total;
      stopTypingSe();
      renderCurrentRow();
      return;
    }
    const resolve = line.resolve;
    line.resolve = null;
    line.current = null;
    resolve?.();
  }

  // 積み重ねをやめ、次のセリフから新しく表示する
  function clearStack() {
    line.stack = [];
    line.stackCount = 0;
  }

  // 表示中のセリフを打ち切る（タイトルへ戻る・ロードしたとき）
  function resetLine() {
    setAuto(false);
    clearNotices();
    line.holdUntil = 0;
    clearInterval(line.timer);
    line.current = null;
    line.resolve = null;
    line.skipWait = null;
    showFinalLine(null);
    clearStack();
    $(".line-tap").hidden = true;
    stopTypingSe();
    // 名前プレート・文字・ウィンドウの色も心の声の状態に戻す（前のゲームのものを残さない）
    setLineSpeaker(lineElements(), null);
    $("[data-line-body]").textContent = "";
    $("[data-line-next]")?.setAttribute("hidden", "");
    $("[data-prologue-text]").textContent = "";
    $("[data-scene-image]").classList.toggle("is-on", false);
    $("[data-scene-clock]").classList.remove("is-on", "is-midnight");
    sceneBackground = null;
    sceneBackgroundKey = null;
  }

  // メイン画面のセリフウィンドウで、心の声などを順に見せる（行動の結果など）
  async function showLines(lines, onDone) {
    const token = runToken;
    line.view = "main";
    clearStack();
    showPanel("line");
    $(".line-tap").hidden = false;
    for (const item of lines) {
      await say(item);
      if (token !== runToken) {
        return;
      }
    }
    $(".line-tap").hidden = true;
    if (onDone) {
      onDone();
    } else {
      showPanel("action");
    }
  }

  /* ========================================
     ログ（ログボタンを押している間だけ表示）
     ======================================== */

  function addToLog(item) {
    const who = item.who === "なっちゃん" && cinderellaLook ? CINDERELLA_SPEAKER : item.who ?? null; // ラベンダーのままログに残す
    state.log.push({ who, text: item.text, ...(item.thought ? { thought: true } : {}), ...(item.plate ? { plate: item.plate } : {}) });
    if (state.log.length > LOG_LIMIT) {
      state.log.splice(0, state.log.length - LOG_LIMIT);
    }
  }

  function showLog(button) {
    const list = $("[data-log-list]");
    list.innerHTML = state.log.map((entry) => {
      const speaker = speakerOf(entry.who);
      const text = segmentsToHtml(richSegments(entry.text, entry.who));
      if (!entry.plate && (!entry.who || entry.thought)) {
        return `<div class="log-entry log-entry--thought"><p class="log-text">${text}</p></div>`;
      }
      return `<div class="log-entry"><span class="log-plate" style="background:rgb(${speaker.rgb});text-shadow:${outlineOf(speaker.deep)}">${escapeHtml(entry.plate || speaker.full)}</span><p class="log-text">${text}</p></div>`;
    }).join("");
    $(".log-window").classList.add("is-on");
    toggle(".dim--log", true);
    button.classList.add("is-pressed");
  }

  function hideLog() {
    $(".log-window").classList.remove("is-on");
    toggle(".dim--log", false);
    $$("[data-log-button]").forEach((button) => button.classList.remove("is-pressed"));
  }

  /* ========================================
     ターンの進行
     ======================================== */

  function isLastTurn() {
    return state.turn >= TURNS.length - 1;
  }

  // ターンを1つ進め、時間の経過を心の声で伝えてから、ホームのセリフへ
  function advanceTurn() {
    // 最後のターンが終わったら、オフイベ（ターンの終わりの固定イベント）・エンドロールの前に暴走（溺沼中）を終わらせる（2026-12-08）
    if (isLastTurn() && (isRampage() || state.rampageNext)) {
      state.rampage = 0;
      state.rampageNext = false;
      state.doki = 0;
      syncMainBgm();
      renderMain();
    }
    // ターンの終わりの固定イベント（台湾どうする？・クラファンオフイベなど）。終わると、もう一度ここに来てターンが進む
    const endEvent = pendingFixedEvent("end");
    if (endEvent) {
      state.eventsSeen.push(endEvent.scenario);
      playScenario(endEvent.scenario, endEvent.vars?.() ?? {});
      return;
    }
    if (isLastTurn()) {
      // 最後のターンが終わったら、そのままエンドロールへ（エンドロールのあとに結末（エピローグ）。ENDROLL.epilogue）
      playEndroll();
      return;
    }
    // ターンが変わったことは、シナリオ側（休むの最後の場面転換など）で表す
    const before = dateLabel(state.turn);
    checkpoint = null;
    state.turn += 1;
    state.today = {}; // その日の特典会の訪問回数はリセット
    state.talks = { ...talkState(), today: [], chain: null, mood: null }; // その日の会話の記録もリセット（話し終えた1回きりの会話は残す）
    const rampageEnded = updateRampageOnTurn();
    syncMainBgm(); // 溺沼中が始まった・終わったら、メインの曲を切り替える
    setSceneMode(false);
    renderMain();
    playDateChange(before, dateLabel(state.turn));
    if (rampageEnded) {
      // 溺沼中が終わった知らせ（黄色。2026-12-11）。気絶で終わったときは live.json・tokutenkai.json で出す
      playSe(SE.item);
      showLines([{ who: null, text: `{=${state.oshi}へのドキドキが落ち着いた……。}`, status: true }], async () => {
        // このあとターンの始めの固定イベント（台湾遠征など）が始まるときは、間に場面転換を入れる（2026-12-13）
        const event = pendingFixedEvent("start");
        if (event) {
          const context = { scenario: { steps: [] }, vars: {}, token: runToken, pending: [] };
          context.nextScene = loadScenario(event.scenario).then(firstBackgroundOf).catch(() => null);
          await playTransition(context);
          if (context.token !== runToken) {
            return;
          }
        }
        playHome();
      });
      return;
    }
    playHome();
  }

  /* ---------- 暴走モード ---------- */

  const RAMPAGE_TURNS = 4;

  // 台湾遠征に行かなかったときは、11月4週週末だけライブを選べない（次の週には持ち越さない）
  function isLiveClosedByTaiwan() {
    return state.flags?.taiwan === "skip" && dateLabel(state.turn) === "11月4週週末";
  }

  // ハロウィンウィーク（10月5週の平日・週末）
  function isHalloweenWeek() {
    return dateLabel(state.turn).startsWith("10月5週");
  }

  function isRampage() {
    return (state.rampage ?? 0) > 0;
  }

  // ターンが進むたびに残りを減らし、なくなったら終わり（ドキドキ0）。MAXになっていたら、このターンから4ターン暴走
  // 「次のターンから暴走」になっていたら、すぐに暴走を始める（このターンを1ターン目に数える）
  function startRampageNow() {
    if (!state.rampageNext || isLiveClosedByTaiwan()) { // 台湾に行かなかった週末（ライブに行けない）は暴走を始めず、次のターンから（2026-12-24 event_taiwan_calm は消した）
      return;
    }
    state.rampageNext = false;
    if (state.oshi) { // 最推しならだれでも（2026-12-16。旧：なっちゃんだけ）
      state.rampage = RAMPAGE_TURNS;
      state.doki = STAT_LIMITS.doki.max;
    }
  }

  // 暴走が終わったら true を返す
  function updateRampageOnTurn() {
    const before = isRampage();
    if (isRampage()) {
      state.rampage -= 1;
      if (state.rampage === 0) {
        state.doki = 0;
      }
    }
    startRampageNow();
    return before && !isRampage();
  }

  // 日付プレートの入れ替えアニメーション（古い日付が上に抜け、新しい日付が下から入る）
  function playDateChange(before, after) {
    const plate = $('[data-bind="date"]');
    plate.classList.remove("is-changing");
    void plate.offsetWidth; // 続けて呼ばれてもアニメーションを最初から再生する
    plate.innerHTML = `<span class="date-old">${dateHtml(before)}</span><span class="date-new">${dateHtml(after)}</span>`;
    plate.classList.add("is-changing");
    plate.onanimationend = (event) => {
      if (event.target === plate) {
        plate.classList.remove("is-changing");
        plate.innerHTML = dateHtml(after);
      }
    };
  }

  /* ========================================
     シナリオ再生
     data/scenarios/*.json を読み込み、steps を上から順に実行する。
     使える命令は data/scenarios/README.md を参照
     ======================================== */

  const SCENARIO_DIR = "./data/scenarios/";

  // 背景（シナリオの "bg" で指定する名前）。prologue-* はプロローグ用で暗めに表示する
  // ※プロローグ用の背景画像は未提供のため、いまは既存の画像を暗くして仮に使っている
  // 背景の dark：true＝半分の明るさ、数値＝その明るさ（0〜1）
  function darkLevel(dark) {
    return dark === true ? 0.5 : dark;
  }

  const BACKGROUNDS = {
    "prologue-room": { src: "./assets/images/room.jpg", left: 0, width: 1500, dark: true },
    "prologue-hall": { src: "./assets/images/紫の王冠とガラス靴の宮殿会場.webp", left: -42, width: 475, dark: true }, // 2026-12-08 stage.webp から変更
    // ターンが変わるときの場面転換（仮）
    "title-bg": { src: "./assets/images/title-bg.webp", left: -42, width: 475 },
    // 場面転換の背景
    transition: { src: "./assets/images/夢見るオレンジの魔法馬車.webp", left: -42, width: 475, dark: 0.5 }, // 暗く＝明るさ50%（2026-12-04）
    // シンデレラモード（オフイベの最後。場面転換と同じ画像を暗くせずに）
    cinderella: { src: "./assets/images/夢見るオレンジの魔法馬車.webp", left: -42, width: 475 },
    // バイト先（横長の写真は高さ844に合わせ、真ん中を見せる）
    delivery: { src: "./assets/images/デリバリー.jpg", left: -555, width: 1500 },
    construction: { src: "./assets/images/工事現場.jpg", left: -555, width: 1500 },
    stage: { src: "./assets/images/stage.webp", left: -42, width: 475 },
    // BAD END の誰もいなくなったステージ（仮：ライブ会場を暗く。2026-12-05）
    // 武道館（BUDOKAN END などの武道館達成シナリオ。画像が届くまでは仮にライブ会場。2026-12-06）
    budokan: { src: "./assets/images/紫の魔法が輝くシンデレラステージ.webp", left: -42, width: 475 },
    "budokan-seats": { src: "./assets/images/紫の魔法が輝くシンデレラステージ.webp", left: -42, width: 475, dark: 0.55 },
    // NORMAL END の結末（東京ガーデンシアター公演。2026-12-06）：入場前の歩道橋・開演前の客席（暗く）・ステージ
    // TRUE END の卒業シナリオ（ガラスの靴を持って）：初めて会ったライブハウス（2026-12-07）
    // 卒業シナリオの頭のカフェ（ライバルオタクと再会。2026-12-10 喫茶店（夕方）.jpg に変更。手前のテーブルのあたり）
    cafe: { src: "./assets/images/喫茶店（夕方）.jpg", left: -380, width: 1500 },
    // 整体（休む。ベッドのあたり。2026-12-10）
    seitai: { src: "./assets/images/scenery-by-the-window-of-the-hospital-room2.jpg", left: -880, width: 1500 },
    "o-east": { src: "./assets/images/紫の王冠とガラス靴の宮殿会場.webp", left: -42, width: 475 },
    "garden-theater-road": { src: "./assets/images/歩道橋（日中）.jpg", left: -700, width: 1500 },
    "garden-theater-seats": { src: "./assets/images/紫の輝きに包まれた夢幻の城ステージ.webp", left: -42, width: 475, dark: 0.55 },
    "garden-theater": { src: "./assets/images/紫の輝きに包まれた夢幻の城ステージ.webp", left: -42, width: 475 }, // 2026-12-08 stage4.jpg から変更
    "event-staff": { src: "./assets/images/stage3.webp", left: -42, width: 475 }, // バイトのイベントスタッフ（2026-12-08 stage.webp から変更）
    "stage-empty": { src: "./assets/images/stage3.webp", left: -42, width: 475 }, // 照明が落ちた会場（2026-12-08 stage.webp を暗く → stage3.webp）
    // 部屋（room.jpg）のベッド・窓のあたり（休む）
    "room-bed": { src: "./assets/images/room2.jpg", left: -586, width: 1500 },
    // 真っ黒（溺沼中に気絶して倒れたあと。2026-12-24）
    black: { src: "./assets/images/room2.jpg", left: -586, width: 1500, dark: 0.001 },
    // 休むの成功（しっかり休めた）：朝の部屋（room.jpg のベッドのあたり）
    "room-morning": { src: "./assets/images/room.jpg", left: -586, width: 1500 },
    // 休むの失敗（夜更かし）：夜の部屋
    "room-night": { src: "./assets/images/room3.jpg", left: -586, width: 1500 },
    "room-window": { src: "./assets/images/room.jpg", left: -977, width: 1500 },
    // 特典会
    stage2: { src: "./assets/images/stage2.webp", left: -42, width: 475 },
    // 誕生日当日の私服特典会（white-wall1.jpg）
    "birthday-tokuten": { src: "./assets/images/secret-social-gathering3.jpeg", left: -555, width: 1500 }, // 誕生日当日の私服特典会の会場（2026-12-08 white-wall1.jpg から変更）
    // プレゼントを買いに行く（推し活・誕生日当日の私服特典会）。右のクリスマスツリーが映らないように、エスカレーターのあたり
    "shopping-mall": { src: "./assets/images/shopping-mall.jpg", left: -450, width: 1500 },
    // 生誕祭（12月21日）：客席（stage.webp を暗く）
    "hall-seats": { src: "./assets/images/stage.webp", left: -42, width: 475, dark: 0.55 },
    // 島田菜津美生誕祭2026（2026-12-05）。客席＝ステージの画像を暗く。特典会も同じ画像（特典会・客席の画像は後日差し替え）
    "birthday-seats": { src: "./assets/images/薔薇と魔法の華麗な舞台.webp", left: -42, width: 475, dark: 0.55 },
    "birthday-stage": { src: "./assets/images/薔薇と魔法の華麗な舞台.webp", left: -42, width: 475 },
    "birthday-live-tokuten": { src: "./assets/images/黄金の薔薇が輝く幻想劇場ステージ.webp", left: -42, width: 475 },
    // 帰り道（夜の駅前。クリスマスライブの最後）。駅の入口のあたり
    "station-night": { src: "./assets/images/繁華街の駅前（夜）.jpg", left: -300, width: 1500 },
    // 生誕祭の会場の前（夕方の駅前）
    "station-evening": { src: "./assets/images/繁華街の駅前（夕方）.jpg", left: -300, width: 1500 },
    // 台湾遠征（お食事会＝レストラン（日中）.jpg のテーブルのあたり。ライブ＝台湾ライブハウス.webp（2026-12-10）、特典会＝台湾特典会.webp（2026-12-10））
    // ステージの画像は stage.webp＝ライブ中、stage2.webp＝特典会、stage3.webp＝照明が落ちた待ち時間など（2026-12-08）
    // 台湾遠征の場面転換（空港。飛行機のあたりを見せる）
    airport: { src: "./assets/images/airport5.jpg", left: -705, width: 1500, dark: 0.5 }, // 場面転換用なので暗く＝明るさ50%（2026-12-04）
    "taiwan-dinner": { src: "./assets/images/レストラン（日中）.jpg", left: -586, width: 1500 },
    "taiwan-live": { src: "./assets/images/台湾ライブハウス.webp", left: -42, width: 475 }, // 2026-12-10 stage.webp から変更
    "taiwan-tokuten": { src: "./assets/images/台湾特典会.webp", left: -42, width: 475 },
    // クラファンオフイベ（12月4週週末の終わり）。会場は Island-kitchen3.jpg（2026-12-05 変更）。会場へ向かう道は画像が届くまで仮
    "offevent-road": { src: "./assets/images/繁華街の駅前（夕方）.jpg", left: -300, width: 1500 }, // 会場へ向かう道（仮）
    "offevent-hall": { src: "./assets/images/エレガントな紫色のパーティーダイニング空間.webp", left: -42, width: 475 }, // 会場内（調理・一対一の会話も。2026-12-07）
    "offevent-dining": { src: "./assets/images/エレガントな紫色のパーティーダイニング空間.webp", left: -42, width: 475 }, // 食事スペース（2026-12-07）
  };

  // 立ち絵（シナリオの "show" / "hide" で指定する名前）
  // ===== 喜怒哀楽の演出（シナリオの "emote"。2026-12-09 承認 mock/emotes.html） =====
  // 立ち絵ごとの目の中心（画面の座標）と顔の大きさ。マークはここからの位置で頭の横に出す。flip は左右反転（画面の右端の立ち絵）
  const EMOTE_ANCHORS = {
    nacchan: { x: 190, y: 394, scale: 1 },
    "nacchan-casual": { x: 153, y: 385, scale: 1.16 }, // nacchan-4.webp（2026-12-14）
    "ayana-casual": { x: 185, y: 392, scale: 1 },
    "pair-nacchan": { x: 79, y: 406, scale: 0.85 },
    "pair-ayana": { x: 288, y: 405, scale: 0.87, flip: true },
  };
  const EMOTE_HEART = (size, color) => `<svg width="${size}" height="${Math.round(size * 0.9)}" viewBox="0 0 24 22"><path d="M12 21 C-6 9 4 -4 12 4 C20 -4 30 9 12 21Z" fill="${color}" stroke="#fff" stroke-width="1.4"/></svg>`;
  // マーク：[目の中心からの位置 x, y（左上）, 幅, SVG, 付けるクラス]
  const EMOTE_MARKS = {
    angry: [[72, -102, 54, '<svg width="54" height="54" viewBox="0 0 54 54" fill="none" stroke="#e8343c" stroke-width="6" stroke-linecap="round"><path d="M6 20 Q20 20 20 6"/><path d="M34 6 Q34 20 48 20"/><path d="M48 34 Q34 34 34 48"/><path d="M20 48 Q20 34 6 34"/></svg>']],
    sad: [[20, 10, 16, '<svg width="16" height="24" viewBox="0 0 16 24"><path d="M8 0 C10 7 16 12 16 16 A8 8 0 0 1 0 16 C0 12 6 7 8 0Z" fill="#8fd3ff" stroke="#fff" stroke-width="1.5"/></svg>']],
    joy: [[-110, -64, 230, '<svg width="230" height="70" viewBox="0 0 230 70" fill="#ff7fb5" stroke="#fff" stroke-width="1.5"><text x="0" y="50" font-size="40" font-family="sans-serif">&#9834;</text><text x="180" y="30" font-size="34" font-family="sans-serif">&#9835;</text></svg>']],
    shy: [
      [64, 20, 50, '<svg width="50" height="30" viewBox="0 0 50 30" stroke="#ff4f6d" stroke-width="4" stroke-linecap="round"><path d="M6 26 L16 4"/><path d="M20 26 L30 4"/><path d="M34 26 L44 4"/></svg>', "emote-mark--shy"],
      [72, -64, 40, EMOTE_HEART(40, "#ff6fa8"), "emote-mark--heart"],
    ],
    surprise: [[72, -132, 40, '<svg width="40" height="70" viewBox="0 0 40 70"><path d="M11 6 Q20 0 29 6 L25 46 Q20 50 15 46Z" fill="#ff3b3b" stroke="#fff" stroke-width="3" stroke-linejoin="round"/><circle cx="20" cy="60" r="7" fill="#ff3b3b" stroke="#fff" stroke-width="3"/></svg>']],
    panic: [[68, -78, 44, '<svg width="44" height="44" viewBox="0 0 44 44"><path d="M14 2 C17 10 24 15 24 21 A10 10 0 0 1 4 21 C4 15 11 10 14 2Z" fill="#9fdcff" stroke="#fff" stroke-width="1.5"/><path d="M34 18 C36 23 40 26 40 30 A6 6 0 0 1 28 30 C28 26 32 23 34 18Z" fill="#9fdcff" stroke="#fff" stroke-width="1.5"/></svg>']],
    question: [[76, -114, 46, '<svg width="46" height="62" viewBox="0 0 46 62"><text x="23" y="52" text-anchor="middle" font-size="58" font-weight="bold" fill="#8ec8ff" stroke="#fff" stroke-width="3" paint-order="stroke" font-family="sans-serif">?</text></svg>']],
    sulk: [[58, -104, 90, '<svg width="90" height="60" viewBox="0 0 90 60" fill="none" stroke="#5a5a7a" stroke-width="3.5" stroke-linecap="round"><path d="M10 40 C0 20 30 8 34 26 C38 44 12 40 22 22 C30 6 56 10 54 30 C52 48 30 38 44 22 C58 6 86 18 76 38 C70 50 56 40 66 28"/></svg>']],
    doki: [[66, -68, 56, EMOTE_HEART(56, "#ff3d8b")]],
    idea: [[70, -138, 64, '<svg width="64" height="70" viewBox="0 0 64 70"><g class="emote-flash" stroke="#ffe680" stroke-width="4" stroke-linecap="round"><path d="M32 2 L32 10"/><path d="M8 12 L14 18"/><path d="M56 12 L50 18"/><path d="M2 34 L10 34"/><path d="M62 34 L54 34"/></g><path d="M32 16 A16 16 0 0 1 42 44 L42 52 L22 52 L22 44 A16 16 0 0 1 32 16Z" fill="#fff3a0" stroke="#c98a00" stroke-width="2"/><rect x="23" y="54" width="18" height="7" rx="2" fill="#b9b9c9"/></svg>']],
    tired: [[66, -98, 74, '<svg width="74" height="50" viewBox="0 0 74 50"><path d="M10 2 H64 A8 8 0 0 1 72 10 V30 A8 8 0 0 1 64 38 H24 L12 48 L14 38 H10 A8 8 0 0 1 2 30 V10 A8 8 0 0 1 10 2Z" fill="#fff" stroke="#9a9ab8" stroke-width="2"/><circle cx="23" cy="20" r="4" fill="#666"/><circle cx="37" cy="20" r="4" fill="#666"/><circle cx="51" cy="20" r="4" fill="#666"/></svg>']],
  };
  const EMOTE_CLASSES = Object.keys(EMOTE_MARKS).map((name) => `emote-${name}`);
  const EMOTE_SECONDS = 2.6; // いちばん長い演出が終わるまで
  let emoteTimer = null;

  // 立ち絵の目の位置・顔の大きさ（SPRITES の立ち絵は、その立ち絵のもの）
  function charAnchor(char) {
    const sprite = char.dataset.char === "sprite" ? SPRITES[char.dataset.sprite] : null;
    return sprite ? { x: sprite[4], y: sprite[5], scale: sprite[6] } : EMOTE_ANCHORS[char.dataset.char];
  }

  // 立ち絵が近づく演出（シナリオの "zoom"。2026-12-11 承認 mock/char_zoom.html）
  // mode："slow"＝ゆっくり（2秒で1.25倍）／"quick"＝ぐいっ（0.3秒で1.32倍）／null＝元に戻す（0.6秒）。大きさ・速さは style.css
  // 目のあたりを中心に近づき、背景も少しだけ大きくする。instant：背景をすぐに元に戻す（背景が変わるとき）
  function setCharZoom(mode, instant = false) {
    const screen = $(".screen--main");
    if (!mode && !/zoom-/.test(screen.className)) {
      return;
    }
    if (mode === "phone") {
      // SNSのスマホ画像だけを大きくする（卒業シナリオの「……この人。」。2026-12-11）
      screen.classList.add("zoom-phone");
      return;
    }
    screen.classList.remove("zoom-phone");
    const bg = $(".main-bg--stage");
    if (mode) {
      const target = $$(".scene-char.is-on").find((char) => charAnchor(char));
      if (!target) {
        return; // 立ち絵が出ていないときは何もしない
      }
      const anchor = charAnchor(target);
      target.style.transformOrigin = `${anchor.x - target.offsetLeft}px ${anchor.y - target.offsetTop}px`;
      bg.style.transformOrigin = `${195 - bg.offsetLeft}px ${anchor.y}px`;
      const fx = $("[data-emote-fx]");
      fx.style.setProperty("--ax", `${anchor.x}px`);
      fx.style.setProperty("--ay", `${anchor.y}px`);
    }
    if (instant) {
      bg.style.transition = "none";
    }
    screen.classList.toggle("zoom-slow", mode === "slow");
    screen.classList.toggle("zoom-quick", mode === "quick");
    if (instant) {
      void bg.offsetWidth;
      bg.style.transition = "";
    }
  }

  // 演出を出す。who（"あやな" など）を省くと、出ている立ち絵（2人並びなら手前のほう）に出す
  // 喜怒哀楽の効果音（2026-12-13。ユーザーが mock/emote_se.html で選んだもの）
  const EMOTE_SE = {
    angry: "ビシッとツッコミ3", // 怒り
    joy: "可愛い動作", // 喜び
    surprise: "驚く", // 驚き
    sad: "しょげる", // 悲しみ
    shy: "ぷよん", // 照れ
    panic: "間抜け3", // 焦り
    question: "ニュッ3", // 疑問
    sulk: "縮む", // すねる
    doki: "心臓の鼓動2", // ドキッ
    idea: "ひらめく2", // ひらめき
    tired: "間抜け4", // あきれ（失敗の返し方の「えー、そこ！？」）
  };

  function playEmote(kind, who) {
    const marks = EMOTE_MARKS[kind];
    const fx = $("[data-emote-fx]");
    if (!marks || !fx) {
      console.warn(`演出が見つかりません: ${kind}`);
      return;
    }
    const anchorOf = charAnchor;
    const shown = $$(".scene-char.is-on").filter(anchorOf);
    const byWho = who ? shown.find((char) => (who === "あやな" ? /ayana|あやな/ : /nacchan|なっちゃん/).test(char.dataset.sprite ?? char.dataset.char)) : null;
    const target = byWho ?? shown.find((char) => !char.classList.contains("is-back")) ?? shown[0] ?? null;
    if (!target) {
      return; // 立ち絵が出ていないときは出さない（マークを出す場所がない）
    }
    const anchor = anchorOf(target);
    clearTimeout(emoteTimer);
    $$(".scene-char").forEach((char) => EMOTE_CLASSES.forEach((name) => char.classList.toggle(name, false)));
    fx.className = "emote-fx";
    fx.style.setProperty("--ax", `${anchor.x}px`);
    fx.style.setProperty("--ay", `${anchor.y}px`);
    // ステータスウィンドウの下のタグ（EVENT・TALK など）に重ならないよう、マークの上の端の限度を決める（2026-12-11）
    const win = $(".status-window");
    const tagBottom = Math.max(0, ...["[data-event-title]", "[data-turn-plan]", "[data-next-plan]"].map((selector) => $(selector))
      .filter((tag) => tag && !tag.hidden)
      .map((tag) => win.offsetTop + win.clientTop + tag.offsetTop + tag.offsetHeight));
    const minTop = tagBottom + (kind === "joy" || kind === "shy" ? 34 : 10); // 上へ浮かぶマークは、その分も空ける
    const layers = '<div class="emote-layer emote-dim"></div><div class="emote-layer emote-vignette"></div><div class="emote-layer emote-joyglow"></div>';
    fx.innerHTML = layers + marks.map(([x, y, width, svg, extra]) => {
      const left = anchor.flip ? anchor.x - (x + width) * anchor.scale : anchor.x + x * anchor.scale;
      const top = Math.max(anchor.y + y * anchor.scale, tagBottom ? minTop : 0);
      const size = anchor.scale === 1 ? "" : `;transform-origin:0 0;scale:${anchor.scale}`;
      return `<div class="emote-mark ${extra ?? ""}" style="left:${Math.round(left)}px;top:${Math.round(top)}px${size}">${svg}</div>`;
    }).join("");
    void fx.offsetWidth; // アニメーションを最初から
    fx.classList.add(`e-${kind}`);
    target.classList.add(`emote-${kind}`);
    if (EMOTE_SE[kind]) {
      playSe(EMOTE_SE[kind]);
    }
    emoteTimer = setTimeout(() => {
      fx.className = "emote-fx";
      fx.innerHTML = "";
      target.classList.toggle(`emote-${kind}`, false);
    }, EMOTE_SECONDS * 1000);
  }

  const CHARACTERS = {
    // シンデレラモードで変身したなっちゃん（シンデレラ衣装＝nacchan-1.webp）。いつもの立ち絵 "nacchan" は下の SPRITES（なっちゃんLIVE）
    "nacchan-cinderella": '[data-char="nacchan"]',
    // SPRITES の立ち絵を出す入れ物（1枚。"nacchan"・"member"・SPRITES の名前で出す）
    sprite: '[data-char="sprite"]',
    // クラファンオフイベの私服（なっちゃん＝nacchan-4.webp（1人のとき。2026-12-14）、あやな＝ayana-2.webp）
    "nacchan-casual": '[data-char="nacchan-casual"]',
    "ayana-casual": '[data-char="ayana-casual"]',
    // オフイベで2人いっしょにいる場面（左になっちゃん・右にあやな。顔の大きさと頭の高さをそろえる。2026-12-04 承認）
    pair: '[data-char="pair-ayana"], [data-char="pair-nacchan"]',
    // SNSを見ている場面（クラファン関連のなっちゃんの投稿）
    "sns-phone": '[data-char="sns-phone"]',
    // ライバルオタクのSNSの投稿（卒業シナリオ。紫に輝く夜景のスマートフォン.webp。sns-phone と同じ位置。2026-12-09）
    "sns-phone-night": '[data-char="sns-phone-night"]',
    // チェキのアップ（約束！のチェキ／チェキホルダーに入った初めてのチェキ。-event はステータスウィンドウが出ている場面用の小さめ。2026-12-11）
    "cheki-promise": '[data-char="cheki-promise"]',
    "cheki-holder": '[data-char="cheki-holder"]',
    "cheki-holder-event": '[data-char="cheki-holder-event"]',
    "pair-budokan": '[data-char="pair-nacchan"], [data-char="pair-ayana"]',
  };

  // 2人並びの画像と位置（[left, top, width, height]。null は style.css のまま）
  const PAIRS = {
    "pair": { nacchan: ["nacchan-3", null], ayana: ["ayana-2", null] },
    "pair-budokan": { nacchan: ["なっちゃん武道館", [-46, 208, 427, 640]], ayana: ["あやな武道館", [-19, 47, 615, 922]] },
  };

  async function setPair(pair) {
    for (const [key, [name, box]] of Object.entries(pair)) {
      await skipWaitImage(spriteSrc(name));
      const image = $(`[data-char="pair-${key}"]`);
      image.src = spriteSrc(name);
      ["left", "top", "width", "height"].forEach((prop, index) => {
        image.style[prop] = box ? `${box[index]}px` : "";
      });
    }
    updatePairFront(line.current?.who ?? null);
  }

  // ===== 立ち絵（2026-12-09 承認 mock/sprites_compare3.png） =====
  // 名前（assets/images/〇〇.webp）: [left, top, width, height, 目の x, 目の y, 顔の大きさ]（画面の px）
  // 頭のてっぺんの高さと顔の大きさは、なっちゃん・これい・えむ＝オフイベのなっちゃん、ほかの5人＝オフイベのあやなにそろえ、
  // 顔を左右の真ん中に置いた。下の端が画面の下より上で切れるものは拡大して下まで届かせた（ユーザーの指示で個別に手直しあり）。
  // 目の位置・顔の大きさは喜怒哀楽のマークの位置に使う
  const SPRITES = {
    "なっちゃんLIVE": [-145, 97, 659, 989, 170, 394, 1.4],
    "なっちゃんハロウィン２": [-102, 129, 586, 880, 195, 381, 1.18],
    // ライブ中（最推しがなっちゃん・ふだんの週）。目の高さ・顔の大きさはなっちゃんLIVE にそろえた（2026-12-09）
    "なっちゃんステージ１": [-217, 245, 903, 602, 182, 419, 1.17],
    "なっちゃんクリスマスLIVE": [-17, 227, 463, 618, 172, 415, 1.1],
    "なっちゃん夏私服１": [-396, -128, 1143, 1524, 195, 383, 1.08],
    "なっちゃん夏私服２": [-264, -63, 903, 1205, 178, 383, 0.94],
    "なっちゃん夏衣装３": [-168, -32, 738, 985, 183, 386, 0.99],
    "なっちゃん生誕": [-70, 203, 577, 864, 187, 400, 1.14],
    "なっちゃん生誕祭LIVE３": [13, 216, 354, 629, 187, 392, 1.01], // 2026-12-11 なっちゃん生誕祭LIVE２ から差し替え（2026-12-22 から LIVE５ に差し替えて使っていない）
    "なっちゃん生誕祭LIVE４": [-267, 229, 923, 615, 187, 392, 1.36], // 2026-12-22 追加（ユーザーが調整ページで位置を決めた）
    "なっちゃん生誕祭LIVE５": [-265, 219, 977, 652, 279, 381, 0.8], // 2026-12-22 LIVE３ から差し替え（ユーザーが調整ページで位置を決めた）
    "なっちゃん生誕祭特典会": [-38, 189, 471, 706, 190, 391, 1.09], // 2026-12-22 生誕祭2026 の特典会（マイクなし。ユーザーが調整ページで位置を決めた）
    "なっちゃん冬私服": [-292, -123, 965, 1287, 190, 393, 1.06],
    // 台湾遠征のお食事会（ボーダーのトップスに白いスカート。2026-12-14 ユーザーが調整ページで決めた）
    "nacchan-5": [-559, -262, 1464, 1952, 189, 406, 1.46],
    // バイト先で会ったとき（デリバリー・現場。ベージュのブラウス。2026-12-20 ユーザーが調整ページで決めた）
    "nacchan-6": [-145, 45, 792, 1056, 175, 388, 1.16],
    // 武道館達成シナリオ（花束。最後の挨拶から・誕生日を祝う場面のあやな。2026-12-09）
    "なっちゃん武道館": [-26, 183, 502, 752, 169, 394, 1],
    "あやな武道館": [-182, -16, 769, 1152, 185, 381, 1.13],
    "あやなLIVE3": [-189, 62, 700, 1050, 161, 445, 1], // 2026-12-16 あやなLIVE2 から差し替え（ユーザーが調整ページで位置を決めた）
    "あやなLIVE2": [-301, -22, 2689, 1701, 206, 379, 1.18], // 2026-12-09 あやなLIVE から差し替え（オフイベのあやなと顔の大きさ・目の高さをそろえた）
    "あやなハロウィン": [-581, -247, 1558, 2108, 187, 383, 1.39],
    "あやな生誕": [-64, 164, 530, 796, 195, 382, 1.23],
    "あやな私服": [-112, 92, 580, 773, 195, 383, 0.97],
    "ありえLIVE": [-194, 15, 712, 1068, 226, 383, 0.82],
    "ありえハロウィン": [-403, 191, 1135, 1513, 231, 388, 1.07],
    "ありえ生誕": [-230, 195, 829, 1245, 211, 393, 1.14],
    "ありえ私服": [-149, 128, 654, 872, 222, 394, 0.84],
    "えむるLIVE": [-69, 245, 449, 599, 214, 459, 1.55],
    "えむるハロウィン２": [-46, 187, 493, 657, 220, 442, 1.24],
    "えむる生誕": [-465, 121, 1249, 832, 195, 399, 1.01],
    "えむる私服": [-140, 47, 653, 871, 221, 387, 0.99],
    "これいLIVE": [-95, 178, 621, 776, 195, 395, 0.82],
    "これいハロウィン": [-71, 154, 557, 742, 235, 407, 0.81],
    "これい生誕": [-288, 235, 911, 607, 175, 418, 1.11],
    "これい私服": [-481, -37, 1253, 935, 200, 391, 0.78],
    "さおちLIVE2": [-45, 202, 482, 642, 225, 434, 1.2], // 2026-12-09 さおちLIVE から差し替え（頭の高さをそろえ、下の端が画面の下に届くまで拡大）
    "さおちハロウィン": [-380, 107, 1120, 1569, 245, 393, 1.07],
    "さおち生誕": [-412, 102, 1315, 876, 195, 402, 0.98],
    "さおち私服": [-229, 83, 773, 1032, 195, 404, 0.81],
    "りおなLIVE2": [-368, -36, 1135, 1683, 195, 382, 0.97], // 2026-12-20 りおなLIVE から差し替え（同じ構図のきれいな画像。位置は同じ）
    "りおなハロウィン": [-21, 232, 459, 611, 165, 443, 1.41],
    "りおな生誕": [-146, 119, 616, 820, 195, 390, 0.93],
    "りおな私服": [-38, 228, 463, 617, 179, 390, 0.92],
    "ろくLIVE2": [-409, -258, 1276, 1701, 195, 406, 1.16], // 2026-12-20 ろくLIVE から差し替え（同じ構図のきれいな画像。位置は同じ）
    "ろくハロウィン": [-156, 67, 715, 954, 135, 385, 0.94],
    "ろく生誕": [-126, 74, 739, 985, 145, 393, 1.12],
    "ろく私服": [-236, -45, 817, 1089, 195, 392, 0.74],
    // ライバルオタク（オフイベのあやなと頭の高さ・顔の大きさをそろえ、少し右へ。2026-12-09 承認 mock/sprites_rival.png）
    "ライバルオタク": [-360, 248, 1094, 1640, 212, 355, 1.09],
  };
  // メンバーの key とファイル名の頭が違う人
  const SPRITE_PREFIX = { えむ: "えむる", ありたん: "ありえ", ろくちゃん: "ろく" };

  // メンバーのいつもの立ち絵（LIVE。ハロウィンウィークはハロウィン）
  function memberSprite(key) {
    const prefix = SPRITE_PREFIX[key] ?? key;
    // ハロウィンは「〇〇ハロウィン２」、LIVE は「〇〇LIVE3」「〇〇LIVE2」があればそちら（2026-12-09 差し替え。あやなLIVE3 は 2026-12-16、りおな・ろくの LIVE2 は 2026-12-20）
    const names = isHalloweenWeek() ? [`${prefix}ハロウィン２`, `${prefix}ハロウィン`] : [`${prefix}LIVE3`, `${prefix}LIVE2`, `${prefix}LIVE`];
    return names.find((name) => SPRITES[name]) ?? null;
  }

  // シナリオの show / hide の名前 → SPRITES の名前（SPRITES の立ち絵でなければ undefined）
  //   "nacchan"＝なっちゃんのいつもの立ち絵／"member"（"who" にメンバー）＝そのメンバーのいつもの立ち絵／
  //   "member" に "outfit"（"生誕"・"私服" など）を足すと、そのメンバーのその衣装（例：りおな＋生誕＝"りおな生誕"。2026-12-09）／
  //   "nacchan-graduate"＝卒業後のなっちゃん（冬私服）／SPRITES の名前そのまま（例："なっちゃん生誕"）
  function spriteNameOf(name, who, context, outfit) {
    if (name === "nacchan") return memberSprite("なっちゃん");
    if (name === "member" && outfit) {
      const key = resolveValue(who, context);
      const sprite = key === "なっちゃん" && outfit === "私服" ? "nacchan-6" : `${SPRITE_PREFIX[key] ?? key}${outfit}`;
      return SPRITES[sprite] ? sprite : memberSprite(key);
    }
    if (name === "member") return memberSprite(resolveValue(who, context));
    if (name === "nacchan-graduate") return "なっちゃん冬私服";
    return SPRITES[name] ? name : undefined;
  }

  function spriteSrc(name) {
    return `./assets/images/${name}.webp`;
  }

  // スキップ中は待たない（立ち絵の出し入れ・画像の読み込みを待たずに、指定したところまで一気に進む。2026-12-13）
  function skipWait(milliseconds) {
    return isSkipping() || isReplaying() ? Promise.resolve() : wait(milliseconds);
  }

  function skipWaitImage(src) {
    return isSkipping() || isReplaying() ? Promise.resolve() : waitImage(src);
  }

  // far：遠くからこっちを見ている（少し暗くする。ランダム写メ券の「……。」。2026-12-14）
  async function showSprite(name, show, far = false) {
    const image = $('[data-char="sprite"]');
    if (!show) {
      setCharZoom(null);
      image.classList.toggle("is-on", false);
      await skipWait(500);
      return;
    }
    if (!name) {
      console.warn("立ち絵が見つかりません");
      return;
    }
    if (image.classList.contains("is-on") && image.dataset.sprite === name) {
      image.classList.toggle("is-far", far);
      return;
    }
    if (image.classList.contains("is-on")) {
      image.classList.toggle("is-on", false); // 別の立ち絵が出ているときは、消してから出す
      await skipWait(500);
    }
    await skipWaitImage(spriteSrc(name));
    const [left, top, width, height] = SPRITES[name];
    image.src = spriteSrc(name);
    image.alt = name;
    image.dataset.sprite = name;
    Object.assign(image.style, { left: `${left}px`, top: `${top}px`, width: `${width}px`, height: `${height}px` });
    image.classList.toggle("is-far", far);
    image.classList.toggle("is-on", true);
    await skipWait(500);
  }

  // 背景の上に重ねて中央に出す画像（シナリオの "image" で指定する名前）
  const IMAGES = {
    "title-logo": "./assets/images/title-logo.webp",
  };

  // 「次は〇〇のとこに行ってみようかな。」などで使う呼び方
  // いったんあだ名のまま。メンバーごとに変える場合はここに書く（例：りおな: "りおなちゃん"）
  const CALL_NAMES = {};

  function callNameOf(key) {
    if (!key) {
      return "";
    }
    return CALL_NAMES[key] ?? key;
  }

  const scenarioCache = new Map();
  // シナリオを途中で打ち切るための番号（タイトルへ戻る・ロードで増やす）
  let runToken = 0;
  // プロローグ・特典会などの再生中（ホームのセリフは含まない）
  let inStory = false;
  // 再生中のシナリオ（スキップボタンを押せるか＝固定イベントかの判定）
  let currentScenarioId = null;
  // 固定イベントのスキップ中（その再生の runToken）。選択肢で止まる
  let skipToken = 0;
  // スキップを続けるか（その再生の runToken）。選択肢・名前入力で止まっても残り、選んだらスキップを再開する。
  // 未読のセリフ・シナリオの終わり・光っているスキップボタンを押したときに 0 にする（2026-12-20）
  let skipHold = 0;
  // スキップで飛ばした場面転換があるか（最後に1回だけ場面転換をする）
  let skippedTransition = false;
  // スキップで最後に飛ばしたセリフ（選択肢で止まったとき、その1つ前のセリフとして表示する）
  let skippedLine = null;
  // スキップで止まったあと、選択肢の1つ前のセリフを表示している間（スキップボタンは押せない）
  let showingSkippedLine = false;

  // スキップ中にたまった増減メッセージ { item, fx（効果音・数値の動きなど、出すときに実行するもの） }（2026-12-20）
  let skipNotices = [];
  let noticeFxQueue = [];
  let showingNotices = false; // まとめて出している間（オートと同じ速さで、タップしなくても進む）

  function clearNotices() {
    skipNotices = [];
    noticeFxQueue = [];
    showingNotices = false;
    showingSkippedLine = false;
  }

  // 増減メッセージと一緒に出す効果音・演出。スキップ中は、そのメッセージを出すときまで待つ
  function noticeFx(run) {
    if (isSkipping()) {
      noticeFxQueue.push(run);
    } else {
      run();
    }
  }

  function noticeSe(key) {
    noticeFx(() => playSe(key));
  }

  // ためた増減メッセージを、起きた順に関係なくルール（CHANGE_ORDER）の順に並べ、同じものは1つに合計する（2026-12-20）。
  // 差し引き0になったものは出さない。最推しの変更・手に入れた物・ヒントなど（数値でないもの）は、そのあとに出た順で
  function mergeNotices(list) {
    const merged = [];
    const byKey = new Map();
    let hpStart = null; // 体力は「減った」「可愛さで回復した」の2行になることがあるので、続けて数えられるように
    list.forEach((entry) => {
      const { notice } = entry.item;
      if (!notice?.parts) {
        merged.push({ ...entry, rank: notice?.rank ?? CHANGE_ORDER.length, full: Boolean(notice?.full) });
        return;
      }
      const { parts, actual, from } = notice;
      if (["hp", "cuteHeal"].includes(parts[0])) {
        hpStart ??= from;
      }
      const key = parts[0] === "doki" || parts[0] === "cuteHeal" ? `${parts[0]}|${notice.oshi}` : parts.join("|");
      const same = byKey.get(key);
      if (same) {
        same.actual += actual;
        return;
      }
      const row = { ...entry, parts, actual, from, oshi: notice.oshi, rank: notice.keepPlace ? CHANGE_ORDER.length : changeRank(parts) };
      byKey.set(key, row);
      merged.push(row);
    });
    const hpChanged = merged.some((row) => row.parts?.[0] === "hp" && row.actual !== 0);
    let fullShown = false;
    let hp = hpStart;
    return merged
      .filter((row) => {
        if (row.full) {
          // 「体力はもう満タンだ。」は、体力がほかに動いていないときに1回だけ
          const show = !hpChanged && !fullShown;
          fullShown = true;
          return show;
        }
        return !row.parts || row.actual !== 0;
      })
      .sort((a, b) => a.rank - b.rank) // 同じ順位のものは出た順のまま
      .map((row) => {
        if (!row.parts) {
          return row;
        }
        const kind = row.parts[0];
        const isHp = kind === "hp" || kind === "cuteHeal";
        const from = isHp ? hp : row.from;
        const to = isHp ? Math.max(0, Math.min(STAT_LIMITS.hp.max, from + row.actual)) : from + row.actual;
        if (isHp) {
          hp = to;
        }
        const fx = [() => playSe(changeSe(row.parts, row.actual))];
        if ((isHp || kind in STAT_LIMITS) && from !== to) {
          fx.push(() => animateStat(isHp ? "hp" : kind, from, to));
        }
        return { item: { ...row.item, text: changeMessage(row.parts, row.actual, row.oshi) }, fx };
      });
  }

  // スキップの終わり（選択肢・未読のセリフ・シナリオの終わり）で、たまった増減メッセージをまとめて出す。skipToken を 0 にしてから呼ぶ
  async function showSkipNotices() {
    const list = mergeNotices(skipNotices);
    skipNotices = [];
    const token = runToken;
    noticeFxQueue.forEach((run) => run());
    noticeFxQueue = [];
    if (list.length === 0) {
      return;
    }
    clearStack();
    showingSkippedLine = true; // この間はスキップボタンを押せない
    showingNotices = true;
    for (const { item, fx } of list) {
      fx.forEach((run) => run());
      await say({ ...item, noCount: true }); // ためたときに数えてある
      if (token !== runToken) {
        return;
      }
    }
    showingNotices = false;
    showingSkippedLine = false;
    clearStack();
    renderMain(); // ステータスウィンドウを今の値にそろえる（推し変でドキドキが0に戻ったときなど）
    updateSkipButton();
  }

  function isSkipHeld() {
    return skipHold !== 0 && skipHold === runToken;
  }

  function endSkipHold() {
    skipHold = 0;
    updateSkipButton();
  }

  // 選択肢・名前入力のあと、スキップの続きへ
  function resumeSkip() {
    if (!isSkipHeld() || isReplaying()) {
      return;
    }
    skipToken = runToken;
    skippedTransition = false;
    skippedLine = null;
    setSkipView(true);
    updateSkipButton();
  }

  function isSkipping() {
    return skipToken !== 0 && skipToken === runToken;
  }

  // スキップで飛ばしている間は、立ち絵・画像・セリフウィンドウを隠す（背景だけ。2026-12-13）。
  // 選択肢の1つ前のセリフ・増減メッセージを出すところで戻す
  function setSkipView(on) {
    $(".screen--main").classList.toggle("is-skipping", on);
  }

  // シナリオの再生中で、選択肢が出ていなければ押せる。スキップ中は光り、押すとスキップをやめる（選択肢が出ていても押せる。2026-12-20）
  function updateSkipButton() {
    const choiceOpen = !$("[data-choice-window]").hidden || !$("[data-name-popup]").hidden || !$("[data-prince-popup]").hidden;
    // 2026-12-19 から固定イベント以外のシナリオ（バイト・ライブ・特典会など）もスキップできる
    const held = isSkipHeld();
    const disabled = !held && (!inStory || !currentScenarioId || choiceOpen || isSkipping() || showingSkippedLine);
    $$("[data-skip-button]").forEach((button) => {
      button.disabled = disabled;
      button.classList.toggle("is-on", held);
    });
  }

  // スキップは選択肢（名前入力も）で止まる。飛ばした最後のセリフ（選択肢の1つ前）を表示してから選択肢を出す
  // 選んだあとは resumeSkip でスキップが続く（2026-12-20）
  async function stopSkipAtChoice() {
    if (!isSkipping()) {
      return;
    }
    setSkipView(false);
    skipToken = 0;
    skippedTransition = false;
    const item = skippedLine;
    skippedLine = null;
    const token = runToken;
    await showSkipNotices();
    if (token !== runToken) {
      return;
    }
    if (item) {
      clearStack();
      showingSkippedLine = true;
      if (item.final) {
        // 卒業の最後の「誕生日おめでとう。」：いつもと同じく、セリフウィンドウなどを消してから真ん中に出す（2026-12-14）
        $(".screen--main").classList.add("is-final-fade");
        await wait(FINAL_FADE_MS);
      }
      try {
        await say({ ...item, noCount: true }); // 飛ばしたときに数えてあるので、もう一度は数えない
      } finally {
        showingSkippedLine = false;
      }
    }
  }

  /* ---------- 既読（2026-12-19） ----------
     読んだセリフ（シナリオの名前・話す人・{name} などを置き換える前の文）を、セーブとは別にこの端末に残す。
     既読スキップは、まだ読んでいないセリフで止まる */
  const READ_KEY = "nacchan-tonari-read";
  const readLines = new Set(Array.isArray(readJson(READ_KEY)) ? readJson(READ_KEY) : []);
  let readSaveTimer = null;

  // "$oshi"・"$pick"・{oshi}・{pick} などメンバーで変わるセリフは、メンバーごとに別の既読にする
  // （ほかのメンバーで読んだだけのライブのセリフが、スキップで飛ばされないように。2026-12-20）
  function lineKeyOf(id, step, vars = {}) {
    const raw = `${typeof step.who === "string" ? step.who : ""}|${step.text}`;
    const member = (/\$pick|\{pick/.test(raw) ? `|${vars.pick ?? ""}` : "") + (/\$oshi|\{oshi/.test(raw) ? `|${vars.oshi ?? state.oshi ?? ""}` : "");
    const text = `${id}|${raw}${member}`;
    let hash = 2166136261; // FNV-1a（短い文字列にして保存する量を減らす）
    for (let index = 0; index < text.length; index += 1) {
      hash ^= text.charCodeAt(index);
      hash = Math.imul(hash, 16777619);
    }
    return (hash >>> 0).toString(36) + text.length.toString(36);
  }

  function markRead(key) {
    if (readLines.has(key)) {
      return;
    }
    readLines.add(key);
    clearTimeout(readSaveTimer);
    readSaveTimer = setTimeout(() => writeJson(READ_KEY, [...readLines]), 800);
  }

  async function stopSkipAtUnread(context) {
    const transition = skippedTransition;
    setSkipView(false);
    skipToken = 0;
    skippedTransition = false;
    skippedLine = null;
    await showSkipNotices();
    if (context.token !== runToken) {
      return;
    }
    clearStack();
    updateSkipButton();
    if (transition) {
      await playTransition(context, typeof transition === "string" ? transition : undefined); // 飛ばした場面転換を1回だけ
    }
    endSkipHold();
    showToast("ここから未読です");
  }

  /* ---------- オート（2026-12-19） ----------
     セリフを出し切ったら、文字数に合わせて少し待って次へ。選択肢・名前入力・演出の間は止まる。画面をタップすると切れる */
  const AUTO_SPEEDS = { slow: { base: 0, perChar: 70, min: 1200 }, normal: { base: 0, perChar: 25, min: 800 }, fast: { base: 0, perChar: 12, min: 500 } }; // min＝セリフが出始めてからの最低の表示時間（「……。」など短いセリフ用。増減メッセージには使わない。2026-12-20）・base＝はじめの待ち時間（2026-12-19 ユーザー指定。2026-12-20 前の「はやい」を「ふつう」にし、「はやい」をさらに速く、「ゆっくり」は1.0秒をなくした）
  let autoOn = false;
  let autoLine = null;
  let autoSince = 0;

  function setAuto(on) {
    autoOn = on;
    autoLine = null;
    document.querySelectorAll("[data-auto-button]").forEach((button) => button.classList.toggle("is-on", on));
  }

  function autoReady() {
    const popupOpen = !$("[data-choice-window]").hidden || !$("[data-name-popup]").hidden || !$("[data-prince-popup]").hidden
      || !$("[data-skip-popup]").hidden || $(".screen--main").classList.contains("is-menu-open")
      || $(".log-window").classList.contains("is-on"); // ログを見ている間も止まる（2026-12-20）
    return Boolean(line.current && line.resolve) && line.shown >= line.total && !line.skipWait
      && !(line.lockUntil && performance.now() < line.lockUntil) && !popupOpen && !isTransitioning;
  }

  setInterval(() => {
    if (!(autoOn || showingNotices) || !autoReady()) {
      autoLine = null;
      return;
    }
    if (autoLine !== line.current) {
      autoLine = line.current;
      autoSince = performance.now();
      return;
    }
    const speed = AUTO_SPEEDS[settings.autoSpeed] ?? AUTO_SPEEDS.normal;
    // セリフの "wait" の秒数には足さず、長いほうだけ待つ
    const minUntil = line.current.status ? 0 : line.startedAt + speed.min;
    if (performance.now() >= Math.max(line.holdUntil ?? 0, minUntil) && performance.now() - autoSince >= speed.base + speed.perChar * line.total) {
      autoLine = null;
      const resolve = line.resolve;
      line.resolve = null;
      line.current = null;
      resolve?.();
    }
  }, 120);

  // 「スキップする」：残りのセリフを飛ばす（増減メッセージは出す・選択肢で止まる・最後に場面転換）
  function openSkipPopup(on) {
    if (on) {
      renderSettings(); // 「既読だけ／すべて」と説明文
    }
    $("[data-skip-popup]").hidden = !on;
    toggle(".dim--skip", on);
  }

  function startSkip() {
    openSkipPopup(false);
    if (!inStory || !currentScenarioId || showingSkippedLine) {
      return;
    }
    skipToken = runToken;
    skipHold = runToken;
    setAuto(false); // オートとスキップはどちらか片方だけ（2026-12-20）
    skippedTransition = false;
    skippedLine = line.current && !line.current.status ? line.current : null;
    setSkipView(true);
    updateSkipButton();
    // 表示中のセリフ（文字送りの途中でも）を打ち切って次へ
    if (line.skipWait) {
      line.skipWait();
      return;
    }
    clearInterval(line.timer);
    stopTypingSe();
    const resolve = line.resolve;
    line.resolve = null;
    line.current = null;
    resolve?.();
  }

  // 通信が一瞬切れただけで止まらないように、少し待って3回まで取り直す（2026-12-20）
  async function fetchScenarioText(id) {
    let status = 0;
    for (const delay of [500, 1500, 0]) {
      try {
        const response = await fetch(`${SCENARIO_DIR}${id}.json`, { cache: "no-cache" });
        if (response.ok) {
          return await response.text();
        }
        status = response.status;
      } catch (error) {
        status = 0; // つながらなかった
      }
      if (delay > 0) {
        await wait(delay);
      }
    }
    throw showScenarioError(status === 404
      ? `${id}.json が見つかりません。\nファイル名を確かめてください。`
      : `${id}.json を読み込めませんでした。\n通信の状態を確かめてください。`);
  }

  // メンバーの方言（りおなの福井弁。data/scenarios/riona_dialect.json。2026-12-20）
  // 共通のシナリオのセリフを、そのメンバーが話すときだけ表のセリフに置き換える
  const DIALECT_FILES = ["riona_dialect", "roku_dialect"]; // りおな＝福井弁、ろくちゃん＝片言
  const dialects = {}; // { りおな: { もとのセリフ: 方言のセリフ } }
  let dialectLoading = null;

  function loadDialects() {
    dialectLoading ??= Promise.all(DIALECT_FILES.map(async (id) => {
      const data = JSON.parse(await fetchScenarioText(id));
      dialects[data.who] = data.lines;
    })).catch((error) => {
      console.error(error); // 読めないときは、もとのセリフのまま進める（次のシナリオでもう一度読む）
      dialectLoading = null;
    });
    return dialectLoading;
  }

  function dialectOf(who, text) {
    return dialects[who]?.[text] ?? text;
  }

  async function loadScenario(id) {
    await loadDialects();
    if (!scenarioCache.has(id)) {
      const text = await fetchScenarioText(id);
      try {
        scenarioCache.set(id, JSON.parse(text));
        preloadScenarioImages(scenarioCache.get(id));
      } catch (error) {
        throw showScenarioError(`${id}.json が読めません（${jsonErrorLine(text, error)}）。\nカンマ「,」の抜け・余分なカンマ・かっこの閉じ忘れなどを確かめてください。`);
      }
    }
    preloadScenarioBgm(scenarioCache.get(id)); // BGM も先に準備しておく
    return scenarioCache.get(id);
  }

  // JSON の読めない場所（「54行目」など）。ブラウザのエラーに位置があればそこから、なければ自分で探す
  function jsonErrorLine(text, error) {
    const message = String(error?.message ?? "");
    const lineMatch = message.match(/line (\d+)/);
    if (lineMatch) {
      return `${lineMatch[1]}行目か、その1つ前の行の終わり`;
    }
    const positionMatch = message.match(/position (\d+)/);
    if (positionMatch) {
      return `${text.slice(0, Number(positionMatch[1])).split("\n").length}行目か、その1つ前の行の終わり`;
    }
    // 位置を教えてくれないブラウザ（Safari など）：先頭から1行ずつ足して、最初に壊れる行を探す
    const lines = text.split("\n");
    for (let count = 1; count <= lines.length; count += 1) {
      try {
        JSON.parse(lines.slice(0, count).join("\n"));
        return "場所は不明";
      } catch (partial) {
        if (!/end of|unexpected end|Unexpected EOF/i.test(String(partial?.message ?? ""))) {
          return `${count}行目か、その1つ前の行の終わり`;
        }
      }
    }
    return "場所は不明";
  }

  // ステータスウィンドウを隠す（エピローグ。イベントタイトルのタグだけは出す。2026-12-06）
  // 戻すのは、次のシナリオが始まるとき・タイトル画面に入ったとき
  function setStatusHidden(hidden) {
    $(".status-window").classList.toggle("is-hidden", hidden);
  }

  // シナリオが読めないことを画面の上に出す（タップで閉じる）。throw できるように Error を返す
  function showScenarioError(message) {
    const box = $("[data-scenario-error]");
    box.textContent = `【シナリオのエラー】\n${message}\n（タップで閉じる）`;
    box.hidden = false;
    return new Error(message);
  }

  // セーブで再開する位置（シナリオ単位）。シナリオが始まった時点のゲームデータと変数を持つ
  // { id, vars, state, bg, entry（最初から＝null／親シナリオの続きのブロック名）, then（子シナリオのあと親の続き） }
  let checkpoint = null;

  const clone = (value) => JSON.parse(JSON.stringify(value));

  function setCheckpoint(id, vars, options = {}) {
    const seed = options.seed ?? Math.floor(Math.random() * 4294967296);
    checkpoint = {
      id,
      vars: clone(vars),
      state: clone(state),
      bg: sceneBackgroundKey,
      entry: options.entry ?? null,
      then: options.then ?? null,
      seed, // シナリオの中の抽選のもと（ロードしても同じ結果になるように）
      lines: 0, // チェックポイントから出したセリフの数（セーブした行で再開する。2026-12-15）
      choices: [], // チェックポイントから選んだもの（選択肢・メンバー・名前）
    };
    storyRng = seededRandom(seed);
  }

  /* ---------- 会話の1行ごとのセーブ（2026-12-15） ----------
     セーブにはチェックポイント（シナリオの始まり）からのセリフの数・選んだもの・抽選の種を残す。
     ロードしたら、チェックポイントから画面に出さずに一気に進め（replay）、セーブした行をいつもどおり表示する。
     一気に進める間：選択肢は記録したものを自動で選ぶ・抽選は同じ種なので同じ結果・効果音・待ち時間・演出は出さない */
  let replay = null; // { token, target, choices, index, bgm, done }
  let storyRng = Math.random;

  function seededRandom(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // シナリオの流れに関わる抽選（ライブの結果・話題の並びなど）はこれを使う
  function storyRandom() {
    return storyRng();
  }

  function isReplaying() {
    return replay !== null && replay.token === runToken;
  }

  // セリフを1つ出すたびに数える。一気に進めている間は、セーブした行より前なら true（表示しない）
  function countLine() {
    if (checkpoint) {
      checkpoint.lines += 1;
    }
    if (!isReplaying()) {
      return false;
    }
    if ((checkpoint?.lines ?? replay.target) < replay.target) {
      return true;
    }
    finishReplay();
    return false;
  }

  function recordChoice(value) {
    checkpoint?.choices.push(value);
    return value;
  }

  // 一気に進めている間は、記録した選択を返す（記録がもうなければ、そこで止めていつもどおり選ばせる）
  function replayChoice() {
    if (!isReplaying()) {
      return null;
    }
    if (replay.index < replay.choices.length) {
      return { value: replay.choices[replay.index++] };
    }
    finishReplay();
    return null;
  }

  function finishReplay() {
    const done = replay;
    replay = null;
    if (!done) {
      return;
    }
    if (done.bgm) {
      playBgm(...done.bgm); // 一気に進めた間に最後に指定された曲
    }
    done.done?.();
  }

  // options.entry：最初からではなく、このブロックから始める（セーブからの再開）
  // options.then：最後まで行ったら、親シナリオのこのブロックを続ける（セーブからの再開）
  async function playScenario(id, initialVars = {}, options = {}) {
    const token = ++runToken;
    prefetchEndrollBgm();
    if (id === "epilogue_budokan" && judgeEnding() === "TRUE END") {
      loadScenario("epilogue_graduation").catch(() => {}); // このあとの卒業シナリオの曲も準備しておく
    }
    currentScenarioId = id;
    setCinderellaLook(false);
    $(".screen--main").classList.remove("is-lift");
    skipToken = 0;
    skippedTransition = false;
    clearNotices();
    endSkipHold();
    setSkipView(false);
    let scenario;
    try {
      scenario = await loadScenario(id);
    } catch (error) {
      console.error(error);
      showToast("シナリオを読み込めませんでした");
      inStory = false;
      if (currentScreen !== SCREEN.MAIN) {
        await changeScreen(SCREEN.MAIN);
      }
      setSceneMode(false);
      showPanel("action");
      return;
    }
    if (token !== runToken) {
      return;
    }
    // ステータスウィンドウを隠すシナリオ（エピローグの "hideStatus": true）
    setStatusHidden(Boolean(scenario.hideStatus));
    // イベントタイトルは画面を切り替える前に出す（そのターンの予定（TODAY）が先に一瞬出ないように）
    if (scenario.title) {
      setEventTitle(scenario.title, scenario.titleColor ?? null);
    }
    const resumeBg = options.bg ? BACKGROUNDS[options.bg] : null;
    enterBgm = firstBgmOf(scenario);
    await enterScenarioScreen(scenario.screen, resumeBg ?? firstBackgroundOf(scenario));
    enterBgm = null; // 画面を切り替えなかったとき（すでにメイン画面）は使わずに消す
    if (token !== runToken) {
      return;
    }
    if (options.bg && scenario.screen !== "prologue") {
      await setBackground(options.bg, scenario.screen);
    }
    const context = { scenario, vars: { ...initialVars }, token, pending: [] };
    // イベントタイトル（JSON の "title"）。最初から出し、シナリオの {"title": null} かシナリオの終わりで消す
    setEventTitle(scenario.title ?? null, scenario.titleColor ?? null);
    if (scenario.screen !== "home") {
      setCheckpoint(id, context.vars, { entry: options.entry, then: options.then, seed: options.replay?.seed });
    }
    if (options.replay) {
      // セーブした行まで、画面に出さずに一気に進める（会話の1行ごとのセーブ。2026-12-15）
      if (options.replay.lines > 0 && scenario.screen !== "home") {
        replay = { token, target: options.replay.lines, choices: options.replay.choices ?? [], index: 0, bgm: null, done: options.replay.done };
      } else {
        options.replay.done?.();
      }
    }
    const steps = options.entry ? options.entry.map((name) => ({ call: name })) : scenario.steps;
    let result = await runSteps(steps, context);
    if (isReplaying()) {
      finishReplay(); // セーブした行まで行かずに終わった（シナリオが変わったときなど）
    }
    if (!result && options.then && token === runToken) {
      // 子シナリオから再開したときは、終わったら親シナリオの続きへ
      const parent = await loadScenario(options.then.id);
      const parentContext = { ...context, scenario: parent };
      setCheckpoint(parent.id, context.vars, { entry: options.then.blocks, seed: Math.floor(storyRandom() * 4294967296) });
      result = await runSteps(options.then.blocks.map((name) => ({ call: name })), parentContext);
    }
    if (!result && token === runToken && context.pending.length > 0) {
      result = await flushChanges(context);
    }
    if (isSkipping() && token === runToken && skipNotices.length > 0) {
      skipToken = 0;
      await showSkipNotices(); // go・next のないシナリオの終わり
    }
    if (token !== runToken || result?.stop) {
      return;
    }
    endSkipHold(); // スキップはシナリオの終わりまで
    if (result?.next) {
      playScenario(result.next);
      return;
    }
    if (result?.cancel) {
      // 選ぶのをやめた：何も変えずに、その行動の詳細ウィンドウへ戻る
      inStory = false;
      checkpoint = null;
      resetLine();
      setSceneMode(false);
      renderMain();
      showPanel(result.cancel);
      return;
    }
    if (result?.go === "after-budokan") {
      // 武道館達成シナリオのあと：TRUE END は卒業シナリオ（epilogue_graduation）、それ以外はエンディング表示
      if (judgeEnding() === "TRUE END") {
        goToGraduation();
        return;
      }
      playEnding();
      return;
    }
    if (result?.go === "ending") {
      // 結末（エピローグ）の最後：どのエンドかの表示 → タップでタイトルへ。画面をゆっくり消してから出す（BGM は流したまま）
      playEnding();
      return;
    }
    if (result?.go === "prince") {
      startPrince();
      return;
    }
    if (result?.go === "endroll") {
      // エンディングのシナリオの最後：エンドロール → 誕生日メッセージ → エピローグ
      inStory = false;
      checkpoint = null;
      playEndroll();
      return;
    }
    if (result?.go === "next-turn") {
      // ターンを進める（「次の週になった。」などの後、ホームへ）
      inStory = false;
      advanceTurn();
      return;
    }
    if (scenario.screen === "home") {
      // ホームのセリフは、そのターンでは一度だけ
      state.homeSeen = state.turn;
      $(".line-tap").hidden = true;
      showPanel("action");
      return;
    }
    goHome();
  }

  // シナリオの最初の背景（セリフより前に "bg" があればそれ）。画面が見える前に用意して、別の背景が一瞬映らないようにする
  // メイン画面に入るときに流す BGM（シナリオの頭の "bgm"。セリフより前にあるときだけ）
  let enterBgm = null;
  function firstBgmOf(scenario) {
    for (const step of scenario.steps ?? []) {
      if ("bgm" in step) {
        return step.bgm;
      }
      if ("text" in step || "choose" in step || "input" in step || "shutter" in step) {
        return null;
      }
    }
    return null;
  }

  function firstBackgroundOf(scenario) {
    for (const step of scenario.steps ?? []) {
      if ("bg" in step) {
        return BACKGROUNDS[step.bg] ?? null;
      }
      if ("text" in step || "choose" in step || "input" in step || "shutter" in step) {
        return null;
      }
    }
    return null;
  }

  async function enterScenarioScreen(screen, firstBackground = null) {
    clearStack();
    if (screen === "prologue") {
      inStory = true;
      line.view = "prologue";
      // プロローグの背景は元のまま（シナリオの "bg" でゆっくり現れる）。
      // 余白は暗転中に下地の色だけにしておき、背景と同じタイミング・速さで現れるようにする
      $$("[data-prologue-bg]").forEach((layer) => layer.classList.remove("is-on"));
      $("[data-prologue-text]").textContent = "";
      const prepare = () => setBackdrop(null, 0, SCREEN_BASE.prologue);
      if (currentScreen !== SCREEN.PROLOGUE) {
        await changeScreen(SCREEN.PROLOGUE, prepare);
      } else {
        prepare();
      }
      return;
    }
    line.view = "main";
    // 最初の背景の読み込みを待つ（最大 IMAGE_WAIT_MS。暗転が明けたときに前の背景が見えないように）
    if (firstBackground) {
      const token = runToken;
      await waitImage(firstBackground.src);
      if (token !== runToken) {
        return; // 待っている間に別のシナリオが始まった
      }
    }
    // シナリオ表示の準備（暗転中に済ませ、ホーム画面が一瞬見えないようにする）
    const prepare = () => {
      // room＝部屋のままのイベント（休むなど）。途中でセーブできないようにする
      inStory = screen === "scene" || screen === "room";
      if (screen === "scene" && firstBackground) {
        applySceneBackground(firstBackground);
      }
      setSceneMode(screen === "scene");
      if (screen === "room" && firstBackground) {
        // 部屋のイベントでも、頭に背景の指定があれば最初からその背景（部屋が一瞬映らないように。2026-12-11）
        applySceneBackground(firstBackground);
        $(".screen--main").classList.add("is-scene");
        updateMainBackdrop();
      }
      $("[data-line-body]").textContent = "";
      showPanel("line");
      $(".line-tap").hidden = false;
    };
    if (currentScreen !== SCREEN.MAIN) {
      await changeScreen(SCREEN.MAIN, prepare);
    } else {
      prepare();
    }
  }

  // シナリオが終わってホームへ戻る（ホームのセリフがまだなら表示）
  function goHome() {
    setEventTitle(null);
    inStory = false;
    checkpoint = null;
    // ターンを使わずにホームへ戻るシナリオ（ターンの始めの固定イベントなど）でドキドキがMAXになったら、
    // まだ行動していないこのターンから暴走する（生誕祭のファンサなど。2026-12-04）
    startRampageNow();
    syncMainBgm();
    setSceneMode(false);
    $(".line-tap").hidden = true;
    renderMain();
    playHome();
  }

  // 固定イベント：そのターンの始めに、ホームのセリフの代わりに1回だけ再生する（ターンは消費しない）
  // 固定イベント（ターンは消費しない。1回だけ）
  // 書き方："シナリオ名"、または { scenario, at, oshi, flag }。1つのターンに複数あるときは配列で並べた順に起こる
  //   at   ："start"＝ターンの始め（ホームのセリフの前。省略時）／"end"＝ターンの終わり（行動が終わり、次のターンに切り替わる前）
  //          "end" のシナリオは最後を { "go": "next-turn" } にする（そこでターンが進む）
  //   oshi ：最推しがその人のときだけ起こす
  //   flag ：state.flags がその値のときだけ起こす
  //   when ：この関数が true のときだけ起こす
  //   vars ：シナリオに渡す値を作る関数（イベントが始まるときに1回。途中セーブで再開しても同じ値）
  const FIXED_EVENTS = {
    "9月3週週末": "event_rival_1",
    "9月4週平日": "event_cf_start",
    "10月1週平日": [
      "event_birthday_decided",
      { scenario: "event_rival_taiwan", at: "end" }, // ライバルオタク、参上！（台湾遠征の告知。行動のあと、週末に進む前。2026-12-07）
    ],
    "10月2週平日": "event_offevent_notice",
    "10月3週平日": "event_costume",
    "10月3週週末": "event_rival_2",
    "10月4週平日": "event_stage_deco",
    "10月4週週末": "crowdfunding",
    "10月5週平日": "event_halloween", // ハロウィンウィーク
    "11月2週平日": "event_birthday_notice", // 生誕祭告知（2026-12-07）
    "11月4週平日": [
      { scenario: "event_christmas_talk", oshi: "なっちゃん" },
      { scenario: "event_taiwan_choice", at: "end", vars: drawTaiwanCost }, // 台湾どうする？
    ],
    // 台湾遠征（「台湾どうする？」で行くを選んだときだけ。ターンを消費する）
    "11月4週週末": [
      { scenario: "event_taiwan", flag: { taiwan: "go" }, vars: () => ({ oshi: state.oshi }) }, // "$oshi"：最推しがなっちゃん以外のときの名前プレート（2026-12-08）
    ],
    // 誕生日当日の私服特典会（12月15日。最推しがなっちゃんのときだけ。ターン消費なし）
    "12月3週平日": [
      { scenario: "event_birthday", oshi: "なっちゃん", vars: () => drawBirthdayShop() },
      // 最推しがなっちゃん以外のとき：生誕衣装と私服の特典会（1部＝最推しの生誕衣装、2部＝私服。2026-12-09 承認 mock/event_birthday_oshi_draft.json）
      { scenario: "event_birthday_oshi", when: () => state.oshi && state.oshi !== "なっちゃん", vars: () => ({ oshi: state.oshi }) },
    ],
    // クリスマスにライブへ行かなかったとき（行動のあと、週末に進む前。クリスマスライブを見たときは起きない）
    "12月4週平日": [
      // 島田菜津美生誕祭2026（12月21日。ターンの始め。ターン消費なし。撮影可能タイムのファンサは始まるときに1回だけ抽選）
      { scenario: "event_birthday_live", oshi: "なっちゃん", vars: () => ({ fansa: Math.random() < BIRTHDAY_FANSA_RATE }) },
      // クリスマスにライブへ行かなかったとき（行動のあと、週末に進む前。クリスマスライブを見たときは起きない）
      { scenario: "event_christmas_missed", at: "end", oshi: "なっちゃん", unless: "event_christmas" },
    ],
    // クラファンオフイベ（12月4週週末の行動のあと。クラファンで10万円以上支援したときだけ。最推しに関係なく）
    // 10万円未満（オフイベに行けない）ときは「画面の向こうのシンデレラ」（unless：オフイベを見たら起きない。2026-12-06）
    "12月4週週末": [
      { scenario: "event_offevent", at: "end", flag: { offevent: true } },
      { scenario: "event_offevent_missed", at: "end", unless: "event_offevent" },
    ],
  };

  // 生誕祭のチケット（value＝シナリオの選択肢の値）と、撮影可能タイムのファンサの確率
  const BIRTHDAY_TICKETS = { ss: 15000, camera: 10000, s: 6000, a: 1000 };
  const BIRTHDAY_TICKET_NAMES = { ss: "SSチケット", camera: "カメラチケット", s: "Sチケット", a: "Aチケット" };
  // 生誕祭の最後のステータス上昇：なっちゃんの5ステータスがチケットごとに上がる＋ドキドキ+20（2026-12-04）
  const BIRTHDAY_LIVE_GAIN = { ss: 8, s: 5, a: 3 };
  const BIRTHDAY_LIVE_DOKI = 20;
  const BIRTHDAY_FANSA_RATE = 0.3;

  // スキップボタンを押せるシナリオ：固定イベント＋プロローグ・初めての特典会
  const FIXED_EVENT_IDS = new Set([
    ...Object.values(FIXED_EVENTS).flatMap((entry) => [].concat(entry))
      .map((entry) => (typeof entry === "string" ? entry : entry.scenario)),
    "prologue",
    "first_tokutenkai",
    "event_christmas", // クリスマスライブ（ライブを選んだときに始まる。startLive）
    "event_random_shame", // ランダムイベント（2026-12-14）
    "epilogue_badend", // エピローグ（エンドロールのあと。2026-12-06）
    "epilogue_budokan",
    "epilogue_normal",
    "epilogue_graduation",
  ]);

  // 台湾遠征代：100,000円に 0.8〜1.2 倍をかけて100円単位（表示額＝支払額）
  const TAIWAN_COST_BASE = 100000;
  function drawTaiwanCost() {
    const cost = Math.round((TAIWAN_COST_BASE * (0.8 + Math.random() * 0.4)) / 100) * 100;
    return { taiwanCost: cost, taiwanPay: -cost, taiwanPrice: formatPrice(cost) };
  }

  // このターンの、まだ見ていない固定イベント（at＝"start"／"end"）。条件に合うものの最初の1つ
  function pendingFixedEvent(at) {
    const entries = [].concat(FIXED_EVENTS[dateLabel(state.turn)] ?? []);
    const flagOk = (flag) => !flag || Object.entries(flag).every(([key, value]) => state.flags?.[key] === value);
    return entries
      .map((entry) => (typeof entry === "string" ? { scenario: entry } : entry))
      .find((entry) => (entry.at ?? "start") === at
        && (!entry.oshi || entry.oshi === state.oshi)
        && flagOk(entry.flag)
        && (!entry.when || entry.when())
        && (!entry.unless || !state.eventsSeen.includes(entry.unless)) // unless＝このイベントを見ていたら起きない
        && !state.eventsSeen.includes(entry.scenario)) ?? null;
  }

  // ランダムイベント「ランダム写メ券」（2026-12-14 承認 mock/event_random_shame_draft.json）
  //   ターンの始めに、そのターンの始めの固定イベントがないとき10%。溺沼中・最推しが決まる前は起きない。ターン・日付は使わない
  const RANDOM_EVENT_RATE = 0.1;
  function canRandomEvent() {
    if (isRampage() || !state.oshi || state.turn === 0) { // 9月3週平日（初めての特典会のすぐあと）は起きない（2026-12-15）
      return false;
    }
    // そのターンの始めの固定イベント（見たかどうかは問わない。条件に合うもの）があるターンは起きない
    const entries = [].concat(FIXED_EVENTS[dateLabel(state.turn)] ?? [])
      .map((entry) => (typeof entry === "string" ? { scenario: entry } : entry));
    const flagOk = (flag) => !flag || Object.entries(flag).every(([key, value]) => state.flags?.[key] === value);
    return !entries.some((entry) => (entry.at ?? "start") === "start"
      && (!entry.oshi || entry.oshi === state.oshi) && flagOk(entry.flag) && (!entry.when || entry.when()));
  }

  // color：タグの色（"rival"＝ライバルオタクのゴールド。省略でオレンジ）
  // そのターンの予定（ステータスウィンドウの下・右から出るタグ。イベントタイトルと同じ形）
  // color はタグの色（style.css の .turn-plan--〇〇）
  const TURN_PLANS = {
    "10月5週平日": { label: "ハロウィンウィーク", color: "halloween" },
    "10月5週週末": { label: "ハロウィンウィーク", color: "halloween" },
    "12月4週平日": { label: "クリスマス", color: "christmas" },
  };

  // 次のターンの大事な固定イベント（「NEXT」のタグ。TODAY の下・同じ形。2026-12-08 承認 mock/next_tag2.png）
  // キー＝今のターン。文言は label（何の行事かが分かる名前。2026-12-09）、なければシナリオの "title"。色はシナリオの "titleColor"
  const NEXT_PLANS = {
    "10月4週平日": { scenario: "crowdfunding", label: "クラファン締切" },
    "11月4週平日": { scenario: "event_taiwan" },
    "12月2週週末": [
      { scenario: "event_birthday", label: "なっちゃんの誕生日・私服特典会", when: () => state.oshi === "なっちゃん" },
      { scenario: "event_birthday_oshi", label: "私服特典会", when: () => Boolean(state.oshi) && state.oshi !== "なっちゃん" }, // 最推しがなっちゃん以外（2026-12-09）
    ],
    "12月3週週末": { scenario: "event_birthday_live", when: () => state.oshi === "なっちゃん" },
    "12月4週平日": { scenario: "event_offevent", label: "クラファンオフイベ", when: () => Boolean(state.flags?.offevent) },
  };

  // 固定イベント中（イベントタイトルが出ている間）は出さない
  function renderTurnPlan() {
    const element = $("[data-turn-plan]");
    const plan = TURN_PLANS[dateLabel(state.turn)] ?? null;
    const label = plan?.label ?? "";
    if (element.textContent !== label) {
      element.textContent = label;
    }
    element.className = `turn-plan${plan ? ` turn-plan--${plan.color}` : ""}`;
    // ターンの始めの固定イベントがこれから始まるときも出さない（イベントタイトルより先に一瞬出ないように）
    const hideAll = !$("[data-event-title]").hidden || Boolean(pendingFixedEvent("start"))
      || inStory; // 行動を選んだあと（シナリオ中）も出さない（2026-12-11）
    element.hidden = !plan || hideAll;
    renderNextPlan(hideAll, !element.hidden);
  }

  function renderNextPlan(hideAll, belowToday) {
    const element = $("[data-next-plan]");
    // 1つのターンに複数あるときは、条件に合う最初の1つ
    const next = [].concat(NEXT_PLANS[dateLabel(state.turn)] ?? []).find((plan) => !plan.when || plan.when()) ?? null;
    const active = next && !state.eventsSeen.includes(next.scenario);
    const scenario = active ? scenarioCache.get(next.scenario) : null;
    if (active && !scenario) {
      // タイトルはシナリオの JSON から読む（読み込めたら出し直す）
      loadScenario(next.scenario).then(() => renderTurnPlan()).catch(() => {});
    }
    const label = scenario ? next.label ?? scenario.title ?? "" : "";
    if (element.textContent !== label) {
      element.textContent = label;
    }
    element.className = `turn-plan turn-plan--next${scenario?.titleColor ? ` turn-plan--next-${scenario.titleColor}` : ""}${belowToday ? " is-below" : ""}`;
    element.hidden = !scenario || hideAll;
  }

  // deferPlan：タイトルを消しても、そのターンの予定はすぐには出さない（次のセリフ・画面が出たときに出す）
  function setEventTitle(title, color = null, deferPlan = false) {
    const element = $("[data-event-title]");
    // 出ているタイトルが別のタイトルに変わるときも、左からスライドして出し直す（2026-12-06）
    const changed = Boolean(title) && !element.hidden && element.textContent !== title;
    element.textContent = title ?? "";
    element.hidden = !title;
    if (changed) {
      element.style.animation = "none";
      void element.offsetWidth; // アニメーションを最初からやり直す
      element.style.animation = "";
    }
    element.classList.toggle("event-title--rival", color === "rival");
    element.classList.toggle("event-title--lavender", color === "lavender"); // シンデレラチケット（ラベンダー・ラベル EVENT。2026-12-11）
    element.classList.toggle("event-title--epilogue", color === "epilogue"); // エピローグ（ラベンダー・ラベル EPILOGUE）
    // 特典会の話題名（ラベル TALK。なっちゃん専用＝オレンジ・共通＝ネイビー・ハロウィン＝紫・条件付き＝ローズ・シンデレラピース＝ラベンダー。2026-12-10）
    element.classList.toggle("event-title--talk", String(color).startsWith("talk"));
    element.classList.toggle("event-title--talk-common", color === "talk-common");
    element.classList.toggle("event-title--talk-halloween", color === "talk-halloween");
    element.classList.toggle("event-title--talk-christmas", color === "talk-christmas"); // クリスマス＝もみの木グリーン（2026-12-16）
    element.classList.toggle("event-title--talk-limited", color === "talk-limited");
    element.classList.toggle("event-title--talk-member", color === "talk-member"); // メンバー専用＝メンバーカラー（2026-12-20）
    element.classList.toggle("event-title--talk-piece", color === "talk-piece");
    element.classList.toggle("event-title--talk-chain", color === "talk-chain"); // 続きもの＝コーラル（なっちゃん専用のオレンジに近く、違いが分かる色。2026-12-13）
    if (!(deferPlan && !title)) {
      renderTurnPlan();
    }
  }

  function playHome() {
    const event = pendingFixedEvent("start");
    if (event) {
      state.eventsSeen.push(event.scenario);
      playScenario(event.scenario, event.vars?.() ?? {});
      return;
    }
    // ランダムイベント（ターンの始めに1回だけ抽選。2026-12-14）
    if (state.randomTurn !== state.turn) {
      state.randomTurn = state.turn;
      if (canRandomEvent() && Math.random() < RANDOM_EVENT_RATE) {
        const ticket = MEMBERS[Math.floor(Math.random() * MEMBERS.length)].key;
        playScenario("event_random_shame", { oshi: state.oshi, ticket });
        return;
      }
    }
    if (state.homeSeen === state.turn) {
      $(".line-tap").hidden = true;
      showPanel("action");
      return;
    }
    playScenario("home");
  }

  function setSceneMode(on) {
    setCharZoom(null, true);
    clearCinderellaFx();
    $(".screen--main").classList.toggle("is-scene", on);
    if (!on) {
      setSkipView(false);
      Object.values(CHARACTERS).forEach((selector) => $$(selector).forEach((char) => char.classList.remove("is-on")));
      $("[data-scene-image]").classList.remove("is-on");
      $("[data-scene-clock]").classList.remove("is-on", "is-midnight");
      // 部屋に戻ったら、シナリオの背景は覚えておかない（セーブの再開で前の背景が出ないように）
      sceneBackgroundKey = null;
    }
    updateMainBackdrop();
  }

  // メイン画面の背景（ホームは部屋、シナリオ中はその背景）を余白にも広げる
  const ROOM_BACKGROUND = { src: "./assets/images/room.jpg", left: 0, width: 1500 };
  let sceneBackground = null;
  let sceneBackgroundKey = null; // セーブの再開用（シナリオの "bg" の名前）
  let pinkOff = false; // 溺沼中に気絶して背景が真っ黒になったら、ピンクのフィルターを外す（溺沼中が終わると戻す。2026-12-24）

  function updateMainBackdrop() {
    if (currentScreen !== SCREEN.MAIN) {
      return;
    }
    const scene = $(".screen--main").classList.contains("is-scene");
    setBackdrop(scene ? (sceneBackground ?? BACKGROUNDS.stage) : ROOM_BACKGROUND, 0, SCREEN_BASE.main);
  }

  // この場面転換のあと（同じ並びの中で、タイトル・立ち絵・フラグなどの見えない命令を挟んで）すぐ
  // {"go": "next-turn"} でエンドロールに入るなら true（エンドロールの前の場面転換はしない。2026-12-05）
  function transitionLeadsToEndroll(rest) {
    return isLastTurn() && !pendingFixedEvent("end") && leadsToNextTurn(rest);
  }

  // このあと、見えない命令だけを挟んで {"go": "next-turn"} に進むか
  function leadsToNextTurn(rest) {
    for (const step of rest) {
      if (step.go === "next-turn") {
        return true;
      }
      if (!("title" in step || "hide" in step || "set" in step || "flush" in step)) {
        return false;
      }
    }
    return false;
  }

  async function runSteps(steps, context) {
    const list = steps ?? [];
    for (const [index, step] of list.entries()) {
      if (context.token !== runToken) {
        return { stop: true };
      }
      if (step.text === "（場面転換）" && transitionLeadsToEndroll(list.slice(index + 1))) {
        continue;
      }
      // 場面転換のあと、すぐターンの終わりの固定イベントが始まるときは、前の背景に戻さずにそのイベントの背景にする（2026-12-11）
      const endEvent = step.text === "（場面転換）" && leadsToNextTurn(list.slice(index + 1)) ? pendingFixedEvent("end") : null;
      context.nextScene = endEvent ? loadScenario(endEvent.scenario).then(firstBackgroundOf).catch(() => null) : null;
      // 誰に出すかを書いていない演出は、次のセリフをしゃべる人に出す（2人並びで、手前が前の話者のままにならないように。2026-12-09）
      const next = list[index + 1];
      const target = "emote" in step && !step.who && next?.who ? { ...step, who: resolveValue(next.who, context) } : step;
      const result = await runStep(target, context);
      if (result) {
        return result;
      }
    }
    return null;
  }

  // 1つの命令を実行する。次のシナリオへ進む・ホームへ戻るときは結果を返す
  async function runStep(step, context) {
    const { vars } = context;
    // change 以外の命令の前に、たまっている増減を出す（その後の条件分岐も変わった値で判断する）
    if (!("change" in step) && context.pending.length > 0) {
      const stopped = await flushChanges(context);
      if (stopped) {
        return stopped;
      }
    }
    if (step.text === "（場面転換）") {
      if (isReplaying()) {
        return null; // ロード直後に一気に進めている間は場面転換をしない
      }
      if (isSkipping()) {
        // スキップ中は飛ばし、最後（go / next）で1回だけ場面転換をする
        skippedTransition = step.transitionBg ?? true; // 背景の指定があれば覚えておく
        clearStack(); // 場面ごとの増減メッセージは積み重ねず、新しく出す
        return null;
      }
      await playTransition(context, step.transitionBg);
      return context.token !== runToken ? { stop: true } : null;
    }
    const who = resolveValue(step.who ?? null, context) ?? null;
    const lineText = "text" in step ? fillText(dialectOf(who, step.text), vars) : ""; // りおなのときは福井弁（2026-12-20）
    const readKey = "text" in step && !step.status ? lineKeyOf(context.scenario.id, step, vars) : null;
    if (readKey && isSkipping() && settings.skipMode !== "all" && !readLines.has(readKey)) {
      await stopSkipAtUnread(context); // 既読スキップ：まだ読んでいないセリフで止まる（2026-12-19）
      if (context.token !== runToken) {
        return { stop: true };
      }
    }
    if (readKey) {
      markRead(readKey);
    }
    if (isSkipping() && (("text" in step && !step.status) || "shutter" in step || "se" in step || ("wait" in step && !step.transition))) {
      // スキップ中はセリフ・効果音・待ち時間を飛ばす（増減メッセージは flushChanges で出る）
      setSkipView(true);
      if ("text" in step || "shutter" in step) {
        countLine(); // 飛ばしたセリフも数える（ロードしたとき、一気に進める数がずれないように）
      }
      if ("text" in step) {
        skippedLine = { who, text: lineText, center: Boolean(step.center), thought: Boolean(step.thought), plate: step.plate ?? null, final: Boolean(step.final), instant: Boolean(step.final) };
      }
      return null;
    }
    if ("text" in step) {
      if (step.voice) {
        playSe(step.voice); // 声の効果音（セリフと同時に鳴らし、その間は文字の音を鳴らさない）
      }
      if (step.final) {
        // セリフウィンドウ・イベントタイトル・メニューのボタンをゆっくり消し、消えきってから文字を出す（2026-12-12）
        $(".screen--main").classList.add("is-final-fade");
        await skipWait(FINAL_FADE_MS);
        if (context.token !== runToken) {
          return { stop: true };
        }
      }
      if (step.wait && !isReplaying()) {
        // セリフに "wait" を付けると、文字が出きってからその秒数はタップしても進まない（卒業の「……この人。」。2026-12-19）
        // "final"（画面の真ん中の文字）は、1.6秒のフェードインが終わってから数える
        const showMs = step.final ? 1600 : plainLength(lineText) * typeInterval();
        const holdMs = showMs + step.wait * 1000;
        line.holdUntil = performance.now() + holdMs;
        setTimeout(() => {
          if (context.token === runToken && line.current) {
            renderCurrentRow(); // 待ち終わったら ▼ を出す
          }
        }, holdMs + 30);
      }
      await say({ who, text: lineText, status: Boolean(step.status), center: Boolean(step.center), thought: Boolean(step.thought), plate: step.plate ?? null, voice: Boolean(step.voice), final: Boolean(step.final), instant: Boolean(step.final) });
      return null;
    }
    if ("shutter" in step) {
      const overlay = $("[data-shutter]");
      overlay.hidden = false;
      await say({ who: null, text: fillText(step.shutter, vars), instant: true, shutter: true });
      overlay.hidden = true;
      return null;
    }
    if ("bg" in step) {
      await setBackground(resolveValue(step.bg, context), context.scenario.screen);
      return context.token !== runToken ? { stop: true } : null;
    }
    if ("bgm" in step) {
      const key = resolveValue(step.bgm, context);
      if (key) {
        // 溺沼中でも、固定イベントの中で指定した曲を優先する（2026-12-14）
        playBgm(key, { literal: FIXED_EVENT_IDS.has(currentScenarioId) });
      }
      return null;
    }
    if ("loading" in step) {
      // ロード画面：その曲の準備ができるまで出す。"do" はロード画面が消える前（暗い間）に実行する
      if (isReplaying()) {
        return runSteps(step.do, context); // ロード直後に一気に進めている間は出さない
      }
      const result = await withLoading(resolveValue(step.loading, context), () =>
        context.token !== runToken ? { stop: true } : runSteps(step.do, context));
      return context.token !== runToken ? { stop: true } : result;
    }
    if ("se" in step) {
      playSe(step.se);
      return null;
    }
    if ("show" in step || "hide" in step) {
      const sprite = spriteNameOf(step.show ?? step.hide, step.who, context, step.outfit);
      if (sprite !== undefined) {
        await showSprite(sprite, "show" in step, Boolean(step.far));
        return null;
      }
      // 2人並び："pair"＝オフイベの私服、"pair-budokan"＝武道館の衣装（同じ2枚の画像を差し替えて使う。2026-12-11）
      if ("show" in step && PAIRS[step.show]) {
        await setPair(PAIRS[step.show]);
      }
      const selector = CHARACTERS[step.show ?? step.hide];
      if (!selector) {
        console.warn(`立ち絵が見つかりません: ${step.show ?? step.hide}`);
        return null;
      }
      // "seconds"：消えるのにかける秒数（省くと0.5秒）
      const seconds = step.seconds ?? 0.5;
      $$(selector).forEach((char) => {
        char.style.transition = step.seconds ? `opacity ${seconds}s ease` : "";
        char.classList.toggle("is-on", "show" in step);
      });
      await skipWait(seconds * 1000);
      return null;
    }
    if ("zoom" in step) {
      // 立ち絵が近づく／元に戻る（"out"）。スキップ中は近づかない
      if (step.zoom === "out") {
        setCharZoom(null);
      } else if (!isSkipping()) {
        setCharZoom(step.zoom);
      }
      return null;
    }
    if ("emote" in step) {
      // 喜怒哀楽の演出（次のセリフと同時に出る。スキップ中は出さない）
      if (!isSkipping() && !isReplaying()) {
        playEmote(step.emote, step.who);
      }
      return null;
    }
    if ("image" in step) {
      // 背景の上に重ねて中央に出す。null で消す
      const image = $("[data-scene-image]");
      if (step.image === null) {
        image.classList.remove("is-on");
      } else if (IMAGES[step.image]) {
        image.src = IMAGES[step.image];
        image.classList.add("is-on");
      } else {
        console.warn(`画像が見つかりません: ${step.image}`);
      }
      return null;
    }
    if ("cinderella" in step) {
      // "noWait": true なら演出を始めてすぐ次へ（演出と同時に心の声を出す）
      const playing = playCinderellaFx(step.cinderella);
      if (!step.noWait) {
        await playing;
      }
      return null;
    }
    if ("judgeCinderella" in step) {
      // シンデレラモードの判定：5つのシンデレラピースがそろっていればシンデレラモード。1回だけ判定し、あとから変えない
      // 初めての特典会でなっちゃんを選んだことも条件（2026-12-05）。記録がない古いセーブは「選んだ」として扱う
      // 判定のときに最推しがなっちゃんであることも条件（2026-12-06）
      state.cinderellaMode ??= CINDERELLA_PIECES.every((piece) => state.cinderella?.[piece.key])
        && state.flags.firstNatsu !== false
        && state.oshi === "なっちゃん";
      return null;
    }
    if ("oshi" in step) {
      // 最推しを決める・変える（ステータスウィンドウも同時に変わり「最推しが〇〇になった！」が出る）
      const key = resolveValue(step.oshi, context);
      if (MEMBER_BY_KEY[key] && key !== state.oshi) {
        await announceOshi(key);
      }
      return context.token !== runToken ? { stop: true } : null;
    }
    if ("title" in step) {
      // 固定イベントのタイトル（ステータスウィンドウの左下）。null で消す
      setEventTitle(step.title, step.titleColor ?? null, true); // イベントの最後（タイトルを消してすぐ場面転換）で前のターンの予定が一瞬出ないように
      return null;
    }
    if ("lift" in step) {
      // 立ち絵を2秒かけて上へずらす（style.css の .is-lift）。メイン画面を離れるか次のシナリオで元に戻る
      $(".screen--main").classList.toggle("is-lift", step.lift === true);
      return null;
    }
    if ("look" in step) {
      setCinderellaLook(step.look === "cinderella");
      return null;
    }
    if ("wait" in step) {
      if (isReplaying()) {
        return null;
      }
      // セリフウィンドウを心の声の見た目で空にして、指定した秒数だけ待つ
      clearStack();
      setLineSpeaker(lineElements(), null);
      $("[data-line-body]").textContent = "";
      $("[data-line-next]")?.setAttribute("hidden", "");
      // タップしたらその時点で進む
      await new Promise((resolve) => {
        const timer = setTimeout(done, step.wait * 1000);
        function done() {
          clearTimeout(timer);
          line.skipWait = null;
          resolve();
        }
        line.skipWait = done;
      });
      return null;
    }
    if ("input" in step || "choose" in step) {
      await stopSkipAtChoice();
    }
    if ("input" in step) {
      await askName(step);
      // 王子様モード：初めての特典会で「王子様」（2026-12-24。旧：ちありょうめい）と入れて「はい」なら、TRUE END の条件をそろえてオフイベへ（2026-12-19）
      if (state.playerName === PRINCE_NAME && context.scenario.id === "first_tokutenkai" && await askPrince()) {
        return { go: "prince" };
      }
      resumeSkip();
      return null;
    }
    if ("choose" in step) {
      // "member"＝8人から選ぶ／配列＝ネイビーの選択肢（"if" が成り立たないものは押せない）
      // "$変数名" なら、渡された選択肢（配列、または変数から作る関数）を使う（プレゼントなど）
      let options = step.choose;
      if (typeof options === "string" && options.startsWith("$")) {
        options = varOf(options.slice(1), context.vars);
        options = typeof options === "function" ? options(context.vars) : options;
      }
      vars[step.into ?? "choice"] = Array.isArray(options)
        ? await chooseOption(options, context)
        : await chooseMember(Boolean(step.closable));
      if (vars[step.into ?? "choice"] === null) {
        // × で閉じた：シナリオをやめて、戻る先の詳細ウィンドウへ（ターンは進まない）
        return { cancel: step.closable };
      }
      resumeSkip();
      return null;
    }
    if ("if" in step) {
      return runSteps(evalCondition(step.if, context) ? step.then : step.else, context);
    }
    if ("select" in step) {
      const matched = step.select.find((option) => !option.when || evalCondition(option.when, context));
      return matched ? runSteps(matched.do, context) : null;
    }
    if ("random" in step) {
      // 重み（weight）の割合で1つを選んで実行する
      // weight は数値、または "$変数名"（ライブの成功率など、渡された値）
      const weightOf = (option) => Math.max(0, resolveAmount(option.weight ?? 0, context));
      const total = step.random.reduce((sum, option) => sum + weightOf(option), 0);
      let roll = storyRandom() * total;
      const picked = step.random.find((option) => weightOf(option) > 0 && (roll -= weightOf(option)) < 0) ??
        [...step.random].reverse().find((option) => weightOf(option) > 0);
      return picked ? runSteps(picked.do, context) : null;
    }
    if ("repeat" in step) {
      for (let count = 1; count <= step.repeat; count += 1) {
        vars[step.counter ?? "count"] = count;
        const result = await runSteps(step.do, context);
        if (result) {
          return result;
        }
        if (step.until && evalCondition(step.until, context)) {
          break;
        }
      }
      return null;
    }
    if ("loadTalks" in step) {
      // 特典会の会話のファイル（tokuten_talks_*.json）を読み込んでおく
      await loadTalks();
      return context.token !== runToken ? { stop: true } : null;
    }
    if ("talk" in step) {
      // 特典会の会話を1つ再生する（"$talk" なら選んだ話題、"$chainTalk" ならその日の続きもの）
      let id = step.talk;
      if (typeof id === "string" && id.startsWith("$")) {
        id = varOf(id.slice(1), vars);
      }
      return runTalk(id, context);
    }
    if ("call" in step) {
      const block = context.scenario.blocks?.[step.call];
      if (!block) {
        console.warn(`ブロックが見つかりません: ${step.call}`);
        return null;
      }
      return runSteps(block, context);
    }
    if ("set" in step) {
      Object.entries(step.set).forEach(([path, value]) => setValue(path, resolveValue(value, context), context));
      renderMain();
      return null;
    }
    if ("add" in step) {
      Object.entries(step.add).forEach(([path, amount]) => addValue(path, amount, context));
      renderMain();
      // 特典会の回数で最推しが変わったら、その場で「最推しが〇〇になった！」
      await announcePendingOshi();
      return context.token !== runToken ? { stop: true } : null;
    }
    if ("change" in step) {
      // 値の変更は、続けて書かれた change とまとめておき、次の命令の前に決まった順で出す（flushChanges）。
      // "change": "$変数名" なら、渡された { 値: 量 } のまとまりを使う（ライブのチケット別の上昇など）
      let changes = typeof step.change === "string" ? (varOf(step.change.slice(1), context.vars) ?? {}) : step.change;
      if (typeof changes === "function") {
        // 選んだメンバーで変わるもの（推し活など）は、その場で決める
        changes = changes(context.vars);
      }
      Object.entries(changes).forEach(([path, value]) => {
        context.pending.push({ path, amount: resolveAmount(value, context), thought: step.as === "thought" });
      });
      return null;
    }
    if ("flush" in step) {
      // ここまでの増減メッセージを出し切る（続く change と別のまとまりにする）
      return null;
    }
    if ("play" in step) {
      // 別のシナリオを、画面を切り替えずにその場で続けて再生する（変数は共有。終わったら元のシナリオに戻る）
      let sub;
      try {
        sub = await loadScenario(step.play);
      } catch (error) {
        console.error(error);
        return null;
      }
      if (context.token !== runToken) {
        return { stop: true };
      }
      // "resume": [ブロック名…] があれば、ここをセーブの再開位置にする（子シナリオの頭から。終わったら親のそのブロックの続き）
      if (step.resume) {
        // 抽選の種は今の流れから作る（ロードして一気に進めたときも同じ種になるように）
        setCheckpoint(sub.id, context.vars, { then: { id: context.scenario.id, blocks: step.resume }, seed: Math.floor(storyRandom() * 4294967296) });
      }
      const result = await runSteps(sub.steps, { ...context, scenario: { ...sub, screen: context.scenario.screen } });
      if (step.resume && !result && context.token === runToken) {
        setCheckpoint(context.scenario.id, context.vars, { entry: step.resume, seed: Math.floor(storyRandom() * 4294967296) });
      }
      return result;
    }
    if (("next" in step || "go" in step) && isReplaying()) {
      finishReplay(); // セーブした行まで行かずに終わりまで来た
    }
    if (("next" in step || "go" in step) && isSkipping()) {
      // スキップで最後まで来たとき：最後のステータス変動のあとにセリフがあれば、その最後のセリフを出してから終わる（2026-12-13）
      const pendingTransition = skippedTransition;
      if (context.scenario.id === "prologue") {
        skippedLine = null; // プロローグは最後のセリフを出さずにそのまま次へ（2026-12-14）
      }
      await stopSkipAtChoice();
      if (context.token !== runToken) {
        return { stop: true };
      }
      endSkipHold();
      // エピローグの最後（エンディング表示・卒業シナリオ・エンドロールへ）は、それぞれが画面を消すので場面転換はしない（2026-12-14）
      const toEnding = ["ending", "after-budokan", "endroll"].includes(step.go);
      if (pendingTransition && !toEnding && !transitionLeadsToEndroll([step])) {
        await playTransition(context, typeof pendingTransition === "string" ? pendingTransition : undefined);
        if (context.token !== runToken) {
          return { stop: true };
        }
      }
    }
    if ("next" in step) {
      return { next: step.next };
    }
    if ("go" in step) {
      return { go: step.go };
    }
    console.warn("対応していない命令です", step);
    return null;
  }

  // 増減メッセージの順番（ルール）：お金→体力→好感度→知名度→パフォ→自信→モチベ→ドキドキ
  const CHANGE_ORDER = ["money", "hp", "cuteHeal", "好感度", "知名度", "パフォーマンス", "自信", "モチベーション", "doki", "tokuten", "liveBoost", "liveResult"];

  function changeRank(parts) {
    const key = parts[0] === "likes" ? "好感度" : parts[0] === "natsu" ? parts[1] : parts[0];
    const rank = CHANGE_ORDER.indexOf(key);
    return rank === -1 ? CHANGE_ORDER.length : rank;
  }

  // 数値の増減メッセージの効果音
  function changeSe(parts, actual) {
    return parts[0] === "money" ? SE.money
      : (parts[0] === "hp" || parts[0] === "cuteHeal") && actual > 0 ? SE.heal
      : parts[0] === "doki" && actual > 0 ? SE.dokiUp
      : actual > 0 ? SE.up : SE.down;
  }

  let oshiChangedTo = null; // 特典会の回数で最推しが変わったとき、その名前（flushChanges の最後で知らせる）

  // たまっている値の変更を、決まった順に反映してメッセージを出す（変わらなかったときは出さない）。
  // ふだんは増減メッセージ（一度に表示・積み重ね）。"as": "thought" なら心の声として出す
  async function flushChanges(context) {
    const list = context.pending
      .map((entry, index) => ({ ...entry, index, parts: pathParts(entry.path, context) }))
      .sort((a, b) => changeRank(a.parts) - changeRank(b.parts) || a.index - b.index);
    let dokiHint = false;
    let pieceGot = false;
    context.pending.length = 0; // 呼び出したシナリオ（"play"）と同じ配列を使うので、作り直さずに空にする
    for (const entry of list) {
      const { parts } = entry;
      let { amount } = entry;
      if (parts[0] === "doki" && (!state.oshi || isRampage())) {
        // ドキドキは今の最推しへの気持ち（最推しが決まるまでは動かない。2026-12-16 なっちゃんだけから変更）。暴走中は100のまま
        continue;
      }
      if (parts[0] === "doki" && amount > 0 && isHalloweenWeek()) {
        amount *= 2; // ハロウィンウィーク（10月5週）はドキドキの上昇が2倍
      }
      if (amount > 0 && isRampage() && ["live", "tokutenkai"].includes(context.scenario.id)
        && ((parts[0] === "natsu" && state.oshi === "なっちゃん") || (parts[0] === "likes" && parts[1] === state.oshi))) {
        // 暴走中は、最推しのステータスの上昇が2倍（ライブと特典会だけ。固定イベントなどは2倍にしない。2026-12-11）。
        // ほかの最推しは、いつもどおり合計した好感度を2倍（2026-12-16）
        amount *= 2;
      }
      const numeric = ["money", "hp", "cuteHeal", "doki", "natsu", "likes"].includes(parts[0]);
      const from = state[parts[0] === "cuteHeal" ? "hp" : parts[0]];
      const actual = addValue(entry.path, amount, context);
      let message = actual !== 0 ? changeMessage(parts, actual) : null;
      if (actual === 0 && amount > 0 && parts[0] === "hp") {
        // 体力が満タンで回復しなかったとき
        message = "{=体力はもう満タンだ。}";
      }
      if (message) {
        if (actual === 0) {
          noticeSe(SE.same);
        } else if (parts[0] === "cinderella") {
          noticeFx(() => playPieceGet(parts[1]));
          pieceGot = true; // ピースが浮かび上がってハンバーガーボタンへ飛んでいく（効果音も）
        } else if (parts[0] === "liveResult") {
          noticeSe(parts[1] === "good" ? SE.liveGood : SE.same); // ライブの結果（黄色。2026-12-11）
        } else if (parts[0] === "items" || parts[0] === "flags" || parts[0] === "liveBoost") {
          noticeSe(SE.item);
        } else {
          noticeSe(changeSe(parts, actual));
        }
        // notice：スキップの終わりで並べ替え・合計するための記録（mergeNotices）
        const notice = numeric && actual !== 0 ? { parts, actual, from, oshi: state.oshi } : { rank: changeRank(parts), full: actual === 0 };
        await say({ who: null, text: message, status: !entry.thought, notice });
        if (parts[0] === "doki" && actual > 0 && !state.flags?.dokiHint) {
          dokiHint = state.doki < STAT_LIMITS.doki.max; // いきなり最大になったときは出さない
          state.flags ??= {};
          state.flags.dokiHint = true;
        }
        if (parts[0] === "doki" && actual > 0 && state.doki >= STAT_LIMITS.doki.max && !state.rampageNext) {
          // ドキドキMAX：このターンから暴走（2026-12-24。旧：次のターンから）
          state.rampageNext = true;
          // 溺沼中の曲（ぎみぎみらぶ）を先に準備しておき、次のターンの頭で遅れずに流す（2026-12-18）
          if (bgm.context && !isReplaying()) {
            loadBgm("rampage").catch(() => {});
          }
          noticeSe(SE.dokiMax);
          await say({ who: null, text: `{!${state.oshi}のことで頭がいっぱいになった！}`, status: !entry.thought });
          // 暴走モードになるときに体力を回復する（2026-12-09）
          // すでに満タンのときは何も出さない（生誕祭のファンサは体力100と同時なので）
          const hpFrom = state.hp;
          const healed = addValue("hp", RAMPAGE_HEAL, context);
          if (healed > 0) {
            noticeSe(SE.heal);
            await say({ who: null, text: changeMessage(["hp"], healed), status: !entry.thought, notice: { parts: ["hp"], actual: healed, from: hpFrom } });
          }
          // このターンから溺沼中（このターンも4ターンに数える。残りの特典会も溺沼中の流れ＝live.json の rampageNow。2026-12-24）
          startRampageNow();
          if (isRampage()) {
            syncMainBgm();
            renderMain();
          }
        }
      }
      if (context.token !== runToken) {
        return { stop: true };
      }
    }
    if (oshiChangedTo) {
      await announcePendingOshi();
      if (context.token !== runToken) {
        return { stop: true };
      }
    }
    if (pieceGot && !state.flags?.pieceHint) {
      // 初めてシンデレラピースを手に入れたときのヒント（1回だけ。2026-12-11）
      state.flags ??= {};
      state.flags.pieceHint = true;
      if (Object.values(state.cinderella ?? {}).filter(Boolean).length === 1) {
        noticeSe(SE.same);
        await say({ who: null, text: "{~※シンデレラピースは全部で5つ。ある条件を満たすと、ピースを獲得できる話題が出現します。}" });
        if (context.token !== runToken) {
          return { stop: true };
        }
      }
    }
    if (dokiHint) {
      // 初めてドキドキが上がったときのヒント（1回だけ。2026-12-11）
      noticeSe(SE.same);
      await say({ who: null, text: "{~※ドキドキメーターが最大になると溺沼モードに突入します。}" });
      if (context.token !== runToken) {
        return { stop: true };
      }
    }
    return null;
  }

  // "$pick" のように $ で始まる値は、シナリオ内の変数に置き換える
  function resolveValue(value, context) {
    return typeof value === "string" && value.startsWith("$") ? varOf(value.slice(1), context.vars) : value;
  }

  function pathParts(path, context) {
    return path.split(".").map((part) => resolveValue(part, context));
  }

  // 条件：{ "is": { 名前: 値 } }／{ "turn": "12月3週平日" }／{ "not": 条件 }
  function evalCondition(condition, context) {
    const valueOf = (key) => {
      const raw = rawValueOf(key);
      // 渡された関数（例：hasPresent）は、その場で値を出す
      return typeof raw === "function" ? raw(context.vars) : raw;
    };
    const rawValueOf = (key) => {
      if (key in context.vars || key in COMPUTED) {
        return varOf(key, context.vars);
      }
      const [head, ...rest] = pathParts(key, context);
      const table = head in context.vars || head in COMPUTED ? varOf(head, context.vars) : null;
      if (rest.length > 0 && table && typeof table === "object") {
        // 渡された表（例："presentFor.$gift"）
        return rest.reduce((value, part) => (value == null ? undefined : value[part]), table);
      }
      return readPath(key, context);
    };
    if (condition.is) {
      // 値が配列なら「どれか1つと等しい」。回数など未設定（undefined）の値は 0 として比べる
      const ok = Object.entries(condition.is).every(([key, value]) => {
        let actual = valueOf(key);
        const expected = resolveValue(value, context);
        if (Array.isArray(expected)) {
          return expected.includes(actual);
        }
        if (actual === undefined && typeof expected === "number") {
          actual = 0;
        }
        return actual === expected;
      });
      if (!ok) {
        return false;
      }
    }
    if (condition.atLeast) {
      // { "atLeast": { "money": 2000 } }＝その値以上（"$変数名" も使える）
      // 暴走中は所持金が足りなくても買える（借金できる。2026-12-09）
      const ok = Object.entries(condition.atLeast).every(([key, value]) =>
        (key === "money" && isRampage()) || (valueOf(key) ?? 0) >= resolveAmount(value, context));
      if (!ok) {
        return false;
      }
    }
    if (condition.atMost) {
      // { "atMost": { "natsu.自信": 30 } }＝その値以下
      const ok = Object.entries(condition.atMost).every(([key, value]) => (valueOf(key) ?? 0) <= resolveAmount(value, context));
      if (!ok) {
        return false;
      }
    }
    if (condition.any && !condition.any.some((child) => evalCondition(child, context))) {
      return false; // { "any": [条件, 条件] }＝どれか1つ（OR）
    }
    if (condition.all && !condition.all.every((child) => evalCondition(child, context))) {
      return false; // { "all": [条件, 条件] }＝すべて（AND）
    }
    if (condition.done && ![].concat(condition.done).every((id) => talkState().done.includes(id) || state.eventsSeen?.includes(id))) {
      return false; // { "done": "会話やイベントの id" }＝話し終えた・見た
    }
    if (condition.piece && ![].concat(condition.piece).every((key) => state.cinderella?.[key])) {
      return false; // { "piece": "glassSlipper" }＝そのシンデレラピースを持っている
    }
    if (condition.mood && talkState().mood !== condition.mood) {
      return false; // { "mood": "good" }＝その日のライブが成功（"bad"＝失敗）
    }
    if (condition.never) {
      return false;
    }
    if (condition.has) {
      // { "has": { "gifted.$pick": "$gift" } }＝その一覧に入っている
      const ok = Object.entries(condition.has).every(([key, value]) => {
        const list = valueOf(key);
        return Array.isArray(list) && list.includes(resolveValue(value, context));
      });
      if (!ok) {
        return false;
      }
    }
    if (condition.turn && dateLabel(state.turn) !== condition.turn) {
      return false;
    }
    if (condition.not && evalCondition(condition.not, context)) {
      return false;
    }
    return true;
  }

  function readPath(path, context) {
    return pathParts(path, context).reduce((value, key) => (value == null ? undefined : value[key]), state);
  }

  // "vars.名前" はシナリオ内の変数、それ以外はゲームデータ（例："oshi"）
  function setValue(path, value, context) {
    const parts = pathParts(path, context);
    if (parts[0] === "vars") {
      context.vars[parts[1]] = value;
      return;
    }
    let target = state;
    parts.slice(0, -1).forEach((key) => {
      target[key] ??= {};
      target = target[key];
    });
    target[parts[parts.length - 1]] = value;
  }

  let hpBeforeLoss = 0; // いちばん最後に体力が減る前の値（cuteHeal で使う）

  // 値を増やす。上限・下限は仕様に合わせる。実際に変わった量を返す
  function addValue(path, amount, context) {
    const parts = pathParts(path, context);
    if (parts[0] === "cuteHeal") {
      if (!isRampage()) {
        return 0;
      }
      // 溺沼中のチェキ：体力が5減ったあと、可愛さで4回復する（差し引き1減るだけ。残り1から0になったときは回復しない＝気絶。2026-12-11）
      const heal = Math.max(0, hpBeforeLoss - 1 - state.hp);
      return heal ? changeStat("hp", heal) : 0;
    }
    if (parts[0] === "hp" && amount < 0) {
      hpBeforeLoss = state.hp;
    }
    if (parts.length === 1 && parts[0] in STAT_LIMITS) {
      return changeStat(parts[0], amount);
    }
    const clampAdd = (table, key, max) => {
      const from = table[key] ?? 0;
      table[key] = Math.max(0, Math.min(max, from + amount));
      return table[key] - from;
    };
    if (parts[0] === "natsu" && parts[1]) {
      return clampAdd(state.natsu, parts[1], NATSU_STAT_MAX);
    }
    if (parts[0] === "likes" && parts[1]) {
      return clampAdd(state.likes, parts[1], OTHER_LIKE_MAX);
    }
    if (parts[0] === "tokuten" && parts[1]) {
      const actual = clampAdd(state.tokuten, parts[1], Infinity);
      oshiChangedTo = updateOshiByTokuten(actual > 0 ? parts[1] : null) ?? oshiChangedTo;
      return actual;
    }
    if (parts[0] === "today" && parts[1]) {
      state.today ??= {};
      return clampAdd(state.today, parts[1], Infinity);
    }
    if (parts[0] === "liveResult") {
      return 1; // ライブの成功・失敗のメッセージを出すだけ（値は変えない。2026-12-11）
    }
    if (parts[0] === "liveBoost") {
      // 推し活（なっちゃん）：次のターンのライブの成功率が上がる（2026-12-10）
      state.liveBoost = state.turn + 1;
      return 1;
    }
    if (parts[0] === "flags" && parts[1]) {
      // イベントで得たもの。初めて得たときだけ 1 を返す（メッセージが出る）
      state.flags ??= {};
      if (parts[1] === "rivalFriend") {
        // 「タクオと交流を深めた（？）」は参上・降臨のたびに出す（2026-12-10）
        state.flags.rivalFriend = true;
        return 1;
      }
      if (state.flags[parts[1]]) {
        return 0;
      }
      state.flags[parts[1]] = true;
      return 1;
    }
    if (parts[0] === "cinderella" && parts[1]) {
      // シンデレラピース。初めて手に入れたときだけ 1 を返す（黄色「〇〇を手に入れた！」）
      state.cinderella ??= {};
      if (state.cinderella[parts[1]]) {
        return 0;
      }
      state.cinderella[parts[1]] = true;
      return 1;
    }
    if (parts[0] === "items" && parts[1]) {
      // 持ち物（プレゼント）。0個になったら一覧から消す
      let item = state.items.find((entry) => entry.name === parts[1]);
      if (!item) {
        item = { name: parts[1], count: 0 };
        state.items.push(item);
      }
      const from = item.count;
      item.count = Math.max(0, from + amount);
      state.items = state.items.filter((entry) => entry.count > 0);
      return item.count - from;
    }
    if (parts[0] === "gifted" && parts[1] && parts[2]) {
      // そのメンバーに渡したプレゼントとして記録する（メッセージは出さない）
      state.gifted ??= {};
      state.gifted[parts[1]] ??= [];
      if (!state.gifted[parts[1]].includes(parts[2])) {
        state.gifted[parts[1]].push(parts[2]);
      }
      return 0;
    }
    console.warn(`増やせない値です: ${path}`);
    return 0;
  }

  // 量の指定：数値、または { "random": { "80": 70, "100": 15, "50": 15 } }（量: 確率の重み）
  function resolveAmount(value, context) {
    if (typeof value === "number") {
      return value;
    }
    if (typeof value === "string" && value.startsWith("$")) {
      return Number(varOf(value.slice(1), context?.vars ?? {})) || 0;
    }
    const table = Object.entries(value?.random ?? {}).map(([amount, weight]) => [Number(amount), Number(weight)]);
    const total = table.reduce((sum, [, weight]) => sum + weight, 0);
    let roll = storyRandom() * total;
    for (const [amount, weight] of table) {
      roll -= weight;
      if (roll < 0) {
        return amount;
      }
    }
    return table.length ? table[table.length - 1][0] : 0;
  }

  // 最推しの判定：特典会の参加回数が、いまの最推しより1回以上多いメンバーに移る（同じ回数なら今のまま）
  // 変わったら新しい最推しを返す（変わらなければ null）
  // visited＝今回特典会の回数が増えたメンバー。同じ回数になったら、新しく行ったほうを最推しにする（2026-12-16）
  function updateOshiByTokuten(visited = null) {
    const countOf = (key) => state.tokuten[key] ?? 0;
    let best = state.oshi;
    MEMBERS.forEach((member) => {
      if (countOf(member.key) > countOf(best)) {
        best = member.key;
      }
    });
    if (visited && visited !== best && countOf(visited) >= countOf(best)) {
      best = visited;
    }
    // ここでは変えず、知らせるとき（announceOshi）に変える
    return best === state.oshi ? null : best;
  }

  // 最推しが変わったとき：ステータスウィンドウを変えて「最推しが〇〇になった！」（増減メッセージ）
  // 初めて決まるときは「決まった！」と、決まり方の注釈も出す
  // このチェキで最推しが変わるメンバーの、上がるはずのドキドキ（最推しが変わって0に戻したあとに足す。2026-12-16）
  let dokiCarry = null;

  // このチェキ（特典会の回数+1）で最推しになるか
  function becomesOshi(pick) {
    return Boolean(state.oshi) && pick !== state.oshi && (state.tokuten[pick] ?? 0) + 1 >= (state.tokuten[state.oshi] ?? 0);
  }

  // 特典会のドキドキ：最推しなら up、このチェキで最推しになるメンバーなら、推し変のあとに up を足す（推し変したチェキから上がる）。
  // それ以外のメンバーは -5（2026-12-16）
  function chekiDoki(pick, up) {
    if (pick === state.oshi) {
      return up;
    }
    if (becomesOshi(pick)) {
      dokiCarry = { member: pick, amount: up };
      return 0;
    }
    return TALK_DOKI.other;
  }

  async function announceOshi(key, thought = false) {
    const first = !state.oshi;
    const before = state.oshi;
    // ドキドキは今の最推しへの気持ちなので、最推しが変わったら0から（2026-12-16）
    const dokiBefore = first ? 0 : state.doki;
    state.oshi = key;
    if (!first) {
      state.doki = 0;
      state.rampageNext = false;
    }
    renderMain();
    noticeSe(SE.item);
    await say({ who: null, text: first ? `{=最推しが${key}に決まった！}` : `{=最推しが${key}になった！}`, status: !thought });
    // 推し変したチェキのぶんのドキドキを、新しい最推しに足す（ハロウィンウィークは2倍）。
    // 出す順は「最推しが〇〇になった！」→「〇〇へのドキドキが5上がった！」→「（前の最推し）へのドキドキが0になった！」（2026-12-16）
    const carry = dokiCarry;
    dokiCarry = null;
    if (!first && carry && carry.member === key && carry.amount > 0) {
      const actual = addValue("doki", carry.amount * (isHalloweenWeek() ? 2 : 1), { vars: {} });
      if (actual > 0) {
        noticeSe(SE.dokiUp);
        // keepPlace：スキップのまとめでも「最推しが〇〇になった！」のすぐあとに出す
        await say({ who: null, text: changeMessage(["doki"], actual), status: !thought, notice: { parts: ["doki"], actual, from: 0, oshi: key, keepPlace: true } });
      }
    }
    if (dokiBefore > 0) {
      noticeSe(SE.down);
      await say({ who: null, text: `{-${before}へのドキドキが0になった！}`, status: !thought });
    }
    if (first) {
      noticeSe(SE.same);
      // 増減メッセージではなく、システムメッセージ（心の声と同じ出し方・薄い緑）
      await say({ who: null, text: "{~※最推しは特典会に行った回数で決定します。}" });
    }
  }

  // 特典会の回数で最推しが変わっていたら知らせる（change・add のあと）
  async function announcePendingOshi() {
    if (!oshiChangedTo) {
      return;
    }
    const key = oshiChangedTo;
    oshiChangedTo = null;
    if (key !== state.oshi) {
      await announceOshi(key);
    }
  }

  // 増減メッセージでは長い名前を短くする（1行に収めるため。いったん）
  const STAT_SHORT_NAMES = { パフォーマンス: "パフォ", モチベーション: "モチベ" };

  // "change" で出す決まった文言（{+…} は水色、{-…} は赤）
  function changeMessage(parts, actual, oshi = state.oshi) {
    const n = Math.abs(actual);
    const up = actual > 0;
    if (parts[0] === "flags") {
      return {
        offevent: "{=オフイベに参加できることになった！}",
        rival: "{=タクオと知り合った！}",
        rivalFriend: "{=タクオと交流を深めた（？）}",
      }[parts[1]] ?? null;
    }
    if (parts[0] === "liveResult") {
      return parts[1] === "good" ? "{=今日のライブは大盛り上がりだった！}" : "{=今日のライブはいまいち盛り上がらなかった……。}";
    }
    if (parts[0] === "liveBoost") {
      return "{=次のライブの成功率が上がった！}";
    }
    if (parts[0] === "cinderella") {
      const piece = CINDERELLA_PIECES.find((entry) => entry.key === parts[1]);
      return piece ? `{^${piece.name}を手に入れた！}` : null;
    }
    if (parts[0] === "items") {
      // プレゼントの出し入れは黄色
      return up ? `{=${parts[1]}を手に入れた！}` : `{=${parts[1]}を手放した！}`;
    }
    if (parts[0] === "cuteHeal") {
      return `{+${oshi}の可愛さで体力が${n}回復した！}`;
    }
    let body;
    if (parts[0] === "hp") {
      body = up ? `体力が${n}回復した！` : `体力が${n}減った！`;
    } else if (parts[0] === "doki") {
      body = up ? `${oshi}へのドキドキが${n}上がった！` : `${oshi}へのドキドキが${n}下がった！`;
    } else if (parts[0] === "money") {
      body = up ? `所持金が${formatYen(n)}増えた！` : `所持金が${formatYen(n)}減った！`;
    } else if (parts[0] === "natsu") {
      body = `なっちゃんの${STAT_SHORT_NAMES[parts[1]] ?? parts[1]}が${n}${up ? "上がった" : "下がった"}！`;
    } else if (parts[0] === "likes") {
      body = `${parts[1]}の好感度が${n}${up ? "上がった" : "下がった"}！`;
    } else if (parts[0] === "tokuten") {
      // 特典会の回数は内部で持つだけで、メッセージは出さない（最推しが変わったときは「最推しが〇〇になった！」が出る）
      return null;
    } else {
      return null;
    }
    if (parts[0] === "doki" && up) {
      return `{!${body}}`; // ドキドキが上がったときはピンク（下がったときはほかと同じ赤）
    }
    return up ? `{+${body}}` : `{-${body}}`;
  }

  /* ---------- 画像の先読み（背景が遅れて出て、前の背景が一瞬映らないように。2026-12-06） ---------- */

  const imageCache = new Map(); // src → 読み込み・デコードが終わると解決する Promise（Image も持っておく）
  const IMAGE_WAIT_MS = 1000; // 背景を変えるとき、読み込みを待つ最大の時間（これを過ぎたら待たずに進める）

  function loadImage(src) {
    if (!imageCache.has(src)) {
      const image = new Image();
      image.src = src;
      const ready = (image.decode ? image.decode() : new Promise((resolve, reject) => {
        image.onload = resolve;
        image.onerror = reject;
      })).catch(() => {}); // 読めなくても止めない
      imageCache.set(src, ready.then(() => image));
    }
    return imageCache.get(src);
  }

  // 読み込みを待つ（最大 IMAGE_WAIT_MS）
  function waitImage(src) {
    return Promise.race([loadImage(src), wait(IMAGE_WAIT_MS)]);
  }

  // シナリオの中で使う背景（"bg"・"transitionBg"）を先に読み込んでおく
  function preloadScenarioImages(scenario) {
    const keys = new Set(["transition"]);
    const walk = (value) => {
      if (Array.isArray(value)) {
        value.forEach(walk);
      } else if (value && typeof value === "object") {
        for (const [key, child] of Object.entries(value)) {
          if ((key === "bg" || key === "transitionBg") && typeof child === "string") {
            keys.add(child);
          }
          if (key === "show" && typeof child === "string" && SPRITES[child]) {
            loadImage(spriteSrc(child)); // シナリオで出す立ち絵も
          }
          walk(child);
        }
      }
    };
    walk(scenario);
    keys.forEach((key) => {
      if (BACKGROUNDS[key]) loadImage(BACKGROUNDS[key].src);
    });
  }

  // すべての背景を、1枚ずつ順に読み込んでおく（起動してから少しあとに。ゲームの邪魔をしないよう順番に）
  async function preloadAllBackgrounds() {
    const sources = [...new Set(Object.values(BACKGROUNDS).map((background) => background.src))];
    for (const src of sources) {
      await loadImage(src);
    }
    for (const name of Object.keys(SPRITES)) {
      await loadImage(spriteSrc(name)); // 立ち絵も
    }
  }

  // シナリオ中の背景の画像・位置・幅をそろえる
  function applySceneBackground(background) {
    setCharZoom(null, true);
    sceneBackground = background;
    sceneBackgroundKey = Object.keys(BACKGROUNDS).find((key) => BACKGROUNDS[key] === background) ?? null;
    if (sceneBackgroundKey === "black" && isRampage()) {
      pinkOff = true; // 気絶の「バタッ！」と同時にピンクのフィルターも消す
      appElement.classList.remove("is-rampage");
    }
    const img = $(".main-bg--stage");
    img.src = background.src;
    img.style.left = `${background.left}px`;
    img.style.width = `${background.width}px`;
    img.style.filter = background.dark ? `brightness(${darkLevel(background.dark)})` : ""; // dark：暗くする（場面転換・生誕祭の客席など）
  }

  // 画像の読み込みを待ってから切り替える（最大 IMAGE_WAIT_MS。前の背景が一瞬映らないように）
  let backgroundSeq = 0; // 待っている間に別の背景が指定されたら、古いほうは切り替えない
  async function setBackground(key, screen) {
    const background = BACKGROUNDS[key];
    if (!background) {
      console.warn(`背景が見つかりません: ${key}`);
      return;
    }
    const seq = ++backgroundSeq;
    await skipWaitImage(background.src);
    if (seq !== backgroundSeq) {
      return;
    }
    if (screen === "prologue") {
      // 2枚の層を交互に使い、ゆっくり切り替える
      const layers = $$("[data-prologue-bg]");
      const next = layers.find((layer) => !layer.classList.contains("is-on")) ?? layers[0];
      next.innerHTML = `<img src="${background.src}" alt="" style="left:${background.left}px;width:${background.width}px;${background.dark ? `filter:brightness(${darkLevel(background.dark)})` : ""}">`;
      layers.forEach((layer) => layer.classList.toggle("is-on", layer === next));
      // プロローグの背景と同じ 1.6 秒でゆっくり切り替える
      setBackdrop(background, 1.6, SCREEN_BASE.prologue);
      return;
    }
    applySceneBackground(background);
    // 部屋のままのイベント（room）でも、背景を指定したらその背景に切り替える
    $(".screen--main").classList.add("is-scene");
    updateMainBackdrop();
  }

  /* ---------- 場面転換（シナリオの "（場面転換）"） ---------- */

  // 効果音・背景 title-bg・中央にロゴを重ねて待つ（タップで進む）。終わったら元の背景に戻す（いったん仮の演出）
  // background：この場面転換だけの背景（"（場面転換）" の行の "transitionBg"）
  const TRANSITION_SECONDS = 1; // 場面転換の長さ（11時59分 0.5秒＋0時 0.5秒。2026-12-04 2秒から変更）
  const TRANSITION_CLOCK_MS = 500; // 場面転換の時計が11時59分から0時に変わるまで
  // 最初の場面転換で時計の画像が遅れて出ないように、先に読み込んでおく
  new Image().src = "./assets/images/シンデレラの魔法時計三変化.webp";

  async function playTransition(context, background) {
    const screen = $(".screen--main");
    const before = { scene: screen.classList.contains("is-scene"), background: sceneBackground };
    playSe("シーン切り替え1");
    // 場面転換の間は立ち絵を隠し、終わったら元に戻す
    const shownChars = $$(".scene-char.is-on");
    shownChars.forEach((char) => char.classList.toggle("is-on", false));
    // シナリオの "transitionBg" があればその背景（台湾遠征＝空港）。なければ共通の背景
    await setBackground(background ?? context.scenario.transitionBg ?? "transition", context.scenario.screen);
    if (context.token !== runToken) {
      return; // 待っている間に別のシナリオが始まった
    }
    // 真ん中に魔法時計（11時59分 → 0.5秒後に0時）
    const clock = $("[data-scene-clock]");
    clock.classList.remove("is-midnight");
    clock.classList.add("is-on");
    const midnight = setTimeout(() => clock.classList.add("is-midnight"), TRANSITION_CLOCK_MS);
    await runStep({ wait: TRANSITION_SECONDS, transition: true }, context); // スキップ中でも場面転換の待ちは飛ばさない
    clearTimeout(midnight);
    if (context.nextScene) {
      // 次の固定イベントの背景（なければ部屋）
      before.background = await context.nextScene;
      before.scene = Boolean(before.background);
      shownChars.length = 0;
      if (before.background) {
        await waitImage(before.background.src);
      }
      if (context.token !== runToken) {
        return;
      }
    }
    clock.classList.remove("is-on", "is-midnight");
    if (before.background) {
      applySceneBackground(before.background);
    } else {
      sceneBackgroundKey = null;
    }
    sceneBackground = before.background;
    screen.classList.toggle("is-scene", before.scene);
    updateMainBackdrop();
    shownChars.forEach((char) => char.classList.toggle("is-on", true));
  }

  /* ---------- 休む ---------- */

  // 体力の回復量（しっかり休めた・快眠・夜更かし）。平日は土日の倍（2026-12-06）
  const REST_HP = {
    weekday: { restGood: 80, restGreat: 100, restBad: 50, dokiCost: -4 }, // dokiCost＝ドキドキ（平日-4・土日-2。2026-12-08）
    weekend: { restGood: 40, restGreat: 50, restBad: 25, dokiCost: -2 },
  };

  // 整体（2026-12-10 承認 mock/rest_choice.html）：平日・土日とも体力+100、平日2,000円・土日10,000円。ドキドキは睡眠と同じ
  const SEITAI = { priceWeekday: 2000, priceWeekend: 10000, hp: 100 };

  function seitaiPrice() {
    return isWeekday() ? SEITAI.priceWeekday : SEITAI.priceWeekend;
  }

  function startRest(kind = "sleep") {
    const table = isWeekday() ? REST_HP.weekday : REST_HP.weekend;
    if (kind === "seitai") {
      if (state.money < seitaiPrice()) {
        return;
      }
      playScenario("seitai", { price: -seitaiPrice(), seitaiHp: SEITAI.hp, dokiCost: table.dokiCost });
      return;
    }
    playScenario("rest", { ...table });
  }

  /* ---------- バイト ---------- */

  // 報酬（平日・土日）と体力の消費量
  const BAITO = {
    // 体力の消費量もバイト代に比例・平日は土日の倍（2026-12-06）
    food: { name: "フードデリバリー", weekday: 6000, weekend: 3000, hpWeekday: 12, hpWeekend: 6, bg: "delivery", thanks: "ありがとうございました！" },
    event: { name: "イベントスタッフ", weekday: 20000, weekend: 10000, hpWeekday: 40, hpWeekend: 20, bg: "event-staff", thanks: "お疲れさまでした！" },
    site: { name: "現場作業スタッフ", weekday: 40000, weekend: 20000, hpWeekday: 80, hpWeekend: 40, bg: "construction", thanks: "お疲れさまでした！" },
  };

  // 体力が足りないときの報酬：ふつうの報酬 × 残りの体力 ÷ 必要な体力（100円単位。2026-12-16。体力0のまま働き続けて稼げないように）
  function baitoTiredPay(pay, hp) {
    return Math.round((pay * Math.max(0, state.hp)) / hp / 100) * 100;
  }

  // 選んだバイトの金額を計算して、バイトのシナリオ（data/scenarios/baito.json）に渡す
  function startBaito(kind) {
    const job = BAITO[kind];
    const pay = isWeekday() ? job.weekday : job.weekend;
    const hp = isWeekday() ? job.hpWeekday : job.hpWeekend;
    playScenario("baito", {
      oshi: state.oshi, // バイト先で最推しに会うイベント（"$oshi"。2026-12-20）
      kind,
      job: job.name,
      bg: job.bg, // バイト先の背景
      thanks: job.thanks, // バイトの終わりのあいさつ
      tired: state.hp < hp, // 体力が足りない（それでもバイトはできる。体力0のときは押せない）
      pay, // 通常成功 100%
      payGreat: Math.round(pay * 1.3), // 大成功 130%
      payBad: Math.round(pay * 0.7), // 失敗 70%
      payTired: baitoTiredPay(pay, hp), // 体力不足：残りの体力の割合（2026-12-16。旧：50%）
      hpCost: -hp,
      dokiCost: isWeekday() ? -4 : -2, // ドキドキ（平日-4・土日-2。2026-12-08）
    });
  }

  /* ---------- ライブ ---------- */

  // チケット代（ランク①〜④）。ランクは 25%／40%／25%／10%、価格には 0.8〜1.2 倍をかけて100円単位にする
  const LIVE_PRICES = { front: [3000, 4500, 7000, 10000], general: [0, 1000, 2000, 3000] };
  const LIVE_RANK_WEIGHTS = [25, 40, 25, 10];
  // 体力の消費（平日25・土日15。2026-12-08）
  const LIVE_HP_COST = { weekday: 25, weekend: 15 };
  function liveHpCost() {
    return isWeekday() ? LIVE_HP_COST.weekday : LIVE_HP_COST.weekend;
  }

  // 最推しがなっちゃんのときの上昇（ランク①〜④）
  // ライブのなっちゃんのステータスの上昇（パフォは+2。2026-12-10 +1 から変更）
  // 2026-12-14 バランス調整：どのランクも合計+2（少ないステータスに足した）
  const LIVE_NATSU_GAIN = {
    front: [
      { パフォーマンス: 2, 自信: 2, モチベーション: 1, 知名度: 1 },
      { パフォーマンス: 2, 自信: 2, モチベーション: 2, 知名度: 1 },
      { パフォーマンス: 2, 自信: 2, モチベーション: 2, 知名度: 2 },
      { パフォーマンス: 2, 自信: 3, モチベーション: 2, 知名度: 2 },
    ],
    general: [
      { パフォーマンス: 2, 自信: 1, モチベーション: 1 },
      { パフォーマンス: 2, 自信: 1, モチベーション: 1, 知名度: 1 },
      { パフォーマンス: 2, 自信: 1, モチベーション: 1, 知名度: 2 },
      { パフォーマンス: 2, 自信: 1, モチベーション: 2, 知名度: 2 },
    ],
  };
  // 最推しがなっちゃん以外のときの、最推しの好感度の上昇（ランク①〜④。2026-12-14 どれも+2）
  const LIVE_OTHER_GAIN = { front: [5, 6, 7, 8], general: [3, 4, 5, 6] };

  let liveTicket = null;

  function drawLiveTicket() {
    const total = LIVE_RANK_WEIGHTS.reduce((sum, weight) => sum + weight, 0);
    let roll = Math.random() * total;
    const rank = LIVE_RANK_WEIGHTS.findIndex((weight) => (roll -= weight) < 0);
    const priceOf = (base) => Math.round((base * (0.8 + Math.random() * 0.4)) / 100) * 100;
    liveTicket = {
      rank: rank === -1 ? LIVE_RANK_WEIGHTS.length - 1 : rank,
      front: 0,
      general: 0,
    };
    liveTicket.front = priceOf(LIVE_PRICES.front[liveTicket.rank]);
    liveTicket.general = priceOf(LIVE_PRICES.general[liveTicket.rank]);
    renderLiveTicket();
  }

  // 表示する額と払う額は同じ。所持金が足りないチケットは押せない
  function renderLiveTicket() {
    if (!liveTicket) {
      return;
    }
    ["front", "general"].forEach((type) => {
      setText(`price-${type}`, formatPrice(liveTicket[type]));
      $(`[data-choice="live-${type}"]`).disabled = isRampage()
        ? type === "general"
        : state.money < liveTicket[type];
    });
  }

  // 通常ライブの曲（5曲から1曲。ロード画面で準備するので、会場に入る前に決める）
  const LIVE_SONGS = ["らぶこれ", "Z愛らびゅ", "カオティックハートビート", "ぎみぎみらぶ", "渚の恋砂紋"];

  function pickLiveSong() {
    return `${LIVE_SONGS[Math.floor(Math.random() * LIVE_SONGS.length)]}LIVE`;
  }

  // 最推しがなっちゃん以外のときは、なっちゃんの声が入っていない版を流す（〇〇LIVE声なし.mp3。2026-12-13）
  const LIVE_NO_VOICE = ["らぶこれLIVE", "Z愛らびゅLIVE", "カオティックハートビートLIVE", "ぎみぎみらぶLIVE", "渚の恋砂紋LIVE"];

  function liveSongBgm(song, natsu) {
    return !natsu && LIVE_NO_VOICE.includes(song) ? `${song}声なし` : song;
  }

  const CHRISTMAS_LIVE_TURN = "12月4週平日";

  function startLive(type) {
    const ticket = liveTicket;
    if (!ticket || (isRampage() ? type !== "front" : state.money < ticket[type])) {
      return;
    }
    const natsu = state.oshi === "なっちゃん";
    // クリスマス当日（12月25日＝12月4週平日）、最推しがなっちゃんならクリスマスライブ（通常のライブ・特典会の代わり。暴走中・体力0でもこちら。変わるのはチケット代だけ）
    if (natsu && dateLabel(state.turn) === CHRISTMAS_LIVE_TURN && !state.eventsSeen.includes("event_christmas")) {
      liveTicket = null;
      state.eventsSeen.push("event_christmas");
      playScenario("event_christmas", {
        ticket: type === "front" ? "前方" : "一般",
        price: -ticket[type],
      });
      return;
    }
    const vars = {
      ticket: type === "front" ? "前方" : "一般",
      price: -ticket[type],
      natsu,
      song: pickLiveSong(),
      oshi: state.oshi, // ライブ中の立ち絵（"$oshi"。2026-12-09）
      hpCost: -liveHpCost(),
    };
    vars.songBgm = liveSongBgm(vars.song, natsu); // 流す曲のファイル（声なし版の切り替え）
    if (natsu) {
      const gain = LIVE_NATSU_GAIN[type][ticket.rank];
      const toPaths = (table) => Object.fromEntries(Object.entries(table).map(([key, amount]) => [`natsu.${key}`, amount]));
      // 成功はチケットの上昇＋パフォーマンス・自信・モチベーション各+1（同じ項目はまとめて1行で出す）
      const success = { ...gain };
      ["パフォーマンス", "自信", "モチベーション"].forEach((key) => {
        success[key] = (success[key] ?? 0) + 1;
      });
      // 前のターンに推し活でなっちゃんを選んでいたら成功率+50（失敗5%は残すので最大95。2026-12-11 +30 から変更）
      const boost = state.liveBoost === state.turn ? LIVE_BOOST : 0;
      const successRate = Math.min(95, (state.natsu["パフォーマンス"] ?? 0) * 0.5 + boost);
      Object.assign(vars, {
        gain: toPaths(gain),
        gainSuccess: toPaths(success),
        lossFail: { "natsu.パフォーマンス": -1, "natsu.自信": -1, "natsu.モチベーション": -1 },
        successRate,
        failRate: 5,
        normalRate: Math.max(0, 100 - successRate - 5),
      });
    } else {
      vars.gain = { [`likes.${state.oshi}`]: LIVE_OTHER_GAIN[type][ticket.rank] };
    }
    liveTicket = null;
    prepareBgm(vars.song); // セリフを読んでいる間に準備を始める
    playScenario("live", vars);
  }

  /* ---------- 推し活（SNS投稿・動画投稿・ファンレター） ---------- */

  // 体力の消費量と、結果（normal 通常80%／great 成功10%／bad 失敗10%）ごとのなっちゃんの上昇。
  // なっちゃん以外を選んだときは、上がる値を全部足して、そのメンバーの好感度にする
  const OSHI_ACTIONS = {
    "oshi-sns": {
      scenario: "sns",
      hp: 5,
      gain: { normal: { 知名度: 3, 好感度: 2 }, great: { 知名度: 5, 好感度: 2 }, bad: { 知名度: 2, 好感度: 1 } }, // 2026-12-14 土日の合計 5（平日は倍の10）
    },
    "oshi-video": {
      scenario: "video",
      hp: 15,
      gain: { normal: { 知名度: 7, 好感度: 3 }, great: { 知名度: 10, 好感度: 3 }, bad: { 知名度: 4, 好感度: 3 } }, // 2026-12-14 土日の合計 10（平日は倍の20）
    },
    "oshi-letter": {
      scenario: "letter",
      hp: 5,
      gain: {
        // 2026-12-14 土日の合計 5（平日は倍の10）
        normal: { 自信: 2, モチベーション: 2, 好感度: 1 },
        great: { 自信: 3, モチベーション: 2, 好感度: 2 },
        bad: { 自信: 0, モチベーション: 2, 好感度: 1 },
      },
    },
  };

  /* ---------- プレゼント（推し活で買い、特典会で渡す） ---------- */

  // 名前・値段・だれ向けか・渡したときの好感度（なっちゃん向けは物ごとに違うステータス+10。ほかの7人は専用 +10。だれでも専用でない物は +5。2026-12-13）
  const PRESENTS = [
    { name: "劇場版 魔法少女まどか☆マギカ ウエハース", price: 176, for: "これい", icon: "madomagi" },
    { name: "イナズマイレブン クリアカードコレクションガム（1パック）", price: 220, for: "あやな", icon: "inazuma" },
    { name: "UHA味覚糖 グミだま（55g）", price: 214, for: "さおち", icon: "gumidama" },
    { name: "KANEBO クリーム イン デイⅡ（40g）", price: 9350, for: "えむ", icon: "kanebo" },
    { name: "福井銘菓 羽二重餅（8個入り）", price: 1150, for: "りおな", icon: "habutae" },
    { name: "ふわふわパンダのぬいぐるみ", price: 1980, for: "ろくちゃん", icon: "panda" },
    { name: "海底撈 MagicCook 麻辣湯（332g）", price: 999, for: "ありたん", icon: "malatang" },
    // くじは1回1,100円。A賞が出るまで1〜50回引く（店に並んだときに回数を決める）
    // なっちゃん向けは5つ。渡すと、それぞれ決まったステータスが+10（stat。2026-12-13）
    { name: "くりまんじゅうだらけくじ A賞 超BIGぬいぐるみ", price: 1100, draws: [1, 50], for: "なっちゃん", stat: "好感度", icon: "kurimanju" },
    { name: "アンテプリマ スタンダード ミニアトゥーラ", price: 39600, for: "なっちゃん", stat: "自信", icon: "anteprima" },
    { name: "ジェラート ピケ リカバリー フォンダンサテンシャツ＆ロングパンツセット", price: 18920, for: "なっちゃん", stat: "モチベーション", icon: "gelatopique" },
    { name: "レイズ 極品・ホタテの香ばし焼き味", price: 230, for: "なっちゃん", stat: "知名度", icon: "lays" },
    { name: "ブタメン焼そば とんこつ味", price: 227, for: "なっちゃん", stat: "パフォーマンス", icon: "butamen" },
  ];
  const PRESENT_NATSU_GAIN = 10; // なっちゃん向けの物をなっちゃんに渡したとき、その物のステータスが上がる量
  const PRESENT_BY_NAME = Object.fromEntries(PRESENTS.map((present) => [present.name, present]));
  const PRESENT_LIKE = { dedicated: 10, normal: 5 };

  const priceLabel = (present) => `${present.name}\n（￥${present.price.toLocaleString("ja-JP")}）`;

  // 店に並ぶ3つ（最推し向けを必ず1つ以上。2026-12-13 なっちゃん向けから変更）。所持金が足りない物も表示し、押せなくする
  function startPresentShopping() {
    const shuffled = (list) => list.map((item) => [Math.random(), item]).sort((a, b) => a[0] - b[0]).map(([, item]) => item);
    const oshi = state.oshi ?? "なっちゃん";
    const mine = shuffled(PRESENTS.filter((present) => present.for === oshi));
    const picked = [mine[0], ...shuffled(PRESENTS.filter((present) => present !== mine[0])).slice(0, 2)];
    playScenario("present", shopVars(shuffled(picked)));
  }

  // 店に並べる物から、シナリオに渡す値（選択肢・何か買えるか・この店の値段）を作る
  function shopVars(picked) {
    // この店で払う額（くじは回数をここで決めて、表示と支払いを同じにする）
    const shop = picked.map((present) => {
      if (!present.draws) {
        return present;
      }
      const [min, max] = present.draws;
      const draws = min + Math.floor(storyRandom() * (max - min + 1));
      return { ...present, price: present.price * draws };
    });
    const priceOf = Object.fromEntries(shop.map((present) => [present.name, present.price]));
    const options = shop.map((present) => ({
      label: priceLabel(present),
      value: present.name,
      member: present.for, // ボタンをこのメンバーの色に
      image: present.icon ?? "gift", // ボタンの左にプレゼントの画像（2026-12-10 承認 B案 mock/present_icon.png。画像がない物はプレゼントの絵）
      pieceStat: present.stat, // なっちゃん向けは、名前の横に上がるステータスのピース（非活性の見た目。2026-12-13）
      if: { atLeast: { money: present.price } },
    }));
    return {
      shopOptions: options,
      canBuyAny: isRampage() || shop.some((present) => state.money >= present.price),
      prices: priceOf,
    };
  }

  // 誕生日当日の私服特典会：なっちゃん向けのプレゼントだけを並べる
  function drawBirthdayShop() {
    const natsu = PRESENTS.filter((present) => present.for === "なっちゃん")
      .map((item) => [Math.random(), item]).sort((a, b) => a[0] - b[0]).map(([, item]) => item);
    const vars = shopVars(natsu.slice(0, 3));
    vars.shopOptions.push({ label: "今回は買わない", value: "none" }); // 2026-12-13
    return vars;
  }

  /* ---------- 特典会の会話（2026-12-08。data/scenarios/tokuten_talks_*.json。種類ごとに1ファイル） ----------
     ・「何話そうかな。」で話題を3つ（＋プレゼントを渡す）。会話の途中で返し方を3つ（成功2・失敗1。並びはランダム）
     ・A common＝全員／B natsu＝チェキの相手がなっちゃん／C limited＝when を満たすとき（1回きり）
     ・D item＝チェキの相手がなっちゃんで、ステータス60以上・ピース未入手（話題の1つを必ず使う。最後にピースを手に入れる）
     ・E chain＝①は抽選。①を最後まで話すと、同じ日・同じメンバーの次のチェキで②、その次で③（話題を選ばずに始まる）
     ・member＝メンバー専用（なっちゃん以外。好感度50・150以上で1本ずつ・1回きり。50のほうを先に出す。2026-12-20）
     ・G liveGood／liveBad＝チェキの相手がなっちゃんで、その日のライブが成功／失敗（1日1回）
     ・増減：なっちゃん＝書いてあるステータス、ほかのメンバー＝合計を好感度に。ドキドキはなっちゃん成功+5・失敗0、ほかのメンバー-5 */
  const TALK_FILES = ["common", "natsu", "limited", "item", "chain", "live", "halloween", "christmas", "member"].map((name) => `tokuten_talks_${name}`);
  const TALK_TOPICS = 3; // 話題の数（プレゼントを渡すは別）
  const TALK_DOKI = { natsuOk: 5, natsuNg: 0, other: -5 };
  // なっちゃんの成功で、話題によってはドキドキを多めに（シンデレラピース+10・続きものの③+20。2026-12-10）
  const TALK_DOKI_ITEM = 10;
  const TALK_DOKI_CHAIN_LAST = 20;
  const PIECE_STAT_MIN = 60; // シンデレラピースの話題が出るステータス
  const PIECE_ORDER = ["好感度", "自信", "モチベーション", "知名度", "パフォーマンス"]; // 2つ以上そろったときに先に出す順

  // セーブされる会話の記録（done＝話し終えた話題（もう出さない）、today＝その日に話した続きもの・ライブの調子の会話、
  // chain＝その日の続きもの（{ chain, member, stage }）、mood＝その日のライブ（good＝成功／bad＝失敗））
  function talkState() {
    state.talks ??= {};
    const talks = state.talks;
    talks.done ??= [];
    talks.today ??= [];
    talks.chain ??= null;
    talks.mood ??= null;
    return talks;
  }

  // 話し終えた話題はメンバーごとに記録する（"メンバー:id"。2026-12-24）。前のセーブの id だけの記録は、全員と話したことにする
  function talkKey(talk, pick) {
    return `${pick}:${talk.id}`;
  }
  function talkIn(list, talk, pick) {
    return list.includes(talk.id) || list.includes(talkKey(talk, pick));
  }

  async function loadTalks() {
    await Promise.all(TALK_FILES.map((id) => loadScenario(id).catch((error) => console.error(error))));
  }

  function allTalks() {
    return TALK_FILES.flatMap((id) => scenarioCache.get(id)?.talks ?? []);
  }

  function shuffled(list) {
    const copy = [...list];
    for (let index = copy.length - 1; index > 0; index -= 1) {
      const other = Math.floor(storyRandom() * (index + 1));
      [copy[index], copy[other]] = [copy[other], copy[index]];
    }
    return copy;
  }

  // その日の続きもの（同じメンバーのときだけ）。なければ null
  function chainTalkFor(pick) {
    const chain = talkState().chain;
    if (!chain || chain.member !== pick) {
      return null;
    }
    return allTalks().find((talk) => talk.type === "chain" && talk.chain === chain.chain && talk.stage === chain.stage + 1) ?? null;
  }

  // シンデレラピースの話題（チェキの相手がなっちゃん。60以上で未入手のもの。PIECE_ORDER の順に1つ）
  function itemTalkFor(pick) {
    if (pick !== "なっちゃん") {
      return null;
    }
    for (const stat of PIECE_ORDER) {
      const piece = CINDERELLA_PIECES.find((entry) => entry.stat === stat);
      if (!piece || state.cinderella?.[piece.key] || (state.natsu[stat] ?? 0) < PIECE_STAT_MIN) {
        continue;
      }
      const talk = allTalks().find((entry) => entry.type === "item" && entry.piece === piece.key);
      if (talk) {
        return talk;
      }
    }
    return null;
  }

  // 抽選の候補（ピース・続きもの②③は別）
  function talkCandidates(context) {
    const natsu = context.vars.pick === "なっちゃん";
    const talks = talkState();
    return allTalks().filter((talk) => {
      if (talk.when && !evalCondition(talk.when, context)) {
        return false;
      }
      // ハロウィンウィークは仮装しているので、ふだんの衣装の話は出さない（"notHalloween": true。2026-12-13）
      if (talk.notHalloween && isHalloweenWeek()) {
        return false;
      }
      // 一度話した話題は、そのメンバーとはもう出さない（2026-12-24 メンバーごと。2026-12-18。旧：その日だけ出さない）
      if (talkIn(talks.done, talk, context.vars.pick) || talkIn(talks.today, talk, context.vars.pick)) {
        return false;
      }
      switch (talk.type) {
        case "common":
          return true;
        case "halloween":
          return isHalloweenWeek(); // ハロウィンウィークだけ・全メンバー（2026-12-09）
        case "christmas":
          return !natsu && dateLabel(state.turn) === CHRISTMAS_LIVE_TURN; // 12月4週平日だけ・なっちゃん以外（なっちゃんはクリスマスライブがあるので。2026-12-16）
        case "natsu":
          return natsu;
        case "limited":
        case "member": // チェキの相手・好感度は when に書いてある
          return true;
        case "chain":
          // ③まで見られないときは①を出さない（2026-12-11）
          return talk.stage === 1 && canFinishChain() && talks.chain?.chain !== talk.chain;
        case "liveGood":
          return natsu && talks.mood === "good";
        case "liveBad":
          return natsu && talks.mood === "bad";
        default:
          return false;
      }
    });
  }

  // 前に話した共通の話題（A）。まだ話していない話題だけでは3つに足りないときに戻す（その日に話したものは出さない。2026-12-18）
  function talkRevived(context) {
    const talks = talkState();
    return allTalks().filter((talk) => talk.type === "common" && talkIn(talks.done, talk, context.vars.pick) && !talkIn(talks.today, talk, context.vars.pick)
      && !(talk.when && !evalCondition(talk.when, context)) && !(talk.notHalloween && isHalloweenWeek()));
  }

  // 話題の選び方（2026-12-18）：必ず入れる枠を D シンデレラピース → G ライブの調子 → 季節（ハロウィン・クリスマス）→ メンバー専用 → C 条件付き の順に
  // 1つずつ（あるときだけ・3つまで）、残りの枠は E 続きもの・B なっちゃん専用・A 共通からランダム。足りなければ前に話した A を戻す
  function talkOptions(vars) {
    const context = { vars };
    const candidates = talkCandidates(context);
    const pool = shuffled(candidates);
    const picked = [];
    const item = itemTalkFor(vars.pick);
    if (item) {
      picked.push(item);
    }
    for (const types of [["liveGood", "liveBad"], ["halloween", "christmas"], ["member"], ["limited"]]) {
      const talk = (types[0] === "member" ? candidates : pool).find((entry) => types.includes(entry.type)); // メンバー専用はファイルの順（50 → 150）
      if (talk && picked.length < TALK_TOPICS) {
        picked.push(talk);
      }
    }
    const rest = pool.filter((talk) => ["chain", "natsu", "common"].includes(talk.type) && !picked.includes(talk));
    const revived = shuffled(talkRevived(context));
    let topics = shuffled(picked.concat(rest, revived).slice(0, TALK_TOPICS));
    // 場面テスト（debug.html）で会話を1つ選んだときは、その話題だけを出す（ふつうに遊ぶときは testTalk がない）
    const testTalk = vars.testTalk && allTalks().find((talk) => talk.id === vars.testTalk);
    if (testTalk) {
      topics = [testTalk];
    }
    // なっちゃんのチェキでは、話題が何に特化しているかを左にピースのアイコンで出す（ほかのメンバーは上がる値がぜんぶ好感度になるので出さない）。
    // シンデレラピースの話題は、左のネイビーから右へ金色のグラデーション（2026-12-10 承認 mock/talk_choice.html 案C・全部金）
    const natsu = vars.pick === "なっちゃん";
    const options = topics.map((talk) => ({
      label: talk.label,
      value: talk.id,
      stat: natsu ? talk.stat : null,
      gold: talk.type === "item",
      member: talk.type === "member" ? vars.pick : null, // メンバー専用は、そのメンバーの色のグラデーション（2026-12-20）
      tint: talk.common ? null : TALK_TINTS[talk.type] ?? null, // 共通の続きもの（"common": true）はネイビー（2026-12-19）
    }));
    if (options.length === 0) {
      options.push({ label: "今日のライブについて", value: "live" }); // 会話のファイルが読めないとき（tokutenkai.json の talkLive）
    }
    return options.concat([{ label: "プレゼントを渡す", value: "present", if: { is: { hasPresent: true } } }]);
  }

  // 会話を1つ再生する：前半 → 返し方を選ぶ → 返し方ごとの続き → 締め → 増減
  // 続きものを③まで話せるか：その日の1〜2回目のチェキで（1日4回まで）、あと2枚分のお金と体力があるとき（2026-12-11）
  // 溺沼中はお金が足りなくても続けられ、体力は1枚につき差し引き1しか減らない
  function canFinishChain() {
    return COMPUTED.todayTotal() <= 1 && (isRampage() ? state.hp > 2 : state.hp > 10 && state.money >= 4000);
  }

  async function runTalk(id, context) {
    const talk = allTalks().find((entry) => entry.id === id);
    if (!talk) {
      const fallback = context.scenario.blocks?.talkLive;
      return fallback ? runSteps(fallback, context) : null;
    }
    // 選んだ話題名を、イベントタイトルと同じ形のタグ（ラベル TALK）で左上に出す。会話の締めのあと（増減の前）に消す
    const chainFirst = talk.chain ? allTalks().find((entry) => entry.type === "chain" && entry.chain === talk.chain && entry.stage === 1) : null;
    const title = talk.label ?? chainFirst?.label;
    if (title) {
      // 色：なっちゃん専用（natsu・続きもの・ライブの調子）＝オレンジ／共通＝ネイビー／ハロウィン＝紫／条件付き＝ローズ／ピース＝ラベンダー
      const color = { common: "talk-common", halloween: "talk-halloween", christmas: "talk-christmas", limited: "talk-limited", member: "talk-member", item: "talk-piece", chain: (talk.common || chainFirst?.common) ? "talk-common" : "talk-chain" }[talk.type] ?? "talk"; // 共通の続きもの（"common": true）はネイビー（2026-12-19）
      setEventTitle(fillText(title, context.vars), color);
      if (color === "talk-member") {
        // メンバー専用：タグをそのメンバーの色に（2026-12-20）
        const member = MEMBER_BY_KEY[context.vars.pick];
        $("[data-event-title]").style.setProperty("--talk-rgb", member?.rgb ?? "");
        $("[data-event-title]").style.setProperty("--talk-deep", member?.deep ?? "");
      }
    }
    const endTitle = () => {
      if (title) {
        setEventTitle(null);
      }
    };
    let result = await runSteps(talk.steps, context);
    if (result) {
      endTitle();
      return result;
    }
    await stopSkipAtChoice();
    const options = shuffled(talk.replies.map((reply, index) => ({ label: reply.label, value: String(index) })));
    const reply = talk.replies[Number(await chooseOption(options, context))] ?? talk.replies[0];
    resumeSkip();
    // 選んだ返し方を、主人公のセリフとして出す（2026-12-10）
    // 返し方の中の「」は『』にする（2026-12-22）
    result = (await runSteps([{ who: "プレイヤー", text: `「${reply.label.replaceAll("「", "『").replaceAll("」", "』")}」` }], context)) ??
      (await runSteps(reply.steps, context)) ?? (await runSteps(talk.after, context));
    endTitle();
    if (result) {
      return result;
    }
    // 締めのあと、増減の前に tokutenkai.json の talkEnd（最推しがなっちゃんに変わるときのセリフ）
    result = await runSteps(context.scenario.blocks?.talkEnd, context);
    if (result) {
      return result;
    }
    finishTalk(talk, context.vars.pick);
    talkChanges(talk, reply, context.vars).forEach(([path, amount]) => context.pending.push({ path, amount }));
    if (talk.type === "chain" && talk.stage === 1 && !state.flags?.chainHint) {
      // 初めて続きものの①を話し終えたときのヒント（増減のあと・1回だけ。2026-12-13）
      result = await flushChanges(context);
      if (result) {
        return result;
      }
      state.flags ??= {};
      state.flags.chainHint = true;
      noticeSe(SE.same);
      await say({ who: null, text: "{~※続きものの話題は、同じ日に同じメンバーのチェキを続けて買うと、続きを話せます。}" });
      if (context.token !== runToken) {
        return { stop: true };
      }
    }
    return null;
  }

  function finishTalk(talk, pick) {
    const talks = talkState();
    if (!talks.done.includes(talkKey(talk, pick))) {
      talks.done.push(talkKey(talk, pick)); // 話し終えた話題（もう選択肢に出さない。A だけは足りないときに戻る。2026-12-18）
    }
    if (!talks.today.includes(talkKey(talk, pick))) {
      talks.today.push(talkKey(talk, pick)); // その日に話した話題（同じ日は選択肢に出さない。2026-12-16）
    }
    if (talk.type === "chain") {
      const hasNext = allTalks().some((entry) => entry.type === "chain" && entry.chain === talk.chain && entry.stage === talk.stage + 1);
      talks.chain = hasNext ? { chain: talk.chain, member: pick, stage: talk.stage } : null;
    }
  }

  function talkChanges(talk, reply, vars) {
    const natsu = vars.pick === "なっちゃん";
    const amounts = (reply.ok ? reply.gain : reply.loss) ?? {};
    const list = [["hp", vars.chekiHp ?? 0], ["cuteHeal", 1]]; // cuteHeal は溺沼中だけ効く
    if (natsu) {
      Object.entries(amounts).forEach(([key, amount]) => list.push([`natsu.${key}`, amount]));
    } else {
      list.push([`likes.${vars.pick}`, Object.values(amounts).reduce((sum, amount) => sum + amount, 0)]);
    }
    // シンデレラピースの話題・メンバー専用の好感度150の話題（id が _150）はドキドキも2倍（2026-12-24）
    const okDoki = talk.type === "item" || (talk.type === "member" && talk.id.endsWith("_150")) ? TALK_DOKI_ITEM
      : talk.type === "chain" && talk.stage === 3 ? TALK_DOKI_CHAIN_LAST
      : TALK_DOKI.natsuOk;
    // ドキドキは今の最推しのチェキなら上がる（成功）、ほかのメンバーなら下がる（2026-12-16。旧：なっちゃんだけ）
    const doki = chekiDoki(vars.pick, reply.ok ? okDoki : TALK_DOKI.natsuNg);
    if (doki) {
      list.push(["doki", doki]);
    }
    if (talk.type === "item" && talk.piece) {
      list.push([`cinderella.${talk.piece}`, 1]); // ラベンダー「〇〇を手に入れた！」と演出（playPieceGet）
    }
    return list;
  }

  // シナリオの "$名前" で使う、その場で計算する値（変数はセーブできるように値だけにし、計算はここで行う）
  const COMPUTED = {
    // 流す曲のファイル（古いセーブで songBgm がないとき用。2026-12-13）
    songBgm: (vars) => liveSongBgm(vars.song, vars.natsu),
    endingKind: () => judgeEnding(), // 今のデータでのエンド名（武道館のあと、CINDERELLA END だけの帰り道など。2026-12-11）
    // ライバルオタクが呼ぶ最推しの名前（名字＋さん。瑚苓・六六は名前のまま＋さん。2026-12-08）
    // メンバーの一人称・なっちゃんの呼び方（MEMBERS の self・natsuCall。書いていなければ「わたし」「なっちゃん」。2026-12-19）
    // pickSelf＝チェキの相手（vars.pick）、oshiSelf・oshiNatsu＝最推し（vars.oshi、なければ state.oshi）
    pickSelf: (vars) => MEMBER_BY_KEY[vars.pick]?.self ?? "わたし",
    oshiSelf: (vars) => MEMBER_BY_KEY[vars.oshi ?? state.oshi]?.self ?? "わたし",
    oshiNatsu: (vars) => MEMBER_BY_KEY[vars.oshi ?? state.oshi]?.natsuCall ?? "なっちゃん",
    oshiSan: () => `${MEMBER_BY_KEY[state.oshi]?.family ?? state.oshi ?? ""}さん`,
    // 次のターンが暴走中になるか（台湾どうする？の「今回は行かない」を押せなくする）
    rampageNextTurn: () => (state.rampage ?? 0) > 1, // もう溺沼中で、次のターンも続くとき（次から溺沼になるだけなら「行かない」を選べる。2026-12-20）
    // その日の特典会の回数（全員の合計）。1日4回まで（2026-12-11 5回から変更）
    todayTotal: () => Object.values(state.today ?? {}).reduce((sum, count) => sum + count, 0),
    // ハロウィンウィークか（ライブ中の衣装の感想。2026-12-09）
    halloween: () => isHalloweenWeek(),
    // 特典会の会話（話題の選択肢・その日の続きもの）
    talkOptions: (vars) => talkOptions(vars),
    chainNext: (vars) => Boolean(chainTalkFor(vars.pick)),
    chainTalk: (vars) => chainTalkFor(vars.pick)?.id ?? null,
    // このチェキで最推しがなっちゃんに変わるか（特典会の最後の「てか、〇〇推しだよね？あれ、違う？わたし？」。2026-12-08）
    oshiToNatsu: (vars) => vars.pick === "なっちゃん" && Boolean(state.oshi) && state.oshi !== "なっちゃん"
      && (state.tokuten.なっちゃん ?? 0) + 1 >= (state.tokuten[state.oshi] ?? 0),
    // 特典会の「今日のライブについて」のドキドキ（最推しなら+5、ほかのメンバーは-5。2026-12-16）
    pickDoki: (vars) => chekiDoki(vars.pick, 5),
    // 特典会でプレゼントを渡す
    hasPresent: () => state.items.some((item) => item.count > 0),
    giftOptions: () => state.items.filter((item) => item.count > 0).map((item) => ({
      label: item.count > 1 ? `${item.name}\n（×${item.count}）` : item.name,
      value: item.name,
      member: PRESENT_BY_NAME[item.name]?.for,
      image: PRESENT_BY_NAME[item.name]?.icon ?? "gift",
      pieceStat: PRESENT_BY_NAME[item.name]?.stat,
    })),
    presentFor: () => Object.fromEntries(PRESENTS.map((present) => [present.name, present.for])),
    giftGain: (vars) => {
      const present = PRESENT_BY_NAME[vars.gift];
      const dedicated = present?.for === vars.pick;
      // ドキドキは会話のときと同じ（なっちゃん+5、ほかのメンバー-5）
      const doki = chekiDoki(vars.pick, 5); // 最推しに渡すと+5、ほかのメンバーは-5（2026-12-16）
      if (vars.pick === "なっちゃん") {
        return dedicated ? { [`natsu.${present.stat}`]: PRESENT_NATSU_GAIN, doki } : { "natsu.好感度": PRESENT_LIKE.normal, doki };
      }
      return { [`likes.${vars.pick}`]: dedicated ? PRESENT_LIKE.dedicated : PRESENT_LIKE.normal, doki };
    },
    // 誕生日当日の私服特典会で、買ったプレゼント（vars.item）をなっちゃんに渡す（重複の判定はしない）
    birthdayGiftGain: (vars) => COMPUTED.giftGain({ gift: vars.item, pick: "なっちゃん" }),
    // 生誕祭のチケット代（vars.ticket＝選んだチケット）
    birthdayTicketPay: (vars) => ({ money: -BIRTHDAY_TICKETS[vars.ticket] }),
    birthdayTicketName: (vars) => BIRTHDAY_TICKET_NAMES[vars.ticket],
    birthdayLiveGain: (vars) => {
      const n = BIRTHDAY_LIVE_GAIN[vars.ticket] ?? 0;
      return {
        "natsu.好感度": n, "natsu.知名度": n, "natsu.パフォーマンス": n, "natsu.自信": n, "natsu.モチベーション": n,
        doki: BIRTHDAY_LIVE_DOKI,
      };
    },
    // 同じメンバーに同じプレゼントをもう一度渡したとき
    // ランダム写メ券：撮ったメンバーの好感度+3／次の特典会で推しの好感度-5（2026-12-14）
    ticketGain: (vars) => (vars.ticket === "なっちゃん" ? { "natsu.好感度": 3 } : { [`likes.${vars.ticket}`]: 3 }),
    shameLoss: (vars) => (vars.pick === "なっちゃん" ? { "natsu.好感度": -5 } : { [`likes.${vars.pick}`]: -5 }),
    shameTicket: () => state.flags?.shameTicket ?? "",
    giftLoss: (vars) => (vars.pick === "なっちゃん" ? { "natsu.好感度": -2 } : { [`likes.${vars.pick}`]: -2 }),
    // プレゼントを買う（vars.prices＝この店の値段）
    buyChange: (vars) => ({ money: -vars.prices[vars.item], [`items.${vars.item}`]: 1 }),
    // 推し活（vars.oshiAction＝押したボタン、vars.tired＝始めたときに体力が足りなかったか）
    gainNormal: (vars) => oshiGain(vars, "normal"),
    gainGreat: (vars) => oshiGain(vars, "great"),
    gainBad: (vars) => oshiGain(vars, "bad"),
    // クラウドファンディング（vars.cf＝選んだ支援額。"none"＝支援しない）
    cfLabel: (vars) => cfYen(Number(vars.cf)),
    cfPay: (vars) => ({ money: -Number(vars.cf) }),
    cfTotal: (vars) => `${(CF_BASE_TOTAL + (Number(vars.cf) || 0)).toLocaleString("ja-JP")}円`,
    cfOptions: () => CF_AMOUNTS.map((amount) => ({
      label: `${amount.toLocaleString("ja-JP")}円`, // 選択肢は 3,000円 の書き方（セリフだけ 3千円）
      value: String(amount),
      if: { atLeast: { money: amount } },
    })).concat([{ label: "今回は支援しない", value: "none" }]),
    cfGain: (vars) => {
      const gain = CF_GAIN[vars.cf];
      if (!gain) {
        return {};
      }
      const changes = Object.fromEntries(Object.entries(gain).map(([key, amount]) => [`natsu.${key}`, amount]));
      if (Number(vars.cf) >= CF_OFFEVENT_MIN) {
        changes["flags.offevent"] = 1; // オフイベ参加権（増減メッセージの最後に黄色で出る）
      }
      return changes;
    },
  };

  // クラウドファンディング：支援額と、なっちゃんのステータスの上昇（最推しに関係なく）
  const CF_AMOUNTS = [3000, 10000, 50000, 100000, 300000, 600000];
  const CF_GAIN = {
    3000: { 好感度: 1 },
    10000: { 好感度: 1, 自信: 1, モチベーション: 1 },
    50000: { 好感度: 2, 自信: 2, モチベーション: 2, 知名度: 1, パフォーマンス: 1 },
    100000: { 好感度: 3, 自信: 3, モチベーション: 3, 知名度: 2, パフォーマンス: 2 },
    300000: { 好感度: 4, 自信: 4, モチベーション: 4, 知名度: 3, パフォーマンス: 3 },
    600000: { 好感度: 5, 自信: 5, モチベーション: 5, 知名度: 5, パフォーマンス: 5 },
  };
  const CF_BASE_TOTAL = 2400000;
  // 3千円・1万円・10万円 のような書き方
  const cfYen = (amount) => (amount >= 10000 ? `${amount / 10000}万円` : `${amount / 1000}千円`);
  const CF_OFFEVENT_MIN = 100000; // 10万円以上でオフイベ参加権

  function varOf(name, vars) {
    if (name in vars) {
      return vars[name];
    }
    return COMPUTED[name]?.(vars);
  }

  function startOshi(choice) {
    const action = OSHI_ACTIONS[choice];
    // 平日は上がる値・体力の消費とも土日の2倍（2026-12-08）
    const scale = isWeekday() ? 2 : 1;
    // 体力が足りないときも実行できるが、上昇量は半分（切り捨て）。体力は0で止まる
    playScenario(action.scenario, { oshiAction: choice, oshiScale: scale, tired: state.hp < action.hp * scale });
  }

  // 推し活の結果の増減。体力の減少も一緒に渡す（表示の順番は CHANGE_ORDER で決まる）
  const LIVE_BOOST = 50; // 推し活（なっちゃん）の次のターンのライブの成功率の上がり幅（2026-12-10）

  function oshiGain(vars, result) {
    const action = OSHI_ACTIONS[vars.oshiAction];
    const scale = vars.oshiScale ?? 1; // 平日2倍（古いセーブの再開は1倍）
    const hp = action.hp * scale;
    const half = (amount) => (vars.tired ? Math.floor((amount * scale) / 2) : amount * scale);
    const table = action.gain[result];
    if (vars.pick === "なっちゃん") {
      return {
        hp: -hp,
        ...Object.fromEntries(Object.entries(table).map(([key, amount]) => [`natsu.${key}`, half(amount)])),
        // 最推しがなっちゃんなら、次のターンのライブの成功率が上がる（黄色。最後のターンは出さない。2026-12-10）
        ...(state.oshi === "なっちゃん" && !isLastTurn() ? { liveBoost: 1 } : {}),
      };
    }
    return {
      hp: -hp,
      [`likes.${vars.pick}`]: half(Object.values(table).reduce((sum, amount) => sum + amount, 0)),
    };
  }

  /* ---------- メンバー選択（選択肢） ---------- */

  let choiceResolve = null;

  // closable：右上に × を出す（SNS・動画・ファンレター）。× で閉じたら null
  function chooseMember(closable = false) {
    const replayed = replayChoice();
    if (replayed) {
      return Promise.resolve(recordChoice(replayed.value));
    }
    return new Promise((resolve) => {
      choiceResolve = resolve;
      $("[data-choice-close]").hidden = !closable;
      const box = $("[data-choice-window]");
      box.innerHTML = MEMBERS.map((member) =>
        `<button class="btn3d choice-button" type="button" data-action="choice-pick" data-member="${member.key}" ` +
        `style="background:var(--btn-sheen), rgba(${member.rgb}, 0.85);text-shadow:${outlineOf(member.deep)}">` +
        // 顔はステータス画面と同じ（2026-12-10）
        `<span class="choice-icon member-icon--face" style="box-shadow:0 0 0 2px ${member.deep}">` +
        `<img src="./assets/images/faces/${MEMBER_FACES[member.key]}.webp" alt="">` +
        `</span><span>${member.full}</span></button>`
      ).join("");
      box.hidden = false;
      toggle(".dim--choice", true);
      updateSkipButton(); // 選択肢・名前入力が出ている間はスキップボタンを押せない
    });
  }

  // 話題のボタンのグラデーション（話題名のタグ TALK と同じ色。共通の話題はネイビーのまま。2026-12-11）
  const TALK_TINTS = { natsu: "#ff7a2e", chain: "#ff7f66", liveGood: "#ff7a2e", liveBad: "#ff7a2e", halloween: "#7f4fc0", christmas: "#1f6b3d", limited: "#d07a8e" };
  const TALK_GOLD = "#e0b13a"; // シンデレラピースの話題のボタンのグラデーション（2026-12-10）

  // ネイビーの選択肢（特典会の会話・この後どうするか など）。承認済みモック S12 の見た目
  function chooseOption(options, context) {
    const replayed = replayChoice();
    if (replayed) {
      return Promise.resolve(recordChoice(replayed.value));
    }
    return new Promise((resolve) => {
      choiceResolve = resolve;
      const box = $("[data-choice-window]");
      box.classList.toggle("choice-window--talk", true);
      // 選択肢が多いとき（クラファンの支援額など）は、メンバー選択と同じ大きさにしてスクロールなしで並べる
      box.classList.toggle("choice-window--compact", options.length > 4);
      box.innerHTML = options.map((option) => {
        const enabled = !option.if || evalCondition(option.if, context);
        // member があれば、左のネイビーから右へそのメンバーの色のグラデーション（プレゼント。2026-12-08 承認 B案）
        const member = MEMBER_BY_KEY[option.member];
        const tintTo = member ? `rgb(${member.rgb})` : option.gold ? TALK_GOLD : option.tint ?? null;
        const tint = tintTo ? ` style="background:var(--btn-sheen), linear-gradient(90deg, rgb(var(--player-rgb)) 35%, ${tintTo} 100%)"` : "";
        // 特典会の話題：特化しているステータスのピースのアイコンを左に（stat）
        const piece = option.stat ? CINDERELLA_PIECES.find((entry) => entry.stat === option.stat) : null;
        // ピースが手に入る話題（gold）だけ色つき。ほかはグレーの非活性の見た目（2026-12-10）
        const icon = piece ? `<span class="choice-stat-icon${option.gold ? "" : " is-dim"}" aria-hidden="true">${piece.svg}</span>`
          // プレゼント：持ち物と同じ角の丸い四角に画像（image。2026-12-10 A案に変更 mock/present_icon.png）
          : option.image ? `<span class="choice-present-icon" aria-hidden="true">${option.image === "gift" ? GIFT_SVG : `<img src="./assets/images/presents/${option.image}.webp" alt="">`}</span>` : "";
        // プレゼント（なっちゃん向け）：名前の横に、上がるステータスのピース（非活性の見た目。2026-12-13）
        const namePiece = option.pieceStat ? CINDERELLA_PIECES.find((entry) => entry.stat === option.pieceStat) : null;
        const nameIcon = namePiece ? `<span class="choice-name-piece" aria-hidden="true">${namePiece.svg}</span>` : "";
        return `<button class="btn3d btn3d--navy choice-button choice-button--talk${piece ? " has-stat" : option.image ? " has-present" : ""}" type="button" data-action="choice-pick" ` +
          `data-value="${escapeHtml(option.value)}"${tint}${enabled ? "" : " disabled"}>${icon}<span>${nameIcon}${phraseHtml(fillText(option.label, context.vars))}</span></button>`;
      }).join("");
      box.hidden = false;
      toggle(".dim--choice", true);
      updateSkipButton(); // 選択肢・名前入力が出ている間はスキップボタンを押せない
    });
  }

  function pickChoice(button) {
    const resolve = choiceResolve;
    choiceResolve = null;
    const box = $("[data-choice-window]");
    box.hidden = true;
    box.classList.toggle("choice-window--talk", false);
    box.classList.toggle("choice-window--compact", false);
    $("[data-choice-close]").hidden = true;
    toggle(".dim--choice", false);
    updateSkipButton(); // 選択肢・名前入力が出ている間はスキップボタンを押せない
    if (resolve) {
      resolve(recordChoice(button ? (button.dataset.member ?? button.dataset.value) : null));
    }
  }

  /* ---------- 名前入力 ---------- */

  let nameRequest = null;

  function askName(step) {
    const replayed = replayChoice();
    if (replayed) {
      state.playerName = recordChoice(replayed.value);
      return Promise.resolve();
    }
    return new Promise((resolve) => {
      nameRequest = { step, resolve };
      const input = $("[data-name-input]");
      input.value = "";
      input.maxLength = step.max ?? 10;
      updateNameCount();
      $("[data-name-popup]").hidden = false;
      toggle(".dim--choice", true);
      updateSkipButton(); // 選択肢・名前入力が出ている間はスキップボタンを押せない
    });
  }

  function updateNameCount() {
    const input = $("[data-name-input]");
    $("[data-name-count]").textContent = `${[...input.value].length}/${input.maxLength}`;
  }

  // 空欄のまま決定したら、候補からランダムに選ぶ
  function confirmName() {
    if (!nameRequest) {
      return;
    }
    const { step, resolve } = nameRequest;
    nameRequest = null;
    const max = step.max ?? 10;
    let name = [...$("[data-name-input]").value.trim()].slice(0, max).join("");
    if (!name) {
      const candidates = step.random ?? [];
      name = candidates[Math.floor(Math.random() * candidates.length)] ?? "";
    }
    state.playerName = recordChoice(name);
    $("[data-name-input]").blur();
    $("[data-name-popup]").hidden = true;
    toggle(".dim--choice", false);
    updateSkipButton(); // 選択肢・名前入力が出ている間はスキップボタンを押せない
    resolve();
  }

  /* ---------- 王子様モード（2026-12-19） ----------
     初めての特典会の名前入力で PRINCE_NAME を入れると「王子様になりますか？」（名前入力と同じ見た目のダイアログ）。
     「はい」なら、ロード画面をはさんで、TRUE END の条件をそろえた最後のターン（12月4週週末）のオフイベの頭から始める */
  const PRINCE_NAME = "王子様"; // 2026-12-24「ちありょうめい」から変更。名前プレートもこの名前
  let princeResolve = null;

  function askPrince() {
    const replayed = replayChoice();
    if (replayed) {
      return Promise.resolve(recordChoice(replayed.value) === "yes");
    }
    return new Promise((resolve) => {
      princeResolve = resolve;
      $("[data-prince-popup]").hidden = false;
      toggle(".dim--choice", true);
      updateSkipButton();
    });
  }

  function answerPrince(yes) {
    if (!princeResolve) {
      return;
    }
    const resolve = princeResolve;
    princeResolve = null;
    $("[data-prince-popup]").hidden = true;
    toggle(".dim--choice", false);
    updateSkipButton();
    resolve(recordChoice(yes ? "yes" : "no") === "yes");
  }

  // TRUE END の条件（すいあれぱわー300以上・ピース5つ・初めての特典会でなっちゃん・最推しなっちゃん・好感度100・クラファン10万円以上）をそろえる
  function applyPrinceState() {
    const last = TURNS.length - 1;
    Object.assign(state, {
      turn: last,
      homeSeen: last,
      randomTurn: last,
      money: 150000,
      hp: 100,
      doki: 0,
      rampage: 0,
      rampageNext: false,
      oshi: "なっちゃん",
      today: {},
      crowdfunding: 600000,
      cinderellaMode: null,
      liveBoost: -1,
    });
    state.tokuten = { ...state.tokuten, なっちゃん: 30 };
    Object.keys(state.natsu).forEach((key) => {
      state.natsu[key] = 100;
    });
    state.cinderella = Object.fromEntries(Object.keys(CINDERELLA_DEFAULT).map((key) => [key, true]));
    state.flags = { ...state.flags, prince: true, firstNatsu: true, offevent: true, rival: true, rivalFriend: true, taiwan: "go",
      dokiHint: true, pieceHint: true, chainHint: true, rampageHint: true };
    // 固定イベントは全部見たことにする（生誕祭2026・台湾遠征の話もエピローグに出る）。オフイベは最後のターンの終わりに始まる
    state.eventsSeen = [...FIXED_EVENT_IDS].filter((id) => id !== "event_offevent" && id !== "event_offevent_missed" && !id.startsWith("epilogue_"));
    state.talks = { ...talkState(), today: [], chain: null, mood: null };
  }

  async function startPrince() {
    inStory = false;
    checkpoint = null;
    let scenario = null;
    try {
      scenario = await loadScenario("event_offevent");
    } catch (error) {
      console.error(error);
    }
    await withLoading(scenario ? firstBgmOf(scenario) ?? "main" : "main", () => {
      applyPrinceState();
      setEventTitle(null);
      setSceneMode(false);
      renderMain();
      // 暗い間にオフイベの最初の背景にしておく（初めての特典会の会場が一瞬見えないように）
      const first = scenario ? firstBackgroundOf(scenario) : null;
      if (first) {
        applySceneBackground(first);
        setSceneMode(true);
      }
      return null;
    });
    advanceTurn(); // 最後のターンの終わり → ターンの終わりの固定イベント（オフイベ）
  }

  /* ---------- BGM ---------- */

  // BGM の名前とファイル（assets/audio/bgm/）。シナリオの "bgm" でもこの名前を使う
  // ここにない名前は assets/audio/bgm/<名前>.mp3 を探す
  const BGM_FILES = {
    title: "恋音スレイベルBGM.mp3", // タイトル画面
    prologue: "AppreciateBGM.mp3", // プロローグ
    main: "Z愛らびゅBGM.mp3", // メイン画面の基本BGM（シナリオで指定がなければこれ）
    // 生誕祭のなっちゃんセンターの新曲（満身創痍Dreamer。2026-12-31 仮の初恋ユイダーBGM から差し替え）
    "natsu-center": "満身創痍DreamerBGM.mp3",
    rampage: "ぎみぎみらぶBGM.mp3", // 溺沼中のメイン画面（2026-12-13）
    "random-event": "わからずやBGM.mp3", // ランダムイベント（まだない。2026-12-13）
    // カオティックハートビート・渚の恋砂紋の声入りは、直した「声あり」版を使う（2026-12-13）
    "カオティックハートビートLIVE": "カオティックハートビートLIVE声あり.mp3",
    "渚の恋砂紋LIVE": "渚の恋砂紋LIVE声あり.mp3",
  };

  // BGM は Web Audio で再生する（曲をまるごと読み込んでループするので、つなぎ目で途切れない）
  // MP3 は変換時に頭と最後へごく短い無音が付くため、ループする範囲からその無音を除く
  const BGM_FADE_SECONDS = 0.3; // 曲を切り替えるときに前の曲を消す時間
  const SILENCE_LEVEL = 0.0005; // これより小さい音は無音とみなす
  const MAX_TRIM_SECONDS = 0.1; // 頭・最後から削る無音の上限

  // 効果音（assets/audio/se/<名前>.mp3）
  const SE = {
    press: "決定ボタンを押す39", // ボタンを押したとき
    hover: "カーソル移動6", // ボタンにカーソルを合わせたとき（PC）
    money: "金額表示", // 所持金が変わったとき
    up: "クイズ正解3", // ステータスが上がったとき
    down: "クイズ不正解1", // ステータスが下がったとき
    heal: "ゲージ回復1", // 体力が回復したとき
    same: "警告音1", // 変化なし（黄色。体力はもう満タンだ。）
    item: "決定ボタンを押す26", // プレゼントを手に入れた／手放した
    liveGood: "可愛く輝く1", // ライブが大盛り上がり（2026-12-11 決定ボタンを押す26 から変更）
    pieceAppear: "可愛く輝く1", // シンデレラピースを手に入れた：浮かび上がる（2026-12-11 ひらめく2 から変更）
    pieceFly: "回想", // シンデレラピースがハンバーガーボタンへ飛んでいく
    dokiUp: "決定ボタンを押す21", // ドキドキが上がったとき
    dokiMax: "決定ボタンを押す27", // ドキドキがMAX（なっちゃんのことで頭がいっぱいになった！）。暴走中のホームのセリフ（home.json）でも鳴らす
    // セリフを1文字ずつ表示しているとき（残りの文字数で使い分ける）
    typing4: "メッセージ表示音4文字",
    typing8: "メッセージ表示音8文字",
    typing12: "メッセージ表示音12文字",
  };

  const bgm = {
    context: null,
    gain: null,
    source: null,
    key: "",
    request: 0,
    buffers: new Map(), // 鳴らせる形にした曲（メモリを使うので BGM_KEEP 曲まで。古いものから捨てる）
    files: new Map(), // 先に取ってきたファイル（圧縮されたまま。鳴らせる形にしたら捨てる）
    decoding: new Map(), // 鳴らせる形にしている途中の曲
  };
  // 鳴らせる形の曲は1曲で数十MBになるので、持っておくのは数曲まで（2026-12-09）
  const BGM_KEEP = 3;

  // 音を鳴らす準備。スマホでは画面を触った直後でないと準備できないので、タップのたびに呼ぶ
  function unlockAudio() {
    // iPhone のマナーモード（消音スイッチ）中でも、BGM を鳴らせるようにする（iOS 16.4 以降）
    if (navigator.audioSession && navigator.audioSession.type !== "playback") {
      try {
        navigator.audioSession.type = "playback";
      } catch (error) {
        // 対応していないブラウザでは何もしない
      }
    }
    if (!bgm.context) {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextClass) {
        return;
      }
      bgm.context = new AudioContextClass();
      bgm.gain = bgm.context.createGain();
      bgm.gain.gain.value = settings.bgm / 100;
      bgm.gain.connect(bgm.context.destination);
      preloadSe();
      prepareBgm("title"); // タイトルの曲（注意書きのすぐあと）
      prepareBgm("main"); // メイン画面の曲は先に鳴らせる形にしておく
    }
    if (bgm.context.state === "suspended" && !document.hidden) {
      bgm.context.resume().catch(() => {});
    }
  }

  // BGM のファイルを先に取ってくる（ダウンロードだけ。流すときに待たないように。2026-12-09）
  function fetchBgmFile(key) {
    if (!bgm.files.has(key)) {
      const file = BGM_FILES[key] ?? `${key}.mp3`;
      const promise = fetch(`./assets/audio/bgm/${encodeURIComponent(file)}`).then((response) => {
        if (!response.ok) {
          throw new Error(`BGM が見つかりません: ${file}`);
        }
        return response.arrayBuffer();
      });
      promise.catch(() => bgm.files.delete(key)); // 失敗したら、次に流すときにもう一度取りに行く
      bgm.files.set(key, promise);
    }
    return bgm.files.get(key);
  }

  // シナリオで流す BGM のファイルを、シナリオを読み込んだときに先に取ってきておく
  function preloadScenarioBgm(scenario) {
    const keys = new Set();
    const walk = (value) => {
      if (Array.isArray(value)) {
        value.forEach(walk);
      } else if (value && typeof value === "object") {
        for (const [key, child] of Object.entries(value)) {
          if (key === "bgm" && typeof child === "string" && !child.startsWith("$")) {
            keys.add(child);
          }
          // シナリオの中の効果音も先に読み込む（初めて鳴らすときに遅れないように。2026-12-13）
          if (key === "se" && typeof child === "string" && !child.startsWith("$") && bgm.context) {
            loadSe(child);
          }
          walk(child);
        }
      }
    };
    walk(scenario);
    keys.forEach((key) => {
      if (bgm.context) {
        prepareBgm(key); // 鳴らせる形にまでしておく
      } else if (!bgm.buffers.has(key)) {
        fetchBgmFile(key).catch(() => {});
      }
    });
  }

  // 先に鳴らせる形にしておく（失敗しても何もしない）
  function prepareBgm(key) {
    if (bgm.context) {
      loadBgm(key).catch(() => {});
    }
  }

  async function loadBgm(key) {
    if (bgm.buffers.has(key)) {
      const track = bgm.buffers.get(key);
      bgm.buffers.delete(key); // 最近使った順に並べ直す
      bgm.buffers.set(key, track);
      return track;
    }
    if (!bgm.decoding.has(key)) {
      const promise = (async () => {
        const data = await fetchBgmFile(key);
        // 鳴らせる形にするとファイルの中身が使えなくなるので、写しを渡す
        const buffer = await new Promise((resolve, reject) => bgm.context.decodeAudioData(data.slice(0), resolve, reject));
        bgm.files.delete(key); // 鳴らせる形にしたので、ファイルはもう持たない
        const track = { buffer, ...loopRangeOf(buffer) };
        bgm.buffers.set(key, track);
        // 持ちすぎないよう、今流している曲以外の古いものから捨てる
        for (const old of bgm.buffers.keys()) {
          if (bgm.buffers.size <= BGM_KEEP) {
            break;
          }
          // メイン画面の曲は、どこからでも戻ってくるので捨てない
          if (old !== key && old !== bgm.key && old !== "main") {
            bgm.buffers.delete(old);
          }
        }
        return track;
      })();
      bgm.decoding.set(key, promise);
      promise.finally(() => bgm.decoding.delete(key)).catch(() => {});
    }
    return bgm.decoding.get(key);
  }

  // 頭と最後の無音（MP3 の変換で付くもの）を除いたループ範囲（秒）
  function loopRangeOf(buffer) {
    const limit = Math.min(Math.floor(buffer.sampleRate * MAX_TRIM_SECONDS), Math.floor(buffer.length / 4));
    const channels = Array.from({ length: buffer.numberOfChannels }, (_, index) => buffer.getChannelData(index));
    const isSilent = (index) => channels.every((data) => Math.abs(data[index]) < SILENCE_LEVEL);
    let first = 0;
    while (first < limit && isSilent(first)) {
      first += 1;
    }
    let last = buffer.length - 1;
    while (buffer.length - 1 - last < limit && isSilent(last)) {
      last -= 1;
    }
    return { loopStart: first / buffer.sampleRate, loopEnd: (last + 1) / buffer.sampleRate };
  }

  // BGM をループで流す。同じ曲が流れていれば最初からにはしない。ファイルがなければ何もしない
  // loop: false（エンドロール）なら、1回だけ流して終わる
  // 溺沼中は、メイン画面の曲（main）の代わりに ぎみぎみらぶBGM を流す（2026-12-13）
  function bgmKeyFor(key) {
    return key === "main" && isRampage() ? "rampage" : key;
  }

  // メイン画面の曲が流れているときに、溺沼中が始まった・終わったら切り替える
  function syncMainBgm() {
    if (bgm.key === "main" || bgm.key === "rampage") {
      playBgm("main");
    }
  }

  // literal：溺沼中でも曲を置き換えない（固定イベントの中で BGM を指定したとき。2026-12-14）
  async function playBgm(key, { loop = true, literal = false } = {}) {
    if (isReplaying()) {
      replay.bgm = [key, { loop, literal }]; // ロード直後に一気に進めている間は、最後の曲だけ覚えておいて止まったところで流す
      return;
    }
    key = literal ? key : bgmKeyFor(key);
    unlockAudio();
    if (!bgm.context || bgm.key === key) {
      return;
    }
    bgm.key = key;
    const request = ++bgm.request;
    fadeOutCurrentBgm();
    let track;
    try {
      track = await loadBgm(key);
    } catch (error) {
      console.warn(error);
      if (request === bgm.request) {
        bgm.key = "";
      }
      return;
    }
    // 読み込み中に別の曲に切り替わっていたら流さない
    if (request !== bgm.request) {
      return;
    }
    const source = bgm.context.createBufferSource();
    source.buffer = track.buffer;
    source.loop = loop;
    source.loopStart = track.loopStart;
    source.loopEnd = track.loopEnd;
    source.connect(bgm.gain);
    source.start(0, track.loopStart);
    bgm.source = source;
  }

  function fadeOutCurrentBgm(seconds = BGM_FADE_SECONDS) {
    const old = bgm.source;
    bgm.source = null;
    if (!old) {
      return;
    }
    // 前の曲だけを小さくしてから止める
    const fade = bgm.context.createGain();
    old.disconnect();
    old.connect(fade);
    fade.connect(bgm.gain);
    const now = bgm.context.currentTime;
    fade.gain.setValueAtTime(1, now);
    fade.gain.linearRampToValueAtTime(0, now + seconds);
    old.stop(now + seconds);
  }

  // BGM をゆっくり消して止める（エンドロールの前・スキップしたとき。2026-12-10）
  function fadeOutBgm(seconds) {
    bgm.request += 1; // 読み込み中の曲があっても流さない
    bgm.key = "";
    fadeOutCurrentBgm(seconds);
  }

  function setBgmVolume(percent) {
    if (bgm.gain) {
      bgm.gain.gain.setTargetAtTime(percent / 100, bgm.context.currentTime, 0.05);
    }
  }

  // assets/audio/se/<名前>.mp3 を1回鳴らす。ファイルがなければ何もしない
  // 1文字ずつの表示のように細かく鳴らすので、BGM と同じ Web Audio で遅れなく鳴らす
  const seBuffers = new Map();
  let typingSource = null;

  function loadSe(key) {
    if (!seBuffers.has(key)) {
      const promise = fetch(`./assets/audio/se/${encodeURIComponent(key)}.mp3`)
        .then((response) => {
          if (!response.ok) {
            throw new Error(`効果音が見つかりません: ${key}`);
          }
          return response.arrayBuffer();
        })
        .then((data) => new Promise((resolve, reject) => bgm.context.decodeAudioData(data, resolve, reject)))
        .catch(() => null);
      seBuffers.set(key, promise);
    }
    return seBuffers.get(key);
  }

  // よく使う効果音は先に読み込んでおく（音の準備ができたとき）
  const VOICE_SE = ["なっちゃんでーすSE"];

  function preloadSe() {
    if (bgm.context) {
      Object.values(SE).forEach((key) => loadSe(key));
      // なっちゃんの声（タイトルのボタン・初めての特典会）も、遅れて鳴らないよう先に読み込む
      VOICE_SE.forEach((key) => loadSe(key));
      Object.values(EMOTE_SE).forEach((key) => loadSe(key));
    }
  }

  async function playSe(key, { typing = false } = {}) {
    if (!bgm.context || settings.se <= 0 || isReplaying()) {
      return;
    }
    const buffer = await loadSe(key);
    if (!buffer) {
      return;
    }
    const source = bgm.context.createBufferSource();
    const gain = bgm.context.createGain();
    gain.gain.value = settings.se / 100;
    source.buffer = buffer;
    source.connect(gain).connect(bgm.context.destination);
    if (typing) {
      // 文字の音は前の音を止めてから鳴らし、重ならないようにする
      stopTypingSe();
      typingSource = source;
    }
    source.start();
  }

  // シナリオ・セリフを止めて、まっさらな状態にする（タイトルへ戻る・ロード）
  function abortStory() {
    runToken += 1;
    checkpoint = null;
    inStory = false;
    resetLine();
    setSceneMode(false);
    choiceResolve = null;
    nameRequest = null;
    princeResolve = null;
    $("[data-prince-popup]").hidden = true;
    $("[data-choice-window]").hidden = true;
    $("[data-choice-close]").hidden = true;
    setEventTitle(null);
    $("[data-name-popup]").hidden = true;
    $("[data-shutter]").hidden = true;
    toggle(".dim--choice", false);
  }

  /* ========================================
     お知らせ
     ======================================== */

  let toastTimer = null;

  function showToast(text) {
    const toast = $("[data-toast]");
    clearTimeout(toastTimer);
    toast.textContent = text;
    toast.hidden = false;
    toastTimer = setTimeout(() => {
      toast.hidden = true;
    }, TOAST_MS);
  }

  /* ========================================
     ハンバーガーメニュー
     ======================================== */

  // 開いているもの（menu / sub＝ステータス・オプション / popup / items）
  const overlay = { menu: false, sub: null, popup: null, items: false, optionFrom: null };

  function toggle(selector, on) {
    $(selector).classList.toggle("is-on", on);
  }

  function openMenu() {
    overlay.menu = true;
    $(".menu-panel").classList.add("is-open");
    $(".menu-close").classList.add("is-open");
    toggle(".dim--menu", true);
    updateMenuOpenClass();
  }

  // メニュー・持ち物を開いている間は、セリフウィンドウのログボタンを下に隠す
  function updateMenuOpenClass() {
    $$(".screen--main, .screen--prologue").forEach((screen) => {
      screen.classList.toggle("is-menu-open", overlay.menu || overlay.items);
    });
  }

  function closeMenu() {
    closeSub();
    closePopup();
    overlay.menu = false;
    $(".menu-panel").classList.remove("is-open");
    $(".menu-close").classList.remove("is-open");
    toggle(".dim--menu", false);
    updateMenuOpenClass();
  }

  function openStatus() {
    overlay.sub = "status";
    renderStatus();
    $(".status-dialog").hidden = false;
    toggle(".dim--sub", true);
  }

  function closeSub() {
    endPress();
    if (overlay.sub === "status") {
      $(".status-dialog").hidden = true;
    }
    if (overlay.sub === "option") {
      closeOption();
    }
    overlay.sub = null;
    toggle(".dim--sub", false);
  }

  function hasAnySave() {
    for (let slot = 1; slot <= SAVE_SLOTS; slot += 1) {
      if (readSave(slot) !== null) {
        return true;
      }
    }
    return false;
  }

  // セーブ・ロード・つづきからの枠の一覧（2026-12-22 承認 mock/save_slots.html）
  let slotMode = "save"; // save／load／continue
  let pickedSlot = 1;
  const SLOT_TEXTS = {
    save: ["セーブ", "どこにセーブしますか？"],
    load: ["ロード", "どのデータをロードしますか？"],
    continue: ["つづきから", "どのデータで始めますか？"],
  };

  function slotDate(save) {
    return `${dateLabel(save.state?.turn ?? 0)}（${save.savedAt ?? "―"}）`;
  }

  function renderSlots(mode) {
    slotMode = mode;
    setText("slotsTitle", SLOT_TEXTS[mode][0]);
    setText("slotsAsk", SLOT_TEXTS[mode][1]);
    const list = $("[data-slots]");
    list.textContent = "";
    for (let slot = 1; slot <= SAVE_SLOTS; slot += 1) {
      const save = readSave(slot);
      const button = document.createElement("button");
      button.type = "button";
      button.className = "btn3d btn3d--navy slot";
      button.dataset.action = "pick-slot";
      button.dataset.slot = String(slot);
      if (!save) {
        button.classList.add("is-empty");
        button.disabled = mode !== "save";
        button.innerHTML = `<span class="slot-no">${slot}</span><span class="slot-face is-none"></span><span class="slot-main"><span class="slot-date">― 空き ―</span></span>`;
      } else {
        const oshi = save.state?.oshi ?? null;
        // ボタンの色はそのデータの最推しの色。最推しが決まる前はチャコール（2026-12-22）
        const color = MEMBER_BY_KEY[oshi] ?? STAFF_COLOR;
        button.style.setProperty("--c1", "#fff");
        button.style.setProperty("--c2", `rgb(${color.rgb})`);
        button.style.setProperty("--c3", `rgb(${color.rgb})`);
        button.style.setProperty("--ol", color.deep);
        if (mode === "continue") {
          button.dataset.se = "なっちゃんでーすSE"; // つづきからは、データを選んだときになっちゃんの声（2026-12-22）
        }
        const face = oshi && MEMBER_FACES[oshi]
          ? `<span class="slot-face"><img src="./assets/images/faces/${MEMBER_FACES[oshi]}.webp" alt=""></span>`
          : '<span class="slot-face is-none"></span>';
        button.innerHTML = `<span class="slot-no">${slot}</span>${face}<span class="slot-main">` +
          `<span class="slot-date">${dateHtml(dateLabel(save.state?.turn ?? 0))}</span>` +
          `<span class="slot-sub">最推し：${oshi ?? "？？？"}</span><span class="slot-sub">${save.savedAt ?? "―"}</span></span>`;
      }
      list.appendChild(button);
    }
  }

  function pickSlot(slot) {
    pickedSlot = slot;
    const save = readSave(slot);
    if (slotMode === "save") {
      if (!save) {
        doSave();
        return;
      }
      setText("saveAsk", `セーブデータ${slot}に上書きしますか？`);
      setText("saveOld", `${slotDate(save)}は消えます。`);
      openPopup("save-confirm");
      return;
    }
    if (!save) {
      return;
    }
    if (slotMode === "continue") {
      closePopup();
      continueGame(slot);
      return;
    }
    setText("saveSlot", `セーブデータ${slot}`);
    setText("saveInfo", slotDate(save));
    openPopup("load-confirm");
  }

  function openPopup(name) {
    let box = name;
    if (name === "save" || name === "load" || name === "continue") {
      box = name !== "save" && !hasAnySave() ? "noload" : "slots";
      if (box === "slots") {
        renderSlots(name);
      }
    }
    overlay.popup = box;
    $$("[data-popup-box]").forEach((element) => {
      element.hidden = element.dataset.popupBox !== box;
    });
    toggle(".dim--popup", true);
  }

  function closePopup() {
    overlay.popup = null;
    $$("[data-popup-box]").forEach((element) => {
      element.hidden = true;
    });
    toggle(".dim--popup", false);
  }

  function closeAllOverlays() {
    closeMenu();
    closeItems();
    closeOption();
    showPanel("action");
  }

  function timestamp() {
    const now = new Date();
    const pad = (value) => String(value).padStart(2, "0");
    return `${now.getFullYear()}/${pad(now.getMonth() + 1)}/${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}`;
  }

  function doSave() {
    closePopup();
    // シナリオの途中なら、そのシナリオが始まった時点のデータと再開位置をセーブする
    const data = checkpoint
      ? { state: checkpoint.state, savedAt: timestamp(), resume: { ...checkpoint, state: undefined } } // セーブした行（lines・choices・seed）も残す
      : { state, savedAt: timestamp() };
    const ok = writeJson(slotKey(pickedSlot), data);
    showToast(ok ? "セーブしました" : "セーブできませんでした");
  }

  // セーブデータからゲームの状態を作る（古いセーブの「認知度」は「知名度」に読み替える）
  function stateFromSave(save) {
    const loaded = { ...createInitialState(), ...save.state };
    loaded.today ??= {};
    loaded.gifted ??= {};
    loaded.eventsSeen ??= [];
    loaded.crowdfunding ??= 0;
    loaded.flags ??= {};
    loaded.cinderella = { ...CINDERELLA_DEFAULT, ...save.state.cinderella };
    loaded.cinderellaMode ??= null;
    loaded.talks = { done: [], today: [], chain: null, mood: null, ...loaded.talks };
    loaded.rampage ??= 0;
    loaded.rampageNext ??= false;
    loaded.natsu = { ...createInitialState().natsu, ...save.state.natsu };
    if ("認知度" in loaded.natsu) {
      loaded.natsu["知名度"] = loaded.natsu["認知度"];
      delete loaded.natsu["認知度"];
    }
    return loaded;
  }

  // セーブした場所から再開する。シナリオの途中なら、セーブした行まで一気に進めてから続ける（2026-12-15）。
  // 行の記録がない古いセーブは、そのシナリオの頭から。一気に進め終わったら終わる Promise を返す
  function resumeFromSave(save) {
    const resume = save.resume;
    if (!resume) {
      playHome();
      return Promise.resolve();
    }
    const vars = resume.vars ?? {};
    if (resume.id === "live" && !vars.song) {
      vars.song = pickLiveSong(); // 曲を先に決めるようにする前のセーブ（2026-12-10）
    }
    return new Promise((done) => {
      const replayOptions = typeof resume.seed === "number"
        ? { seed: resume.seed, lines: resume.lines ?? 0, choices: resume.choices ?? [], done }
        : null;
      playScenario(resume.id, vars, { entry: resume.entry, then: resume.then, bg: resume.bg, replay: replayOptions });
      if (!replayOptions) {
        done();
      }
    });
  }

  // タイトルの「つづきから」で選んだ枠から始める（確認なし）
  async function continueGame(slot) {
    const save = readSave(slot);
    if (save === null) {
      return;
    }
    abortStory();
    state = stateFromSave(save);
    loadingNext = true;
    if (save.resume) {
      resumeFromSave(save);
      return;
    }
    await changeScreen(SCREEN.MAIN);
    playHome();
  }

  async function doLoad() {
    closePopup();
    const save = readSave(pickedSlot);
    if (save === null || typeof save.state !== "object") {
      showToast("ロードできませんでした");
      return;
    }
    let key = "main";
    let screen = SCREEN.MAIN;
    if (save.resume) {
      try {
        const scenario = await loadScenario(save.resume.id);
        key = firstBgmOf(scenario) ?? "main";
        if (scenario.screen === "prologue") {
          screen = SCREEN.PROLOGUE;
        }
      } catch (error) {
        console.error(error); // 再開するときにもう一度読みに行く
      }
    }
    await withLoading(key, async () => {
      abortStory();
      state = stateFromSave(save);
      closeMenu();
      if (currentScreen !== screen) {
        showScreen(screen); // プロローグとメイン画面をまたぐロード（2026-12-19）
      }
      renderMain();
      playBgm(key);
      // セーブした行まで進め終わるのを待つ（最大5秒）
      await Promise.race([resumeFromSave(save), wait(5000)]);
      await wait(600); // 再開する場面の用意ができてから見せる
    });
    showToast("ロードしました");
  }

  /* ========================================
     ステータス（メンバーを長押ししている間だけ個別ステータスを表示）
     ======================================== */

  const CROWN_SVG = '<svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M3 8l4.5 4L12 5l4.5 7L21 8l-2 11H5z"/></svg>';

  let pressTimer = null;
  let pressedKey = null;

  function outlineOf(color) {
    return [
      "1.5px 0", "-1.5px 0", "0 1.5px", "0 -1.5px", "1px 1px", "-1px 1px", "1px -1px", "-1px -1px",
    ].map((offset) => `${offset} 0 ${color}`).join(", ");
  }

  // ステータス画面のメンバーの顔（いったんそれぞれの LIVE の立ち絵から切り抜いた。assets/images/faces。2026-12-10）
  const MEMBER_FACES = { なっちゃん: "natsu", りおな: "riona", さおち: "saochi", ありたん: "arie", えむ: "emuru", あやな: "ayana", これい: "korei", ろくちゃん: "roku" };

  function renderStatus() {
    const grid = $("[data-member-grid]");
    grid.textContent = "";
    MEMBERS.forEach((member) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "btn3d member-button";
      button.dataset.member = member.key;
      button.setAttribute("aria-label", member.full);
      button.style.background = `var(--btn-sheen), rgb(${member.rgb})`;
      button.style.textShadow = outlineOf(member.deep);
      // 最推しには枠線と「最推し」の札を付ける
      if (member.key === state.oshi) {
        button.style.border = `2px solid ${member.deep}`;
      }
      button.innerHTML =
        `<span class="member-icon member-icon--face" style="box-shadow:0 0 0 2px ${member.deep}"><img src="./assets/images/faces/${MEMBER_FACES[member.key]}.webp" alt=""></span>` +
        `<span>${member.key}</span>` +
        (member.key === state.oshi
          ? `<span class="member-badge" style="background:rgb(${member.rgb});text-shadow:${outlineOf(member.deep)}">${CROWN_SVG}最推し</span>`
          : "");
      grid.appendChild(button);
    });

    const power = groupPower();
    setText("power", String(power));
    setGauge("powerPct", (power / POWER_GAUGE_MAX) * 100);
  }

  // シンデレラピース（ステータス画面のなっちゃんのパネルに並べる順。stat＝対応するステータス、入手の目安は60以上）
  const CINDERELLA_PIECES = [
    { key: "glassSlipper", name: "ガラスの靴", stat: "好感度",
      svg: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2.5 14.5c2.6.2 4.4-.9 6-3.3 1.6 2 3.8 3.4 6.6 3.8l4.6.7c1.3.2 2 1 2 2.1v1.2H9.2l-2.3-2.4-1.3 4.1H3.8l.6-4.4H2.5z" fill="#bfe9ff" stroke="#3f8fc4" stroke-width="1.3" stroke-linejoin="round"/><path d="M11 13.6l1.2 1.4M14 15l.8 1" stroke="#ffffff" stroke-width="1.2" stroke-linecap="round"/></svg>' },
    { key: "tiara", name: "ティアラ", stat: "自信",
      svg: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 17.5L4.6 8.5l4 4.2L12 5.5l3.4 7.2 4-4.2L21 17.5z" fill="#ffd95a" stroke="#b8860b" stroke-width="1.3" stroke-linejoin="round"/><rect x="3" y="17.5" width="18" height="2.6" rx="1" fill="#ffd95a" stroke="#b8860b" stroke-width="1.3"/><circle cx="12" cy="13.6" r="1.8" fill="#8fd0ff" stroke="#3f8fc4" stroke-width="0.9"/><circle cx="4.6" cy="8.3" r="1.1" fill="#ffffff" stroke="#b8860b" stroke-width="0.8"/><circle cx="19.4" cy="8.3" r="1.1" fill="#ffffff" stroke="#b8860b" stroke-width="0.8"/><circle cx="12" cy="5.2" r="1.2" fill="#ffffff" stroke="#b8860b" stroke-width="0.8"/></svg>' },
    { key: "dress", name: "ドレス", stat: "モチベーション",
      svg: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9.2 2.8h5.6l-.9 4 1.6 2.2L21 21.2H3L8.5 9l1.6-2.2z" fill="#a9c8ff" stroke="#4a6fc4" stroke-width="1.3" stroke-linejoin="round"/><path d="M8.5 9h7" stroke="#4a6fc4" stroke-width="1.2"/><path d="M7 15.5c1.6 1 3.2 1 5 0 1.8 1 3.4 1 5 0" fill="none" stroke="#ffffff" stroke-width="1.1" stroke-linecap="round"/></svg>' },
    { key: "pumpkinCarriage", name: "かぼちゃの馬車", stat: "知名度",
      svg: '<svg viewBox="0 0 24 24" aria-hidden="true"><ellipse cx="12" cy="11.5" rx="8.5" ry="6.3" fill="#ffa64d" stroke="#c4601a" stroke-width="1.3"/><path d="M12 5.2v12.6M7.6 6.4c-1.4 3-1.4 7.2 0 10.2M16.4 6.4c1.4 3 1.4 7.2 0 10.2" fill="none" stroke="#c4601a" stroke-width="1.1"/><path d="M12 5.2c0-1.4.8-2.4 2.2-2.6" fill="none" stroke="#4f8a32" stroke-width="1.6" stroke-linecap="round"/><circle cx="6.5" cy="19.2" r="2.6" fill="#ffe9a8" stroke="#b8860b" stroke-width="1.2"/><circle cx="17.5" cy="19.2" r="2.6" fill="#ffe9a8" stroke="#b8860b" stroke-width="1.2"/></svg>' },
    { key: "magicWand", name: "魔法の杖", stat: "パフォーマンス",
      svg: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20.5L13.5 11" stroke="#8a5cc4" stroke-width="2.6" stroke-linecap="round"/><path d="M16.5 2.8l1.3 3 3.2.3-2.4 2.1.7 3.2-2.8-1.7-2.8 1.7.7-3.2-2.4-2.1 3.2-.3z" fill="#ffd95a" stroke="#b8860b" stroke-width="1.1" stroke-linejoin="round"/><circle cx="7.5" cy="6.5" r="1" fill="#ffd95a"/><circle cx="20" cy="15" r="1" fill="#ffd95a"/></svg>' },
  ];

  // シンデレラモードの光の演出（シナリオの { "cinderella": "pieces" | "gather" | "glow" | "midnight" | "end" }）
  const CIN_PIECE_POS = [[52, 372], [105, 312], [190, 292], [275, 312], [330, 372]];

  // シンデレラピースを手に入れたときの演出（2026-12-10 承認 mock/piece_get.html）：ステータスウィンドウのすぐ下に下から浮かび上がって光り、
  // 止まらずにそのまま弧を描いてハンバーガーボタンへ飛んでいく → ボタンが金色に光る。終わるまでセリフは進めない
  const PIECE_GET_FLY_MS = 2100; // 飛び始め（効果音 回想）
  const PIECE_GET_END_MS = 2900; // ボタンに着く
  function playPieceGet(key) {
    if (isReplaying()) {
      return;
    }
    const piece = CINDERELLA_PIECES.find((entry) => entry.key === key);
    const fx = $("[data-piece-get]");
    const menu = $(".status-menu");
    if (!piece || !fx) {
      playSe(SE.item);
      return;
    }
    const sparks = Array.from({ length: 10 }, (_, i) => {
      const angle = (i / 10) * Math.PI * 2;
      return `<i style="--dx:${Math.round(Math.cos(angle) * 90)}px;--dy:${Math.round(Math.sin(angle) * 90)}px;animation-delay:${(0.15 + Math.random() * 0.2).toFixed(2)}s"></i>`;
    }).join("");
    // なっちゃんのまわりにも、きらきらをばらばらに出す（2026-12-13）
    const aura = Array.from({ length: 18 }, () => {
      const angle = Math.random() * Math.PI * 2;
      const radius = 0.5 + Math.random() * 0.5;
      const size = 12 + Math.round(Math.random() * 12);
      return `<b style="left:${Math.round(195 + Math.cos(angle) * 150 * radius)}px;top:${Math.round(500 + Math.sin(angle) * 230 * radius)}px;width:${size}px;height:${size}px;animation-delay:${(Math.random() * 1.6).toFixed(2)}s"></b>`;
    }).join("");
    fx.innerHTML = `${aura}<div class="piece-get-ring"></div>${sparks}<div class="piece-get">${piece.svg}</div>`;
    fx.classList.remove("is-on");
    void fx.offsetWidth;
    fx.classList.add("is-on");
    playSe(SE.pieceAppear);
    line.lockUntil = performance.now() + PIECE_GET_END_MS;
    setTimeout(() => playSe(SE.pieceFly), PIECE_GET_FLY_MS);
    setTimeout(() => {
      fx.classList.remove("is-on");
      fx.innerHTML = "";
      menu?.classList.add("is-piece-hit");
      setTimeout(() => menu?.classList.remove("is-piece-hit"), 500);
    }, PIECE_GET_END_MS);
  }

  function clearCinderellaFx() {
    $("[data-cin-glow]")?.classList.remove("is-glow", "is-midnight");
    $("[data-cin-fx]")?.classList.remove("is-pieces", "is-gather", "is-glow", "is-midnight");
  }

  function buildCinderellaFx() {
    const fx = $("[data-cin-fx]");
    if (!fx || fx.querySelector(".cin-piece")) {
      return;
    }
    CINDERELLA_PIECES.forEach((piece, index) => {
      const element = document.createElement("div");
      element.className = "cin-piece";
      element.style.left = `${CIN_PIECE_POS[index][0]}px`;
      element.style.top = `${CIN_PIECE_POS[index][1]}px`;
      element.innerHTML = piece.svg;
      fx.insertBefore(element, fx.firstChild);
    });
    // きらきらは、なっちゃんのまわりにばらばらに置く
    const sparkles = $("[data-cin-sparkles]");
    for (let i = 0; i < 28; i += 1) {
      const sparkle = document.createElement("span");
      const angle = Math.random() * Math.PI * 2;
      const radius = 0.45 + Math.random() * 0.55;
      sparkle.style.left = `${185 + Math.cos(angle) * 170 * radius}px`;
      sparkle.style.top = `${470 + Math.sin(angle) * 260 * radius}px`;
      sparkle.style.animationDelay = `${Math.random() * 1.6}s`;
      sparkles.appendChild(sparkle);
    }
  }

  async function playCinderellaFx(mode) {
    if (isReplaying()) {
      return;
    }
    buildCinderellaFx();
    const glow = $("[data-cin-glow]");
    const fx = $("[data-cin-fx]");
    const clock = $("[data-scene-clock]");
    const pause = (milliseconds) => (isSkipping() ? null : wait(milliseconds));
    if (mode === "pieces") {
      fx.classList.add("is-pieces");
      await pause(1800);
    } else if (mode === "gather") {
      fx.classList.add("is-gather");
      await pause(1300);
    } else if (mode === "glow") {
      fx.classList.remove("is-pieces", "is-gather");
      glow.classList.add("is-glow");
      fx.classList.add("is-glow");
      await pause(1000);
    } else if (mode === "glow-off") {
      // 衣装に替わったら金色の光だけ消す（きらきらは午前0時まで残す）
      glow.classList.remove("is-glow");
    } else if (mode === "midnight") {
      // 午前0時：魔法時計（11時59分 → 0時）を0.5秒でフェードインして出し、光ときらきらをゆっくり消す（2026-12-16）
      clock.classList.remove("is-midnight", "is-shown");
      clock.classList.add("is-on", "is-fade");
      void clock.offsetWidth; // 透明の状態をいったん描いてから、フェードインを始める
      clock.classList.add("is-shown");
      glow.classList.add("is-midnight");
      fx.classList.add("is-midnight");
      await pause(900);
      clock.classList.add("is-midnight");
      await pause(1000);
    } else if (mode === "clock-off") {
      // 鐘のあと、魔法時計だけ0.6秒でフェードアウトして消す（光ときらきらはそのまま。2026-12-05。フェードは 2026-12-16）
      clock.classList.remove("is-shown");
      await pause(600);
      clock.classList.remove("is-on", "is-midnight", "is-fade");
    } else if (mode === "end") {
      clock.classList.remove("is-on", "is-midnight", "is-fade", "is-shown");
      clearCinderellaFx();
    }
  }

  function showMemberPanel(key) {
    const member = MEMBER_BY_KEY[key];
    const panel = $("[data-member-panel]");
    panel.style.background = windowColorOf(member.rgb);
    panel.style.textShadow = outlineOf(member.deep);
    panel.style.setProperty("--gauge-deep", member.deep);

    const plate = $(".member-plate", panel);
    plate.style.background = `rgb(${member.rgb})`;
    setText("selFull", member.full);
    setText("selNick", `あだ名：${member.key}`);
    setText("selColor", `メンバーカラー：${member.color}`);
    setText("selTokuten", `特典会：${state.tokuten[key] ?? 0}回`); // 特典会に行った回数（最推しの判定に使う回数。2026-12-16 承認 B案）

    const avatar = $("[data-member-avatar]", panel);
    avatar.style.boxShadow = `inset 0 0 0 3px rgb(${member.rgb})`;
    avatar.style.color = member.deep;
    // 8人とも一覧と同じ顔（2026-12-10。なっちゃんも nacchan-1.webp の写真からそろえた）
    avatar.innerHTML = `<img class="member-avatar-face" src="./assets/images/faces/${MEMBER_FACES[key]}.webp" alt="">`;

    const stats = key === "なっちゃん"
      ? NATSU_STATS.map((name) => ({ label: name, value: state.natsu[name] ?? 0, max: NATSU_STAT_MAX }))
      : [{ label: "好感度", value: state.likes[key] ?? 0, max: OTHER_LIKE_MAX }];
    const list = $("[data-member-stats]", panel);
    // なっちゃんだけ、ステータスの左に対応するシンデレラピース（未入手はグレー）、ステータス名の下にピースの名前
    // （2026-12-10 承認 B-1案 mock/status_piece_b.png）
    const isNatsu = key === "なっちゃん";
    panel.classList.toggle("has-cinderella", isNatsu);
    list.innerHTML = stats.map((stat) => {
      const piece = isNatsu ? CINDERELLA_PIECES.find((entry) => entry.stat === stat.label) : null;
      const locked = piece && !state.cinderella?.[piece.key] ? " is-locked" : "";
      const reached = piece && stat.value >= PIECE_STAT_MIN ? " is-reached" : ""; // ピースが手に入る値になったら、ゲージをすいあれぱわーと同じ色に
      return `<div class="stat-row${locked}${reached}">${piece ? `<span class="cin-icon">${piece.svg}</span>` : ""}` +
        `<span class="stat-label">${stat.label}${piece ? `<span class="cin-name">${piece.name}</span>` : ""}</span>` +
        `<div class="gauge"><div class="gauge-fill" style="width:${Math.min(100, (stat.value / stat.max) * 100)}%"></div></div>` +
        `<span class="stat-value">${stat.value}</span></div>`;
    }).join("");

    $$(".member-button").forEach((button) => {
      button.classList.toggle("is-pressed", button.dataset.member === key);
      if (button.dataset.member === key) {
        button.style.outline = "3px solid #ffffff";
        button.style.outlineOffset = "-3px";
      }
    });
    $(".member-panel-wrap").classList.add("is-open");
    $(".dim--press").classList.add("is-on");
    $(".dim--press-inner").classList.add("is-on");
    $(".status-hint").classList.add("is-hidden");
  }

  function endPress() {
    hideLog();
    clearTimeout(pressTimer);
    pressTimer = null;
    if (pressedKey === null) {
      return;
    }
    pressedKey = null;
    $$(".member-button").forEach((button) => {
      button.classList.remove("is-pressed");
      button.style.outline = "";
    });
    $(".member-panel-wrap").classList.remove("is-open");
    $(".dim--press").classList.remove("is-on");
    $(".dim--press-inner").classList.remove("is-on");
    $(".status-hint").classList.remove("is-hidden");
  }

  function handlePointerDown(event) {
    const logButton = event.target.closest("[data-log-button]");
    if (logButton) {
      showLog(logButton);
      return;
    }
    const button = event.target.closest(".member-button");
    if (!button) {
      return;
    }
    clearTimeout(pressTimer);
    pressTimer = setTimeout(() => {
      pressTimer = null;
      pressedKey = button.dataset.member;
      showMemberPanel(pressedKey);
    }, LONG_PRESS_MS);
  }

  /* ========================================
     持ち物
     ======================================== */

  const GIFT_SVG = '<svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3.5" y="9" width="17" height="11.5" rx="1.5"/><path d="M2.5 9h19M12 9v11.5"/><path d="M12 9c-1.5-3-5-4-5.5-1.8C6.2 8.6 9 9 12 9zM12 9c1.5-3 5-4 5.5-1.8C17.8 8.6 15 9 12 9z"/></svg>';

  function openItems() {
    const list = $("[data-items-list]");
    const items = state.items.filter((item) => item.count > 0);
    list.innerHTML = items.map((item) => {
      const row = document.createElement("div");
      row.className = "item-row";
      const icon = PRESENT_BY_NAME[item.name]?.icon;
      const image = icon ? `<img src="./assets/images/presents/${icon}.webp" alt="">` : GIFT_SVG;
      row.innerHTML = `<span class="item-image">${image}</span><span class="item-name"></span><span class="item-count"></span>`;
      $(".item-name", row).textContent = item.name;
      $(".item-count", row).textContent = `×${item.count}`;
      return row.outerHTML;
    }).join("");
    list.hidden = items.length === 0;
    $("[data-items-empty]").hidden = items.length > 0;
    overlay.items = true;
    $(".items-dialog").hidden = false;
    toggle(".dim--items", true);
    updateMenuOpenClass();
  }

  function closeItems() {
    overlay.items = false;
    $(".items-dialog").hidden = true;
    toggle(".dim--items", false);
    updateMenuOpenClass();
  }

  /* ========================================
     オプション（BGM・SE音量）
     ======================================== */

  // skipMode：read＝既読だけ・all＝すべて／textSpeed（文字の速さ。2026-12-20）・autoSpeed：slow・normal・fast（2026-12-19）
  const settings = { bgm: 70, se: 80, skipMode: "read", textSpeed: "normal", autoSpeed: "normal", ...readJson(SETTINGS_KEY) };

  function renderSettings() {
    $$("[data-setting]").forEach((input) => {
      input.value = settings[input.dataset.setting];
    });
    setText("bgm", String(settings.bgm));
    setText("se", String(settings.se));
    $$('[data-action="set-option"]').forEach((button) => {
      const on = settings[button.dataset.key] === button.dataset.value;
      button.classList.toggle("btn3d--navy", on);
      button.classList.toggle("btn3d--lavender", !on);
      button.classList.toggle("is-off", !on);
    });
    // スキップの確認の説明文（選んでいる設定に合わせる。2026-12-19）
    $("[data-skip-text]").innerHTML = settings.skipMode === "all"
      ? "<p>まだ読んでいないセリフも飛ばして、<br>選択肢で止まります。</p><p>ステータスの増減は反映されます。</p>"
      : "<p>まだ読んでいないセリフ・<br>選択肢で止まります。</p><p>ステータスの増減は反映されます。</p>";
  }

  function setOption(button) {
    settings[button.dataset.key] = button.dataset.value;
    writeJson(SETTINGS_KEY, settings);
    renderSettings();
  }

  function openOption() {
    renderSettings();
    renderEndingCount();
    const fromMenu = overlay.menu; // メイン画面・プロローグのメニューから
    overlay.optionFrom = fromMenu ? "menu" : "title";
    $("[data-option-back]").textContent = fromMenu ? "メニュー" : "戻る";
    if (fromMenu) {
      overlay.sub = "option";
      toggle(".dim--sub", true);
    } else {
      toggle(".dim--option", true);
    }
    $(".option-dialog").hidden = false;
  }

  /* ---------- 見たエンディング（2026-12-24 承認 mock/endings_record.html） ---------- */
  // エンドの名前が出た時点で記録する。セーブとは別にこの端末に残す（セーブを消しても上書きしても消えない）
  const ENDINGS_KEY = "nacchan-tonari-endings";
  const ENDING_ORDER = ["BAD END", "NORMAL END", "BUDOKAN END", "CINDERELLA END", "TRUE END"];
  const END_CROWN = '<svg width="20" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M3 17.5L4.6 8.5l4 4.2L12 5.5l3.4 7.2 4-4.2L21 17.5z"/><rect x="3" y="18" width="18" height="2.6" rx="1"/></svg>';

  function seenEndings() {
    const seen = readJson(ENDINGS_KEY);
    return Array.isArray(seen) ? seen.filter((kind) => ENDING_ORDER.includes(kind)) : [];
  }

  function recordEnding(kind) {
    const seen = seenEndings();
    if (ENDING_ORDER.includes(kind) && !seen.includes(kind)) {
      writeJson(ENDINGS_KEY, [...seen, kind]);
    }
  }

  function renderEndingCount() {
    const count = seenEndings().length;
    setText("endCount", `${count} / ${ENDING_ORDER.length}`);
    setText("endCountLong", count === ENDING_ORDER.length ? `${count} / ${ENDING_ORDER.length}　コンプリート！` : `${count} / ${ENDING_ORDER.length}`);
  }

  function openEndings() {
    const seen = seenEndings();
    renderEndingCount();
    $("[data-ends]").innerHTML = ENDING_ORDER.map((kind) => {
      if (!seen.includes(kind)) {
        // まだ見ていないエンドは名前も条件も出さない
        return '<div class="end is-none"><span class="end-crown">？</span><span class="end-main"><span class="end-kind">？？？</span><span class="end-title">まだ見ていません</span></span></div>';
      }
      const card = ENDING_CARDS[kind];
      const main = `<span class="end-crown">${END_CROWN}</span><span class="end-main"><span class="end-kind">${kind}</span><span class="end-title">${card.title}</span></span>`;
      if (kind === "TRUE END") {
        const sparks = '<i style="left:58%;top:10px"></i><i style="left:72%;top:40px;animation-delay:.6s"></i><i style="left:90%;top:44px;animation-delay:1.1s;width:7px;height:7px"></i><i style="left:47%;top:44px;animation-delay:1.4s;width:7px;height:7px"></i>';
        return `<div class="end is-true">${sparks}${main}<span class="end-true-tag">いちばんの結末</span></div>`;
      }
      return `<div class="end" style="background:${card.fill};color:${card.deep}">${main}</div>`;
    }).join("");
    toggle(".dim--endings", true);
    $("[data-endings]").hidden = false;
  }

  function closeEndings() {
    $("[data-endings]").hidden = true;
    toggle(".dim--endings", false);
  }

  function closeOption() {
    closeEndings();
    $(".option-dialog").hidden = true;
    toggle(".dim--option", false);
    if (overlay.optionFrom === "menu" && overlay.sub === "option") {
      overlay.sub = null;
      toggle(".dim--sub", false);
    }
    overlay.optionFrom = null;
  }

  function handleSettingInput(event) {
    if (event.target.closest("[data-name-input]")) {
      updateNameCount();
      return;
    }
    const input = event.target.closest("[data-setting]");
    if (!input) {
      return;
    }
    settings[input.dataset.setting] = Number(input.value);
    setText(input.dataset.setting, input.value);
    writeJson(SETTINGS_KEY, settings);
    setBgmVolume(settings.bgm);
  }

  /* ========================================
     操作
     ======================================== */

  const actions = {
    "install-next": () => changeScreen(SCREEN.NOTICE),
    "notice-next": () => {
      loadingNext = true;
      changeScreen(SCREEN.TITLE);
    },
    "new-game": () => {
      // 新しく始めても、古いセーブデータは残す（上書きは手動セーブ時）
      abortStory();
      state = createInitialState();
      loadingNext = true;
      playScenario("prologue");
    },
    continue: () => openPopup("continue"),
    "pick-slot": (button) => pickSlot(Number(button.dataset.slot)),
    "open-option": () => openOption(),
    "open-endings": () => openEndings(),
    "close-endings": () => closeEndings(),
    "close-option": () => closeOption(),
    detail: (button) => {
      // ライブはボタンを押したときにチケット代を抽選し、詳細ウィンドウを出している間は固定
      if (button.dataset.detail === "live") {
        drawLiveTicket();
      }
      showPanel(button.dataset.detail);
    },
    "back-action": () => showPanel("action"),
    choose: (button) => {
      const choice = button.dataset.choice;
      if (choice.startsWith("baito-")) {
        startBaito(choice.slice("baito-".length));
        return;
      }
      if (choice.startsWith("live-")) {
        startLive(choice.slice("live-".length));
        return;
      }
      if (choice.startsWith("rest-")) {
        startRest(choice.slice("rest-".length));
        return;
      }
      if (choice === "oshi-present") {
        startPresentShopping();
        return;
      }
      if (choice in OSHI_ACTIONS) {
        startOshi(choice);
        return;
      }
      // ライブ・推し活は第3段階で作る。今は選んだらアクションウィンドウに戻る
      showPanel("action");
      showToast("この先は次の段階で作ります");
    },
    "choice-close": () => pickChoice(null),
    "line-next": () => tapLine(),
    none: () => {},
    "open-menu": () => openMenu(),
    "close-menu": () => closeMenu(),
    "open-status": () => openStatus(),
    "back-menu": () => closeSub(),
    "open-popup": (button) => openPopup(button.dataset.popup),
    "close-popup": () => closePopup(),
    "do-save": () => doSave(),
    "do-load": () => doLoad(),
    "open-skip": () => (isSkipHeld() ? endSkipHold() : openSkipPopup(true)), // 光っているとき（スキップ中）は、押すとやめる
    "toggle-auto": () => {
      if (!autoOn) {
        endSkipHold(); // スキップ中にオートを押したら、スキップをやめてオートへ
      }
      setAuto(!autoOn);
    },
    "set-option": (button) => setOption(button),
    "close-skip": () => openSkipPopup(false),
    "do-skip": () => startSkip(),
    "do-title": () => {
      closePopup();
      abortStory();
      loadingNext = true;
      changeScreen(SCREEN.TITLE);
    },
    "choice-pick": (button) => pickChoice(button),
    "name-ok": () => confirmName(),
    "prince-yes": () => answerPrince(true),
    "prince-no": () => answerPrince(false),
    "open-items": () => openItems(),
    "endroll-tap": () => tapEndroll(),
    "ending-tap": () => tapEnding(),
    "close-scenario-error": () => {
      $("[data-scenario-error]").hidden = true;
    },
    "close-items": () => closeItems(),
  };

  /* ========================================
     エンドロール（2026-12-05 承認 mock/endroll.html）
     動画は使わず、背景と文字を別々の速さで上へ流す。最後の「監督」だけ画面の真ん中で止まり、
     ほかが流れ切ってしばらくすると監督がフェードアウト → 誕生日メッセージ（タップ待ち）→ エピローグ。
     流れている間（監督が止まっている間も）タップするとスキップして誕生日メッセージへ
     ======================================== */

  // 後から変える値はここにまとめる
  const ENDROLL = {
    // 背景：動かさずに、この順にフェードで切り替える。全体の長さ（監督が消え切るまで）を枚数で等分し、最後の1枚は誕生日メッセージまで（2026-12-08 承認 mock/endroll_fade.html）
    bgs: [
      "./assets/images/薔薇と魔法の華麗な舞台.webp",
      "./assets/images/紫の輝きに包まれた夢幻の城ステージ.webp", // 2026-12-08 追加
      "./assets/images/title-bg.webp",
      "./assets/images/紫の魔法が輝くシンデレラステージ.webp",
      "./assets/images/紫の王冠とガラス靴の宮殿会場.webp",
    ],
    bgFadeSeconds: 2, // 背景が切り替わるフェードの秒数
    textSpeed: 42, // 文字が上へ流れる速さ（px/秒）。曲が読み込めなかったときだけ使う（ふだんは曲の長さに合わせて、曲ごとに決まる。2026-12-11）
    gap: 400, // クレジット同士の間隔（px。2026-12-11 130 から変更）
    holdSeconds: 2, // 監督以外が流れ切ってから、監督が消え始めるまでの秒数
    fadeSeconds: 1.6, // 監督が消えるまでの秒数（消え切ってから誕生日メッセージ）
    birthdayFadeMs: 1600, // 誕生日メッセージが出るまで（これが終わるまでタップを受け付けない）
    // BGM（BGM_FILES の名前か、assets/audio/bgm/ のファイル名から .mp3 を除いたもの。null＝無音）。2026-12-07
    // TRUE END だけ Winter_memoriesED、ほかは イロドリの世界ED。ループはせず、曲の終わりで誕生日メッセージへ
    bgm: () => (judgeEnding() === "TRUE END" ? "Winter_memoriesED" : "イロドリの世界ED"),
    // エピローグ（結末）のシナリオ。エンディングによって変わる（12章）。null の間は仮のセリフ
    // BAD END＝epilogue_badend、NORMAL END＝epilogue_normal、BUDOKAN END・CINDERELLA END・TRUE END＝epilogue_budokan
    epilogue: () => {
      const kind = judgeEnding();
      if (kind === "BAD END") {
        return "epilogue_badend";
      }
      // 魔法が解けたあと（恋愛）はオフイベの最後に移した（2026-12-06）。エンドロールのあとは武道館から
      if (kind === "NORMAL END") {
        return "epilogue_normal"; // 東京ガーデンシアター公演（2026-12-06）
      }
      return ["BUDOKAN END", "CINDERELLA END", "TRUE END"].includes(kind) ? "epilogue_budokan" : null;
    },
    credits: () => [
      // 出演：メンバーは本名（MEMBERS の表記。島田菜津美が先頭、ほかはゲーム内の並び）
      { head: "出演", names: ["Sweet Alley"], group: true },
      { names: MEMBERS.map((member) => member.full) },
      { head: "特別出演", names: ["羅威張拓雄"] }, // ライバルオタク（2026-12-09）
      { head: "企画・原案", names: ["ちありょうめい"] },
      { head: "脚本", names: ["ちありょうめい"] },
      { head: "キャラクター設定", names: ["ちありょうめい"] },
      // 劇中歌。エンディングテーマはエンドロールで流している曲（TRUE END は Winter memories。2026-12-07）
      // pre：曲名のすぐ上に小さく出す／notes：曲名の下に小さく出す（歌っている人（「歌：」は付けない）・作詞・作曲など）
      { head: "劇中歌", pre: ["島田菜津美 センター曲"], names: ["「満身創痍Dreamer」"], notes: ["Sweet Alley", "作詞：吉川ミズノ", "作曲：吉川ミズノ"] }, // 生誕祭2026 のセンター曲（2026-12-31）
      judgeEnding() === "TRUE END"
        ? { head: "エンディングテーマ", names: ["「Winter memories」"], notes: ["Sweet Alley", "作詞：DJ金魚", "作曲：tatsuo tanaka"] }
        : { head: "エンディングテーマ", names: ["「イロドリの世界」"], notes: ["Sweet Alley", "作詞：岡村元義", "作曲：鐘撞行孝"] },
      { head: "制作", names: ["ちありょうめい"] },
      { head: "監督", names: ["ちありょうめい"] },
    ],
  };

  // エンドロールの前・エンディング表示の前：画面（エンドロールの前は BGM も）をゆっくり消す秒数（2026-12-10）
  const ENDING_COVER = { fadeSeconds: 3 };
  const ENDROLL_BGM_WAIT_MS = 5000; // エンドロールの BGM の読み込みを待つ最大の時間

  // 最後のターンになったら、エンドロールの曲（ファイル）を先に取りに行っておく（1回だけ）
  let endrollBgmPrefetched = false;
  function prefetchEndrollBgm() {
    if (endrollBgmPrefetched || !isLastTurn()) {
      return;
    }
    endrollBgmPrefetched = true;
    ["イロドリの世界ED", "Winter_memoriesED"].forEach((key) => fetchBgmFile(key).catch(() => {}));
    prepareBgm(ENDROLL.bgm?.()); // 今のデータで流れる見込みの曲は、鳴らせる形にしておく
  }

  const endroll = {
    phase: "off", // "roll"（流れている・監督が止まっている）→ "birthday"（メッセージが出るまで）→ "ready"（タップ待ち）→ "off"
    frame: 0,
    timer: 0,
    startTime: 0,
  };

  function buildEndrollCredits() {
    const text = $("[data-endroll-text]");
    text.style.setProperty("--endroll-gap", `${ENDROLL.gap}px`);
    text.style.transform = "translateY(844px)";
    text.innerHTML = ENDROLL.credits().map((credit) => {
      const head = credit.head ? `<div class="endroll-head">${credit.head}</div>` : "";
      const names = credit.names.map((name) => `<div class="endroll-name">${name}</div>`).join("");
      const notes = (credit.notes ?? []).map((note) => `<div class="endroll-note">${note}</div>`).join("");
      const pre = (credit.pre ?? []).map((note) => `<div class="endroll-note">${note}</div>`).join(""); // 曲名のすぐ上に小さく（2026-12-31）
      return `<div class="endroll-credit${credit.group ? " is-group" : ""}">${head}${pre}${names}${notes}</div>`;
    }).join("");
  }

  // 流れ始めてからの秒数の目安：監督が真ん中に来る／ほかが流れ切る／監督が消え始める／消え切る
  // songSeconds：BGM の長さ。あれば、誕生日メッセージが出切るところで曲が終わるように、文字の速さを決める（曲ごとに速さが変わる。2026-12-11）
  function endrollTimeline(songSeconds = 0) {
    const text = $("[data-endroll-text]");
    const last = text.lastElementChild;
    const prev = last.previousElementSibling;
    const stopY = STAGE_HEIGHT / 2 - (last.offsetTop + last.offsetHeight / 2); // 監督の真ん中が画面の真ん中に来る位置
    const outY = -(prev.offsetTop + prev.offsetHeight); // 監督の1つ前が画面の上に流れ切る位置
    const rollSeconds = songSeconds - ENDROLL.holdSeconds - ENDROLL.fadeSeconds - ENDROLL.birthdayFadeMs / 1000;
    // 監督が真ん中で止まり、ほかも流れ切るまでの長さ（間隔が広いと、ほかが先に流れ切るので、長いほうに合わせる。2026-12-11）
    const distance = STAGE_HEIGHT - Math.min(outY, stopY);
    const speed = rollSeconds > 10 ? distance / rollSeconds : ENDROLL.textSpeed;
    const outAt = distance / speed;
    const fadeAt = outAt + ENDROLL.holdSeconds;
    return { speed, stopY, fadeAt, endAt: fadeAt + ENDROLL.fadeSeconds };
  }

  // エンドロールの背景（ENDROLL.bgs を重ねて置き、表示する1枚だけ is-on。切り替えは CSS のフェード）
  function buildEndrollBgs() {
    const box = $("[data-endroll-bg]");
    box.style.setProperty("--endroll-bg-fade", `${ENDROLL.bgFadeSeconds}s`);
    box.innerHTML = ENDROLL.bgs.map((src) => `<div class="endroll-bg-layer" style="background-image: url('${src}')"></div>`).join("");
    // 1枚目はフェードなしで出しておく
    box.classList.add("is-instant");
    showEndrollBg(0);
    void box.offsetWidth;
    box.classList.remove("is-instant");
  }

  function showEndrollBg(index) {
    const layers = [...$("[data-endroll-bg]").children];
    const current = Math.min(layers.length - 1, Math.max(0, index));
    layers.forEach((layer, i) => layer.classList.toggle("is-on", i === current));
  }

  function renderEndroll(seconds, timeline) {
    const text = $("[data-endroll-text]");
    const y = STAGE_HEIGHT - seconds * timeline.speed;
    text.style.transform = `translateY(${y}px)`;
    // 監督は真ん中を過ぎたら、その分だけ下へ戻して止めておく（ほかはそのまま流れる）
    const last = text.lastElementChild;
    last.style.transform = `translateY(${Math.max(0, timeline.stopY - y)}px)`;
    last.style.opacity = String(Math.min(1, Math.max(0, 1 - (seconds - timeline.fadeAt) / ENDROLL.fadeSeconds)));
    // 背景：動かさない。全体の長さを枚数で等分して、順にフェードで切り替える
    showEndrollBg(Math.floor(seconds / (timeline.endAt / ENDROLL.bgs.length)));
    return seconds >= timeline.endAt;
  }

  async function playEndroll() {
    runToken += 1; // 動いているシナリオがあれば止める
    inStory = false;
    checkpoint = null;
    cancelAnimationFrame(endroll.frame);
    clearTimeout(endroll.timer);
    endroll.phase = "off";
    const prepare = () => {
      buildEndrollBgs();
      $("[data-endroll-birthday]").classList.remove("is-on", "is-ready");
      $('[data-screen="endroll"]').classList.remove("is-dark");
      buildEndrollCredits();
      setBackdrop(null, 0, SCREEN_BASE.endroll);
    };
    // 前の画面の BGM と画面をゆっくり消してから始める（2026-12-10）
    fadeOutBgm(ENDING_COVER.fadeSeconds);
    // BGM は暗転の間に読み込んでおき、長さを測る（流れる速さを曲に合わせる）
    const bgmKey = ENDROLL.bgm?.() ?? null;
    unlockAudio();
    const loading = bgmKey && bgm.context ? loadBgm(bgmKey).catch(() => null) : Promise.resolve(null);
    await changeScreen(SCREEN.ENDROLL, prepare, ENDING_COVER.fadeSeconds * 1000);
    // 読み込みが間に合わないときは、待ちすぎずに流し始める（曲は届いたら鳴らす。速さはいつもの値）
    endroll.phase = "loading"; // 待っている間もタップでスキップできる
    const track = await Promise.race([loading, wait(ENDROLL_BGM_WAIT_MS).then(() => null)]);
    if (endroll.phase !== "loading") {
      return; // 待っている間にスキップした
    }
    if (!track && bgmKey) {
      playBgm(bgmKey, { loop: false });
    }
    // BGM：フェードインなし。エンディングのシナリオのタップのあとなので、iPhone でも鳴らせる
    if (track) {
      await playBgm(bgmKey, { loop: false });
    }
    if (endroll.phase !== "loading") {
      return; // 曲を鳴らし始める間にスキップした
    }
    const epilogueId = ENDROLL.epilogue();
    if (epilogueId) {
      loadScenario(epilogueId).catch(() => {}); // 流れている間に、エピローグの曲・背景を準備しておく
    }
    const timeline = endrollTimeline(track ? track.loopEnd - track.loopStart : 0);
    endroll.phase = "roll";
    endroll.startTime = performance.now();
    const tick = (now) => {
      // スキップして画面が暗くなるまでの間（skip）も、そのまま流しておく
      if (endroll.phase !== "roll" && endroll.phase !== "skip") {
        return;
      }
      if (renderEndroll((now - endroll.startTime) / 1000, timeline)) {
        if (endroll.phase === "roll") {
          showEndrollBirthday();
        }
        return;
      }
      endroll.frame = requestAnimationFrame(tick);
    };
    endroll.frame = requestAnimationFrame(tick);
  }

  // タップでスキップ：画面をゆっくり消してから、誕生日メッセージをフェードインする（2026-12-10。BGM は流したまま。2026-12-11）
  async function skipEndroll() {
    if (isTransitioning) {
      return;
    }
    endroll.phase = "skip";
    isTransitioning = true; // 暗くなっている間はタップを受け付けない
    fadeElement.style.setProperty("--fade-duration", `${ENDING_COVER.fadeSeconds}s`);
    fadeElement.classList.add("is-blocking", "is-covered");
    await wait(ENDING_COVER.fadeSeconds * 1000);
    fadeElement.style.removeProperty("--fade-duration");
    $('[data-screen="endroll"]').classList.add("is-dark"); // 背景・クレジットを消しておく
    fadeElement.classList.remove("is-covered", "is-blocking");
    isTransitioning = false;
    showEndrollBirthday();
  }

  // 流れ終わったときも、スキップしたときも、同じ誕生日メッセージへ
  function showEndrollBirthday() {
    cancelAnimationFrame(endroll.frame);
    endroll.phase = "birthday";
    const message = $("[data-endroll-birthday]");
    message.classList.add("is-on");
    // 出し終わるまでタップを受け付けない（スキップのタップで、そのままメッセージを飛ばさないように）
    endroll.timer = setTimeout(() => {
      message.classList.add("is-ready");
      endroll.phase = "ready";
    }, ENDROLL.birthdayFadeMs);
  }

  function tapEndroll() {
    if (endroll.phase === "roll" || endroll.phase === "loading") {
      skipEndroll();
    } else if (endroll.phase === "ready") {
      leaveEndroll();
    }
  }

  // 誕生日メッセージをタップ：BGM と画面をゆっくり消してから、エピローグへ（2026-12-11）
  async function leaveEndroll() {
    if (isTransitioning) {
      return;
    }
    endroll.phase = "off";
    isTransitioning = true; // 暗くなっている間はタップを受け付けない
    fadeOutBgm(ENDING_COVER.fadeSeconds);
    fadeElement.style.setProperty("--fade-duration", `${ENDING_COVER.fadeSeconds}s`);
    fadeElement.classList.add("is-blocking", "is-covered");
    await wait(ENDING_COVER.fadeSeconds * 1000);
    fadeElement.style.removeProperty("--fade-duration");
    isTransitioning = false;
    startEpilogue(); // 暗いまま次の画面へ
  }

  // エピローグ（別のシナリオ。別途制作）。タイトルには戻さない
  function startEpilogue() {
    const id = ENDROLL.epilogue();
    if (id) {
      playScenario(id, { oshi: state.oshi }); // "$oshi"：最推しのセリフ（BAD END の最後の挨拶など）
      return;
    }
    setStatusHidden(true); // エピローグなので、ステータスウィンドウは隠す
    changeScreen(SCREEN.MAIN).then(() => {
      setSceneMode(false);
      showLines([{ who: null, text: "（このエンディングの結末は別途制作します）" }], () => playEnding());
    });
  }

  /* ========================================
     エンディング表示（2026-12-05 承認 mock/endcard.html）
     結末（エピローグ）の最後の {"go": "ending"} で、その時点のデータでどのエンドかを判定し、名前だけを出す。タップでタイトルへ
     ======================================== */

  // CLAUDE.md 12章の表。シンデレラ＝シンデレラモードで「はい」（初めての特典会でなっちゃんを選んだことも含む）
  function judgeEnding() {
    const power = groupPower();
    if (power < 100) {
      return "BAD END";
    }
    if (power < 300) {
      return "NORMAL END";
    }
    if (state.flags.cinderellaYes && state.flags.firstNatsu !== false) {
      return state.natsu.好感度 >= 100 ? "TRUE END" : "CINDERELLA END";
    }
    return "BUDOKAN END";
  }

  // エンドごとの背景・色（2026-12-11 承認 mock/endcard_bg.html）。fill＝文字のグラデーション、deep＝縁、light＝王冠・線、sparks＝きらきらの数
  const ENDING_CARDS = {
    "BAD END": { title: "さよなら、Sweet Alley", bg: "stage3.webp", filter: "brightness(0.55) saturate(0.5)", fill: "linear-gradient(#f4f4f8, #a9acbb)", deep: "#14161f", light: "#9da1b4", sparks: 0 },
    "NORMAL END": { title: "東京ガーデンシアター公演", bg: "紫の輝きに包まれた夢幻の城ステージ.webp", filter: "brightness(0.85)", fill: "linear-gradient(#ffffff, #e7ddff)", deep: "#24194f", light: "#cbc2f0", sparks: 6 },
    "BUDOKAN END": { title: "日本武道館公演", bg: "紫の魔法が輝くシンデレラステージ.webp", filter: "brightness(0.85)", fill: "linear-gradient(#fffbe2, #ffd95a 55%, #e8a21c)", deep: "#5a3800", light: "#ffd95a", sparks: 10 },
    "CINDERELLA END": { title: "シンデレラチケット", bg: "夢見るオレンジの魔法馬車.webp", filter: "brightness(0.85)", fill: "linear-gradient(#ffffff, #ffd0e6 50%, #ff8fc4)", deep: "#6b1f4a", light: "#ffc2de", sparks: 14 },
    "TRUE END": { title: "ガラスの靴を持って", bg: "紫の王冠とガラス靴の宮殿会場.webp", filter: "brightness(1.05)", fill: "linear-gradient(#ffffff, #e4dcff 50%, #b3a8e3)", deep: "#3d3477", light: "#d6ccff", sparks: 24, fin: true },
  };

  function buildEndingCard(kind) {
    const card = ENDING_CARDS[kind];
    const root = $('[data-screen="ending"]').style;
    root.setProperty("--end-fill", card.fill);
    root.setProperty("--end-deep", card.deep);
    root.setProperty("--end-light", card.light);
    root.setProperty("--end-glow", `${card.light}88`);
    const bg = $("[data-ending-bg]");
    bg.src = `./assets/images/${card.bg}`;
    bg.style.filter = card.filter;
    $("[data-ending-kind]").innerHTML = `<span>${kind}</span>`;
    $("[data-ending-kind]").style.fontSize = kind.length > 12 ? "36px" : kind.length > 10 ? "42px" : ""; // 1行に収める
    $("[data-ending-fin]").hidden = !card.fin;
    $("[data-ending-title]").textContent = card.title;
    $("[data-ending-sparks]").innerHTML = Array.from({ length: card.sparks }, (_, i) =>
      `<i style="left:${(i * 137 + 41) % 380}px;top:${(i * 211 + 60) % 780}px;--z:${12 + ((i * 7) % 18)}px;--a:${((i * 0.37) % 2.4).toFixed(2)}s"></i>`).join("");
    return waitImage(bg.getAttribute("src"));
  }

  const ENDING_FADE_MS = 1600; // 名前のフェードイン（出し終わるまでタップを受け付けない）
  let endingReady = false;
  let endingTimer = 0;

  // 武道館 → 卒業シナリオ「ガラスの靴を持って」：BGM と画面をゆっくり消してから、場面転換で始める（2026-12-12）
  async function goToGraduation() {
    isTransitioning = true;
    fadeOutBgm(ENDING_COVER.fadeSeconds);
    fadeElement.style.setProperty("--fade-duration", `${ENDING_COVER.fadeSeconds}s`);
    fadeElement.classList.add("is-blocking", "is-covered");
    await wait(ENDING_COVER.fadeSeconds * 1000);
    fadeElement.style.removeProperty("--fade-duration");
    isTransitioning = false;
    // 場面転換ははさまない（2026-12-19）。卒業シナリオの最初の背景（カフェ）を読み込んでから、幕をゆっくり開ける
    const scenario = await loadScenario("epilogue_graduation").catch(() => null);
    const first = scenario ? firstBackgroundOf(scenario) : null;
    if (first) {
      await waitImage(first.src);
    }
    playScenario("epilogue_graduation", { oshi: state.oshi });
    await wait(300); // 最初の背景が出てから、幕を開ける
    fadeElement.classList.toggle("is-covered", false);
    fadeElement.classList.toggle("is-blocking", false);
  }

  async function playEnding() {
    runToken += 1; // 動いているシナリオがあれば止める
    inStory = false;
    checkpoint = null;
    endingReady = false;
    clearTimeout(endingTimer);
    const screen = $('[data-screen="ending"]');
    screen.classList.remove("is-on", "is-ready");
    const endingKind = judgeEnding();
    recordEnding(endingKind); // 見たエンディングに記録（2026-12-24）
    const cardReady = buildEndingCard(endingKind);
    // 画面をゆっくり消してからエンド名を出す。BGM は流したまま（2026-12-10）
    const coverMs = ENDING_COVER.fadeSeconds * 1000;
    await changeScreen(SCREEN.ENDING, () => setBackdrop(null, 0, SCREEN_BASE.ending), coverMs); // 余白も黒
    prepareBgm("title"); // タップで戻るタイトルの曲
    await cardReady; // 背景の読み込みを待つ（最大 IMAGE_WAIT_MS）
    screen.classList.add("is-on");
    endingTimer = setTimeout(() => {
      screen.classList.add("is-ready");
      endingReady = true;
    }, ENDING_FADE_MS);
  }

  function tapEnding() {
    if (!endingReady) {
      return;
    }
    endingReady = false;
    // BGM と画面をゆっくり消してからタイトルへ（2026-12-10）
    fadeOutBgm(ENDING_COVER.fadeSeconds);
    changeScreen(SCREEN.TITLE, undefined, ENDING_COVER.fadeSeconds * 1000);
  }

  function handleClick(event) {
    const target = event.target.closest("[data-action]");
    if (!target || isTransitioning) {
      return;
    }
    actions[target.dataset.action]?.(target);
  }

  /* ========================================
     初期化
     ======================================== */

  function init() {
    document.documentElement.style.setProperty("--fade-duration", `${FADE_DURATION_MS}ms`);
    fitStage();
    $("[data-version]").textContent = `v${GAME_VERSION}`;
    // 背景をすべて、順に先読みしておく（タイトルが出てから。2026-12-06）
    setTimeout(preloadAllBackgrounds, 1500);
    // タイトル・メイン画面・プロローグの BGM のファイルも先に取ってくる（2026-12-09）
    ["title", "main", "prologue"].forEach((key) => fetchBgmFile(key).catch(() => {}));
    // 画面の大きさが変わりそうなときは測り直す。iPhone は値が落ち着くまで少しかかるので、少しあとにもう一度
    const refit = () => {
      fitStage();
      setTimeout(fitStage, 300);
    };
    window.addEventListener("resize", fitStage);
    window.visualViewport?.addEventListener("resize", fitStage);
    window.addEventListener("orientationchange", refit);
    window.addEventListener("pageshow", refit); // 起動したとき・戻ってきたとき
    window.addEventListener("load", refit);
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") refit();
    });
    // キーボードを閉じたとき（名前入力のあと）
    document.addEventListener("focusout", (event) => {
      if (event.target.matches?.("input, textarea")) refit();
    });

    appElement.addEventListener("click", handleClick);
    // ボタンの効果音：押したとき／カーソルを合わせたとき（マウスのある PC だけ）
    document.addEventListener("click", (event) => {
      const button = event.target.closest(".btn3d");
      if (button && !button.disabled) {
        // data-se があるボタン（タイトルのはじめから・つづきからで選んだセーブデータ）は、決定の音の代わりにその音（なっちゃんの声）
        playSe(button.dataset.se || SE.press);
      }
    });
    const canHover = window.matchMedia("(hover: hover) and (pointer: fine)");
    let hoveredButton = null;
    document.addEventListener("mouseover", (event) => {
      const button = event.target.closest(".btn3d");
      if (button !== hoveredButton) {
        hoveredButton = button;
        if (button && !button.disabled && canHover.matches) {
          playSe(SE.hover);
        }
      }
    });
    // ゲーム画面の中の暗転に合わせて、余白も暗くする
    new MutationObserver(syncBackdropDim).observe(appElement, { subtree: true, attributes: true, attributeFilter: ["class"] });
    appElement.addEventListener("input", handleSettingInput);
    // 名前入力は Enter キーでも決定できる
    appElement.addEventListener("keydown", (event) => {
      if (event.key === "Enter" && event.target.closest("[data-name-input]") && !event.isComposing) {
        confirmName();
      }
    });
    // 音はタップしたときに鳴らす準備をする（スマホのブラウザの決まり）
    // iPhone は指を離したとき（touchend・click）でないと準備できないので、そちらでも呼ぶ
    ["pointerdown", "touchend", "click"].forEach((type) => document.addEventListener(type, unlockAudio));
    // アプリを閉じたり別のタブに移ったら音を止め、戻ったら再開する
    document.addEventListener("visibilitychange", () => {
      if (!bgm.context) {
        return;
      }
      if (document.hidden) {
        bgm.context.suspend().catch(() => {});
      } else {
        bgm.context.resume().catch(() => {});
      }
    });
    // ステータスのメンバー長押し
    appElement.addEventListener("pointerdown", handlePointerDown);
    ["pointerup", "pointercancel"].forEach((type) => appElement.addEventListener(type, endPress));
    appElement.addEventListener("pointerleave", endPress);
    appElement.addEventListener("contextmenu", (event) => {
      if (event.target.closest(".member-button, [data-log-button]")) {
        event.preventDefault();
      }
    });

    // iPhone・Androidのスマホをブラウザで開いたときだけ、最初に「ホーム画面に追加」をすすめる
    const installOs = installGuideOs();
    if (installOs !== null) {
      $(`[data-install-os="${installOs}"]`).hidden = false;
      showScreen(SCREEN.INSTALL);
    } else {
      showScreen(SCREEN.NOTICE);
    }
    setBackdrop(null, 0, SCREEN_BASE.notice);
  }

  // おすすめを出す端末（"ios"／"android"）。ホーム画面から開いたとき・PC・タブレットは null
  function installGuideOs() {
    const fromHomeScreen =
      navigator.standalone === true ||
      window.matchMedia("(display-mode: fullscreen)").matches ||
      window.matchMedia("(display-mode: standalone)").matches;
    if (fromHomeScreen) {
      return null;
    }
    const ua = navigator.userAgent;
    if (/iPhone|iPod/.test(ua)) {
      return "ios";
    }
    if (/Android/.test(ua) && /Mobile/.test(ua)) {
      return "android";
    }
    return null;
  }

  init();
})();
