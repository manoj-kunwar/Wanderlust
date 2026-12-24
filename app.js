if (process.env.NODE_ENV != "production") {
   require('dotenv').config(); 
}

const express = require("express");
const app = express();
const mongoose = require("mongoose");
const path = require("path");
const methodOverride = require("method-override");
const ejsMate = require("ejs-mate");
const ExpressError = require("./utils/ExpressError.js");
const session = require("express-session");
const connectMongo = require('connect-mongo');
const MongoStore = connectMongo.default || connectMongo;
const flash = require("connect-flash");
const passport = require("passport");
const LocalStrategy = require("passport-local");
const User = require("./models/user.js");
const Notification = require("./models/notification.js");
const Message = require("./models/message.js");
const { responsiveImage, buildImageUrl } = require("./utils/images.js");

// Bump per deploy so versioned local assets (?v=) bust long-lived caches.
const ASSET_VERSION = (process.env.RENDER_GIT_COMMIT || process.env.GIT_COMMIT || "2.1.0").slice(0, 8);
app.locals.assetVersion = ASSET_VERSION;
app.locals.responsiveImage = responsiveImage;
app.locals.buildImageUrl = buildImageUrl;

// Routes
const listingRouter = require("./routes/listing.js");
const reviewRouter = require("./routes/review.js");
const userRouter = require("./routes/user.js");
const pagesRouter = require("./routes/pages.js");
const bookingRouter = require("./routes/booking.js");
const wishlistRouter = require("./routes/wishlist.js");
const tripRouter = require("./routes/trip.js");
const experienceRouter = require("./routes/experience.js");
const hostRouter = require("./routes/host.js");
const messageRouter = require("./routes/message.js");
const notificationRouter = require("./routes/notification.js");
const profileRouter = require("./routes/profile.js");
const adminRouter = require("./routes/admin.js");

// DB URL
const DEFAULT_DB_NAME = "wanderlust";

/**
 * Normalize common Atlas connection-string paste errors, e.g.
 *   ...mongodb.net/retryWrites=true&w=majority      (missing db name and "?")
 *   ...mongodb.net/?retryWrites=true&w=majority     (missing db name)
 *   ...mongodb.net/wanderlust/retryWrites=true...   (missing "?")
 * Never logs the URL because it contains credentials.
 */
function normalizeDbUrl(input) {
  const raw = String(input || "").trim();
  if (!raw) return { url: `mongodb://127.0.0.1:27017/${DEFAULT_DB_NAME}`, normalized: false, dbName: DEFAULT_DB_NAME };

  // Host-only URL with no trailing slash or database.
  if (/^mongodb(?:\+srv)?:\/\/[^/]+$/.test(raw)) {
    return { url: `${raw}/${DEFAULT_DB_NAME}`, normalized: true, dbName: DEFAULT_DB_NAME };
  }

  const match = raw.match(/^(mongodb(?:\+srv)?:\/\/[^/]+\/)(.*)$/);
  if (!match) return { url: raw, normalized: false, dbName: null };

  const prefix = match[1];
  const rest = match[2];
  const qIndex = rest.indexOf("?");
  let pathPart = qIndex >= 0 ? rest.slice(0, qIndex) : rest;
  let query = qIndex >= 0 ? rest.slice(qIndex) : "";
  pathPart = pathPart.replace(/\/+$/, "");

  let dbName = "";
  if (pathPart.includes("/")) {
    const [first, ...tail] = pathPart.split("/");
    const tailStr = tail.join("/");
    if (!query && tailStr.includes("=")) {
      dbName = first;
      query = `?${tailStr}`;
    } else {
      dbName = pathPart;
    }
  } else if (!query && pathPart.includes("=")) {
    // Query options were pasted into the database-name slot: retryWrites=true&w=majority
    query = `?${pathPart}`;
  } else {
    dbName = pathPart;
  }

  if (!dbName) dbName = DEFAULT_DB_NAME;

  const rebuilt = `${prefix}${dbName}${query}`;
  return { url: rebuilt, normalized: rebuilt !== raw, dbName };
}

const rawDbUrl = process.env.ATLASDB_URL || `mongodb://127.0.0.1:27017/${DEFAULT_DB_NAME}`;
const normalizedDb = normalizeDbUrl(rawDbUrl);
const dbUrl = normalizedDb.url;
if (normalizedDb.normalized) {
  console.log(`ATLASDB_URL was malformed (missing database name or '?' separator); using database "${normalizedDb.dbName}". Fix the Render environment variable to remove this warning.`);
}

