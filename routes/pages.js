const express = require("express");
const router = express.Router();
const homeController = require("../controllers/home");
const wrapAsync = require("../utils/wrapAsync");

// Home Page
router.get("/", wrapAsync(homeController.renderHome));

// Destinations Guide
router.get("/destinations", wrapAsync(homeController.renderDestinations));

// Trust & Safety
router.get("/trust", homeController.renderTrustSafety);
router.get("/safety", homeController.renderTrustSafety);

// Help Centre
router.get("/help",          (req, res) => res.render("pages/help"));
router.get("/help/home",     (req, res) => res.render("pages/help-home"));
router.get("/help/booking",  (req, res) => res.render("pages/help-booking"));
router.get("/help/payments", (req, res) => res.render("pages/help-payments"));
router.get("/help/safety",   (req, res) => res.render("pages/help-safety"));
router.get("/help/reviews",  (req, res) => res.render("pages/help-reviews"));
router.get("/help/account",  (req, res) => res.render("pages/help-account"));

// Other pages
router.get("/refer-host",    (req, res) => res.render("pages/refer-host"));
router.get("/co-host",       (req, res) => res.render("pages/co-host"));

// Legal pages
router.get("/privacy",       (req, res) => res.render("pages/privacy"));
router.get("/terms",         (req, res) => res.render("pages/terms"));

module.exports = router;