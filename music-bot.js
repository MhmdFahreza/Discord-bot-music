require("dotenv").config({ quiet: true });

const { spawn } = require("child_process");
const ffmpegPath = require("ffmpeg-static");
const fs = require("fs");
const path = require("path");
const cron = require("node-cron");
const icy = require("icy");

const {
  Client,
  GatewayIntentBits,
  ActionRowBuilder,
  StringSelectMenuBuilder,
  EmbedBuilder,
  ButtonBuilder,
  ButtonStyle,
  ComponentType,
  InteractionCollector,
} = require("discord.js");

const {
  joinVoiceChannel,
  createAudioPlayer,
  createAudioResource,
  AudioPlayerStatus,
  getVoiceConnection,
  NoSubscriberBehavior,
  StreamType,
} = require("@discordjs/voice");

const client = new Client({
  intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildVoiceStates],
});

const player = createAudioPlayer({
  behaviors: {
    noSubscriber: NoSubscriberBehavior.Play,
  },
});

let currentFFmpegProcess = null;
let currentGenre = null;
let currentVoiceChannel = null;
let currentStationUrl = null;
let currentStation = null;
let currentSong = null; // { artist, title }
let metadataConnection = null;

const RADIO_API_SERVERS = [
  "https://de1.api.radio-browser.info",
  "https://de2.api.radio-browser.info",
  "https://nl1.api.radio-browser.info",
  "https://api.radio-browser.info"   
];

const USER_AGENT = "ZicksMusicBot/1.0";

const NEWS_BLACKLIST_TAGS = [
  "news",
  "talk",
  "speech",
  "politics",
  "podcast",
  "information",
  "talk radio",
  "news talk",
  "all news",
  "sports talk",
  "comedy talk",
  "public radio",
  "talk show",
  "infotainment",
  "current affairs",
  "berita",
  "warta",
];

const NEWS_BLACKLIST_NAME_KEYWORDS = [
  "news",
  "berita",
  "warta",
  "talk",
  "talkback",
  "radio news",
  "all news",
  "info radio",
  "sport talk",
];

function isNewsStation(station) {
  const tags = (station.tags || "").toLowerCase();
  const name = (station.name || "").toLowerCase();
  const tagBlacklisted = NEWS_BLACKLIST_TAGS.some((t) => tags.includes(t));
  const nameBlacklisted = NEWS_BLACKLIST_NAME_KEYWORDS.some((kw) =>
    name.includes(kw),
  );
  return tagBlacklisted || nameBlacklisted;
}

const COUNTRY_PRESETS = {
  indonesia: "ID",
  indo: "ID",
  id: "ID",
  philippines: "PH",
  philippine: "PH",
  filipino: "PH",
  ph: "PH",
  usa: "US",
  us: "US",
  america: "US",
  uk: "GB",
  gb: "GB",
  japan: "JP",
  jp: "JP",
  korea: "KR",
  kr: "KR",
  brazil: "BR",
  brasil: "BR",
  br: "BR",
  mexico: "MX",
  mx: "MX",
  france: "FR",
  fr: "FR",
  germany: "DE",
  de: "DE",
  india: "IN",
  in: "IN",
};

const GENRE_SUGGESTIONS = [
  "pop",
  "pop hits",
  "top 40",
  "charts",
  "mainstream",
  "rap",
  "hiphop",
  "rnb",
  "trap",
  "drill",
  "phonk",
  "us rap",
  "west coast",
  "east coast",
  "rock",
  "metal",
  "punk",
  "grunge",
  "indie",
  "alternative",
  "classic rock",
  "hard rock",
  "heavy metal",
  "death metal",
  "post rock",
  "edm",
  "dance",
  "electronic",
  "house",
  "trance",
  "techno",
  "dubstep",
  "drum and bass",
  "dnb",
  "synthwave",
  "vaporwave",
  "ambient",
  "edm house",
  "edm trance",
  "edm techno",
  "edm dubstep",
  "lofi",
  "chill",
  "chillout",
  "sleep",
  "study",
  "meditation",
  "acoustic",
  "folk",
  "jazz",
  "blues",
  "soul",
  "classical",
  "orchestra",
  "gospel",
  "swing",
  "funk",
  "reggae",
  "reggaeton",
  "latin",
  "salsa",
  "bachata",
  "afrobeat",
  "afropop",
  "bossa nova",
  "samba",
  "flamenco",
  "country",
  "bluegrass",
  "kpop",
  "kpop hits",
  "kpop 24 7",
  "jpop",
  "anime",
  "j-rock",
  "indo",
  "pop indo",
  "indo galau",
  "indo old",
  "indo hits",
  "indo rock",
  "indo rap",
  "indo rnb",
  "dangdut",
  "dangdut koplo",
  "keroncong",
  "ph pop",
  "ph rap",
  "ph hits",
  "ph rnb",
  "ph rock",
  "opm",
  "uk pop",
  "uk rock",
  "japan pop",
  "korea pop",
  "brazil pop",
  "latin pop",
  "french pop",
];

