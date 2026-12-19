/**
 * Demo data for local development and presentations.
 *
 * Every memory created here has `isDemo = true` and is shown with a
 * "Demo story" badge in the UI. All people, stories and events below are
 * fictional and were written for this project.
 *
 * Run with: npm run db:seed   (or as part of `npm run db:reset`)
 *
 * Demo accounts (password for all: demo-password-123):
 *   demo@terramory.local       – main demo user (has private + public memories)
 *   mira@terramory.local, kenji@terramory.local, lena@terramory.local, tomas@terramory.local
 *   moderator@terramory.local  – ADMIN, can review reports at /admin/reports
 */
import "dotenv/config";
import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";
import { PrismaClient } from "../src/generated/prisma/client";
import { publicPosition } from "../src/lib/geo";
import { hashPassword } from "../src/lib/server/password";

const prisma = new PrismaClient({
  adapter: new PrismaBetterSqlite3({ url: process.env.DATABASE_URL ?? "file:./data/terramory.db" }),
});

const DEMO_PASSWORD = "demo-password-123";

const users = [
  { username: "demo", displayName: "Demo Traveller", email: "demo@terramory.local", role: "USER" },
  { username: "mira", displayName: "Mira K.", email: "mira@terramory.local", role: "USER" },
  { username: "kenji", displayName: "Kenji", email: "kenji@terramory.local", role: "USER" },
  { username: "lena", displayName: "Lena Ozola", email: "lena@terramory.local", role: "USER" },
  { username: "tomas", displayName: "Tomás", email: "tomas@terramory.local", role: "USER" },
  { username: "moderator", displayName: "Terramory Moderator", email: "moderator@terramory.local", role: "ADMIN" },
] as const;

type Username = (typeof users)[number]["username"];

interface DemoMemory {
  by: Username;
  title: string;
  description: string;
  lat: number;
  lng: number;
  city: string;
  country: string;
  countryCode: string;
  address?: string;
  category: string;
  date: string;
  visibility?: "PUBLIC" | "PRIVATE";
  approximate?: boolean;
}

