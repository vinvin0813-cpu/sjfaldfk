const dialogue = {
  intro: [
    "별은 준비됐어. 이제 네 이름만 남았네",
    "자, 어떤 이름이 네 운명을 깨울까?",
    "세상은 널 부를 준비가 됐는데, 넌 아직 이름이 없구나."
  ],
  faceStart: "먼저 관상을 확인하겠다",
  questionStart: "몇 가지 질문만 하지. 운명은 생각보다 수다스럽거든",
  questions: [
    "말해봐. 넌 어떤 사람이 되고 싶지?",
    "너가 가장 무서워하는 것은?",
    "누군가 널 처음 만났을 때 어떤 사람으로 기억되길 원하는가?",
    "가장 소중한 것은?"
  ],
  loading: [
    "잠깐, 네 운명이 자기소개 중이야.",
    "흥미로운데? 예상보다 훨씬 독특해.",
    "이런 조합은 오랜만이군.",
    "운명의 실타래를 정리하는 중..."
  ],
  result: [
    "찾았다. 이게 지금의 너를 가장 잘 담은 이름이야.",
    "흠, 제법 마음에 드는 작품이 나왔어.",
    "오호... 이런 이름은 수년에 한 번 나올까 말까 한데.",
    "별자리조차 처음 보는 이름이군."
  ],
  retry: "마음에 안 들어? 운명도 가끔 수정이 필요하지"
};

const nameSeeds = [
  { name: "서하", hanja: "瑞河", meaning: "상서로운 흐름", traits: ["차분함", "회복", "깊은 물"] },
  { name: "이안", hanja: "以安", meaning: "스스로 평안을 세우는 사람", traits: ["균형", "보호", "부드러운 힘"] },
  { name: "라온", hanja: "羅溫", meaning: "따뜻하게 빛을 엮는 이름", traits: ["온기", "관계", "낙관"] },
  { name: "도윤", hanja: "道潤", meaning: "길을 촉촉하게 여는 사람", traits: ["개척", "지혜", "성장"] },
  { name: "아린", hanja: "雅潾", meaning: "맑고 고운 결을 가진 빛", traits: ["감수성", "선명함", "예감"] },
  { name: "하겸", hanja: "昰謙", meaning: "바른 빛과 겸손한 중심", traits: ["신뢰", "절제", "책임"] },
  { name: "유담", hanja: "有潭", meaning: "깊은 못처럼 이야기를 품은 사람", traits: ["상상", "기억", "몰입"] },
  { name: "시운", hanja: "始雲", meaning: "새로 피어나는 구름의 운", traits: ["변화", "자유", "시작"] }
];

const appConfig = window.CHEONMYEONG_CONFIG || {};
const GPT_PROXY_ENDPOINT = appConfig.gptEndpoint || "";
const GPT_PROXY_TIMEOUT_MS = appConfig.gptTimeoutMs || 25000;

const state = {
  features: null,
  answers: [],
  questionIndex: 0,
  stream: null
};

const $ = (selector) => document.querySelector(selector);
const views = ["startView", "faceView", "questionView", "loadingView", "resultView"];

const elements = {
  scene: $(".scene"),
  mainImage: $("#mainImage"),
  speechText: $("#speechText"),
  startButton: $("#startButton"),
  cameraButton: $("#cameraButton"),
  analyzeButton: $("#analyzeButton"),
  photoInput: $("#photoInput"),
  camera: $("#camera"),
  snapshot: $("#snapshot"),
  featureList: $("#featureList"),
  questionCount: $("#questionCount"),
  progressBar: $("#progressBar"),
  answerInput: $("#answerInput"),
  answerButton: $("#answerButton"),
  resultName: $("#resultName"),
  resultMeaning: $("#resultMeaning"),
  resultTags: $("#resultTags"),
  restartButton: $("#restartButton"),
  readingSection: $("#readingSection"),
  readingCards: $("#readingCards")
};

function pick(items) {
  return items[Math.floor(Math.random() * items.length)];
}

function setSpeech(text) {
  elements.speechText.textContent = text;
}

function showView(id) {
  views.forEach((viewId) => {
    $(`#${viewId}`).classList.toggle("is-active", viewId === id);
  });
  elements.scene.classList.toggle("is-compact", ["faceView", "questionView", "loadingView"].includes(id));
}

function resetReading() {
  elements.readingSection.classList.remove("is-visible");
  elements.readingCards.innerHTML = "";
}