const GENRE_PRESETS = {
  pop: { tag: "pop" },
  "pop hits": { tag: "pop" },
  "top 40": { tag: "top 40" },
  charts: { tag: "charts" },
  mainstream: { tag: "mainstream" },
  rap: { tag: "rap" },
  hiphop: { tag: "hip hop" },
  "hip hop": { tag: "hip hop" },
  rnb: { tag: "rnb" },
  "r&b": { tag: "rnb" },
  trap: { tag: "trap" },
  drill: { tag: "drill" },
  phonk: { tag: "phonk" },
  "us rap": { countrycode: "US", tag: "rap" },
  "west coast": { countrycode: "US", tag: "west coast" },
  "east coast": { countrycode: "US", tag: "east coast" },
  rock: { tag: "rock" },
  metal: { tag: "metal" },
  punk: { tag: "punk" },
  grunge: { tag: "grunge" },
  indie: { tag: "indie" },
  alternative: { tag: "alternative" },
  "classic rock": { tag: "classic rock" },
  "hard rock": { tag: "hard rock" },
  "heavy metal": { tag: "heavy metal" },
  "death metal": { tag: "death metal" },
  "post rock": { tag: "post rock" },
  edm: { tag: "edm" },
  electronic: { tag: "electronic" },
  dance: { tag: "dance" },
  house: { tag: "house" },
  trance: { tag: "trance" },
  techno: { tag: "techno" },
  dubstep: { tag: "dubstep" },
  "drum and bass": { tag: "drum and bass" },
  dnb: { tag: "drum and bass" },
  synthwave: { tag: "synthwave" },
  vaporwave: { tag: "vaporwave" },
  ambient: { tag: "ambient" },
  "edm house": { tag: "house" },
  "edm trance": { tag: "trance" },
  "edm techno": { tag: "techno" },
  "edm dubstep": { tag: "dubstep" },
  lofi: { tag: "lofi" },
  chill: { tag: "chillout" },
  chillout: { tag: "chillout" },
  sleep: { tag: "sleep" },
  study: { tag: "study" },
  meditation: { tag: "meditation" },
  acoustic: { tag: "acoustic" },
  folk: { tag: "folk" },
  jazz: { tag: "jazz" },
  blues: { tag: "blues" },
  soul: { tag: "soul" },
  classical: { tag: "classical" },
  orchestra: { tag: "orchestra" },
  gospel: { tag: "gospel" },
  swing: { tag: "swing" },
  funk: { tag: "funk" },
  reggae: { tag: "reggae" },
  reggaeton: { tag: "reggaeton" },
  latin: { tag: "latin" },
  salsa: { tag: "salsa" },
  bachata: { tag: "bachata" },
  afrobeat: { tag: "afrobeat" },
  afropop: { tag: "afropop" },
  "bossa nova": { tag: "bossa nova" },
  samba: { tag: "samba" },
  flamenco: { tag: "flamenco" },
  country: { tag: "country" },
  bluegrass: { tag: "bluegrass" },
  kpop: { tag: "kpop" },
  "kpop hits": { tag: "kpop" },
  "kpop 24 7": { tag: "kpop" },
  "k-pop": { tag: "kpop" },
  "korea pop": { countrycode: "KR", tag: "pop" },
  jpop: { tag: "jpop" },
  "j-pop": { tag: "jpop" },
  "j-rock": { tag: "j-rock" },
  anime: { tag: "anime" },
  "japan pop": { countrycode: "JP", tag: "pop" },
  indo: { countrycode: "ID" },
  indonesia: { countrycode: "ID" },
  "indo music": { countrycode: "ID" },
  "musik indo": { countrycode: "ID" },
  "pop indo": { countrycode: "ID", tag: "pop" },
  "indo pop": { countrycode: "ID", tag: "pop" },
  "indo hits": { countrycode: "ID", tag: "hits" },
  "lagu indo": { countrycode: "ID" },
  "indo galau": { countrycode: "ID", tag: "love" },
  "lagu galau": { countrycode: "ID", tag: "love" },
  "indo old": { countrycode: "ID", tag: "oldies" },
  "lagu old": { countrycode: "ID", tag: "oldies" },
  "indo rock": { countrycode: "ID", tag: "rock" },
  "indo rap": { countrycode: "ID", tag: "rap" },
  "indo rnb": { countrycode: "ID", tag: "rnb" },
  dangdut: { countrycode: "ID", tag: "dangdut" },
  "dangdut koplo": { countrycode: "ID", tag: "dangdut" },
  keroncong: { countrycode: "ID", tag: "keroncong" },
  philippines: { countrycode: "PH" },
  filipino: { countrycode: "PH" },
  "ph hits": { countrycode: "PH", tag: "hits" },
  "ph pop": { countrycode: "PH", tag: "pop" },
  "ph rap": { countrycode: "PH", tag: "rap" },
  "ph rnb": { countrycode: "PH", tag: "rnb" },
  "ph rock": { countrycode: "PH", tag: "rock" },
  opm: { countrycode: "PH", tag: "opm" },
  "us pop": { countrycode: "US", tag: "pop" },
  "uk pop": { countrycode: "GB", tag: "pop" },
  "uk rock": { countrycode: "GB", tag: "rock" },
  "brazil pop": { countrycode: "BR", tag: "pop" },
  "latin pop": { tag: "latin pop" },
  "french pop": { countrycode: "FR", tag: "pop" },
};

const KPOP_FALLBACK_TAGS = ["kpop", "k-pop", "korean pop", "korea"];

const DATA_DIR = path.join(__dirname, "guild-data");
if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR);

function getGuildFilePath(guildId) {
  return path.join(DATA_DIR, `${guildId}.json`);
}

function loadGuildData(guildId) {
  const file = getGuildFilePath(guildId);
  if (!fs.existsSync(file)) {
    return {
      favorites: [],
      history: [],
      stats: { totalPlayTime: 0, genrePlays: {} },
      volume: 100,
      eq: "flat",
      autoplay: false,
      schedules: [],
      queue: [],
    };
  }
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {
    return {
      favorites: [],
      history: [],
      stats: { totalPlayTime: 0, genrePlays: {} },
      volume: 100,
      eq: "flat",
      autoplay: false,
      schedules: [],
      queue: [],
    };
  }
}

function saveGuildData(guildId, data) {
  fs.writeFileSync(getGuildFilePath(guildId), JSON.stringify(data, null, 2));
}

const scheduledJobs = new Map();

function startSchedule(guildId, genre, hourMinute, voiceChannelId) {
  const [hour, minute] = hourMinute.split(":").map(Number);
  const cronExpression = `0 ${minute} ${hour} * * *`;

  if (scheduledJobs.has(guildId)) {
    scheduledJobs.get(guildId).cronJob.stop();
    scheduledJobs.delete(guildId);
  }

  const job = cron.schedule(
    cronExpression,
    async () => {
      try {
        console.log(
          `[Schedule] Memulai radio ${genre} di guild ${guildId} pada ${hourMinute}`,
        );
        const guild = client.guilds.cache.get(guildId);
        if (!guild) return;
        const channel = guild.channels.cache.get(voiceChannelId);
        if (!channel || channel.type !== 2) return;
        await playRadioInternal(guildId, genre, voiceChannelId);
      } catch (err) {
        console.error(`[Schedule] Error di guild ${guildId}:`, err);
      }
    },
    {
      scheduled: true,
      timezone: "Asia/Jakarta",
    },
  );

  scheduledJobs.set(guildId, {
    cronJob: job,
    schedulerData: { genre, hourMinute, voiceChannelId },
  });
}

function stopSchedule(guildId) {
  if (scheduledJobs.has(guildId)) {
    scheduledJobs.get(guildId).cronJob.stop();
    scheduledJobs.delete(guildId);
  }
}

function loadAllSchedules() {
  if (!fs.existsSync(DATA_DIR)) return;
  const files = fs.readdirSync(DATA_DIR);
  for (const file of files) {
    if (!file.endsWith(".json")) continue;
    const guildId = file.replace(".json", "");
    const data = loadGuildData(guildId);
    if (data.schedules && data.schedules.length > 0) {
      const last = data.schedules[data.schedules.length - 1];
      if (last && last.genre && last.hourMinute && last.voiceChannelId) {
        startSchedule(
          guildId,
          last.genre,
          last.hourMinute,
          last.voiceChannelId,
        );
      }
    }
  }
}

function startMetadataListener(streamUrl) {
  stopMetadataListener();
  currentSong = null;

  if (!streamUrl.startsWith("http")) return;

  icy.get(streamUrl, (res) => {
    res.on("metadata", (metadata) => {
      const icyMetadata = icy.parse(metadata);
      if (icyMetadata && icyMetadata.StreamTitle) {
        const streamTitle = icyMetadata.StreamTitle.trim();
        if (streamTitle.length > 3 && streamTitle.includes(" - ")) {
          const [artist, ...titleParts] = streamTitle.split(" - ");
          currentSong = {
            artist: artist.trim(),
            title: titleParts.join(" - ").trim(),
          };
          console.log(
            `Metadata lagu: ${currentSong.artist} - ${currentSong.title}`,
          );
        }
      }
    });

    res.resume();
    metadataConnection = res;
  }).on("error", (err) => {
    console.error("Gagal koneksi metadata:", err.message);
    metadataConnection = null;
  });
}

function stopMetadataListener() {
  if (metadataConnection) {
    try {
      metadataConnection.destroy();
    } catch {}
    metadataConnection = null;
  }
}

async function playRadioInternal(guildId, query, voiceChannelId) {
  const data = loadGuildData(guildId);
  const voiceChannel = client.channels.cache.get(voiceChannelId);
  if (!voiceChannel || voiceChannel.type !== 2) return false;

  let streamUrl;
  let title = query;

  if (isUrl(query)) {
    streamUrl = query;
  } else {
    const station = await searchRadioStation(query, null);
    if (!station) return false;
    streamUrl = station.url_resolved || station.url;
    title = station.name || query;
    currentStation = station;
  }

  stopCurrentFFmpeg();
  currentStationUrl = streamUrl;
  currentGenre = query;
  currentVoiceChannel = voiceChannel;
  currentSong = null;

  addToHistory(guildId, title, query);
  incrementGenrePlay(guildId, query);

  const connection = joinVoiceChannel({
    channelId: voiceChannel.id,
    guildId,
    adapterCreator: voiceChannel.guild.voiceAdapterCreator,
    selfDeaf: false,
  });

  const volume = data.volume;
  const eq = data.eq;
  const audioStream = createFFmpegAudioStream(streamUrl, volume, eq);
  const resource = createAudioResource(audioStream, {
    inputType: StreamType.Raw,
  });
  connection.subscribe(player);
  player.play(resource);

  startMetadataListener(streamUrl);
  return true;
}

