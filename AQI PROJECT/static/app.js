const dashboardState = {
  predictions: null
};

const chatbotElements = {
  toggle: document.getElementById("chatbot-toggle"),
  panel: document.getElementById("chatbot-panel"),
  close: document.getElementById("chatbot-close"),
  messages: document.getElementById("chatbot-messages"),
  form: document.getElementById("chatbot-form"),
  input: document.getElementById("chatbot-input"),
  suggestions: document.getElementById("chatbot-suggestions")
};

fetch("/api/predictions")
  .then(res => {
    if (res.status === 401) {
      window.location.href = "/login";
      return null;
    }
    return res.json();
  })
  .then(data => {
    if (!data) {
      return;
    }

    dashboardState.predictions = data;
    renderDashboard(data);
    initializeChatbot();
  });

function renderDashboard(data) {
  const { current, forecast, profile } = data;
  const currentAQI = current.aqi;
  const currentClass = getAQIClass(currentAQI);
  const aqiBox = document.getElementById("current-aqi");
  const currentCard = document.getElementById("current-card");

  document.getElementById("current-date").textContent = `Today's AQI: ${current.date}`;
  document.getElementById("current-advice").textContent = getAQICategory(currentAQI).message;
  document.getElementById("current-age-advice").textContent = getAgeSensitiveNote(profile, currentAQI);

  document.getElementById("dashboard-username").textContent = profile.username;
  document.getElementById("dashboard-age-group").textContent = profile.group_label;
  document.getElementById("dashboard-user-summary").textContent = profile.username;
  document.getElementById("dashboard-age-summary").textContent = profile.group_label;
  document.getElementById("dashboard-age-note").textContent = getAgeSensitiveNote(profile, currentAQI);

  aqiBox.textContent = currentAQI;
  aqiBox.className = "aqi-value " + currentClass;
  currentCard.className = "card " + getCardToneClass(currentClass);

  const grid = document.getElementById("forecast-grid");
  grid.innerHTML = "";

  forecast.forEach(item => {
    const cls = getAQIClass(item.aqi);
    const category = getAQICategory(item.aqi).category;

    grid.innerHTML += `
      <div class="card ${getCardToneClass(cls)} forecast-card">
        <h3>${item.date}</h3>
        <div class="aqi-value ${cls}">${Math.round(item.aqi)}</div>
        <p class="advice">${category}</p>
        <p class="forecast-note">${getShortAgeNote(profile, item.aqi)}</p>
      </div>
    `;
  });
}

function initializeChatbot() {
  if (!dashboardState.predictions) {
    return;
  }

  chatbotElements.toggle.addEventListener("click", openChatbot);
  chatbotElements.close.addEventListener("click", closeChatbot);

  chatbotElements.form.addEventListener("submit", event => {
    event.preventDefault();
    const question = chatbotElements.input.value.trim();

    if (!question) {
      return;
    }

    appendMessage(question, "user");
    chatbotElements.input.value = "";
    appendMessage(getChatbotAnswer(question), "bot");
  });

  chatbotElements.suggestions.addEventListener("click", event => {
    const chip = event.target.closest(".chatbot-chip");
    if (!chip) {
      return;
    }

    const question = chip.textContent.trim();
    openChatbot();
    appendMessage(question, "user");
    appendMessage(getChatbotAnswer(question), "bot");
  });

  appendMessage(
    "Ask me about any date in the next 7 days, like 'AQI on 2026-04-25', 'precautions for Sunday', or just paste the date.",
    "bot"
  );
}

function openChatbot() {
  chatbotElements.panel.classList.remove("hidden");
}

function closeChatbot() {
  chatbotElements.panel.classList.add("hidden");
}

function appendMessage(text, sender) {
  const bubble = document.createElement("div");
  bubble.className = `chat-bubble ${sender}`;
  bubble.textContent = text;
  chatbotElements.messages.appendChild(bubble);
  chatbotElements.messages.scrollTop = chatbotElements.messages.scrollHeight;
}

