const DEFAULT_PLACE = {
  name: "上海，中国",
  latitude: 31.2304,
  longitude: 121.4737,
};

const weatherText = {
  0: ["晴朗", "☀"],
  1: ["大部晴朗", "◐"],
  2: ["局部多云", "☁"],
  3: ["阴天", "☁"],
  45: ["有雾", "≋"],
  48: ["雾凇", "≋"],
  51: ["小毛毛雨", "⋮"],
  53: ["毛毛雨", "⋮"],
  55: ["较强毛毛雨", "⋮"],
  56: ["冻毛毛雨", "⋮"],
  57: ["强冻毛毛雨", "⋮"],
  61: ["小雨", "☂"],
  63: ["中雨", "☂"],
  65: ["大雨", "☂"],
  66: ["冻雨", "☂"],
  67: ["强冻雨", "☂"],
  71: ["小雪", "✳"],
  73: ["中雪", "✳"],
  75: ["大雪", "✳"],
  77: ["雪粒", "✳"],
  80: ["阵雨", "☂"],
  81: ["较强阵雨", "☂"],
  82: ["强阵雨", "☂"],
  85: ["阵雪", "✳"],
  86: ["强阵雪", "✳"],
  95: ["雷雨", "⚡"],
  96: ["雷雨伴冰雹", "⚡"],
  99: ["强雷雨伴冰雹", "⚡"],
};

const els = {
  form: document.querySelector("#searchForm"),
  input: document.querySelector("#cityInput"),
  locate: document.querySelector("#locateButton"),
  placeName: document.querySelector("#placeName"),
  coords: document.querySelector("#coords"),
  updatedAt: document.querySelector("#updatedAt"),
  condition: document.querySelector("#conditionText"),
  temperature: document.querySelector("#temperature"),
  weatherMark: document.querySelector("#weatherMark"),
  apparent: document.querySelector("#apparent"),
  humidity: document.querySelector("#humidity"),
  wind: document.querySelector("#wind"),
  rainChance: document.querySelector("#rainChance"),
  hourly: document.querySelector("#hourlyForecast"),
  daily: document.querySelector("#dailyForecast"),
  timezone: document.querySelector("#timezoneLabel"),
  status: document.querySelector("#status"),
};

let map;
let marker;
let activePlace = DEFAULT_PLACE;

function initMap() {
  map = L.map("map", {
    zoomControl: false,
    worldCopyJump: true,
  }).setView([DEFAULT_PLACE.latitude, DEFAULT_PLACE.longitude], 7);

  L.control.zoom({ position: "bottomright" }).addTo(map);

  L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 19,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
  }).addTo(map);

  marker = L.marker([DEFAULT_PLACE.latitude, DEFAULT_PLACE.longitude], {
    title: DEFAULT_PLACE.name,
  }).addTo(map);

  map.on("click", (event) => {
    const { lat, lng } = event.latlng;
    const place = {
      name: `地图选点`,
      latitude: lat,
      longitude: lng,
    };
    selectPlace(place, { zoom: false });
  });
}

function setStatus(message, tone = "neutral") {
  els.status.textContent = message;
  els.status.dataset.tone = tone;
}

function formatCoord(value) {
  return Number(value).toFixed(4);
}

function round(value) {
  return Math.round(Number(value));
}

function weatherFor(code) {
  return weatherText[code] || ["天气变化", "◌"];
}

function formatHour(value) {
  return new Intl.DateTimeFormat("zh-CN", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date(value));
}

function formatDay(value) {
  return new Intl.DateTimeFormat("zh-CN", {
    weekday: "short",
  }).format(new Date(value));
}

function displayPlace(place) {
  els.placeName.textContent = place.name;
  els.coords.textContent = `${formatCoord(place.latitude)}, ${formatCoord(place.longitude)}`;
}

async function selectPlace(place, options = {}) {
  activePlace = place;
  displayPlace(place);
  marker.setLatLng([place.latitude, place.longitude]);
  marker.bindPopup(place.name);

  if (options.zoom !== false) {
    map.flyTo([place.latitude, place.longitude], options.zoom || 9, { duration: 0.8 });
  }

  await loadWeather(place);
}

async function loadWeather(place) {
  setStatus("正在更新天气...");

  const params = new URLSearchParams({
    latitude: place.latitude,
    longitude: place.longitude,
    current:
      "temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,weather_code,wind_speed_10m",
    hourly: "temperature_2m,precipitation_probability,weather_code",
    daily: "weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max",
    forecast_days: "7",
    timezone: "auto",
  });

  try {
    const response = await fetch(`https://api.open-meteo.com/v1/forecast?${params}`);
    if (!response.ok) throw new Error("天气服务暂时不可用");
    const data = await response.json();
    renderWeather(data);
    setStatus("天气已更新。点击地图即可继续切换位置。", "ok");
  } catch (error) {
    setStatus(error.message || "天气加载失败，请稍后再试。", "error");
  }
}