// Connect DB
main()
  .then(() => console.log("Connected to MongoDB Wanderlust Database"))
  .catch(err => {
    // Never log the raw connection string (it contains credentials).
    const safeMessage = err && err.message
      ? String(err.message).replace(/mongodb(\+srv)?:\/\/[^\s"']+/gi, "mongodb://<redacted>")
      : String(err);
    console.log("Database connection error:", safeMessage);
  });

async function main() {
  await mongoose.connect(dbUrl);
}

// View engine
app.set("view engine", "ejs");
app.set("views", path.join(__dirname, "views"));
app.engine('ejs', ejsMate);

// Render terminates TLS at its proxy, so trust the first proxy hop in production
// for secure cookies and correct client IPs.
if (process.env.NODE_ENV === "production") {
  app.set("trust proxy", 1);
}
app.disable("x-powered-by");

// Middlewares
app.use(express.urlencoded({ extended: true }));
app.use(express.json());
app.use(methodOverride("_method"));
app.use(express.static(path.join(__dirname, "/public"), {
  maxAge: process.env.NODE_ENV === "production" ? "7d" : 0,
  etag: true,
  index: false,
}));

// Health check (Render / uptime monitors). Reports connection state only — never secrets.
app.get("/healthz", (req, res) => {
  const states = ["disconnected", "connected", "connecting", "disconnecting"];
  const database = states[mongoose.connection.readyState] || "unknown";
  const healthy = database === "connected";
  res.status(healthy ? 200 : 503).json({
    status: healthy ? "ok" : "degraded",
    database,
  });
});

// Session store
const store = MongoStore.create({
  mongoUrl: dbUrl,
  crypto: {
    secret: process.env.SESSION_SECRET || "wanderlustsupersecretcode",
  },
  touchAfter: 24 * 3600,
});

store.on("error", (err) => {
  console.log("ERROR in MONGO SESSION STORE", err);
});

const sessionOptions = {
  store,
  secret: process.env.SESSION_SECRET || "wanderlustsupersecretcode",
  resave: false,
  // Don't create a DB-backed session (and a Set-Cookie header) for anonymous
  // visitors who haven't logged in or triggered a flash message. This removes a
  // Atlas round-trip from every public page request.
  saveUninitialized: false,
  cookie: {
    maxAge: 7 * 24 * 60 * 60 * 1000,
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production" ? "auto" : false,
  },
};

app.use(session(sessionOptions));
app.use(flash());

// Passport
app.use(passport.initialize());
app.use(passport.session());
passport.use(new LocalStrategy(User.authenticate()));
passport.serializeUser(User.serializeUser());
passport.deserializeUser(User.deserializeUser());

// Locals middleware
app.use(async (req, res, next) => {
  // Reading flashes mutates req.session, which would create a session for every
  // anonymous visitor. Only read them when a flash payload actually exists.
  const hasFlash = Boolean(req.session && req.session.flash);
  res.locals.success  = hasFlash ? req.flash("success") : [];
  res.locals.error    = hasFlash ? req.flash("error") : [];
  res.locals.currUser = req.user;
  res.locals.search   = req.query.search || '';
  res.locals.currPath = req.path;
  res.locals.unreadNotifications = 0;
  res.locals.unreadMessages = 0;

  if (req.user) {
    try {
      const [unreadNotifications, unreadMessages] = await Promise.all([
        Notification.countDocuments({ user: req.user._id, read: false }),
        Message.countDocuments({ recipient: req.user._id, read: false }),
      ]);
      res.locals.unreadNotifications = unreadNotifications;
      res.locals.unreadMessages = unreadMessages;
    } catch (e) {
      // safe fallback
    }
  }

  next();
});

// Mount Routes
app.use("/listings", listingRouter);
app.use("/listings/:id/reviews", reviewRouter);
app.use("/experiences", experienceRouter);
app.use("/wishlists", wishlistRouter);
app.use("/host", hostRouter);
app.use("/messages", messageRouter);
app.use("/notifications", notificationRouter);
app.use("/admin", adminRouter);
app.use("/", bookingRouter);
app.use("/", tripRouter);
app.use("/", profileRouter);
app.use("/", userRouter);
app.use("/", pagesRouter); // includes home page "/"

// 404
app.all("*", (req, res, next) => {
  next(new ExpressError(404, "Page Not Found!"));
});

// Error handler
app.use((err, req, res, next) => {
  let { statusCode = 500, message = "Something went wrong!" } = err;
  res.status(statusCode).render("error.ejs", { message, statusCode });
});

// Server
const PORT = process.env.PORT || 8080;
if (process.env.NODE_ENV !== "test") {
  app.listen(PORT, () => {
    // console.log(`Wanderlust Server is listening on port ${PORT}`);
    console.log(`http://localhost:${PORT}`);
  });
}

module.exports = app;