function stopCamera() {
  if (!state.stream) return;
  state.stream.getTracks().forEach((track) => track.stop());
  state.stream = null;
}

function drawVideoFrame() {
  const canvas = elements.snapshot;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(elements.camera, 0, 0, canvas.width, canvas.height);
  canvas.classList.add("is-visible");
  return canvas;
}

function getImageStats(canvas) {
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  const { width, height } = canvas;
  const data = ctx.getImageData(0, 0, width, height).data;
  let brightness = 0;
  let warmth = 0;
  let contrast = 0;
  const sample = 12;

  for (let i = 0; i < data.length; i += 4 * sample) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const lum = (r * .299) + (g * .587) + (b * .114);
    brightness += lum;
    warmth += r - b;
    contrast += Math.abs(lum - 128);
  }

  const count = data.length / (4 * sample);
  return {
    brightness: Math.round(brightness / count),
    warmth: Math.round(warmth / count),
    contrast: Math.round(contrast / count),
    ratio: Number((width / height).toFixed(2))
  };
}

async function detectFace(canvas) {
  const stats = getImageStats(canvas);
  const base = {
    facePresence: "대체 분석",
    faceShape: stats.ratio > 1.2 ? "넓은 시야형" : "집중 응시형",
    gazeTone: stats.contrast > 56 ? "선명한 눈빛" : "부드러운 눈빛",
    light: stats.brightness > 118 ? "밝은 기운" : "그윽한 기운",
    aura: stats.warmth > 16 ? "화(火)의 온기" : "수(水)의 침착함",
    score: stats.brightness + stats.contrast + Math.abs(stats.warmth)
  };

  if (!("FaceDetector" in window)) {
    return base;
  }

  try {
    const detector = new FaceDetector({ fastMode: true, maxDetectedFaces: 1 });
    const faces = await detector.detect(canvas);
    if (!faces.length) return { ...base, facePresence: "윤곽 미확인" };

    const box = faces[0].boundingBox;
    const widthRatio = box.width / canvas.width;
    const heightRatio = box.height / canvas.height;
    const centerX = (box.x + box.width / 2) / canvas.width;
    const centerBalance = Math.abs(centerX - .5);

    return {
      ...base,
      facePresence: "얼굴 감지",
      faceShape: widthRatio > heightRatio * .82 ? "둥근 조화형" : "긴 집중형",
      gazeTone: centerBalance < .08 ? "정면을 보는 중심형" : "한쪽 별을 좇는 탐색형",
      score: Math.round(base.score + widthRatio * 100 + heightRatio * 80)
    };
  } catch (error) {
    return base;
  }
}

function renderFeatures(features) {
  const rows = [
    ["감지", features.facePresence],
    ["윤곽", features.faceShape],
    ["눈빛", features.gazeTone],
    ["광채", features.light],
    ["기운", features.aura]
  ];

  elements.featureList.innerHTML = rows.map(([label, value]) => `
    <div>
      <dt>${label}</dt>
      <dd>${value}</dd>
    </div>
  `).join("");
}

function startQuestions() {
  state.questionIndex = 0;
  state.answers = [];
  setSpeech(dialogue.questionStart);
  showView("questionView");
  renderQuestion();
}

function renderQuestion() {
  const current = state.questionIndex + 1;
  elements.questionCount.textContent = `${current} / ${dialogue.questions.length}`;
  elements.progressBar.style.width = `${(current / dialogue.questions.length) * 100}%`;
  elements.answerInput.value = "";
  elements.answerInput.focus({ preventScroll: true });
  setSpeech(dialogue.questions[state.questionIndex]);
}

function normalizeText(text) {
  return text.trim().replace(/\s+/g, " ");
}

function answerWeight() {
  return state.answers.reduce((sum, answer, index) => {
    const chars = Array.from(answer);
    const charValue = chars.reduce((inner, char) => inner + char.charCodeAt(0), 0);
    return sum + charValue + (index + 3) * answer.length;
  }, 0);
}