const memories: DemoMemory[] = [
  // --- demo user -----------------------------------------------------------
  {
    by: "demo",
    title: "The night the tram stopped in the snow",
    description:
      "Our tram simply gave up halfway across the bridge during the first real snowfall of the year. Instead of complaining, the whole carriage started talking to each other. An old man handed out clementines, a student played something soft on a ukulele, and when the tram finally moved again forty minutes later, people actually clapped.",
    lat: 56.9496, lng: 24.1052, city: "Riga", country: "Latvia", countryCode: "LV",
    address: "Akmens tilts, Riga", category: "UNUSUAL", date: "2021-12-03",
  },
  {
    by: "demo",
    title: "First solo trip, first wrong train",
    description:
      "I was so proud of buying my ticket in Italian that I didn't notice I'd boarded the train to Bologna instead of Florence. A conductor laughed, wrote the connection on the back of my ticket and told me getting lost is how you meet a country properly.",
    lat: 44.5058, lng: 11.3426, city: "Bologna", country: "Italy", countryCode: "IT",
    category: "TRAVEL", date: "2018-07-14",
  },
  {
    by: "demo",
    title: "Grandma's courtyard apricots",
    description:
      "Every August the apricot tree in grandma's courtyard dropped more fruit than we could ever eat. We made jam in a huge copper pot and I was allowed to stir it while standing on a stool. The kitchen smelled of sugar for a week.",
    lat: 41.7151, lng: 44.8271, city: "Tbilisi", country: "Georgia", countryCode: "GE",
    category: "CHILDHOOD", date: "2004-08-10", approximate: true,
  },
  {
    by: "demo",
    title: "Where I decided to change careers",
    description:
      "A private note to myself: this bench is where I sat for two hours and finally admitted that I wanted to study design. Writing it down so I remember how scared and how sure I felt at the same time.",
    lat: 54.6872, lng: 25.2797, city: "Vilnius", country: "Lithuania", countryCode: "LT",
    category: "OTHER", date: "2022-04-02", visibility: "PRIVATE", approximate: true,
  },
  {
    by: "demo",
    title: "Saying goodbye to Max",
    description:
      "Our dog Max loved this stretch of beach more than anything. We brought him here one last time. He was too tired to run but he still put his nose into the wind like he always did.",
    lat: 57.0397, lng: 24.0262, city: "Riga", country: "Latvia", countryCode: "LV",
    category: "SAD", date: "2020-10-18", visibility: "PRIVATE",
  },
  // --- mira ----------------------------------------------------------------
  {
    by: "mira",
    title: "A proposal interrupted by pigeons",
    description:
      "He knelt, opened the ring box, and exactly at that moment about thirty pigeons decided our bench was their lunch spot. I said yes while laughing so hard I could barely breathe. We still call them our wedding guests.",
    lat: 48.8530, lng: 2.3499, city: "Paris", country: "France", countryCode: "FR",
    category: "ROMANCE", date: "2019-05-21",
  },
  {
    by: "mira",
    title: "Rain-soaked concert in the park",
    description:
      "The storm arrived during the second song. Nobody left. Ten thousand strangers singing in the pouring rain, the band refusing to stop. I lost a shoe and gained a best friend who lent me her raincoat.",
    lat: 51.5073, lng: -0.1657, city: "London", country: "United Kingdom", countryCode: "GB",
    category: "FRIENDSHIP", date: "2016-07-02",
  },
  {
    by: "mira",
    title: "The bakery that remembered my order",
    description:
      "After a month of living in Lisbon the lady at the corner bakery started preparing my pastel de nata before I even reached the counter. It was the first moment the city felt like home.",
    lat: 38.7139, lng: -9.1334, city: "Lisbon", country: "Portugal", countryCode: "PT",
    category: "TRAVEL", date: "2023-02-11", approximate: true,
  },
  {
    by: "mira",
    title: "Lost in the fog on the ridge",
    description:
      "The forecast said clear skies. Within an hour we couldn't see our own boots. We followed cairns one at a time, counting out loud to keep calm. When the fog lifted we were exactly where the map said we should be — and the view was unreal.",
    lat: 46.5582, lng: 7.9837, city: "Lauterbrunnen", country: "Switzerland", countryCode: "CH",
    category: "ADVENTURE", date: "2021-08-27",
  },
  // --- kenji ---------------------------------------------------------------
  {
    by: "kenji",
    title: "Midnight ramen with my father",
    description:
      "We didn't talk much growing up. The night before I moved abroad he took me to a tiny ramen counter near the station and told me stories about his own first job. Eight seats, steam everywhere, and the longest conversation we'd ever had.",
    lat: 35.6900, lng: 139.7004, city: "Tokyo", country: "Japan", countryCode: "JP",
    category: "FAMILY", date: "2015-03-30",
  },
  {
    by: "kenji",
    title: "The deer that stole my map",
    description:
      "I bought deer crackers, put my paper map in the same pocket, and a very confident deer ate half of Nara's tourist information before I noticed. A schoolgirl drew me a new map on a napkin.",
    lat: 34.6851, lng: 135.8430, city: "Nara", country: "Japan", countryCode: "JP",
    category: "FUNNY", date: "2017-11-05",
  },
  {
    by: "kenji",
    title: "Cherry blossoms on the day of the exam results",
    description:
      "I passed. The petals were falling like snow along the river and I called my mother from the bridge. She cried more than I did.",
    lat: 35.0270, lng: 135.7944, city: "Kyoto", country: "Japan", countryCode: "JP",
    category: "FAMILY", date: "2012-04-03",
  },
  {
    by: "kenji",
    title: "Surf lesson, mostly swallowing water",
    description:
      "Ninety minutes, approximately four hundred attempts, one wave actually ridden for three glorious seconds. The instructor said it counts.",
    lat: -33.8915, lng: 151.2767, city: "Sydney", country: "Australia", countryCode: "AU",
    category: "FUNNY", date: "2019-01-19",
  },
  // --- lena ----------------------------------------------------------------
  {
    by: "lena",
    title: "Midsummer bonfire by the lake",
    description:
      "Flower crowns, far too much cheese with caraway seeds, and jumping over the bonfire for good luck. The sun barely set — just dipped behind the trees and came back.",
    lat: 57.5372, lng: 25.4280, city: "Valmiera", country: "Latvia", countryCode: "LV",
    category: "FRIENDSHIP", date: "2022-06-23",
  },
  {
    by: "lena",
    title: "My first library card",
    description:
      "I was seven and the librarian treated me like a serious researcher. She let me borrow nine books at once even though the limit was five. I've been a reader ever since.",
    lat: 56.9441, lng: 24.0877, city: "Riga", country: "Latvia", countryCode: "LV",
    category: "CHILDHOOD", date: "1998-09-12", approximate: true,
  },
  {
    by: "lena",
    title: "Northern lights from the parking lot",
    description:
      "We drove for hours looking for the perfect spot and saw nothing. On the way back, at a petrol station, the whole sky turned green. We watched it standing next to the coffee machine.",
    lat: 69.6496, lng: 18.9560, city: "Tromsø", country: "Norway", countryCode: "NO",
    category: "UNUSUAL", date: "2020-02-15",
  },
  {
    by: "lena",
    title: "The last day of the old market hall",
    description:
      "They were closing the old fish hall for renovation. The vendors gave away the last smoked sprats and someone brought an accordion. It felt like a funeral and a party at once.",
    lat: 56.9432, lng: 24.1150, city: "Riga", country: "Latvia", countryCode: "LV",
    category: "SAD", date: "2019-11-30",
  },
  // --- tomas ---------------------------------------------------------------
  {
    by: "tomas",
    title: "Tango lesson with strangers",
    description:
      "A free milonga in the square. An elderly woman pulled me in, counted the steps in Spanish, and corrected my posture with a single finger on my back. I stepped on her feet twice; she said that was a good number.",
    lat: -34.6205, lng: -58.3712, city: "Buenos Aires", country: "Argentina", countryCode: "AR",
    category: "TRAVEL", date: "2018-03-17",
  },
  {
    by: "tomas",
    title: "The wedding where the power went out",
    description:
      "Halfway through the speeches the whole village lost electricity. Someone brought car headlights, someone else brought a guitar, and it turned into the best party anyone remembers.",
    lat: 19.4326, lng: -99.1332, city: "Mexico City", country: "Mexico", countryCode: "MX",
    category: "FAMILY", date: "2016-10-08",
  },
  {
    by: "tomas",
    title: "Sunrise above the clouds",
    description:
      "Woke up at 3 a.m., climbed in the dark with a headlamp, and reached the top just as the sun lit up the sea of clouds below. My legs were shaking, from cold or from awe, I'm not sure.",
    lat: -13.1631, lng: -72.5450, city: "Machu Picchu", country: "Peru", countryCode: "PE",
    category: "ADVENTURE", date: "2019-06-02",
  },
  {
    by: "tomas",
    title: "Hot dog with a stranger on the Brooklyn Bridge",
    description:
      "Shared a bench and a mustard bottle with a retired firefighter who told me about every building on the skyline. We never exchanged names.",
    lat: 40.7061, lng: -73.9969, city: "New York", country: "United States", countryCode: "US",
    category: "FRIENDSHIP", date: "2022-09-24",
  },
  {
    by: "tomas",
    title: "Flat tyre, best detour ever",
    description:
      "A flat tyre on the coastal road forced us to stop in a village we would have driven straight past. We ended up staying two nights and learning to make piri-piri sauce from the mechanic's wife.",
    lat: -25.9653, lng: 32.5892, city: "Maputo", country: "Mozambique", countryCode: "MZ",
    category: "ADVENTURE", date: "2017-12-27",
  },
  {
    by: "mira",
    title: "Snow day at the old observatory",
    description:
      "The city shut down for a surprise snowstorm and we walked up to the observatory with borrowed sledges. Grown adults screaming with joy all the way down the hill.",
    lat: 52.5163, lng: 13.3777, city: "Berlin", country: "Germany", countryCode: "DE",
    category: "FUNNY", date: "2010-12-20",
  },
  {
    by: "kenji",
    title: "Market noodles at 2 a.m.",
    description:
      "Jet-lagged and starving, I followed the smell of grilled chilli to a night market. The cook didn't speak English, I don't speak Thai, and we communicated entirely through thumbs-up.",
    lat: 13.7563, lng: 100.5018, city: "Bangkok", country: "Thailand", countryCode: "TH",
    category: "TRAVEL", date: "2018-02-09",
  },
  {
    by: "lena",
    title: "Teaching my brother to ride a bike",
    description:
      "He insisted I hold the saddle the whole time. I let go after ten metres and he rode another hundred before realising. The look on his face when he turned around!",
    lat: 56.9561, lng: 24.1360, city: "Riga", country: "Latvia", countryCode: "LV",
    category: "CHILDHOOD", date: "2006-05-14",
  },
  {
    by: "mira",
    title: "Desert silence",
    description:
      "Our guide turned off the jeep engine and asked us not to talk for five minutes. I have never heard silence like that — I could hear my own heartbeat and the sand settling.",
    lat: 31.1453, lng: -3.9768, city: "Merzouga", country: "Morocco", countryCode: "MA",
    category: "UNUSUAL", date: "2019-10-11",
  },
  {
    by: "tomas",
    title: "Hospital waiting room friendship",
    description:
      "Three nights waiting for news about my dad. A woman waiting for her son shared her thermos of tea with me every evening. Both of them recovered. We still send each other photos at New Year.",
    lat: 41.3874, lng: 2.1686, city: "Barcelona", country: "Spain", countryCode: "ES",
    category: "SAD", date: "2021-03-08", approximate: true,
  },
  {
    by: "kenji",
    title: "Cape Town wind took my hat",
    description:
      "Table Mountain has opinions about hats. Mine flew off the cable car platform and a family of hikers below caught it and waved it at me like a trophy.",
    lat: -33.9628, lng: 18.4098, city: "Cape Town", country: "South Africa", countryCode: "ZA",
    category: "FUNNY", date: "2023-01-07",
  },
  {
    by: "lena",
    title: "Reading Neruda where he wrote",
    description:
      "I carried a worn copy of his poems for a whole year of travelling just to read one of them on this terrace above the sea. A little silly, completely worth it.",
    lat: -33.0472, lng: -71.6127, city: "Valparaíso", country: "Chile", countryCode: "CL",
    category: "ROMANCE", date: "2018-11-25",
  },
];

