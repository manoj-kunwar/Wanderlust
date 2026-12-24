const express = require("express");
const router = express.Router();
const bookingController = require("../controllers/booking");
const { isLoggedIn, validateBooking } = require("../middleware");
const wrapAsync = require("../utils/wrapAsync");

// Create booking for a listing
router.post(
    "/listings/:id/bookings",
    isLoggedIn,
    validateBooking,
    wrapAsync(bookingController.createBooking)
);

// My Trips dashboard
router.get("/trips", isLoggedIn, wrapAsync(bookingController.myTrips));

// Booking confirmation page
router.get("/bookings/:id/confirmation", isLoggedIn, wrapAsync(bookingController.showConfirmation));

// View single booking details
router.get("/bookings/:id", isLoggedIn, wrapAsync(bookingController.showBooking));

// Cancel booking
router.post("/bookings/:id/cancel", isLoggedIn, wrapAsync(bookingController.cancelBooking));

module.exports = router;
