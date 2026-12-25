/**
 * Puts a backup back into a database.
 *
 *   RESTORE_MONGO_URI=<empty database> npm run restore            newest backup
 *   RESTORE_MONGO_URI=<empty database> npm run restore <name>     that backup
 *   npm run restore list                                          what there is
 *
 * It only writes into empty collections, so it cannot overwrite live data.
 * Start the server on the restored database once to build the indexes.
 */
const path = require("path");
const zlib = require("zlib");
require("dotenv").config({ path: path.join(__dirname, "../.env"), quiet: true });
const mongoose = require("mongoose");
const {
  GetObjectCommand,
  ListObjectsV2Command,
} = require("@aws-sdk/client-s3");
const {
  getS3Client,
  getBackupBucket,
} = require("../src/services/backupService");

const { EJSON } = mongoose.mongo.BSON;

const spacesStore = () => {
  const s3 = getS3Client();
  const Bucket = getBackupBucket();
  return {
    async names() {
      const found = new Set();
      let ContinuationToken;
      do {
        const page = await s3.send(
          new ListObjectsV2Command({ Bucket, Prefix: "backups/", ContinuationToken }),
        );
        for (const object of page.Contents || []) found.add(object.Key.split("/")[1]);
        ContinuationToken = page.IsTruncated ? page.NextContinuationToken : undefined;
      } while (ContinuationToken);
      return [...found].sort();
    },
    async read(name, file) {
      const object = await s3.send(
        new GetObjectCommand({ Bucket, Key: `backups/${name}/${file}` }),
      );
      return Buffer.from(await object.Body.transformToByteArray());
    },
  };
};

const unpack = (body) => zlib.gunzipSync(body).toString("utf8");

const restore = async (store, db, name) => {
  const manifest = JSON.parse(unpack(await store.read(name, "manifest.json.gz")));
  if (manifest.format !== "ejson.gz") {
    throw new Error(
      "This backup was made by the old job, which saved ids and dates as text. It cannot be restored as it is.",
    );
  }

  const wanted = manifest.collections.filter((c) => !c.startsWith("system."));
  for (const collection of wanted) {
    if (await db.collection(collection).estimatedDocumentCount()) {
      throw new Error(`"${collection}" already has data. Use an empty database.`);
    }
  }

  const restored = {};
  for (const collection of wanted) {
    const documents = unpack(await store.read(name, `${collection}.ndjson.gz`))
      .split("\n")
      .filter(Boolean)
      .map((line) => EJSON.parse(line, { relaxed: false }));
    for (let i = 0; i < documents.length; i += 500) {
      await db.collection(collection).insertMany(documents.slice(i, i + 500));
    }
    restored[collection] = documents.length;
  }
  return restored;
};

const main = async () => {
  const [wanted] = process.argv.slice(2);
  const store = spacesStore();
  const names = await store.names();
  if (wanted === "list") return console.log(names.join("\n") || "No backups.");

  const name = wanted || names[names.length - 1];
  if (!name) throw new Error("No backups found.");
  if (!process.env.RESTORE_MONGO_URI) {
    throw new Error("Set RESTORE_MONGO_URI to the empty database to restore into.");
  }

  await mongoose.connect(process.env.RESTORE_MONGO_URI, { autoIndex: false });
  try {
    console.log(`Restoring ${name}`);
    console.table(await restore(store, mongoose.connection.db, name));
  } finally {
    await mongoose.disconnect();
  }
};

if (require.main === module) {
  main().catch((error) => {
    console.error(error.message);
    process.exit(1);
  });
}

module.exports = { restore };
