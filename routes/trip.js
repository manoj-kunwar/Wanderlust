const express = require("express");
const router = express.Router();
const tripController = require("../controllers/trip");
const { isLoggedIn } = require("../middleware");
const wrapAsync = require("../utils/wrapAsync");

// AI Trip Planner page
router.get("/ai-planner", tripController.renderAiPlanner);

// Generate trip with AI
router.post("/ai-planner/generate", isLoggedIn, wrapAsync(tripController.generateTrip));

// Interactive Trip Plan Dashboard
router.get("/trips/plan/:id", wrapAsync(tripController.showTripPlan));

// Ask AI to modify itinerary/budget
router.post("/trips/plan/:id/ai-modify", isLoggedIn, wrapAsync(tripController.modifyTripWithAi));

// Add activity
router.post("/trips/plan/:id/activity", isLoggedIn, wrapAsync(tripController.addActivity));

// Delete activity
router.post("/trips/plan/:id/activity/:actId/delete", isLoggedIn, wrapAsync(tripController.deleteActivity));

// Activity level vote & comment
router.post("/trips/plan/:id/activity/:actId/vote", isLoggedIn, wrapAsync(tripController.voteActivity));
router.post("/trips/plan/:id/activity/:actId/comment", isLoggedIn, wrapAsync(tripController.commentActivity));

// Update budget
router.post("/trips/plan/:id/budget", isLoggedIn, wrapAsync(tripController.updateBudget));

// Add member (group planning)
router.post("/trips/plan/:id/members", isLoggedIn, wrapAsync(tripController.addMember));

// Create vote option
router.post("/trips/plan/:id/votes", isLoggedIn, wrapAsync(tripController.createVoteOption));

// Cast vote
router.post("/trips/plan/:id/votes/:voteId/cast", isLoggedIn, wrapAsync(tripController.castVote));

// Add comment
router.post("/trips/plan/:id/comments", isLoggedIn, wrapAsync(tripController.addComment));

// Delete trip plan
router.delete("/trips/plan/:id", isLoggedIn, wrapAsync(tripController.destroy));

module.exports = router;