function getChatbotAnswer(question) {
  const normalized = question.toLowerCase();
  const { current, forecast, history, profile } = dashboardState.predictions;
  const targetDay = resolveRequestedDay(question);
  const requestedDate = extractRequestedDateString(question);
  const asksForPrecautions = isPrecautionQuestion(normalized);
  const asksForAQI = isAQIQuestion(normalized);
  const asksForOutdoorAdvice = isOutdoorQuestion(normalized);

  if (normalized.includes("average") && normalized.includes("7")) {
    return `The average AQI of the last 7 days is ${history.average_aqi}, which is ${getAQICategory(history.average_aqi).category.toLowerCase()}.`;
  }

  if (normalized.includes("forecast") || normalized.includes("next 7")) {
    const summary = forecast.map(item => `${item.date}: ${Math.round(item.aqi)}`).join(", ");
    return `7-day forecast: ${summary}. You can also ask for one day directly, like 'precautions for ${forecast[0]?.date || "tomorrow"}'.`;
  }

  if (targetDay) {
    return buildDateSpecificAnswer(targetDay, profile, {
      includePrecautions: asksForPrecautions || asksForOutdoorAdvice || !asksForAQI,
      outdoorIntent: asksForOutdoorAdvice
    });
  }

  if (requestedDate) {
    return `I found the date ${requestedDate}, but I can only answer for today and the next 7 forecast days shown on the dashboard. Try one of those dates.`;
  }

  if (normalized.includes("precaution")) {
    return `For your age group ${profile.group_label}, ${getAgeSensitiveNote(profile, current.aqi)} If you send me a date from the next 7 days, I can give date-specific precautions too.`;
  }

  if (normalized.includes("today") || normalized.includes("current")) {
    return `Today's AQI is ${current.aqi} on ${current.date}. ${getAQICategory(current.aqi).category}.`;
  }

  return "Ask about today's AQI, the next 7-day forecast, or a specific date like 2026-04-25, tomorrow, Sunday, or 'precautions for 25 April'.";
}

function buildDateSpecificAnswer(dayItem, profile, options = {}) {
  const roundedAQI = Math.round(dayItem.aqi);
  const category = getAQICategory(dayItem.aqi);
  const dayLabel = dayItem.label || dayItem.date;
  const generalPrecautions = getGeneralPrecautions(dayItem.aqi);
  const ageNote = getAgeSensitiveNote(profile, dayItem.aqi);
  const maskNote = getMaskAdvice(dayItem.aqi);
  const outdoorNote = getOutdoorAdvice(dayItem.aqi);

  if (options.outdoorIntent) {
    return `${dayLabel} (${dayItem.date}) is forecast at AQI ${roundedAQI}, which is ${category.category}. ${outdoorNote} ${maskNote} ${ageNote}`;
  }

  if (options.includePrecautions) {
    return `${dayLabel} (${dayItem.date}) is forecast at AQI ${roundedAQI}, which is ${category.category}. Precautions: ${generalPrecautions.join(" ")} Age note: ${ageNote}`;
  }

  return `${dayLabel} (${dayItem.date}) is forecast at AQI ${roundedAQI}, which is ${category.category}. ${category.message}`;
}

function resolveRequestedDay(question) {
  const candidates = getDayCandidates();
  const normalized = question.toLowerCase();

  if (normalized.includes("day after tomorrow")) {
    return candidates.find(item => item.offset === 2) || null;
  }

  if (normalized.includes("tomorrow")) {
    return candidates.find(item => item.offset === 1) || null;
  }

  if (normalized.includes("today") || normalized.includes("current")) {
    return candidates.find(item => item.offset === 0) || null;
  }

  const relativeMatch = normalized.match(/\bin\s+(\d+)\s+day/);
  if (relativeMatch) {
    const offset = Number(relativeMatch[1]);
    return candidates.find(item => item.offset === offset) || null;
  }

  const isoMatch = normalized.match(/\b(20\d{2}-\d{2}-\d{2})\b/);
  if (isoMatch) {
    return candidates.find(item => item.date === isoMatch[1]) || null;
  }

  const dayMonthMatch = normalized.match(/\b(\d{1,2})[\/\-](\d{1,2})(?:[\/\-](\d{2,4}))?\b/);
  if (dayMonthMatch) {
    const parsed = parseNumericDate(dayMonthMatch[1], dayMonthMatch[2], dayMonthMatch[3]);
    if (parsed) {
      return candidates.find(item => item.date === parsed) || null;
    }
  }

  const monthNameDate = parseMonthNameDate(normalized);
  if (monthNameDate) {
    return candidates.find(item => item.date === monthNameDate) || null;
  }

  const weekdayMatch = candidates.find(item => normalized.includes(item.weekday.toLowerCase()));
  if (weekdayMatch) {
    return weekdayMatch;
  }

  if (/^\s*(20\d{2}-\d{2}-\d{2}|\d{1,2}[\/\-]\d{1,2}(?:[\/\-]\d{2,4})?|[a-z]+\s+\d{1,2}|\d{1,2}\s+[a-z]+)\s*$/.test(normalized)) {
    return monthNameDate || null;
  }

  return null;
}

