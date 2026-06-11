const STORAGE_KEY = "llm_translator_config";

const LANGUAGES = [
  { code: "auto", label: "自动检测" },
  { code: "zh", label: "中文" },
  { code: "en", label: "英语" },
  { code: "ja", label: "日语" },
  { code: "ko", label: "韩语" },
  { code: "fr", label: "法语" },
  { code: "de", label: "德语" },
  { code: "es", label: "西班牙语" },
  { code: "ru", label: "俄语" },
  { code: "pt", label: "葡萄牙语" },
  { code: "it", label: "意大利语" },
  { code: "ar", label: "阿拉伯语" },
  { code: "th", label: "泰语" },
  { code: "vi", label: "越南语" },
];

const $ = (id) => document.getElementById(id);

const els = {
  apiKey: $("apiKey"),
  baseUrl: $("baseUrl"),
  model: $("model"),
  sourceLang: $("sourceLang"),
  targetLang: $("targetLang"),
  sourceText: $("sourceText"),
  targetText: $("targetText"),
  sourceCount: $("sourceCount"),
  targetCount: $("targetCount"),
  translateBtn: $("translateBtn"),
  saveConfig: $("saveConfig"),
  clearConfig: $("clearConfig"),
  clearInput: $("clearInput"),
  copyOutput: $("copyOutput"),
  swapLang: $("swapLang"),
  toggleSettings: $("toggleSettings"),
  settingsPanel: $("settingsPanel"),
  statusHint: $("statusHint"),
  toast: $("toast"),
};

function loadConfig() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return;
    const config = JSON.parse(raw);
    els.apiKey.value = config.apiKey || "";
    els.baseUrl.value = config.baseUrl || "";
    els.model.value = config.model || "";
  } catch {
    /* ignore corrupt storage */
  }
}

function saveConfig() {
  const config = {
    apiKey: els.apiKey.value.trim(),
    baseUrl: els.baseUrl.value.trim().replace(/\/+$/, ""),
    model: els.model.value.trim(),
  };
  localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
  showToast("配置已保存到本地", "success");
}

function clearConfig() {
  localStorage.removeItem(STORAGE_KEY);
  els.apiKey.value = "";
  els.baseUrl.value = "";
  els.model.value = "";
  showToast("配置已清除", "success");
}

function getConfig() {
  return {
    apiKey: els.apiKey.value.trim(),
    baseUrl: els.baseUrl.value.trim().replace(/\/+$/, ""),
    model: els.model.value.trim(),
  };
}

function populateLanguages() {
  LANGUAGES.forEach(({ code, label }) => {
    const opt1 = new Option(label, code);
    const opt2 = new Option(label, code);
    els.sourceLang.add(opt1);
    els.targetLang.add(opt2);
  });
  els.sourceLang.value = "auto";
  els.targetLang.value = "en";
}

function getLangLabel(code) {
  return LANGUAGES.find((l) => l.code === code)?.label || code;
}

function updateCounts() {
  els.sourceCount.textContent = `${els.sourceText.value.length} 字符`;
  els.targetCount.textContent = `${els.targetText.value.length} 字符`;
}

function showToast(message, type = "") {
  els.toast.textContent = message;
  els.toast.className = `toast show ${type}`.trim();
  clearTimeout(showToast._timer);
  showToast._timer = setTimeout(() => {
    els.toast.classList.remove("show");
  }, 3000);
}

function buildPrompt(sourceLang, targetLang, text) {
  const sourceDesc =
    sourceLang === "auto"
      ? "自动检测源语言"
      : getLangLabel(sourceLang);
  const targetDesc = getLangLabel(targetLang);

  return `请将以下文本从${sourceDesc}翻译为${targetDesc}。

要求：
1. 只输出翻译结果，不要添加任何解释、注释或前缀
2. 保持原文的格式、段落和标点风格
3. 专有名词可根据语境合理处理

原文：
${text}`;
}

