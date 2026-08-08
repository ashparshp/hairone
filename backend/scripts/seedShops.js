/**
 * Seed sample salons: download distinct salon photos → compress → upload to
 * DigitalOcean Spaces → insert owners/shops/barbers into MongoDB.
 *
 * Uses backend/.env (MONGO_URI + DO_SPACES_*).
 *
 *   pnpm seed:shops
 *   pnpm seed:shops:reset
 */

const path = require("path");
const fs = require("fs");
const https = require("https");
const http = require("http");

require("dotenv").config({ path: path.join(__dirname, "../.env") });

const mongoose = require("mongoose");
const sharp = require("sharp");
const { PutObjectCommand } = require("@aws-sdk/client-s3");
const { s3, isStorageConfigured } = require("../src/config/s3");

const User = require("../src/models/User");
const Shop = require("../src/models/Shop");
const Barber = require("../src/models/Barber");

const CACHE_DIR = path.join(__dirname, "../seed-assets/shops");
const SEED_PHONE_PREFIX = "90000000";

const DEFAULT_SERVICES = [
  { name: "Haircut", price: 299, duration: 30, isAvailable: true },
  { name: "Beard Trim", price: 149, duration: 20, isAvailable: true },
  { name: "Hair Wash & Style", price: 199, duration: 25, isAvailable: true },
  { name: "Facial", price: 499, duration: 45, isAvailable: true },
  { name: "Head Massage", price: 249, duration: 20, isAvailable: true },
];

/** Same location as the existing Test shop. */
const SEED_LOCATION = {
  address: "Amliyashikara, Uttar Pradesh 228001",
  lat: 26.3059831,
  lng: 82.2708325,
};