function extractRequestedDateString(question) {
  const normalized = question.toLowerCase();
  const isoMatch = normalized.match(/\b(20\d{2}-\d{2}-\d{2})\b/);
  if (isoMatch) {
    return isoMatch[1];
  }

  const dayMonthMatch = normalized.match(/\b(\d{1,2})[\/\-](\d{1,2})(?:[\/\-](\d{2,4}))?\b/);
  if (dayMonthMatch) {
    return parseNumericDate(dayMonthMatch[1], dayMonthMatch[2], dayMonthMatch[3]);
  }

  return parseMonthNameDate(normalized);
}

function getDayCandidates() {
  const { current, forecast } = dashboardState.predictions;
  const allDays = [current, ...forecast];

  return allDays.map((item, index) => {
    const date = new Date(`${item.date}T00:00:00`);
    const weekday = date.toLocaleDateString("en-US", { weekday: "long" });
    return {
      ...item,
      offset: index,
      weekday,
      label: getRelativeDayLabel(index, weekday)
    };
  });
}

function getRelativeDayLabel(offset, weekday) {
  if (offset === 0) return "Today";
  if (offset === 1) return "Tomorrow";
  if (offset === 2) return "Day after tomorrow";
  return weekday;
}

function parseNumericDate(dayPart, monthPart, yearPart) {
  const today = new Date();
  const day = Number(dayPart);
  const month = Number(monthPart);
  let year = yearPart ? Number(yearPart) : today.getFullYear();

  if (!day || !month || month > 12 || day > 31) {
    return null;
  }

  if (String(year).length === 2) {
    year += 2000;
  }

  return formatDateParts(year, month, day);
}

function parseMonthNameDate(normalized) {
  const monthMap = {
    january: 1,
    february: 2,
    march: 3,
    april: 4,
    may: 5,
    june: 6,
    july: 7,
    august: 8,
    september: 9,
    october: 10,
    november: 11,
    december: 12
  };

  const patternOne = new RegExp(`\\b(${Object.keys(monthMap).join("|")})\\s+(\\d{1,2})(?:,?\\s+(\\d{4}))?\\b`);
  const patternTwo = new RegExp(`\\b(\\d{1,2})\\s+(${Object.keys(monthMap).join("|")})(?:,?\\s+(\\d{4}))?\\b`);
  const today = new Date();

  let match = normalized.match(patternOne);
  if (match) {
    const month = monthMap[match[1]];
    const day = Number(match[2]);
    const year = match[3] ? Number(match[3]) : today.getFullYear();
    return formatDateParts(year, month, day);
  }

  match = normalized.match(patternTwo);
  if (match) {
    const day = Number(match[1]);
    const month = monthMap[match[2]];
    const year = match[3] ? Number(match[3]) : today.getFullYear();
    return formatDateParts(year, month, day);
  }

  return null;
}

function formatDateParts(year, month, day) {
  const date = new Date(year, month - 1, day);
  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    return null;
  }

  const yyyy = String(year);
  const mm = String(month).padStart(2, "0");
  const dd = String(day).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

function isPrecautionQuestion(normalized) {
  return ["precaution", "safe", "safety", "mask", "care", "protect", "avoid"].some(term => normalized.includes(term));
}

function isAQIQuestion(normalized) {
  return normalized.includes("aqi") || normalized.includes("air quality") || normalized.includes("forecast");
}

function isOutdoorQuestion(normalized) {
  return ["go outside", "outdoor", "walk", "run", "jog", "travel", "exercise", "play outside"].some(term => normalized.includes(term));
}