function isUrl(text) {
  try {
    new URL(text);
    return true;
  } catch {
    return false;
  }
}

function normalizeQuery(query) {
  return query.toLowerCase().trim();
}

function randomFromArray(items) {
  return items[Math.floor(Math.random() * items.length)];
}

async function isStreamReachable(streamUrl) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);

  try {
    const response = await fetch(streamUrl, {
      method: "GET",
      headers: {
        "User-Agent": USER_AGENT,
        Accept: "*/*",
        Range: "bytes=0-1",
      },
      signal: controller.signal,
    });

    if (response.body) {
      await response.body.cancel().catch(() => {});
    }

    return response.ok || response.status === 206;
  } catch (error) {
    return false;
  } finally {
    clearTimeout(timeout);
  }
}

function isBlockedStreamUrl(streamUrl) {
  try {
    const host = new URL(streamUrl).hostname.toLowerCase();
    const blockedHosts = ["radiolive.sbs.co.kr"];
    return blockedHosts.some((blocked) => host.includes(blocked));
  } catch {
    return true;
  }
}

function getStationStreamUrl(station) {
  return station.url_resolved || station.url || "";
}

function isStationBasicallyPlayable(station) {
  const streamUrl = getStationStreamUrl(station);
  return (
    streamUrl &&
    station.lastcheckok === 1 &&
    Number(station.bitrate || 0) >= 32 &&
    !isNewsStation(station) &&
    !isBlockedStreamUrl(streamUrl)
  );
}

async function getReachableStations(stations, wanted = 10, maxCheck = 60) {
  const seenUrls = new Set();
  const candidates = [];

  for (const station of stations) {
    const streamUrl = getStationStreamUrl(station);
    if (!isStationBasicallyPlayable(station)) continue;
    if (seenUrls.has(streamUrl)) continue;
    seenUrls.add(streamUrl);
    candidates.push(station);
    if (candidates.length >= maxCheck) break;
  }

  const checked = await Promise.all(
    candidates.map(async (station) => {
      const streamUrl = getStationStreamUrl(station);
      const reachable = await isStreamReachable(streamUrl);
      if (!reachable) {
        console.log(
          `[SKIP] Stream tidak bisa diakses: ${station.name} - ${streamUrl}`,
        );
        return null;
      }
      return station;
    }),
  );

  return checked.filter(Boolean).slice(0, wanted);
}

async function radioApiGet(path, params = {}) {
  let lastError = null;
  for (const server of RADIO_API_SERVERS) {
    try {
      const url = new URL(path, server);
      for (const [key, value] of Object.entries(params)) {
        if (value !== undefined && value !== null && value !== "") {
          url.searchParams.set(key, String(value));
        }
      }
      const response = await fetch(url, {
        headers: {
          "User-Agent": USER_AGENT,
          Accept: "application/json",
        },
      });
      if (!response.ok) {
        throw new Error(`Radio Browser API HTTP ${response.status}`);
      }
      return await response.json();
    } catch (error) {
      lastError = error;
      console.error(
        `Gagal akses Radio Browser server ${server}:`,
        error.message,
      );
    }
  }
  throw lastError || new Error("Semua server Radio Browser gagal diakses.");
}

function getSmartPreset(query) {
  const normalized = normalizeQuery(query);
  if (GENRE_PRESETS[normalized]) return GENRE_PRESETS[normalized];
  const words = normalized.split(/\s+/);
  const countryWord = words.find((word) => COUNTRY_PRESETS[word]);
  const countrycode = countryWord ? COUNTRY_PRESETS[countryWord] : null;
  const genreWords = words.filter((word) => !COUNTRY_PRESETS[word]);
  const tag = genreWords.join(" ").trim();
  if (countrycode && tag) return { countrycode, tag };
  if (countrycode) return { countrycode };
  return { tag: normalized };
}

function getSearchAttempts(query) {
  const preset = getSmartPreset(query);
  const normalized = normalizeQuery(query);
  const baseParams = {
    hidebroken: "true",
    limit: "50",
    order: "clickcount",
    reverse: "true",
  };
  const attempts = [];
  const isKpop = [
    "kpop",
    "k-pop",
    "kpop hits",
    "kpop 24 7",
    "korea pop",
  ].includes(normalized);
  if (isKpop) {
    for (const kTag of KPOP_FALLBACK_TAGS) {
      attempts.push({ ...baseParams, tag: kTag });
    }
    attempts.push({ ...baseParams, countrycode: "KR", tag: "pop" });
    attempts.push({ ...baseParams, countrycode: "KR" });
    return attempts;
  }
  if (preset.countrycode && preset.tag) {
    attempts.push({
      ...baseParams,
      countrycode: preset.countrycode,
      tag: preset.tag,
    });
  }
  if (preset.countrycode) {
    attempts.push({ ...baseParams, countrycode: preset.countrycode });
  }
  if (preset.tag) {
    attempts.push({ ...baseParams, tag: preset.tag });
    attempts.push({ ...baseParams, name: preset.tag });
  }
  return attempts;
}

async function searchRadioStation(query, excludeStationId = null) {
  const attempts = getSearchAttempts(query);

  for (const params of attempts) {
    const stations = await radioApiGet("/json/stations/search", params);

    if (!Array.isArray(stations) || stations.length === 0) continue;

    const playableStations = stations.filter((station) => {
      const streamUrl = station.url_resolved || station.url;
      return (
        streamUrl &&
        station.lastcheckok === 1 &&
        station.bitrate >= 32 &&
        station.stationuuid !== excludeStationId &&
        !isNewsStation(station) &&
        !isBlockedStreamUrl(streamUrl)
      );
    });

    if (playableStations.length > 0) {
      const candidates = playableStations
        .slice(0, 25)
        .sort(() => Math.random() - 0.5);

      for (const station of candidates) {
        const streamUrl = station.url_resolved || station.url;
        const reachable = await isStreamReachable(streamUrl);

        if (reachable) {
          return station;
        }

        console.log(
          `[SKIP] Stream tidak bisa diakses / 403: ${station.name} - ${streamUrl}`,
        );
      }
    }
  }

  return null;
}

function stopCurrentFFmpeg() {
  if (currentFFmpegProcess) {
    currentFFmpegProcess.kill("SIGTERM");
    currentFFmpegProcess = null;
  }
  stopMetadataListener();
}