/** Distinct Unsplash source URLs — each salon gets unique cover + gallery. */
const SALONS = [
  {
    phone: "9000000001",
    ownerName: "Arjun Mehta",
    name: "The Fade Room",
    type: "male",
    address: SEED_LOCATION.address,
    lat: SEED_LOCATION.lat,
    lng: SEED_LOCATION.lng,
    rating: 4.8,
    reviewCount: 124,
    cover:
      "https://images.unsplash.com/photo-1622286342621-4bd786c2447c?auto=format&fit=crop&w=1200&q=80",
    gallery: [
      "https://images.unsplash.com/photo-1599351431202-1e0f0137899a?auto=format&fit=crop&w=1200&q=80",
      "https://images.unsplash.com/photo-1503951914875-452162b0f3f1?auto=format&fit=crop&w=1200&q=80",
    ],
    barbers: ["Rohan", "Vikram"],
  },
  {
    phone: "9000000002",
    ownerName: "Priya Sharma",
    name: "Luxe Locks Studio",
    type: "female",
    address: SEED_LOCATION.address,
    lat: SEED_LOCATION.lat,
    lng: SEED_LOCATION.lng,
    rating: 4.6,
    reviewCount: 89,
    cover:
      "https://images.unsplash.com/photo-1560066984-138dadb4c035?auto=format&fit=crop&w=1200&q=80",
    gallery: [
      "https://images.unsplash.com/photo-1522337660859-02fbefca4702?auto=format&fit=crop&w=1200&q=80",
      "https://images.unsplash.com/photo-1633681926022-84c23e8cb2d6?auto=format&fit=crop&w=1200&q=80",
    ],
    barbers: ["Neha", "Ananya"],
  },
  {
    phone: "9000000003",
    ownerName: "Kabir Singh",
    name: "Urban Cuts & Co",
    type: "unisex",
    address: SEED_LOCATION.address,
    lat: SEED_LOCATION.lat,
    lng: SEED_LOCATION.lng,
    rating: 4.5,
    reviewCount: 67,
    cover:
      "https://images.unsplash.com/photo-1585747860715-2ba37e788b70?auto=format&fit=crop&w=1200&q=80",
    gallery: [
      "https://images.unsplash.com/photo-1516975080664-ed2fc6a32937?auto=format&fit=crop&w=1200&q=80",
      "https://images.unsplash.com/photo-1605497788044-5a32c7078486?auto=format&fit=crop&w=1200&q=80",
    ],
    barbers: ["Aman"],
  },
  {
    phone: "9000000004",
    ownerName: "Sneha Kapoor",
    name: "Glow & Grace Salon",
    type: "female",
    address: SEED_LOCATION.address,
    lat: SEED_LOCATION.lat,
    lng: SEED_LOCATION.lng,
    rating: 4.9,
    reviewCount: 210,
    cover:
      "https://images.unsplash.com/photo-1522338140262-f46f5913618a?auto=format&fit=crop&w=1200&q=80",
    gallery: [
      "https://images.unsplash.com/photo-1562322140-8baeececf3df?auto=format&fit=crop&w=1200&q=80",
      "https://images.unsplash.com/photo-1521590832167-7bcbfaa6381f?auto=format&fit=crop&w=1200&q=80",
    ],
    barbers: ["Riya", "Meera"],
  },
  {
    phone: "9000000005",
    ownerName: "Dev Patel",
    name: "Classic Barbershop",
    type: "male",
    address: SEED_LOCATION.address,
    lat: SEED_LOCATION.lat,
    lng: SEED_LOCATION.lng,
    rating: 4.4,
    reviewCount: 56,
    cover:
      "https://images.unsplash.com/photo-1621605815971-fbc98d665033?auto=format&fit=crop&w=1200&q=80",
    gallery: [
      "https://images.unsplash.com/photo-1493256338651-d82f7acb2b38?auto=format&fit=crop&w=1200&q=80",
      "https://images.unsplash.com/photo-1517832606299-7ae9b720a186?auto=format&fit=crop&w=1200&q=80",
    ],
    barbers: ["Suresh", "Imran"],
  },
  {
    phone: "9000000006",
    ownerName: "Anika Verma",
    name: "Mirror Mirror Beauty",
    type: "unisex",
    address: SEED_LOCATION.address,
    lat: SEED_LOCATION.lat,
    lng: SEED_LOCATION.lng,
    rating: 4.7,
    reviewCount: 143,
    cover:
      "https://images.unsplash.com/photo-1559599101-f09722fb4948?auto=format&fit=crop&w=1200&q=80",
    gallery: [
      "https://images.unsplash.com/photo-1487412947147-5cebf100ffc2?auto=format&fit=crop&w=1200&q=80",
      "https://images.unsplash.com/photo-1527799820374-dcf8d9d4a388?auto=format&fit=crop&w=1200&q=80",
    ],
    barbers: ["Pooja", "Karan"],
  },
  {
    phone: "9000000007",
    ownerName: "Rahul Joshi",
    name: "Trim Theory",
    type: "male",
    address: SEED_LOCATION.address,
    lat: SEED_LOCATION.lat,
    lng: SEED_LOCATION.lng,
    rating: 4.3,
    reviewCount: 41,
    cover:
      "https://images.unsplash.com/photo-1600948836101-f9ffda59d250?auto=format&fit=crop&w=1200&q=80",
    gallery: [
      "https://images.unsplash.com/photo-1595476108010-b4d1f102b1b1?auto=format&fit=crop&w=1200&q=80",
      "https://images.unsplash.com/photo-1616394584738-fc6e612e71b9?auto=format&fit=crop&w=1200&q=80",
    ],
    barbers: ["Harsh"],
  },
  {
    phone: "9000000008",
    ownerName: "Isha Nair",
    name: "Silk & Scissors",
    type: "female",
    address: SEED_LOCATION.address,
    lat: SEED_LOCATION.lat,
    lng: SEED_LOCATION.lng,
    rating: 4.6,
    reviewCount: 98,
    cover:
      "https://images.unsplash.com/photo-1519415510236-718bdfcd89c8?auto=format&fit=crop&w=1200&q=80",
    gallery: [
      "https://images.unsplash.com/photo-1457972729786-0411a3b2b626?auto=format&fit=crop&w=1200&q=80",
      "https://images.unsplash.com/photo-1522337360788-8b13dee7a37e?auto=format&fit=crop&w=1200&q=80",
    ],
    barbers: ["Divya", "Sara"],
  },
];

function slugify(name) {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}

/** Verified fallbacks if a primary Unsplash URL 404s later. */
const IMAGE_FALLBACKS = [
  "https://images.unsplash.com/photo-1522338140262-f46f5913618a?auto=format&fit=crop&w=1200&q=80",
  "https://images.unsplash.com/photo-1600948836101-f9ffda59d250?auto=format&fit=crop&w=1200&q=80",
  "https://images.unsplash.com/photo-1595476108010-b4d1f102b1b1?auto=format&fit=crop&w=1200&q=80",
  "https://images.unsplash.com/photo-1570172619644-dfd03ed5d881?auto=format&fit=crop&w=1200&q=80",
  "https://images.unsplash.com/photo-1519699047748-de8e457a634e?auto=format&fit=crop&w=1200&q=80",
  "https://images.unsplash.com/photo-1580618672591-eb180b1a973f?auto=format&fit=crop&w=1200&q=80",
];