function getGeneralPrecautions(aqi) {
  if (aqi <= 50) {
    return [
      "Normal outdoor activity is generally fine.",
      "Avoid very dusty roads and stay hydrated."
    ];
  }
  if (aqi <= 100) {
    return [
      "Keep long or intense outdoor activity moderate if you are sensitive.",
      "Prefer routes away from heavy traffic when possible."
    ];
  }
  if (aqi <= 150) {
    return [
      "Reduce long outdoor exposure and heavy exercise.",
      "Use a well-fitted mask if you need to stay outside."
    ];
  }
  if (aqi <= 200) {
    return [
      "Keep outdoor trips short and avoid strenuous activity.",
      "Prefer indoor spaces with cleaner air."
    ];
  }
  if (aqi <= 300) {
    return [
      "Stay indoors as much as possible.",
      "Avoid outdoor exercise and non-essential travel."
    ];
  }
  return [
    "Avoid going outside unless necessary.",
    "Use the cleanest indoor room available and wear a high-quality mask if you must step out."
  ];
}

function getMaskAdvice(aqi) {
  if (aqi <= 100) {
    return "A mask is usually optional unless you are very sensitive or near heavy traffic.";
  }
  if (aqi <= 150) {
    return "A well-fitted mask is a good idea for outdoor exposure.";
  }
  return "Use a good-quality mask for any necessary outdoor trip.";
}

function getOutdoorAdvice(aqi) {
  if (aqi <= 50) {
    return "Outdoor activity is generally fine.";
  }
  if (aqi <= 100) {
    return "Outdoor activity is usually okay, but keep it lighter if symptoms start.";
  }
  if (aqi <= 150) {
    return "Short outdoor activity is better than heavy exercise, especially for sensitive people.";
  }
  if (aqi <= 200) {
    return "Limit outdoor time and avoid running, sports, or heavy exertion.";
  }
  return "It is better to stay indoors and avoid outdoor activity as much as possible.";
}

function getAgeSensitiveNote(profile, aqi) {
  const ageGroup = profile.group_key;

  if (ageGroup === "child") {
    if (aqi <= 100) {
      return "children should keep outdoor play lighter if coughing or throat irritation starts.";
    }
    if (aqi <= 150) {
      return "children should reduce sports and long outdoor play, and move activity indoors when possible.";
    }
    return "children should avoid outdoor sports and long outdoor activity until air quality improves.";
  }

  if (ageGroup === "senior") {
    if (aqi <= 100) {
      return "older adults should keep outdoor exposure shorter and avoid heavy exertion if breathing feels harder.";
    }
    if (aqi <= 150) {
      return "older adults should limit outdoor time, wear a good mask if needed outside, and keep medicines nearby.";
    }
    return "older adults should stay indoors as much as possible and avoid non-essential outdoor trips.";
  }

  if (aqi <= 100) {
    return "adults should reduce intense outdoor exercise if symptoms start.";
  }
  if (aqi <= 150) {
    return "adults should shorten outdoor exercise, use a mask outdoors if needed, and prefer indoor activity.";
  }
  return "adults should keep outdoor exposure short and avoid strenuous activity outside.";
}

function getShortAgeNote(profile, aqi) {
  if (aqi <= 100) {
    return `Age note: ${profile.group_label} should keep exertion moderate.`;
  }
  if (aqi <= 150) {
    return `Age note: ${profile.group_label} should reduce outdoor activity.`;
  }
  return `Age note: ${profile.group_label} should stay mostly indoors.`;
}

function getAQICategory(aqi) {
  if (aqi <= 50) return { category: "Good", message: "Air quality is healthy." };
  if (aqi <= 100) return { category: "Moderate", message: "Air quality is acceptable." };
  if (aqi <= 150) return { category: "Unhealthy for Sensitive Groups", message: "Limit outdoor activity." };
  if (aqi <= 200) return { category: "Unhealthy", message: "Everyone may feel health effects." };
  if (aqi <= 300) return { category: "Very Unhealthy", message: "Health warnings for everyone." };
  return { category: "Hazardous", message: "Avoid going outside." };
}

function getAQIClass(aqi) {
  if (aqi < 100) return "good";
  if (aqi <= 120) return "elevated";
  if (aqi <= 150) return "warning";
  return "danger";
}

function getCardToneClass(aqiClass) {
  return `aqi-card-${aqiClass}`;
}