const reactionPlan: Array<[Username, number, string]> = [
  ["mira", 0, "RELATABLE"], ["kenji", 0, "AMAZING"], ["lena", 0, "TOUCHING"], ["tomas", 0, "FUNNY"],
  ["demo", 5, "FUNNY"], ["kenji", 5, "FUNNY"], ["lena", 5, "TOUCHING"], ["tomas", 5, "FUNNY"],
  ["demo", 9, "TOUCHING"], ["mira", 9, "TOUCHING"], ["lena", 9, "TOUCHING"],
  ["demo", 10, "FUNNY"], ["mira", 10, "FUNNY"], ["tomas", 10, "FUNNY"], ["lena", 10, "FUNNY"],
  ["demo", 15, "AMAZING"], ["kenji", 15, "AMAZING"], ["mira", 15, "RELATABLE"],
  ["demo", 18, "FUNNY"], ["mira", 18, "TOUCHING"],
  ["kenji", 19, "AMAZING"], ["lena", 19, "AMAZING"],
  ["demo", 26, "SAD"], ["mira", 26, "TOUCHING"],
];

async function main() {
  console.log("Seeding demo data…");
  // Remove previous demo content (but keep any real accounts you created locally).
  await prisma.memory.deleteMany({ where: { isDemo: true } });
  await prisma.user.deleteMany({ where: { email: { in: users.map((u) => u.email) } } });

  const passwordHash = await hashPassword(DEMO_PASSWORD);
  const userIds = {} as Record<Username, string>;
  for (const u of users) {
    const created = await prisma.user.create({ data: { ...u, passwordHash } });
    userIds[u.username] = created.id;
  }

  const memoryIds: string[] = [];
  for (const [i, m] of memories.entries()) {
    const precision = m.approximate ? "APPROXIMATE" : "EXACT";
    const pub = publicPosition(m.lat, m.lng, precision);
    const visibility = m.visibility ?? "PUBLIC";
    const createdAt = new Date(Date.now() - (memories.length - i) * 36 * 3600 * 1000);
    const created = await prisma.memory.create({
      data: {
        userId: userIds[m.by],
        title: m.title,
        description: m.description,
        latitude: m.lat,
        longitude: m.lng,
        publicLatitude: pub.lat,
        publicLongitude: pub.lng,
        locationPrecision: precision,
        address: m.address ?? `${m.city}, ${m.country}`,
        city: m.city,
        country: m.country,
        countryCode: m.countryCode,
        category: m.category,
        eventDate: new Date(`${m.date}T00:00:00Z`),
        visibility,
        isDemo: true,
        createdAt,
        publishedAt: visibility === "PUBLIC" ? createdAt : null,
      },
    });
    memoryIds.push(created.id);
  }

  for (const [by, index, type] of reactionPlan) {
    await prisma.reaction.create({ data: { userId: userIds[by], memoryId: memoryIds[index], type } });
  }
  // Keep the denormalised counter in sync.
  for (const id of memoryIds) {
    const count = await prisma.reaction.count({ where: { memoryId: id } });
    await prisma.memory.update({ where: { id }, data: { reactionCount: count } });
  }

  await prisma.bookmark.createMany({
    data: [
      { userId: userIds.demo, memoryId: memoryIds[9] },
      { userId: userIds.demo, memoryId: memoryIds[15] },
      { userId: userIds.mira, memoryId: memoryIds[0] },
    ],
  });

  await prisma.report.create({
    data: { reporterId: userIds.lena, memoryId: memoryIds[12], reason: "OTHER", details: "Demo report so the moderation queue is not empty." },
  });

  console.log(`Created ${users.length} demo users and ${memories.length} demo memories.`);
  console.log(`Sign in with demo@terramory.local / ${DEMO_PASSWORD}`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
