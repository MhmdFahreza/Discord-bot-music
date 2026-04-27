require("dotenv").config({ quiet: true });

const { REST, Routes, SlashCommandBuilder } = require("discord.js");

const regionChoices = [
  { name: "Indonesia", value: "id" },
  { name: "Global / US", value: "us" },
  { name: "Philippines", value: "ph" },
  { name: "United States", value: "us" },
  { name: "United Kingdom", value: "gb" },
  { name: "Japan", value: "jp" },
  { name: "South Korea", value: "kr" },
  { name: "Brazil", value: "br" },
  { name: "France", value: "fr" },
];

const commands = [
  new SlashCommandBuilder()
    .setName("music")
    .setDescription("Memutar radio berdasarkan genre musik")
    .addStringOption((option) =>
      option
        .setName("genre")
        .setDescription(
          "Contoh: kpop, pop indo, trap, phonk, synthwave, opm, lofi ...",
        )
        .setRequired(true)
        .setAutocomplete(true),
    ),

  new SlashCommandBuilder()
    .setName("next")
    .setDescription("Ganti ke radio random lain dengan genre yang sama"),

  new SlashCommandBuilder()
    .setName("pause")
    .setDescription("Pause radio yang sedang diputar"),

  new SlashCommandBuilder()
    .setName("resume")
    .setDescription("Lanjutkan radio yang sedang dipause"),

  new SlashCommandBuilder()
    .setName("stop")
    .setDescription("Menghentikan radio dan keluar dari voice channel"),

  new SlashCommandBuilder()
    .setName("genres")
    .setDescription("Menampilkan seluruh daftar genre musik yang tersedia"),

  new SlashCommandBuilder()
    .setName("popular")
    .setDescription("Genre populer + top lagu sekarang")
    .addStringOption((option) =>
      option
        .setName("region")
        .setDescription("Region untuk chart top lagu")
        .setRequired(false)
        .addChoices(...regionChoices),
    ),

  new SlashCommandBuilder()
    .setName("topsongs")
    .setDescription("Menampilkan top lagu sekarang dari iTunes chart")
    .addStringOption((option) =>
      option
        .setName("region")
        .setDescription("Region untuk chart")
        .setRequired(false)
        .addChoices(...regionChoices),
    ),

  new SlashCommandBuilder()
    .setName("nowplaying")
    .setDescription("Info stasiun radio yang sedang diputar + lagu saat ini"),

  new SlashCommandBuilder()
    .setName("favorite")
    .setDescription("Kelola radio favorit server")
    .addSubcommand((sub) =>
      sub
        .setName("add")
        .setDescription("Tambahkan genre/URL ke favorit")
        .addStringOption((opt) =>
          opt
            .setName("item")
            .setDescription("Genre atau URL radio")
            .setRequired(true)
            .setAutocomplete(true),
        ),
    )
    .addSubcommand((sub) =>
      sub.setName("list").setDescription("Lihat daftar favorit"),
    )
    .addSubcommand((sub) =>
      sub.setName("play").setDescription("Putar dari daftar favorit"),
    ),

  new SlashCommandBuilder()
    .setName("volume")
    .setDescription("Atur volume radio dalam persen")
    .addIntegerOption((opt) =>
      opt
        .setName("persen")
        .setDescription("Masukkan volume 1-100%")
        .setRequired(true)
        .setMinValue(1)
        .setMaxValue(100),
    ),

  new SlashCommandBuilder()
    .setName("schedule")
    .setDescription("Jadwalkan bot putar radio di jam tertentu (HH:MM, 24 jam)")
    .addStringOption((opt) =>
      opt
        .setName("genre")
        .setDescription("Genre radio")
        .setRequired(true)
        .setAutocomplete(true),
    )
    .addStringOption((opt) =>
      opt
        .setName("jam")
        .setDescription("Format HH:MM, contoh 08:00")
        .setRequired(true),
    ),

  new SlashCommandBuilder()
    .setName("search")
    .setDescription("Cari stasiun radio berdasarkan nama")
    .addStringOption((opt) =>
      opt.setName("query").setDescription("Nama stasiun").setRequired(true),
    ),

  new SlashCommandBuilder()
    .setName("random")
    .setDescription("Putar stasiun radio acak dari seluruh dunia"),

  new SlashCommandBuilder()
    .setName("trending")
    .setDescription("Stasiun radio dengan clickcount tertinggi hari ini"),

  new SlashCommandBuilder()
    .setName("history")
    .setDescription("Riwayat radio yang pernah diputar di server"),

  new SlashCommandBuilder()
    .setName("stats")
    .setDescription("Statistik pemutaran radio di server"),

  new SlashCommandBuilder()
    .setName("queue")
    .setDescription("Antrian genre yang akan diputar")
    .addSubcommand((sub) =>
      sub
        .setName("add")
        .setDescription("Tambahkan genre ke antrian")
        .addStringOption((opt) =>
          opt
            .setName("genre")
            .setDescription("Genre radio")
            .setRequired(true)
            .setAutocomplete(true),
        ),
    )
    .addSubcommand((sub) =>
      sub.setName("view").setDescription("Lihat antrian saat ini"),
    )
    .addSubcommand((sub) =>
      sub.setName("clear").setDescription("Hapus seluruh antrian"),
    ),

  new SlashCommandBuilder()
    .setName("autoplay")
    .setDescription("Otomatis lanjutkan ke stasiun lain jika mati/error")
    .addStringOption((opt) =>
      opt
        .setName("mode")
        .setDescription("on/off")
        .setRequired(true)
        .addChoices({ name: "on", value: "on" }, { name: "off", value: "off" }),
    ),

  new SlashCommandBuilder()
    .setName("eq")
    .setDescription("Atur equalizer preset")
    .addStringOption((opt) =>
      opt
        .setName("preset")
        .setDescription("Pilih preset equalizer")
        .setRequired(true)
        .addChoices(
          { name: "bass", value: "bass" },
          { name: "treble", value: "treble" },
          { name: "flat", value: "flat" },
        ),
    ),

  new SlashCommandBuilder()
    .setName("ping")
    .setDescription("Tampilkan latency bot & status koneksi suara"),

  new SlashCommandBuilder()
    .setName("fitur")
    .setDescription("Menampilkan daftar lengkap fitur Zicks Music"),

  new SlashCommandBuilder()
    .setName("lyrics")
    .setDescription("Tampilkan lirik lagu yang sedang diputar di radio"),
].map((command) => command.toJSON());

const rest = new REST({ version: "10" }).setToken(process.env.DISCORD_TOKEN);

async function main() {
  try {
    console.log("Mendaftarkan slash command...");

    await rest.put(
      Routes.applicationGuildCommands(
        process.env.CLIENT_ID,
        process.env.GUILD_ID,
      ),
      { body: commands },
    );

    console.log("Slash command berhasil didaftarkan.");
  } catch (error) {
    console.error(error);
  }
}

main();
