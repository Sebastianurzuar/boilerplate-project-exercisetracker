// server.js
require("dotenv").config();
const express = require("express");
const cors = require("cors");
const bodyParser = require("body-parser");
const mongoose = require("mongoose");

const app = express();
app.use(cors());
app.use(bodyParser.urlencoded({ extended: false }));
app.use(bodyParser.json());

// Replace MONGO_URI in .env or set environment variable
const mongoUri =
  process.env.MONGO_URI || "mongodb://127.0.0.1:27017/exercisetracker";
mongoose
  .connect(mongoUri, { useNewUrlParser: true, useUnifiedTopology: true })
  .then(() => console.log("Connected to MongoDB"))
  .catch((err) => console.error("MongoDB connection error:", err));

// Schemas
const { Schema } = mongoose;

const userSchema = new Schema(
  {
    username: { type: String, required: true },
  },
  { versionKey: false }
);

const exerciseSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    description: { type: String, required: true },
    duration: { type: Number, required: true }, // minutes
    date: { type: Date, required: true },
  },
  { versionKey: false }
);

const User = mongoose.model("User", userSchema);
const Exercise = mongoose.model("Exercise", exerciseSchema);

// Root
app.get("/", (req, res) => {
  res.sendFile(__dirname + "/public/index.html", (err) => {
    if (err) res.send("Exercise Tracker API");
  });
});

// Create user
// POST /api/users with form data 'username'
app.post("/api/users", async (req, res) => {
  try {
    const { username } = req.body;
    if (!username) return res.status(400).json({ error: "username required" });

    const user = new User({ username });
    await user.save();
    res.json({ username: user.username, _id: user._id.toString() });
  } catch (err) {
    console.error("ERROR EN POST /api/users:", err); // <-- IMPORTANTE
    res.status(500).json({ error: "server error" });
  }
});

// Get all users
// GET /api/users
app.get("/api/users", async (req, res) => {
  try {
    const users = await User.find({}, "username _id").exec();
    // map _id to string
    res.json(
      users.map((u) => ({ username: u.username, _id: u._id.toString() }))
    );
  } catch (err) {
    res.status(500).json({ error: "server error" });
  }
});

// Add exercise
// POST /api/users/:_id/exercises with description, duration, (optional) date
app.post("/api/users/:_id/exercises", async (req, res) => {
  try {
    const userId = req.params._id;
    const { description, duration, date } = req.body;

    if (!description || !duration)
      return res
        .status(400)
        .json({ error: "description and duration required" });

    const user = await User.findById(userId).exec();
    if (!user) return res.status(400).json({ error: "unknown userId" });

    const durNum = Number(duration);
    if (Number.isNaN(durNum))
      return res.status(400).json({ error: "duration must be a number" });

    const dateObj = date ? new Date(date) : new Date();
    if (date && dateObj.toString() === "Invalid Date")
      return res.status(400).json({ error: "Invalid date format" });

    const exercise = new Exercise({
      userId: user._id,
      description,
      duration: durNum,
      date: dateObj,
    });
    await exercise.save();

    res.json({
      _id: user._id.toString(),
      username: user.username,
      date: exercise.date.toDateString(),
      duration: exercise.duration,
      description: exercise.description,
    });
  } catch (err) {
    res.status(500).json({ error: "server error" });
  }
});

// Get logs
// GET /api/users/:_id/logs?from=yyyy-mm-dd&to=yyyy-mm-dd&limit=integer
app.get("/api/users/:_id/logs", async (req, res) => {
  try {
    const userId = req.params._id;
    const { from, to, limit } = req.query;

    const user = await User.findById(userId).exec();
    if (!user) return res.status(400).json({ error: "unknown userId" });

    const filter = { userId: user._id };
    if (from) {
      const fromDate = new Date(from);
      if (fromDate.toString() === "Invalid Date")
        return res.status(400).json({ error: "Invalid from date" });
      filter.date = { ...filter.date, $gte: fromDate };
    }
    if (to) {
      const toDate = new Date(to);
      if (toDate.toString() === "Invalid Date")
        return res.status(400).json({ error: "Invalid to date" });
      // set end of day for inclusive results
      toDate.setHours(23, 59, 59, 999);
      filter.date = { ...filter.date, $lte: toDate };
    }

    let query = Exercise.find(filter)
      .select("description duration date -_id")
      .sort({ date: "asc" });
    if (limit) {
      const lim = parseInt(limit);
      if (Number.isNaN(lim) || lim <= 0)
        return res
          .status(400)
          .json({ error: "limit must be a positive integer" });
      query = query.limit(lim);
    }

    const exercises = await query.exec();

    const log = exercises.map((e) => ({
      description: e.description,
      duration: e.duration,
      date: e.date.toDateString(),
    }));

    res.json({
      username: user.username,
      count: log.length,
      _id: user._id.toString(),
      log,
    });
  } catch (err) {
    res.status(500).json({ error: "server error" });
  }
});

// Start server
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log("Server listening on port", PORT);
});
