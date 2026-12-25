const zlib = require("zlib");

/** Smaller answers are not worth the work. */
const SMALLEST = 1024;

const PACKERS = {
  br: (text, done) =>
    zlib.brotliCompress(
      text,
      { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 4 } },
      done,
    ),
  gzip: (text, done) => zlib.gzip(text, done),
};

/** Sends larger JSON answers with Brotli or gzip, as the caller accepts. */
const compressJson = (req, res, next) => {
  const json = res.json;
  res.json = function sendJson(data) {
    const encoding = req.acceptsEncodings(["br", "gzip"]);
    const text = JSON.stringify(data);
    if (!PACKERS[encoding] || !text || Buffer.byteLength(text) < SMALLEST) {
      return json.call(this, data);
    }
    this.vary("Accept-Encoding");
    PACKERS[encoding](text, (error, packed) => {
      if (error) return json.call(this, data);
      this.set("Content-Type", "application/json; charset=utf-8");
      this.set("Content-Encoding", encoding);
      return this.send(packed);
    });
    return this;
  };
  next();
};

module.exports = compressJson;