async function translate() {
  const config = getConfig();
  const text = els.sourceText.value.trim();

  if (!config.apiKey || !config.baseUrl || !config.model) {
    showToast("请先配置 API Key、Base URL 和 Model", "error");
    els.settingsPanel.classList.remove("collapsed");
    return;
  }

  if (!text) {
    showToast("请输入需要翻译的文本", "error");
    els.sourceText.focus();
    return;
  }

  const sourceLang = els.sourceLang.value;
  const targetLang = els.targetLang.value;

  if (sourceLang !== "auto" && sourceLang === targetLang) {
    showToast("源语言与目标语言不能相同", "error");
    return;
  }

  els.translateBtn.disabled = true;
  els.translateBtn.classList.add("loading");
  els.statusHint.textContent = "正在翻译…";
  els.targetText.value = "";

  const url = `${config.baseUrl}/chat/completions`;
  const body = {
    model: config.model,
    messages: [
      {
        role: "system",
        content:
          "你是一位专业翻译。严格按照用户要求翻译，只返回译文本身，不输出任何额外内容。",
      },
      {
        role: "user",
        content: buildPrompt(sourceLang, targetLang, text),
      },
    ],
    temperature: 0.3,
  };

  try {
    const response = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${config.apiKey}`,
      },
      body: JSON.stringify(body),
    });

    const data = await response.json();

    if (!response.ok) {
      const errMsg =
        data?.error?.message || data?.message || `请求失败 (${response.status})`;
      throw new Error(errMsg);
    }

    const result = data?.choices?.[0]?.message?.content?.trim();
    if (!result) {
      throw new Error("未收到有效翻译结果");
    }

    els.targetText.value = result;
    updateCounts();
    showToast("翻译完成", "success");
  } catch (err) {
    let message = err.message || "翻译失败";
    if (message.includes("Failed to fetch") || message.includes("NetworkError")) {
      message =
        "网络请求失败，可能是 CORS 限制或 Base URL 不可达，请检查 API 地址";
    }
    showToast(message, "error");
  } finally {
    els.translateBtn.disabled = false;
    els.translateBtn.classList.remove("loading");
    els.statusHint.textContent = "按 Ctrl + Enter 快速翻译";
  }
}

function swapLanguages() {
  const source = els.sourceLang.value;
  const target = els.targetLang.value;

  if (source === "auto") {
    showToast("源语言为自动检测时无法交换", "error");
    return;
  }

  els.sourceLang.value = target;
  els.targetLang.value = source;

  const sourceText = els.sourceText.value;
  const targetText = els.targetText.value;
  if (targetText) {
    els.sourceText.value = targetText;
    els.targetText.value = sourceText;
    updateCounts();
  }
}

async function copyOutput() {
  const text = els.targetText.value;
  if (!text) {
    showToast("暂无译文可复制", "error");
    return;
  }
  try {
    await navigator.clipboard.writeText(text);
    showToast("已复制到剪贴板", "success");
  } catch {
    els.targetText.select();
    document.execCommand("copy");
    showToast("已复制到剪贴板", "success");
  }
}

function init() {
  populateLanguages();
  loadConfig();
  updateCounts();

  els.saveConfig.addEventListener("click", saveConfig);
  els.clearConfig.addEventListener("click", clearConfig);
  els.translateBtn.addEventListener("click", translate);
  els.clearInput.addEventListener("click", () => {
    els.sourceText.value = "";
    els.targetText.value = "";
    updateCounts();
  });
  els.copyOutput.addEventListener("click", copyOutput);
  els.swapLang.addEventListener("click", swapLanguages);
  els.sourceText.addEventListener("input", updateCounts);
  els.targetText.addEventListener("input", updateCounts);

  els.toggleSettings.addEventListener("click", () => {
    els.settingsPanel.classList.toggle("collapsed");
  });

  document.addEventListener("keydown", (e) => {
    if (e.ctrlKey && e.key === "Enter") {
      e.preventDefault();
      translate();
    }
  });
}

init();