function buildGptPayload() {
  return {
    app: "천명각",
    locale: "ko-KR",
    brief: "관상 특징과 네 가지 질의응답을 바탕으로 한국어 이름을 새로 짓고, 왜 그 이름인지 모바일 게임풍 무당 말투로 설명한다.",
    faceFeatures: state.features,
    answers: dialogue.questions.map((question, index) => ({
      question,
      answer: state.answers[index] || ""
    })),
    requestedOutput: {
      name: "2~3글자 한국어 이름",
      hanja: "있으면 한자, 없으면 빈 문자열",
      meaning: "이름의 짧은 뜻",
      summary: "결과창에 들어갈 1~2문장 설명",
      traits: "짧은 키워드 3개",
      cards: "왜 이 이름인지 설명하는 카드 4개"
    }
  };
}

function getOutputTextFromResponse(data) {
  if (typeof data === "string") return data;
  if (typeof data?.output_text === "string") return data.output_text;

  const text = data?.output
    ?.flatMap((item) => item.content || [])
    ?.find((content) => typeof content.text === "string")
    ?.text;

  return text || "";
}

function parseMaybeJson(value) {
  if (!value) return null;
  if (typeof value === "object") return value;

  try {
    return JSON.parse(value);
  } catch (error) {
    return null;
  }
}

function normalizeGptResult(data) {
  const parsed = parseMaybeJson(data?.result) || parseMaybeJson(data?.recommendation) || parseMaybeJson(data);
  const outputText = getOutputTextFromResponse(data);
  const result = parsed?.name ? parsed : parseMaybeJson(outputText);

  if (!result?.name || !result?.summary) {
    throw new Error("GPT 응답 형식이 올바르지 않습니다.");
  }

  const cards = Array.isArray(result.cards) ? result.cards : [];

  return {
    name: String(result.name).trim(),
    hanja: String(result.hanja || "").trim(),
    meaning: String(result.meaning || "질문과 관상에서 길어 올린 이름").trim(),
    summary: String(result.summary).trim(),
    traits: Array.isArray(result.traits) ? result.traits.slice(0, 4).map(String) : ["GPT 작명", "관상 해석", "답변 반영"],
    cards: cards.slice(0, 5).map((card, index) => ({
      title: String(card.title || `해석 ${index + 1}`).trim(),
      body: String(card.body || card.description || "").trim()
    })).filter((card) => card.body)
  };
}

async function createGptNameResult() {
  if (!GPT_PROXY_ENDPOINT) {
    throw new Error("GPT 프록시 엔드포인트가 설정되지 않았습니다.");
  }

  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), GPT_PROXY_TIMEOUT_MS);

  try {
    const response = await fetch(GPT_PROXY_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(buildGptPayload()),
      signal: controller.signal
    });

    if (!response.ok) {
      throw new Error(`GPT 프록시 응답 오류: ${response.status}`);
    }

    return normalizeGptResult(await response.json());
  } finally {
    window.clearTimeout(timeoutId);
  }
}

function createNameResult() {
  const featureScore = state.features?.score ?? 137;
  const answerScore = answerWeight();
  const seed = nameSeeds[(featureScore + answerScore) % nameSeeds.length];
  const features = state.features ?? {
    faceShape: "고요한 중심형",
    gazeTone: "차분한 눈빛",
    light: "그윽한 기운",
    aura: "균형 잡힌 숨"
  };
  const dream = state.answers[0] || "아직 말하지 않은 바람";
  const fear = state.answers[1] || "이름 없는 두려움";
  const firstImpression = state.answers[2] || "조용히 남는 인상";
  const precious = state.answers[3] || "마음 깊은 곳의 보물";

  return {
    ...seed,
    summary: `${seed.name}(${seed.hanja})은 ${seed.meaning}이라는 뜻으로, ${features.faceShape} 관상과 "${dream}"라는 바람을 함께 묶어 고른 이름이야.`,
    cards: [
      {
        title: "관상에서 읽은 결",
        body: `${features.gazeTone}, ${features.light}, ${features.aura}가 함께 나타났어. 그래서 이름도 너무 날카롭기보다 네 안쪽의 결을 오래 붙잡아 주는 소리로 골랐어.`
      },
      {
        title: "되고 싶은 사람",
        body: `"${dream}"라는 답은 이름의 방향을 정했어. ${seed.name}은 앞으로 닿고 싶은 모습이 너무 멀리 흩어지지 않도록 첫소리에 힘을 실은 이름이야.`
      },
      {
        title: "두려움과 인상",
        body: `네가 무서워하는 것은 "${fear}"였고, 처음 만난 사람에게는 "${firstImpression}"로 기억되고 싶다고 했지. 그래서 이름의 중간 결은 방어보다 인상을 남기는 쪽으로 맞췄어.`
      },
      {
        title: "가장 소중한 것",
        body: `"${precious}"를 소중히 여긴다는 답이 마지막 중심이 됐어. ${seed.name}은 그 마음을 잃지 않도록 부를 때마다 조용히 돌아올 자리를 만들어 주는 이름이야.`
      }
    ]
  };
}