function downloadBuffer(url, redirects = 0) {
  return new Promise((resolve, reject) => {
    if (redirects > 5) {
      reject(new Error(`Too many redirects for ${url}`));
      return;
    }
    const client = url.startsWith("https") ? https : http;
    const req = client.get(
      url,
      {
        headers: {
          "User-Agent": "hairone-seed/1.0",
          Accept: "image/*",
        },
      },
      (res) => {
        if (
          res.statusCode >= 300 &&
          res.statusCode < 400 &&
          res.headers.location
        ) {
          res.resume();
          downloadBuffer(res.headers.location, redirects + 1)
            .then(resolve)
            .catch(reject);
          return;
        }
        if (res.statusCode !== 200) {
          res.resume();
          reject(new Error(`HTTP ${res.statusCode} for ${url}`));
          return;
        }
        const chunks = [];
        res.on("data", (c) => chunks.push(c));
        res.on("end", () => resolve(Buffer.concat(chunks)));
        res.on("error", reject);
      },
    );
    req.on("error", reject);
    req.setTimeout(45000, () => {
      req.destroy(new Error(`Timeout downloading ${url}`));
    });
  });
}

async function downloadWithFallback(primaryUrl) {
  const tried = new Set();
  const candidates = [primaryUrl, ...IMAGE_FALLBACKS];
  let lastError;
  for (const url of candidates) {
    if (tried.has(url)) continue;
    tried.add(url);
    try {
      return await downloadBuffer(url);
    } catch (err) {
      lastError = err;
      if (url !== primaryUrl) {
        process.stdout.write(`retry… `);
      }
    }
  }
  throw lastError || new Error(`Failed to download ${primaryUrl}`);
}

function publicSpacesUrl(key) {
  const endpoint = process.env.DO_SPACES_ENDPOINT;
  const bucket = process.env.DO_SPACES_BUCKET;
  if (endpoint?.includes("digitaloceanspaces.com")) {
    const host = new URL(endpoint).hostname;
    return `https://${bucket}.${host}/${key}`;
  }
  return `https://${bucket}.digitaloceanspaces.com/${key}`;
}

