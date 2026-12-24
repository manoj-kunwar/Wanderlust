const express = require("express");
const router = express.Router();
const hostController = require("../controllers/host");
const { isLoggedIn, isHost } = require("../middleware");
const wrapAsync = require("../utils/wrapAsync");

// All Host routes require logged-in Host role
router.use(isLoggedIn, isHost);

// Host overview dashboard
router.get("/dashboard", wrapAsync(hostController.dashboard));

// My Listings (Only listings owned by logged-in host)
router.get("/listings", wrapAsync(hostController.myListings));

// Host Bookings (Stays and Experiences on host's inventory)
router.get("/bookings", wrapAsync(hostController.hostBookings));

// Host Experiences Management
router.get("/experiences", wrapAsync(hostController.hostExperiences));

// Host availability calendar
router.get("/calendar", wrapAsync(hostController.calendar));
router.get("/availability", wrapAsync(hostController.calendar));

// Block dates
router.post("/calendar/block", wrapAsync(hostController.blockDates));

// Unblock dates
router.post("/calendar/unblock", wrapAsync(hostController.unblockDates));

// Host Earnings breakdown
router.get("/earnings", wrapAsync(hostController.earnings));

module.exports = router;