function renderResult(result) {
  elements.resultName.textContent = result.name;
  elements.resultMeaning.textContent = result.summary;
  elements.resultTags.replaceChildren(...result.traits.map((trait) => {
    const tag = document.createElement("span");
    tag.textContent = trait;
    return tag;
  }));
  elements.readingCards.replaceChildren(...result.cards.map((card) => {
    const article = document.createElement("article");
    const title = document.createElement("h3");
    const body = document.createElement("p");

    article.className = "reading-card";
    title.textContent = card.title;
    body.textContent = card.body;
    article.append(title, body);

    return article;
  }));
  elements.readingSection.classList.add("is-visible");
}

async function moveToResult() {
  showView("loadingView");
  setSpeech(pick(dialogue.loading));
  await new Promise((resolve) => setTimeout(resolve, 1900));
  let result;

  try {
    result = await createGptNameResult();
  } catch (error) {
    console.warn(error);
    setSpeech("별과의 연결이 흐리군. 우선 손금처럼 가까운 단서로 읽어보겠다.");
    await new Promise((resolve) => setTimeout(resolve, 900));
    result = createNameResult();
  }

  setSpeech(pick(dialogue.result));
  renderResult(result);
  showView("resultView");
}

elements.mainImage.addEventListener("error", () => {
  elements.mainImage.classList.add("is-hidden");
});

elements.startButton.addEventListener("click", () => {
  resetReading();
  setSpeech(dialogue.faceStart);
  showView("faceView");
});

elements.cameraButton.addEventListener("click", async () => {
  try {
    stopCamera();
    state.stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: "user", width: { ideal: 960 }, height: { ideal: 720 } },
      audio: false
    });
    elements.camera.srcObject = state.stream;
    elements.snapshot.classList.remove("is-visible");
    elements.analyzeButton.disabled = false;
    elements.cameraButton.textContent = "카메라 다시 켜기";
  } catch (error) {
    setSpeech("문이 잠겼군. 카메라 권한을 열거나 사진을 올려봐.");
  }
});

elements.photoInput.addEventListener("change", () => {
  const file = elements.photoInput.files?.[0];
  if (!file) return;

  const img = new Image();
  img.onload = () => {
    stopCamera();
    const canvas = elements.snapshot;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    canvas.classList.add("is-visible");
    elements.camera.removeAttribute("srcObject");
    elements.analyzeButton.disabled = false;
    URL.revokeObjectURL(img.src);
  };
  img.src = URL.createObjectURL(file);
});

elements.analyzeButton.addEventListener("click", async () => {
  const canvas = elements.snapshot.classList.contains("is-visible")
    ? elements.snapshot
    : drawVideoFrame();

  elements.analyzeButton.disabled = true;
  setSpeech("눈썹의 그림자와 빛의 방향을 읽는 중...");
  state.features = await detectFace(canvas);
  renderFeatures(state.features);
  setTimeout(startQuestions, 900);
});

elements.answerButton.addEventListener("click", () => {
  const answer = normalizeText(elements.answerInput.value);
  if (!answer) {
    setSpeech("빈 대답은 별도 읽기 어렵지. 한마디라도 남겨봐.");
    elements.answerInput.focus();
    return;
  }

  state.answers.push(answer);
  state.questionIndex += 1;

  if (state.questionIndex >= dialogue.questions.length) {
    moveToResult();
    return;
  }

  renderQuestion();
});

elements.answerInput.addEventListener("keydown", (event) => {
  if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
    elements.answerButton.click();
  }
});

elements.restartButton.addEventListener("click", () => {
  stopCamera();
  state.features = null;
  state.answers = [];
  state.questionIndex = 0;
  elements.featureList.innerHTML = "";
  elements.analyzeButton.disabled = true;
  elements.cameraButton.textContent = "카메라 켜기";
  elements.snapshot.classList.remove("is-visible");
  resetReading();
  setSpeech(dialogue.retry);
  showView("faceView");
});

setSpeech(pick(dialogue.intro));