function createFFmpegAudioStream(inputUrl, volume = 100, eq = "flat") {
  stopCurrentFFmpeg();

  const args = [
    "-reconnect",
    "1",
    "-reconnect_streamed",
    "1",
    "-reconnect_delay_max",
    "5",
    "-reconnect_on_network_error",
    "1",
    "-user_agent",
    USER_AGENT,
    "-headers",
    "Accept: */*\r\nIcy-MetaData: 1\r\n",
    "-i",
    inputUrl,
    "-analyzeduration",
    "0",
    "-loglevel",
    "warning",
  ];

  const filters = [];
  if (eq === "bass") {
    filters.push("equalizer=f=80:width_type=o:width=2:g=6");
  } else if (eq === "treble") {
    filters.push("equalizer=f=10000:width_type=o:width=2:g=6");
  }

  if (volume !== 100) {
    const volFactor = volume / 100;
    filters.push(`volume=${volFactor}`);
  }

  if (filters.length > 0) {
    args.push("-af", filters.join(","));
  }

  args.push("-f", "s16le", "-ar", "48000", "-ac", "2", "pipe:1");

  const ffmpeg = spawn(ffmpegPath, args);
  currentFFmpegProcess = ffmpeg;

  ffmpeg.stdout.on("error", (error) => {
    const ignoredErrors = ["EPIPE", "ERR_STREAM_PREMATURE_CLOSE"];
    if (!ignoredErrors.includes(error.code)) {
      console.error("FFmpeg stdout error:", error);
    }
  });

  ffmpeg.stderr.on("data", (data) => {
    const text = data.toString();
    const ignoredMessages = [
      "Error submitting a packet to the muxer",
      "Error muxing a packet",
      "Error writing trailer",
      "Error closing file",
      "Immediate exit requested",
    ];
    if (ignoredMessages.some((msg) => text.includes(msg))) {
      return;
    }
    console.error(`FFmpeg: ${text}`);
  });

  ffmpeg.on("error", (error) => console.error("FFmpeg error:", error));

  ffmpeg.on("close", (code, signal) => {
    if (signal) {
      console.log(`FFmpeg dihentikan oleh signal: ${signal}`);
    } else {
      console.log(`FFmpeg selesai dengan code: ${code}`);
    }
    currentFFmpegProcess = null;
  });

  return ffmpeg.stdout;
}

function addToHistory(guildId, stationName, genre) {
  const data = loadGuildData(guildId);
  data.history.push({
    time: new Date().toISOString(),
    station: stationName,
    genre,
  });
  if (data.history.length > 50) data.history.shift();
  saveGuildData(guildId, data);
}

let playStartTime = null;
function incrementGenrePlay(guildId, genre) {
  const data = loadGuildData(guildId);
  if (playStartTime) {
    const duration = (Date.now() - playStartTime) / 1000;
    data.stats.totalPlayTime += duration;
    playStartTime = null;
  }
  data.stats.genrePlays[genre] = (data.stats.genrePlays[genre] || 0) + 1;
  saveGuildData(guildId, data);
  playStartTime = Date.now();
}

function endPlaySession(guildId) {
  if (!playStartTime) return;
  const duration = (Date.now() - playStartTime) / 1000;
  const data = loadGuildData(guildId);
  data.stats.totalPlayTime += duration;
  playStartTime = null;
  saveGuildData(guildId, data);
}

async function getTopSongs(countryCode = "id", limit = 10) {
  const url = `https://itunes.apple.com/${countryCode}/rss/topsongs/limit=${limit}/json`;
  const response = await fetch(url);
  if (!response.ok)
    throw new Error(`Gagal ambil top songs: HTTP ${response.status}`);
  const data = await response.json();
  const entries = data.feed?.entry || [];
  return entries.map((entry, index) => ({
    rank: index + 1,
    title: entry["im:name"]?.label || "Unknown Title",
    artist: entry["im:artist"]?.label || "Unknown Artist",
    link: entry.link?.attributes?.href || "",
  }));
}

async function fetchLyrics(artist, title) {
  const params = new URLSearchParams({
    artist_name: artist,
    track_name: title,
  });
  const url = `https://lrclib.net/api/search?${params}`;
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const json = await res.json();
    if (Array.isArray(json) && json.length > 0) {
      const { syncedLyrics, plainLyrics } = json[0];
      return syncedLyrics || plainLyrics || null;
    }
    return null;
  } catch (err) {
    console.error("Gagal fetch lirik:", err);
    return null;
  }
}

async function playRadio(
  interaction,
  query,
  voiceChannel,
  excludeStationId = null,
) {
  const data = loadGuildData(interaction.guild.id);
  let streamUrl;
  let title;
  let stationInfo = "";

  if (isUrl(query)) {
    streamUrl = query;
    title = query;
  } else {
    const station = await searchRadioStation(query, excludeStationId);
    if (!station) {
      return interaction.editReply(
        `Radio untuk genre **${query}** tidak ditemukan. Coba \`/genres\` untuk lihat daftar genre.`,
      );
    }
    streamUrl = station.url_resolved || station.url;
    title = station.name || query;

    const country = station.country ? ` | ${station.country}` : "";
    const codec = station.codec ? ` | ${station.codec}` : "";
    const bitrate = station.bitrate ? ` | ${station.bitrate}kbps` : "";
    const tags = station.tags ? `\nTags: ${station.tags}` : "";
    stationInfo = `${country}${codec}${bitrate}${tags}`;

    currentStation = station;
  }

  stopCurrentFFmpeg();
  currentStationUrl = streamUrl;
  currentGenre = query;
  currentVoiceChannel = voiceChannel;
  currentSong = null;

  addToHistory(interaction.guild.id, title, query);
  incrementGenrePlay(interaction.guild.id, query);

  const connection = joinVoiceChannel({
    channelId: voiceChannel.id,
    guildId: interaction.guild.id,
    adapterCreator: interaction.guild.voiceAdapterCreator,
    selfDeaf: false,
  });

  const volume = data.volume;
  const eq = data.eq;
  const audioStream = createFFmpegAudioStream(streamUrl, volume, eq);
  const resource = createAudioResource(audioStream, {
    inputType: StreamType.Raw,
  });

  connection.subscribe(player);
  player.play(resource);

  startMetadataListener(streamUrl);

  return interaction.editReply(
    `Sekarang memutar radio: **${title}**${stationInfo}`,
  );
}

async function playStation(
  interaction,
  station,
  voiceChannel,
  genreLabel = "trending",
) {
  const data = loadGuildData(interaction.guild.id);
  const streamUrl = getStationStreamUrl(station);

  if (!streamUrl) {
    return interaction.editReply({
      content: "URL stream station tidak tersedia.",
      components: [],
    });
  }

  const reachable = await isStreamReachable(streamUrl);
  if (!reachable) {
    return interaction.editReply({
      content:
        "Station ini tidak bisa diakses saat ini. Coba pilih station lain.",
      components: [],
    });
  }

  const title = station.name || "Unknown Station";
  const country = station.country ? ` | ${station.country}` : "";
  const codec = station.codec ? ` | ${station.codec}` : "";
  const bitrate = station.bitrate ? ` | ${station.bitrate}kbps` : "";
  const tags = station.tags ? `\nTags: ${station.tags}` : "";
  const stationInfo = `${country}${codec}${bitrate}${tags}`;

  stopCurrentFFmpeg();
  currentStation = station;
  currentStationUrl = streamUrl;
  currentGenre = genreLabel;
  currentVoiceChannel = voiceChannel;
  currentSong = null;

  addToHistory(interaction.guild.id, title, genreLabel);
  incrementGenrePlay(interaction.guild.id, genreLabel);

  const connection = joinVoiceChannel({
    channelId: voiceChannel.id,
    guildId: interaction.guild.id,
    adapterCreator: interaction.guild.voiceAdapterCreator,
    selfDeaf: false,
  });

  const audioStream = createFFmpegAudioStream(streamUrl, data.volume, data.eq);
  const resource = createAudioResource(audioStream, {
    inputType: StreamType.Raw,
  });

  connection.subscribe(player);
  player.play(resource);

  startMetadataListener(streamUrl);

  return interaction.editReply({
    content: `Sekarang memutar radio: **${title}**${stationInfo}`,
    components: [],
  });
}