async function uploadJpeg(buffer, key) {
  const compressed = await sharp(buffer)
    .rotate()
    .resize(1200, 1200, { fit: "inside", withoutEnlargement: true })
    .jpeg({ quality: 82, mozjpeg: true })
    .toBuffer();

  await s3.send(
    new PutObjectCommand({
      Bucket: process.env.DO_SPACES_BUCKET,
      Key: key,
      Body: compressed,
      ContentType: "image/jpeg",
      CacheControl: "public, max-age=31536000",
    }),
  );

  // Keep a local cache copy for re-runs
  const localPath = path.join(CACHE_DIR, key.replace(/^seed\//, ""));
  fs.mkdirSync(path.dirname(localPath), { recursive: true });
  fs.writeFileSync(localPath, compressed);

  return publicSpacesUrl(key);
}

async function prepareSalonImages(salon) {
  const slug = slugify(salon.name);
  const stamp = Date.now();
  const sources = [
    { role: "cover", url: salon.cover },
    ...salon.gallery.map((url, i) => ({ role: `gallery-${i + 1}`, url })),
  ];

  const uploaded = [];
  for (const src of sources) {
    process.stdout.write(`  ↓ ${src.role}… `);
    const raw = await downloadWithFallback(src.url);
    const key = `seed/shops/${slug}/${stamp}-${src.role}.jpg`;
    const url = await uploadJpeg(raw, key);
    uploaded.push(url);
    console.log("ok");
  }

  return {
    image: uploaded[0],
    gallery: uploaded.slice(1),
  };
}

async function clearSeedData() {
  const phones = SALONS.map((s) => s.phone);
  const owners = await User.find({
    $or: [
      { phone: { $in: phones } },
      { phone: { $regex: `^${SEED_PHONE_PREFIX}` } },
    ],
  }).select("_id");
  const ownerIds = owners.map((o) => o._id);
  const shops = await Shop.find({ ownerId: { $in: ownerIds } }).select("_id");
  const shopIds = shops.map((s) => s._id);

  if (shopIds.length) {
    await Barber.deleteMany({ shopId: { $in: shopIds } });
    await Shop.deleteMany({ _id: { $in: shopIds } });
  }
  if (ownerIds.length) {
    await User.deleteMany({ _id: { $in: ownerIds } });
  }
  console.log(
    `Cleared seed data (${ownerIds.length} owners, ${shopIds.length} shops).`,
  );
}

function resolveMongoUri(uri) {
  // Ensure a DB name is present: ...mongodb.net[/hairone][?opts]
  try {
    const u = new URL(uri);
    if (!u.pathname || u.pathname === "/") {
      u.pathname = "/hairone";
    }
    if (!u.searchParams.has("retryWrites")) {
      u.searchParams.set("retryWrites", "true");
    }
    if (!u.searchParams.has("w")) {
      u.searchParams.set("w", "majority");
    }
    return u.toString();
  } catch {
    return uri;
  }
}

async function seed() {
  const clear = process.argv.includes("--clear");

  if (!process.env.MONGO_URI) {
    throw new Error("MONGO_URI missing in backend/.env");
  }
  if (!isStorageConfigured()) {
    throw new Error(
      "DO Spaces not configured. Set DO_SPACES_* in backend/.env",
    );
  }

  fs.mkdirSync(CACHE_DIR, { recursive: true });

  const mongoUri = resolveMongoUri(process.env.MONGO_URI);
  const mongoHost = mongoUri.replace(/\/\/([^@]+)@/, "//***@");
  console.log(`Mongo: ${mongoHost}`);
  console.log(`Spaces bucket: ${process.env.DO_SPACES_BUCKET}`);

  try {
    await mongoose.connect(mongoUri, { serverSelectionTimeoutMS: 20000 });
  } catch (err) {
    if (String(err.message || err).includes("whitelist")) {
      throw new Error(
        "MongoDB Atlas blocked this IP. In Atlas → Network Access, add your current IP (or 0.0.0.0/0 for dev), wait ~1 min, then re-run: pnpm seed:shops:reset",
      );
    }
    throw err;
  }

  if (clear) {
    await clearSeedData();
  }

  let created = 0;
  let skipped = 0;

  for (const salon of SALONS) {
    const existingUser = await User.findOne({ phone: salon.phone });
    if (existingUser?.myShopId && !clear) {
      console.log(`Skip ${salon.name} (already seeded)`);
      skipped += 1;
      continue;
    }

    console.log(`\n${salon.name}`);
    const images = await prepareSalonImages(salon);

    let owner = existingUser;
    if (!owner) {
      owner = await User.create({
        phone: salon.phone,
        name: salon.ownerName,
        role: "owner",
        applicationStatus: "approved",
        businessName: salon.name,
        gender: salon.type === "female" ? "female" : "male",
      });
    } else {
      owner.role = "owner";
      owner.applicationStatus = "approved";
      owner.businessName = salon.name;
      owner.name = owner.name || salon.ownerName;
      await owner.save();
    }

    // If re-seeding same phone after partial run, drop old shop
    if (owner.myShopId) {
      await Barber.deleteMany({ shopId: owner.myShopId });
      await Shop.deleteOne({ _id: owner.myShopId });
    }

    const shop = await Shop.create({
      ownerId: owner._id,
      name: salon.name,
      address: salon.address,
      coordinates: { lat: salon.lat, lng: salon.lng },
      image: images.image,
      gallery: images.gallery,
      type: salon.type,
      rating: salon.rating,
      reviewCount: salon.reviewCount,
      services: DEFAULT_SERVICES,
      bufferTime: 5,
      minBookingNotice: 30,
      maxBookingNotice: 14,
      autoApproveBookings: true,
      isDisabled: false,
    });

    if (shop.services.length >= 2) {
      shop.combos = [
        {
          name: "Cut + Beard",
          price: 399,
          originalPrice: 448,
          duration: 45,
          items: [shop.services[0]._id, shop.services[1]._id],
          isAvailable: true,
        },
      ];
      await shop.save();
    }

    owner.myShopId = shop._id;
    await owner.save();

    for (const barberName of salon.barbers) {
      await Barber.create({
        shopId: shop._id,
        name: barberName,
        startHour: "10:00",
        endHour: "20:00",
        breaks: [{ startTime: "13:30", endTime: "14:00", title: "Lunch" }],
        isAvailable: true,
      });
    }

    console.log(`✓ uploaded + saved (${salon.barbers.length} barbers)`);
    created += 1;
  }

  console.log(`\nDone. Created ${created}, skipped ${skipped}.`);
  console.log("Seed owner phones: 9000000001 … 9000000008");
  await mongoose.disconnect();
}

seed().catch(async (err) => {
  console.error("\nSeed failed:", err.message || err);
  try {
    await mongoose.disconnect();
  } catch {
    // ignore
  }
  process.exit(1);
});