function renderWeather(data) {
  const current = data.current;
  const [condition, mark] = weatherFor(current.weather_code);
  const now = new Date(current.time);

  els.condition.textContent = condition;
  els.temperature.textContent = round(current.temperature_2m);
  els.weatherMark.textContent = mark;
  els.apparent.textContent = `${round(current.apparent_temperature)}°`;
  els.humidity.textContent = `${round(current.relative_humidity_2m)}%`;
  els.wind.textContent = `${round(current.wind_speed_10m)} km/h`;
  els.rainChance.textContent = `${nearestRainChance(data, now)}%`;
  els.timezone.textContent = data.timezone_abbreviation || data.timezone || "本地时区";
  els.updatedAt.textContent = `更新于 ${formatHour(current.time)}`;

  renderHourly(data.hourly, now);
  renderDaily(data.daily);
}

function nearestRainChance(data, now) {
  const index = data.hourly.time.findIndex((time) => new Date(time) >= now);
  const safeIndex = Math.max(0, index);
  return round(data.hourly.precipitation_probability[safeIndex] ?? 0);
}

function renderHourly(hourly, now) {
  const start = hourly.time.findIndex((time) => new Date(time) >= now);
  const safeStart = Math.max(0, start);
  const items = hourly.time.slice(safeStart, safeStart + 24).map((time, offset) => {
    const index = safeStart + offset;
    const [condition, mark] = weatherFor(hourly.weather_code[index]);
    return `
      <article class="hour-card" title="${condition}">
        <time datetime="${time}">${offset === 0 ? "现在" : formatHour(time)}</time>
        <div class="mini-mark" aria-hidden="true">${mark}</div>
        <div class="hour-temp">${round(hourly.temperature_2m[index])}°</div>
        <div class="rain">${round(hourly.precipitation_probability[index] ?? 0)}%</div>
      </article>
    `;
  });
  els.hourly.innerHTML = items.join("");
}

function renderDaily(daily) {
  const items = daily.time.map((time, index) => {
    const [condition, mark] = weatherFor(daily.weather_code[index]);
    return `
      <article class="day-row">
        <time datetime="${time}">${index === 0 ? "今天" : formatDay(time)}</time>
        <div class="mini-mark" aria-hidden="true">${mark}</div>
        <div class="day-condition">${condition}，降雨 ${round(daily.precipitation_probability_max[index] ?? 0)}%</div>
        <div class="range">${round(daily.temperature_2m_max[index])}° / ${round(daily.temperature_2m_min[index])}°</div>
      </article>
    `;
  });
  els.daily.innerHTML = items.join("");
}

async function searchCity(query) {
  const params = new URLSearchParams({
    name: query,
    count: "1",
    language: "zh",
    format: "json",
  });

  const response = await fetch(`https://geocoding-api.open-meteo.com/v1/search?${params}`);
  if (!response.ok) throw new Error("城市搜索失败");

  const data = await response.json();
  const result = data.results?.[0];
  if (!result) throw new Error("没有找到这个地点");

  const detail = [result.admin1, result.country].filter(Boolean).join("，");
  return {
    name: detail ? `${result.name}，${detail}` : result.name,
    latitude: result.latitude,
    longitude: result.longitude,
  };
}

els.form.addEventListener("submit", async (event) => {
  event.preventDefault();
  const query = els.input.value.trim();
  if (!query) return;

  setStatus("正在搜索地点...");
  try {
    const place = await searchCity(query);
    await selectPlace(place, { zoom: 10 });
    els.input.blur();
  } catch (error) {
    setStatus(error.message || "搜索失败，请换个关键词试试。", "error");
  }
});

els.locate.addEventListener("click", () => {
  if (!navigator.geolocation) {
    setStatus("当前浏览器不支持定位。", "error");
    return;
  }

  setStatus("正在获取当前位置...");
  navigator.geolocation.getCurrentPosition(
    (position) => {
      const { latitude, longitude } = position.coords;
      selectPlace({ name: "我的位置", latitude, longitude }, { zoom: 11 });
    },
    () => setStatus("定位失败，仍可点击地图或搜索城市。", "error"),
    { enableHighAccuracy: true, timeout: 9000 },
  );
});

initMap();
selectPlace(DEFAULT_PLACE, { zoom: false });