// ─── Interaction Handler ──────────────────────────────────────────────────────
client.on("interactionCreate", async (interaction) => {
  if (interaction.isAutocomplete()) {
    if (
      interaction.commandName === "music" ||
      interaction.commandName === "queue"
    ) {
      const focused = interaction.options.getFocused().toLowerCase();
      const filtered = GENRE_SUGGESTIONS.filter((g) => g.includes(focused))
        .slice(0, 25)
        .map((g) => ({ name: g, value: g }));
      return interaction.respond(filtered);
    }
    if (
      interaction.commandName === "favorite" &&
      interaction.options.getSubcommand() === "add"
    ) {
      const focused = interaction.options.getFocused().toLowerCase();
      const suggestions = GENRE_SUGGESTIONS.filter((g) => g.includes(focused))
        .slice(0, 25)
        .map((g) => ({ name: g, value: g }));
      return interaction.respond(suggestions);
    }
    if (interaction.commandName === "schedule") {
      const focused = interaction.options.getFocused().toLowerCase();
      const filtered = GENRE_SUGGESTIONS.filter((g) => g.includes(focused))
        .slice(0, 25)
        .map((g) => ({ name: g, value: g }));
      return interaction.respond(filtered);
    }
    return;
  }

  if (!interaction.isChatInputCommand()) return;

  if (interaction.commandName === "genres") {
    return interaction.reply(
      [
        "**Daftar genre yang bisa diputar:**",
        "",
        "🎧 **Pop & Mainstream:** `pop`, `pop hits`, `top 40`, `charts`",
        "🎤 **Hip Hop / Rap:** `rap`, `hiphop`, `rnb`, `trap`, `drill`, `phonk`, `us rap`",
        "🎸 **Rock & Alternatif:** `rock`, `metal`, `punk`, `grunge`, `indie`, `alternative`, `classic rock`, `hard rock`, `heavy metal`",
        "🎛️ **Electronic:** `edm`, `house`, `trance`, `techno`, `dubstep`, `drum and bass`, `dnb`, `synthwave`, `vaporwave`, `ambient`",
        "🌙 **Chill / Fokus:** `lofi`, `chill`, `sleep`, `study`, `meditation`, `acoustic`, `folk`",
        "🎷 **Jazz & Klasik:** `jazz`, `blues`, `soul`, `classical`, `orchestra`, `gospel`, `swing`, `funk`",
        "🌴 **Reggae & World:** `reggae`, `reggaeton`, `latin`, `salsa`, `bachata`, `afrobeat`, `bossa nova`, `samba`",
        "🤠 **Country:** `country`, `bluegrass`",
        "🇰🇷 **K-Pop:** `kpop`, `kpop hits`, `kpop 24 7`, `korea pop`",
        "🇯🇵 **J-Pop & Anime:** `jpop`, `anime`, `j-rock`, `japan pop`",
        "🇮🇩 **Indonesia:** `indo`, `pop indo`, `indo hits`, `indo galau`, `indo old`, `indo rock`, `indo rap`, `dangdut`, `dangdut koplo`, `keroncong`",
        "🇵🇭 **Philippines:** `ph pop`, `ph rap`, `ph hits`, `ph rnb`, `ph rock`, `opm`",
        "🌍 **Negara lain:** `us pop`, `uk pop`, `uk rock`, `brazil pop`, `latin pop`, `french pop`",
        "",
        "**Contoh:**",
        "`/music genre: kpop`",
        "`/music genre: indo galau`",
        "`/music genre: phonk`",
        "`/music genre: synthwave`",
        "`/music genre: opm`",
      ].join("\n"),
    );
  }

  if (interaction.commandName === "popular") {
    await interaction.deferReply();
    const region = interaction.options.getString("region") || "id";
    try {
      const songs = await getTopSongs(region, 5);
      const topList = songs
        .map((song) => `${song.rank}. **${song.title}** — ${song.artist}`)
        .join("\n");
      return interaction.editReply(
        [
          "**Genre populer yang enak dicoba:**",
          "",
          "🔥 `pop` — radio pop umum",
          "🔥 `kpop` / `kpop hits` — Korean pop 24/7",
          "🔥 `indo hits` — radio Indonesia populer",
          "🔥 `indo galau` — lagu Indonesia mellow",
          "🔥 `trap` / `phonk` — hip hop modern",
          "🔥 `edm house` / `synthwave` — electronic",
          "🔥 `ph pop` / `opm` — musik Philippines",
          "🔥 `lofi` — santai/background",
          "",
          `**Top lagu sekarang (${region.toUpperCase()}):**`,
          topList,
          "",
          "**Contoh pakai:**",
          `\`/music genre: kpop hits\``,
          `\`/music genre: phonk\``,
          `\`/topsongs region: ${region}\``,
          "",
          "Catatan: top lagu ini hanya info chart, bukan full playback.",
        ].join("\n"),
      );
    } catch (error) {
      console.error("Error /popular:", error);
      return interaction.editReply(
        "Gagal mengambil top lagu saat ini. Coba lagi nanti.",
      );
    }
  }

  if (interaction.commandName === "topsongs") {
    await interaction.deferReply();
    const region = interaction.options.getString("region") || "id";
    try {
      const songs = await getTopSongs(region, 10);
      if (songs.length === 0)
        return interaction.editReply("Top songs tidak ditemukan.");
      const list = songs
        .map((song) => `${song.rank}. **${song.title}** — ${song.artist}`)
        .join("\n");
      return interaction.editReply(
        `**Top lagu sekarang (${region.toUpperCase()}):**\n${list}\n\nCatatan: ini info chart, bukan full playback.`,
      );
    } catch (error) {
      console.error("Error /topsongs:", error);
      return interaction.editReply("Gagal mengambil top songs saat ini.");
    }
  }

  if (interaction.commandName === "music") {
    await interaction.deferReply();
    const genreInput = interaction.options.getString("genre");
    if (!genreInput)
      return interaction.editReply(
        "Genre belum diisi. Coba pakai `/genres` untuk melihat daftar genre.",
      );
    const query = genreInput.trim();
    const voiceChannel = interaction.member.voice.channel;
    if (!voiceChannel)
      return interaction.editReply("Kamu harus masuk voice channel dulu.");
    try {
      return await playRadio(interaction, query, voiceChannel);
    } catch (error) {
      console.error("Error saat memutar radio:", error);
      return interaction.editReply(
        "Terjadi error saat memutar radio. Cek terminal untuk detail error.",
      );
    }
  }

  if (interaction.commandName === "next") {
    await interaction.deferReply();
    const voiceChannel =
      interaction.member.voice.channel || currentVoiceChannel;
    if (!voiceChannel)
      return interaction.editReply("Kamu harus masuk voice channel dulu.");

    const data = loadGuildData(interaction.guild.id);
    if (data.queue && data.queue.length > 0) {
      const nextGenre = data.queue.shift();
      saveGuildData(interaction.guild.id, data);
      try {
        return await playRadio(interaction, nextGenre, voiceChannel);
      } catch (error) {
        console.error("Error next queue:", error);
        return interaction.editReply("Gagal memutar genre dari antrian.");
      }
    }
    if (!currentGenre) {
      return interaction.editReply(
        "Belum ada genre yang sedang diputar. Pakai `/music genre: pop` dulu.",
      );
    }
    try {
      return await playRadio(interaction, currentGenre, voiceChannel);
    } catch (error) {
      console.error("Error saat next radio:", error);
      return interaction.editReply("Gagal mengganti radio.");
    }
  }

  if (interaction.commandName === "pause") {
    player.pause();
    return interaction.reply("Radio dipause.");
  }

  if (interaction.commandName === "resume") {
    player.unpause();
    return interaction.reply("Radio dilanjutkan.");
  }

  if (interaction.commandName === "stop") {
    const connection = getVoiceConnection(interaction.guild.id);
    stopCurrentFFmpeg();
    player.stop();
    currentGenre = null;
    currentVoiceChannel = null;
    currentStation = null;
    currentStationUrl = null;
    currentSong = null;
    stopMetadataListener();
    if (connection) connection.destroy();
    endPlaySession(interaction.guild.id);
    return interaction.reply("Radio dihentikan.");
  }

  const guildId = interaction.guild.id;
  const data = loadGuildData(guildId);

  if (interaction.commandName === "nowplaying") {
    if (!currentStation) {
      return interaction.reply("Tidak ada radio yang sedang diputar.");
    }
    const s = currentStation;
    const embed = new EmbedBuilder().setTitle("Now Playing").addFields(
      { name: "Nama Stasiun", value: s.name || "Tidak diketahui", inline: true },
      { name: "Genre", value: currentGenre || "-", inline: true },
      { name: "Negara", value: s.country || "-", inline: true },
      {
        name: "Bitrate",
        value: s.bitrate ? `${s.bitrate} kbps` : "-",
        inline: true,
      },
      { name: "Codec", value: s.codec || "-", inline: true },
      { name: "Tags", value: s.tags || "-", inline: false },
    );

    if (currentSong) {
      embed.addFields({
        name: "🎶 Lagu Saat Ini",
        value: `**${currentSong.artist}** — ${currentSong.title}`,
        inline: false,
      });
    } else {
      embed.addFields({
        name: "🎶 Lagu Saat Ini",
        value: "*Menunggu metadata lagu... (radio mungkin tidak mengirim informasi)*",
        inline: false,
      });
    }

    return interaction.reply({ embeds: [embed] });
  }

  if (interaction.commandName === "favorite") {
    const sub = interaction.options.getSubcommand();

    if (sub === "add") {
      const item = interaction.options.getString("item");
      if (!data.favorites.some((f) => f.value === item)) {
        data.favorites.push({ name: item, value: item });
        saveGuildData(guildId, data);
        return interaction.reply(
          `✅ Berhasil menambahkan **${item}** ke favorit.`,
        );
      } else {
        return interaction.reply(`❌ **${item}** sudah ada di favorit.`);
      }
    } else if (sub === "list") {
      if (data.favorites.length === 0)
        return interaction.reply("Favorit kosong.");
      const list = data.favorites
        .map((f, i) => `${i + 1}. ${f.name}`)
        .join("\n");
      return interaction.reply(`**Daftar Favorit:**\n${list}`);
    } else if (sub === "play") {
      if (data.favorites.length === 0)
        return interaction.reply("Favorit kosong.");
      const menu = new StringSelectMenuBuilder()
        .setCustomId("favorite_play")
        .setPlaceholder("Pilih favorit...")
        .addOptions(
          data.favorites.slice(0, 25).map((f, i) => ({
            label:
              f.name.length > 100 ? f.name.substring(0, 97) + "..." : f.name,
            value: i.toString(),
          })),
        );

      const row = new ActionRowBuilder().addComponents(menu);
      const reply = await interaction.reply({
        content: "Pilih favorit untuk diputar:",
        components: [row],
        ephemeral: true,
      });

      const filter = (i) =>
        i.customId === "favorite_play" && i.user.id === interaction.user.id;
      const collector = reply.createMessageComponentCollector({
        filter,
        time: 30000,
        max: 1,
      });

      collector.on("collect", async (i) => {
        const index = parseInt(i.values[0]);
        const fav = data.favorites[index];
        const voiceChannel = interaction.member.voice.channel;
        if (!voiceChannel) {
          await i.reply({
            content: "Kamu harus masuk voice channel dulu.",
            ephemeral: true,
          });
          return;
        }
        await i.deferUpdate();
        try {
          await playRadio(interaction, fav.value, voiceChannel);
        } catch (err) {
          console.error(err);
          await interaction.followUp({
            content: "Gagal memutar favorit.",
            ephemeral: true,
          });
        }
      });

      collector.on("end", () => reply.edit({ components: [] }).catch(() => {}));
    }
  }

  if (interaction.commandName === "volume") {
    const persen = interaction.options.getInteger("persen");
    data.volume = persen;
    saveGuildData(guildId, data);

    if (
      currentStationUrl &&
      currentVoiceChannel &&
      player.state.status !== AudioPlayerStatus.Idle
    ) {
      stopCurrentFFmpeg();
      player.stop();

      const audioStream = createFFmpegAudioStream(
        currentStationUrl,
        persen,
        data.eq,
      );
      const resource = createAudioResource(audioStream, {
        inputType: StreamType.Raw,
      });

      const connection = getVoiceConnection(guildId);
      if (connection) connection.subscribe(player);
      player.play(resource);
      startMetadataListener(currentStationUrl);
    }

    return interaction.reply(`🔊 Volume diatur ke **${persen}%**`);
  }

  if (interaction.commandName === "schedule") {
    const genre = interaction.options.getString("genre");
    const jam = interaction.options.getString("jam");
    const voiceChannel = interaction.member.voice.channel;
    if (!voiceChannel)
      return interaction.reply(
        "Kamu harus berada di voice channel untuk menjadwalkan.",
      );

    const timeRegex = /^([01]\d|2[0-3]):([0-5]\d)$/;
    if (!timeRegex.test(jam)) {
      return interaction.reply(
        "Format jam salah. Gunakan HH:MM (24 jam), contoh 08:00.",
      );
    }

    data.schedules.push({
      genre,
      hourMinute: jam,
      voiceChannelId: voiceChannel.id,
    });
    saveGuildData(guildId, data);
    startSchedule(guildId, genre, jam, voiceChannel.id);

    return interaction.reply(
      `✅ Jadwal radio **${genre}** setiap hari pukul **${jam}** disimpan.`,
    );
  }

  if (interaction.commandName === "search") {
    const query = interaction.options.getString("query");
    await interaction.deferReply();

    try {
      const stations = await radioApiGet("/json/stations/search", {
        name: query,
        hidebroken: "true",
        limit: "10",
        order: "clickcount",
        reverse: "true",
      });
      const playable = stations.filter((s) => {
        const url = s.url_resolved || s.url;
        return (
          url && s.lastcheckok === 1 && s.bitrate >= 32 && !isNewsStation(s)
        );
      });

      if (playable.length === 0) {
        return interaction.editReply(
          `Tidak ada stasiun ditemukan untuk "${query}".`,
        );
      }

      if (playable.length === 1) {
        const station = playable[0];
        const voiceChannel = interaction.member.voice.channel;
        if (!voiceChannel)
          return interaction.editReply(
            "Kamu harus masuk voice channel terlebih dahulu.",
          );
        return await playRadio(
          interaction,
          station.url_resolved || station.url,
          voiceChannel,
        );
      }

      const menu = new StringSelectMenuBuilder()
        .setCustomId("search_select")
        .setPlaceholder("Pilih stasiun...")
        .addOptions(
          playable.slice(0, 25).map((s, i) => ({
            label: `${s.name}`.substring(0, 100),
            description: `${s.country || "?"} | ${s.bitrate}kbps`,
            value: i.toString(),
          })),
        );

      const row = new ActionRowBuilder().addComponents(menu);
      const msg = await interaction.editReply({
        content: "Pilih stasiun yang ingin diputar:",
        components: [row],
      });

      const filter = (i) =>
        i.customId === "search_select" && i.user.id === interaction.user.id;
      const collector = msg.createMessageComponentCollector({
        filter,
        time: 60000,
        max: 1,
      });

      collector.on("collect", async (i) => {
        const index = parseInt(i.values[0]);
        const station = playable[index];
        const voiceChannel = interaction.member.voice.channel;
        if (!voiceChannel) {
          await i.reply({
            content: "Kamu harus masuk voice channel terlebih dahulu.",
            ephemeral: true,
          });
          return;
        }
        await i.deferUpdate();
        try {
          await playRadio(
            interaction,
            station.url_resolved || station.url,
            voiceChannel,
          );
        } catch (err) {
          console.error(err);
          await interaction.followUp({
            content: "Gagal memutar stasiun.",
            ephemeral: true,
          });
        }
      });

      collector.on("end", () => msg.edit({ components: [] }).catch(() => {}));
    } catch (error) {
      console.error(error);
      return interaction.editReply("Terjadi error saat mencari stasiun.");
    }
  }

  if (interaction.commandName === "random") {
    await interaction.deferReply();
    const voiceChannel = interaction.member.voice.channel;
    if (!voiceChannel)
      return interaction.editReply("Kamu harus masuk voice channel dulu.");

    try {
      const stations = await radioApiGet("/json/stations/search", {
        hidebroken: "true",
        limit: "100",
        order: "random",
      });
      const playable = stations.filter((s) => {
        const url = s.url_resolved || s.url;
        return (
          url && s.lastcheckok === 1 && s.bitrate >= 32 && !isNewsStation(s)
        );
      });
      if (playable.length === 0)
        return interaction.editReply("Tidak ada stasiun acak yang tersedia.");
      const station = randomFromArray(playable);
      await playRadio(
        interaction,
        station.url_resolved || station.url,
        voiceChannel,
      );
    } catch (error) {
      console.error(error);
      return interaction.editReply("Gagal memutar stasiun acak.");
    }
  }

  if (interaction.commandName === "trending") {
    await interaction.deferReply();

    try {
      const stations = await radioApiGet("/json/stations/topclick", {
        hidebroken: "true",
        limit: "80",
      });

      const playable = await getReachableStations(stations, 10, 60);

      if (playable.length === 0) {
        return interaction.editReply(
          "Tidak ada stasiun trending yang bisa diputar saat ini.",
        );
      }

      const menu = new StringSelectMenuBuilder()
        .setCustomId("trending_select")
        .setPlaceholder("Pilih stasiun trending...")
        .addOptions(
          playable.map((s, i) => ({
            label: String(s.name || "Unknown Station").substring(0, 100),
            description:
              `${s.country || "?"} | ${s.bitrate || "?"}kbps | clicks: ${s.clickcount || 0}`.substring(
                0,
                100,
              ),
            value: i.toString(),
          })),
        );

      const row = new ActionRowBuilder().addComponents(menu);

      const msg = await interaction.editReply({
        content: `Top ${playable.length} stasiun trending yang lolos cek stream:`,
        components: [row],
      });

      const filter = (i) =>
        i.customId === "trending_select" && i.user.id === interaction.user.id;

      const collector = msg.createMessageComponentCollector({
        filter,
        time: 60000,
        max: 1,
      });

      collector.on("collect", async (i) => {
        const index = parseInt(i.values[0], 10);
        const station = playable[index];
        const voiceChannel = interaction.member.voice.channel;

        if (!voiceChannel) {
          await i.reply({
            content: "Kamu harus masuk voice channel dulu.",
            ephemeral: true,
          });
          return;
        }

        await i.deferUpdate();

        try {
          await playStation(interaction, station, voiceChannel, "trending");
        } catch (err) {
          console.error("Error saat memutar trending:", err);
          await interaction.editReply({
            content:
              "Gagal memutar stasiun trending. Coba pilih `/trending` lagi.",
            components: [],
          });
        }
      });

      collector.on("end", () => {
        msg.edit({ components: [] }).catch(() => {});
      });
    } catch (error) {
      console.error("Error /trending:", error);
      return interaction.editReply("Gagal mengambil stasiun trending.");
    }
  }

  if (interaction.commandName === "history") {
    const history = data.history;
    if (history.length === 0)
      return interaction.reply("Belum ada riwayat pemutaran.");

    const list = history
      .slice(-10)
      .reverse()
      .map((entry, index) => {
        const date = new Date(entry.time).toLocaleString("id-ID");
        return `${index + 1}. **${entry.station}** (${entry.genre}) - ${date}`;
      })
      .join("\n");

    return interaction.reply(`**Riwayat Pemutaran Terakhir:**\n${list}`);
  }

  if (interaction.commandName === "stats") {
    const stats = data.stats;
    const genreEntries = Object.entries(stats.genrePlays);
    const sorted = genreEntries.sort((a, b) => b[1] - a[1]).slice(0, 5);
    const genreList =
      sorted.map(([g, count]) => `- ${g}: ${count}x`).join("\n") ||
      "Belum ada.";

    const totalHours = Math.floor(stats.totalPlayTime / 3600);
    const totalMinutes = Math.floor((stats.totalPlayTime % 3600) / 60);

    const embed = new EmbedBuilder()
      .setTitle("Statistik Radio Server")
      .addFields(
        {
          name: "Total Waktu Putar",
          value: `${totalHours} jam ${totalMinutes} menit`,
          inline: false,
        },
        { name: "Genre Teratas", value: genreList, inline: false },
      );

    return interaction.reply({ embeds: [embed] });
  }

  if (interaction.commandName === "queue") {
    const sub = interaction.options.getSubcommand();

    if (sub === "add") {
      const genre = interaction.options.getString("genre");
      data.queue.push(genre);
      saveGuildData(guildId, data);
      return interaction.reply(
        `✅ Menambahkan **${genre}** ke antrian. Posisi: ${data.queue.length}`,
      );
    } else if (sub === "view") {
      if (data.queue.length === 0) return interaction.reply("Antrian kosong.");
      const list = data.queue.map((g, i) => `${i + 1}. ${g}`).join("\n");
      return interaction.reply(`**Antrian genre:**\n${list}`);
    } else if (sub === "clear") {
      data.queue = [];
      saveGuildData(guildId, data);
      return interaction.reply("Antrian dibersihkan.");
    }
  }

  if (interaction.commandName === "autoplay") {
    const mode = interaction.options.getString("mode");
    data.autoplay = mode === "on";
    saveGuildData(guildId, data);
    return interaction.reply(`Autoplay diubah menjadi **${mode}**`);
  }

  if (interaction.commandName === "eq") {
    const preset = interaction.options.getString("preset");
    data.eq = preset;
    saveGuildData(guildId, data);

    if (
      currentStationUrl &&
      currentVoiceChannel &&
      player.state.status !== AudioPlayerStatus.Idle
    ) {
      stopCurrentFFmpeg();
      player.stop();
      const audioStream = createFFmpegAudioStream(
        currentStationUrl,
        data.volume,
        preset,
      );
      const resource = createAudioResource(audioStream, {
        inputType: StreamType.Raw,
      });
      const connection = getVoiceConnection(guildId);
      if (connection) connection.subscribe(player);
      player.play(resource);
      startMetadataListener(currentStationUrl);
    }

    return interaction.reply(`🎛️ Equalizer diubah ke **${preset}**`);
  }

  if (interaction.commandName === "ping") {
    const wsPing = client.ws.ping;
    const voiceConn = getVoiceConnection(guildId);
    let voiceStatus = "Tidak terhubung";
    if (voiceConn) {
      voiceStatus = `Terhubung di ${voiceConn.joinConfig.channelId} | Status: ${voiceConn.state.status}`;
    }
    return interaction.reply(
      `🏓 Pong!\nWebSocket Ping: ${wsPing}ms\nVoice: ${voiceStatus}`,
    );
  }

  if (interaction.commandName === "fitur") {
    const embed = new EmbedBuilder()
      .setColor(0x1db954)
      .setTitle("📻 Semua Fitur Zicks Music")
      .setDescription("Berikut daftar lengkap perintah yang bisa kamu gunakan:")
      .addFields(
        {
          name: "🎵 `/music genre:`",
          value: "Putar radio berdasarkan genre. (Contoh: `/music genre: kpop`)",
        },
        {
          name: "⏭️ `/next`",
          value: "Ganti ke stasiun radio lain dengan genre yang sama.",
        },
        { name: "⏸️ `/pause`", value: "Pause radio yang sedang diputar." },
        { name: "▶️ `/resume`", value: "Lanjutkan radio yang di-pause." },
        {
          name: "⏹️ `/stop`",
          value: "Hentikan radio sepenuhnya dan keluar dari voice channel.",
        },
        { name: "📚 `/genres`", value: "Lihat semua genre musik yang tersedia." },
        {
          name: "🔥 `/popular [region]`",
          value: "Rekomendasi genre populer + top lagu dari iTunes.",
        },
        {
          name: "🏆 `/topsongs [region]`",
          value: "Tampilkan top lagu saat ini dari iTunes chart.",
        },
        {
          name: "🎶 `/nowplaying`",
          value: "Info detail stasiun radio + lagu yang sedang diputar.",
        },
        {
          name: "⭐ `/favorite add/list/play`",
          value: "Kelola dan putar daftar favorit radio server.",
        },
        { name: "🔊 `/volume persen:`", value: "Atur volume radio (1-100%)." },
        {
          name: "⏰ `/schedule genre: jam:`",
          value: "Jadwalkan bot otomatis putar radio di jam tertentu (format 24 jam).",
        },
        {
          name: "🔍 `/search query:`",
          value: "Cari stasiun radio berdasarkan nama.",
        },
        {
          name: "🎲 `/random`",
          value: "Putar stasiun radio acak dari seluruh dunia.",
        },
        {
          name: "📈 `/trending`",
          value: "Stasiun radio dengan jumlah pendengar tertinggi hari ini.",
        },
        {
          name: "📜 `/history`",
          value: "Lihat riwayat radio yang pernah diputar di server.",
        },
        {
          name: "📊 `/stats`",
          value: "Statistik pemutaran radio server (durasi & genre favorit).",
        },
        {
          name: "📋 `/queue add/view/clear`",
          value: "Atur antrian genre yang akan diputar setelah ini.",
        },
        {
          name: "🔄 `/autoplay mode:`",
          value: "Otomatis pindah stasiun jika koneksi putus (on/off).",
        },
        {
          name: "🎛️ `/eq preset:`",
          value: "Pilih preset equalizer: bass, treble, atau flat.",
        },
        { name: "🏓 `/ping`", value: "Cek latency bot dan status koneksi voice." },
        { name: "ℹ️ `/fitur`", value: "Menampilkan daftar fitur ini." },
        {
          name: "🎤 `/lyrics`",
          value: "Tampilkan lirik lagu yang sedang diputar (realtime dari metadata radio).",
        },
      )
      .setFooter({
        text: "Zicks Music Bot • Ketik / untuk melihat perintah saat mengetik",
      });

    return interaction.reply({ embeds: [embed] });
  }

  // ── /lyrics (REVISED) ───────────────────────────────────────────────────────
  if (interaction.commandName === "lyrics") {
    await interaction.deferReply();
    if (!currentSong) {
      return interaction.editReply(
        "Belum ada informasi lagu yang terdeteksi. Pastikan radio sedang memutar dan mengirim metadata lagu (mungkin perlu tunggu sebentar). Coba lagi nanti.",
      );
    }

    const { artist, title } = currentSong;
    const rawLyrics = await fetchLyrics(artist, title);

    if (!rawLyrics) {
      return interaction.editReply(
        `Lirik untuk **${artist} - ${title}** tidak ditemukan.`,
      );
    }

    // Bersihkan timestamp [mm:ss.xx] atau [mm:ss:xx] di setiap baris
    const cleanLyrics = rawLyrics
      .split("\n")
      .map((line) =>
        line
          .replace(/^\[\d{2}:\d{2}[\.:]\d{2,3}\]\s*/, "")
          .trim()
      )
      .filter((line) => line !== "") // hapus baris kosong
      .join("\n");

    // Jika setelah dibersihkan kosong, pakai rawLyrics apa adanya
    const displayLyrics = cleanLyrics.trim() || rawLyrics;

    // Batasi panjang deskripsi embed (max 4096, kita pakai 4000 untuk aman)
    const maxLen = 4000;
    const trimmedLyrics =
      displayLyrics.length > maxLen
        ? displayLyrics.substring(0, maxLen - 3) + "..."
        : displayLyrics;

    // Format blockquote agar rapi
    const formattedLyrics = trimmedLyrics
      .split("\n")
      .map((line) => `> ${line}`)
      .join("\n");

    const embed = new EmbedBuilder()
      .setColor(0x1db954)
      .setTitle(`🎤 ${artist} - ${title}`)
      .setDescription(formattedLyrics || "Lirik tidak tersedia.")

    return interaction.editReply({ embeds: [embed] });
  }
});

