const express = require("express");
const router = express.Router();
const wishlistController = require("../controllers/wishlist");
const { isLoggedIn } = require("../middleware");
const wrapAsync = require("../utils/wrapAsync");

// All wishboards
router.get("/", isLoggedIn, wrapAsync(wishlistController.index));

// Create wishboard collection
router.post("/", isLoggedIn, wrapAsync(wishlistController.create));

// Toggle listing (AJAX)
router.post("/toggle", wrapAsync(wishlistController.toggleListing));

// View single wishboard
router.get("/:id", wrapAsync(wishlistController.show));

// Update/rename wishboard
router.post("/:id/update", isLoggedIn, wrapAsync(wishlistController.update));

// Delete wishboard
router.delete("/:id", isLoggedIn, wrapAsync(wishlistController.destroy));

module.exports = router;
