const express = require("express");
const router = express.Router();
const adminController = require("../controllers/admin");
const { isAdmin } = require("../middleware");
const wrapAsync = require("../utils/wrapAsync");

router.get("/", isAdmin, wrapAsync(adminController.dashboard));
router.post("/users/:userId/toggle-suspension", isAdmin, wrapAsync(adminController.toggleUserSuspension));
router.post("/listings/:listingId/toggle-verify", isAdmin, wrapAsync(adminController.toggleListingVerification));
router.post("/listings/:listingId/delete", isAdmin, wrapAsync(adminController.deleteListing));
router.post("/reviews/:reviewId/delete", isAdmin, wrapAsync(adminController.deleteReview));

module.exports = router;