// ─── Player Events ──────────────────────────────────────────────────────────
player.on(AudioPlayerStatus.Idle, async () => {
  console.log("Player idle, cek autoplay/queue...");
  stopCurrentFFmpeg();
  endPlaySession("global");

  if (!currentVoiceChannel) return;
  const guild = currentVoiceChannel.guild;
  const data = loadGuildData(guild.id);

  if (data.queue && data.queue.length > 0) {
    const nextGenre = data.queue.shift();
    saveGuildData(guild.id, data);
    try {
      await playRadioInternal(guild.id, nextGenre, currentVoiceChannel.id);
      return;
    } catch (err) {
      console.error("Gagal memutar genre dari antrian:", err);
    }
  }

  if (data.autoplay && currentGenre) {
    try {
      const station = await searchRadioStation(
        currentGenre,
        currentStation?.stationuuid || null,
      );
      if (station) {
        const streamUrl = station.url_resolved || station.url;
        currentStation = station;
        currentStationUrl = streamUrl;
        currentSong = null;
        addToHistory(guild.id, station.name, currentGenre);
        incrementGenrePlay(guild.id, currentGenre);
        const audioStream = createFFmpegAudioStream(
          streamUrl,
          data.volume,
          data.eq,
        );
        const resource = createAudioResource(audioStream, {
          inputType: StreamType.Raw,
        });
        const connection = getVoiceConnection(guild.id);
        if (connection) {
          connection.subscribe(player);
          player.play(resource);
          startMetadataListener(streamUrl);
        }
      }
    } catch (error) {
      console.error("Autoplay error:", error);
    }
  }
});

player.on(AudioPlayerStatus.Playing, () => {
  console.log("Player status: PLAYING");
});

player.on(AudioPlayerStatus.Idle, () => {
  console.log("Player status: IDLE");
});

player.on("error", (error) => console.error("Audio player error:", error));

client.login(process.env.DISCORD_TOKEN);

client.once("clientReady", (readyClient) => {
  console.log(`Bot aktif sebagai ${readyClient.user.tag}`);
  loadAllSchedules();
});