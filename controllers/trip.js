const Trip = require("../models/trip");
const User = require("../models/user");
const Listing = require("../models/listing");
const Experience = require("../models/experience");
const { generatePlan, modifyPlan } = require("../services/aiPlannerService");

// In-memory rate limiting map for AI endpoints (10 calls per 5 minutes per user)
const aiRateLimitMap = new Map();

function checkAiRateLimit(userId) {
    if (!userId) return true;
    const now = Date.now();
    const windowMs = 5 * 60 * 1000;
    const maxCalls = 10;

    let userRecord = aiRateLimitMap.get(userId.toString());
    if (!userRecord || now - userRecord.startTime > windowMs) {
        userRecord = { startTime: now, count: 1 };
        aiRateLimitMap.set(userId.toString(), userRecord);
        return true;
    }

    if (userRecord.count >= maxCalls) {
        return false;
    }

    userRecord.count += 1;
    return true;
}

// Helper to check user access level on trip
function getTripPermissions(trip, userId) {
    if (!userId) return { canView: false, canEdit: false, isOwner: false, role: null };
    const isCreator = trip.creator && (trip.creator._id ? trip.creator._id.equals(userId) : trip.creator.equals(userId));
    const memberEntry = trip.members.find(m => m.user && (m.user._id ? m.user._id.equals(userId) : m.user.equals(userId)));

    if (isCreator) {
        return { canView: true, canEdit: true, isOwner: true, role: "owner" };
    }
    if (memberEntry) {
        const canEdit = memberEntry.role === "owner" || memberEntry.role === "editor";
        return { canView: true, canEdit, isOwner: memberEntry.role === "owner", role: memberEntry.role };
    }
    return { canView: false, canEdit: false, isOwner: false, role: null };
}

// Render AI Trip Planner generator page
module.exports.renderAiPlanner = (req, res) => {
    const today = new Date().toISOString().split("T")[0];
    const defaultEnd = new Date(Date.now() + 5 * 24 * 60 * 60 * 1000).toISOString().split("T")[0];

    res.render("trips/ai-planner", {
        preset: req.query.preset || "",
        today,
        defaultEnd
    });
};

// Generate trip with AI and save to MongoDB
module.exports.generateTrip = async (req, res) => {
    const {
        destination,
        startDate,
        endDate,
        days,
        travelers,
        budget,
        currency,
        travelStyle,
        interests,
        foodPreference,
        accommodationPreference,
        startingLocation
    } = req.body;

    // Server-side validation
    if (!destination || destination.trim().length === 0) {
        req.flash("error", "Destination is required for planning your trip.");
        return res.redirect("/ai-planner");
    }

    if (destination.trim().length > 100) {
        req.flash("error", "Destination name is too long.");
        return res.redirect("/ai-planner");
    }

    let parsedStart = null;
    let parsedEnd = null;
    if (startDate && endDate) {
        parsedStart = new Date(startDate);
        parsedEnd = new Date(endDate);
        if (isNaN(parsedStart) || isNaN(parsedEnd)) {
            req.flash("error", "Please provide valid travel dates.");
            return res.redirect("/ai-planner");
        }
        if (parsedEnd < parsedStart) {
            req.flash("error", "End date must be after or equal to the start date.");
            return res.redirect("/ai-planner");
        }
    }

    const numTravelers = Math.max(1, Math.min(50, parseInt(travelers, 10) || 2));
    const totalBudget = Math.max(2000, parseFloat(budget) || 30000);

    // Rate limit check
    if (!checkAiRateLimit(req.user._id)) {
        req.flash("error", "Too many AI generation requests. Please wait a few moments before trying again.");
        return res.redirect("/ai-planner");
    }

    try {
        const planData = await generatePlan({
            destination: destination.trim(),
            startDate: parsedStart,
            endDate: parsedEnd,
            days,
            travelers: numTravelers,
            budget: totalBudget,
            currency: currency || "INR",
            travelStyle: travelStyle || "Balanced",
            interests: interests || [],
            foodPreference: foodPreference || "Any",
            accommodationPreference: accommodationPreference || "Any",
            startingLocation: (startingLocation || "").trim()
        });

        const newTrip = new Trip({
            ...planData,
            creator: req.user._id,
            members: [{ user: req.user._id, role: "owner" }],
            isCollaborative: false
        });

        await newTrip.save();
        req.flash("success", `AI Smart Trip planned for ${destination.trim()}! Saved to your Wanderlust trips.`);
        res.redirect(`/trips/plan/${newTrip._id}`);
    } catch (err) {
        console.error("AI Planner generation error:", err);
        req.flash("error", "Unable to generate your trip right now. Please try again.");
        res.redirect("/ai-planner");
    }
};

// View interactive Trip Dashboard (Itinerary, Budget, Map, Group, Voting)
module.exports.showTripPlan = async (req, res) => {
    const { id } = req.params;
    const trip = await Trip.findById(id)
        .populate("creator")
        .populate("members.user")
        .populate("comments.user")
        .populate("votes.voters")
        .populate("recommendedStay.listing")
        .populate({
            path: "itinerary.activities.listing",
            populate: { path: "owner" }
        })
        .populate({
            path: "itinerary.activities.experience",
            populate: { path: "host" }
        })
        .populate("itinerary.activities.comments.user")
        .populate("itinerary.activities.votes");

    if (!trip) {
        req.flash("error", "Trip plan not found.");
        return res.redirect("/trips");
    }

    const perms = getTripPermissions(trip, req.user ? req.user._id : null);
    if (!perms.canView) {
        req.flash("error", "You do not have access to view this trip plan.");
        return res.redirect("/trips");
    }

    const isCreator = perms.isOwner;
    const isMember = true;
    const userRole = perms.role;
    const canEdit = perms.canEdit;

    // Calculate budget statistics
    const bd = trip.budget.breakdown || {};
    const estimatedTotal = (bd.accommodation || 0) + (bd.transport || 0) + (bd.food || 0) + (bd.activities || 0) + (bd.miscellaneous || 0);
    const remaining = trip.budget.total - estimatedTotal;
    const perPerson = Math.round(estimatedTotal / Math.max(1, trip.travelers));
    const perDay = Math.round(estimatedTotal / Math.max(1, trip.days));

    res.render("trips/plan-show", {
        trip,
        isCreator,
        isMember,
        userRole,
        canEdit,
        estimatedTotal,
        remaining,
        perPerson,
        perDay,
        mapToken: process.env.MAP_TOKEN || ""
    });
};

// Modify Trip with AI (Only owner or editor)
module.exports.modifyTripWithAi = async (req, res) => {
    const { id } = req.params;
    const { prompt } = req.body;

    if (!prompt || prompt.trim() === "") {
        req.flash("error", "Please provide modification instructions for the AI.");
        return res.redirect(`/trips/plan/${id}`);
    }

    if (prompt.trim().length > 500) {
        req.flash("error", "Modification request is too long. Please keep under 500 characters.");
        return res.redirect(`/trips/plan/${id}`);
    }

    const trip = await Trip.findById(id);
    if (!trip) {
        req.flash("error", "Trip plan not found.");
        return res.redirect("/trips");
    }

    const perms = getTripPermissions(trip, req.user._id);
    if (!perms.canEdit) {
        req.flash("error", "You do not have permission to modify this trip's itinerary.");
        return res.redirect(`/trips/plan/${id}`);
    }

    // Rate limiting check
    if (!checkAiRateLimit(req.user._id)) {
        req.flash("error", "Too many AI modification requests. Please wait a moment before trying again.");
        return res.redirect(`/trips/plan/${id}`);
    }

    try {
        const result = await modifyPlan({
            trip,
            modificationPrompt: prompt.trim()
        });

        trip.itinerary = result.itinerary;
        trip.budget = result.budget;
        await trip.save();

        if (req.xhr || req.headers.accept?.includes("application/json")) {
            return res.json({
                success: true,
                message: result.note || "Itinerary modified successfully!",
                budget: trip.budget,
                itinerary: trip.itinerary
            });
        }

        req.flash("success", `AI Modification Applied: ${result.note || "Itinerary updated!"}`);
        res.redirect(`/trips/plan/${id}`);
    } catch (err) {
        console.error("AI Modification error:", err);
        req.flash("error", "Unable to modify your trip right now. Please try again.");
        res.redirect(`/trips/plan/${id}`);
    }
};

// Toggle Vote on a specific Activity (Thumbs up 👍)
module.exports.voteActivity = async (req, res) => {
    const { id, actId } = req.params;
    const trip = await Trip.findById(id);
    if (!trip) {
        req.flash("error", "Trip not found.");
        return res.redirect("/trips");
    }

    const perms = getTripPermissions(trip, req.user._id);
    if (!perms.canView) {
        req.flash("error", "You must be a member of this trip to vote.");
        return res.redirect("/trips");
    }

    let targetAct = null;
    for (const day of trip.itinerary) {
        targetAct = day.activities.id(actId);
        if (targetAct) break;
    }

    if (!targetAct) {
        req.flash("error", "Activity not found.");
        return res.redirect(`/trips/plan/${id}`);
    }

    if (!targetAct.votes) targetAct.votes = [];
    const voteIdx = targetAct.votes.findIndex(uId => uId.equals(req.user._id));
    if (voteIdx > -1) {
        targetAct.votes.splice(voteIdx, 1);
        req.flash("success", "Vote removed.");
    } else {
        targetAct.votes.push(req.user._id);
        req.flash("success", "Vote recorded! 👍");
    }

    await trip.save();
    res.redirect(`/trips/plan/${id}#act-${actId}`);
};

// Add comment to a specific Activity (💬)
module.exports.commentActivity = async (req, res) => {
    const { id, actId } = req.params;
    const { text } = req.body;

    if (!text || text.trim() === "") {
        req.flash("error", "Comment cannot be empty.");
        return res.redirect(`/trips/plan/${id}#act-${actId}`);
    }

    const trip = await Trip.findById(id);
    if (!trip) {
        req.flash("error", "Trip not found.");
        return res.redirect("/trips");
    }

    const perms = getTripPermissions(trip, req.user._id);
    if (!perms.canView) {
        req.flash("error", "You must be a member of this trip to post comments.");
        return res.redirect("/trips");
    }

    let targetAct = null;
    for (const day of trip.itinerary) {
        targetAct = day.activities.id(actId);
        if (targetAct) break;
    }

    if (!targetAct) {
        req.flash("error", "Activity not found.");
        return res.redirect(`/trips/plan/${id}`);
    }

    if (!targetAct.comments) targetAct.comments = [];
    targetAct.comments.push({
        user: req.user._id,
        text: text.trim()
    });

    await trip.save();
    req.flash("success", "Activity comment posted 💬");
    res.redirect(`/trips/plan/${id}#act-${actId}`);
};

// Add activity to a day (Only owner or editor)
module.exports.addActivity = async (req, res) => {
    const { id } = req.params;
    const { day, title, time, category, location, cost, notes } = req.body;

    const trip = await Trip.findById(id);
    if (!trip) {
        req.flash("error", "Trip not found.");
        return res.redirect("/trips");
    }

    const perms = getTripPermissions(trip, req.user._id);
    if (!perms.canEdit) {
        req.flash("error", "You do not have permission to modify this trip's itinerary.");
        return res.redirect(`/trips/plan/${id}`);
    }

    const dayNum = Number(day) || 1;
    let dayObj = trip.itinerary.find(d => d.day === dayNum);
    if (!dayObj) {
        dayObj = { day: dayNum, theme: `Day ${dayNum}`, activities: [] };
        trip.itinerary.push(dayObj);
    }

    // Default coordinates based on first activity or destination
    const baseCoords = trip.itinerary[0]?.activities[0]?.coordinates || [73.8567, 15.2993];

    dayObj.activities.push({
        title: title.trim(),
        time: time || "10:00",
        category: category || "activity",
        location: location || "",
        coordinates: baseCoords,
        cost: Number(cost) || 0,
        notes: notes || ""
    });

    // Update estimated budget
    const addedCost = Number(cost) || 0;
    if (addedCost > 0) {
        if (category === "food") trip.budget.breakdown.food = (trip.budget.breakdown.food || 0) + addedCost;
        else trip.budget.breakdown.activities = (trip.budget.breakdown.activities || 0) + addedCost;
        trip.budget.estimated = (trip.budget.estimated || 0) + addedCost;
        trip.budget.remaining = trip.budget.total - trip.budget.estimated;
    }

    await trip.save();
    req.flash("success", `Added activity to Day ${dayNum}!`);
    res.redirect(`/trips/plan/${id}#day-${dayNum}`);
};

// Delete activity (Only owner or editor)
module.exports.deleteActivity = async (req, res) => {
    const { id, actId } = req.params;
    const trip = await Trip.findById(id);
    if (!trip) {
        req.flash("error", "Trip not found.");
        return res.redirect("/trips");
    }

    const perms = getTripPermissions(trip, req.user._id);
    if (!perms.canEdit) {
        req.flash("error", "You do not have permission to modify this trip's itinerary.");
        return res.redirect(`/trips/plan/${id}`);
    }

    let removedCost = 0;
    let removedCategory = "activity";

    trip.itinerary.forEach(day => {
        const found = day.activities.id(actId);
        if (found) {
            removedCost = found.cost || 0;
            removedCategory = found.category || "activity";
        }
        day.activities = day.activities.filter(a => !a._id.equals(actId));
    });

    // Recalculate budget
    if (removedCost > 0) {
        if (removedCategory === "food") {
            trip.budget.breakdown.food = Math.max(0, (trip.budget.breakdown.food || 0) - removedCost);
        } else {
            trip.budget.breakdown.activities = Math.max(0, (trip.budget.breakdown.activities || 0) - removedCost);
        }
        trip.budget.estimated = Math.max(0, (trip.budget.estimated || 0) - removedCost);
        trip.budget.remaining = trip.budget.total - trip.budget.estimated;
    }

    await trip.save();
    req.flash("success", "Activity removed from itinerary.");
    res.redirect(`/trips/plan/${id}`);
};

// Update Budget estimates (Only owner or editor)
module.exports.updateBudget = async (req, res) => {
    const { id } = req.params;
    const { total, accommodation, transport, food, activities, miscellaneous } = req.body;

    const trip = await Trip.findById(id);
    if (!trip) {
        req.flash("error", "Trip not found.");
        return res.redirect("/trips");
    }

    const perms = getTripPermissions(trip, req.user._id);
    if (!perms.canEdit) {
        req.flash("error", "You do not have permission to edit the trip budget.");
        return res.redirect(`/trips/plan/${id}`);
    }

    if (total) trip.budget.total = Number(total);
    trip.budget.breakdown = {
        accommodation: Number(accommodation) || 0,
        transport: Number(transport) || 0,
        food: Number(food) || 0,
        activities: Number(activities) || 0,
        miscellaneous: Number(miscellaneous) || 0
    };

    const est = trip.budget.breakdown.accommodation +
        trip.budget.breakdown.transport +
        trip.budget.breakdown.food +
        trip.budget.breakdown.activities +
        trip.budget.breakdown.miscellaneous;

    trip.budget.estimated = est;
    trip.budget.remaining = trip.budget.total - est;

    await trip.save();
    req.flash("success", "Budget breakdown updated successfully!");
    res.redirect(`/trips/plan/${id}#budget-section`);
};

// Invite / add member to group trip (Only owner or editor)
module.exports.addMember = async (req, res) => {
    const { id } = req.params;
    const { identifier, role } = req.body;

    const trip = await Trip.findById(id);
    if (!trip) {
        req.flash("error", "Trip not found.");
        return res.redirect("/trips");
    }

    const perms = getTripPermissions(trip, req.user._id);
    if (!perms.canEdit) {
        req.flash("error", "You do not have permission to invite members.");
        return res.redirect(`/trips/plan/${id}`);
    }

    const invitee = await User.findOne({
        $or: [{ username: identifier.trim() }, { email: identifier.trim().toLowerCase() }]
    });

    if (!invitee) {
        req.flash("error", `User "${identifier}" not found. Ask them to sign up on Wanderlust!`);
        return res.redirect(`/trips/plan/${id}#group-section`);
    }

    const alreadyMember = trip.members.some(m => m.user && (m.user._id ? m.user._id.equals(invitee._id) : m.user.equals(invitee._id)));
    if (alreadyMember) {
        req.flash("error", `${invitee.username} is already part of this trip!`);
        return res.redirect(`/trips/plan/${id}#group-section`);
    }

    const memberRole = ["editor", "viewer"].includes(role) ? role : "editor";
    trip.members.push({ user: invitee._id, role: memberRole });
    trip.isCollaborative = true;
    await trip.save();

    req.flash("success", `Added ${invitee.username} as ${memberRole} to the trip!`);
    res.redirect(`/trips/plan/${id}#group-section`);
};

// Create a voting option (Only trip members)
module.exports.createVoteOption = async (req, res) => {
    const { id } = req.params;
    const { category, title, description } = req.body;

    const trip = await Trip.findById(id);
    if (!trip) {
        req.flash("error", "Trip not found.");
        return res.redirect("/trips");
    }

    const perms = getTripPermissions(trip, req.user._id);
    if (!perms.canEdit) {
        req.flash("error", "You do not have permission to add voting options.");
        return res.redirect(`/trips/plan/${id}`);
    }

    trip.votes.push({
        category: category || "Activities",
        title: title.trim(),
        description: description || "",
        voters: [req.user._id]
    });

    await trip.save();
    req.flash("success", "Voting option created!");
    res.redirect(`/trips/plan/${id}#voting-section`);
};

// Cast or toggle vote (Any trip member)
module.exports.castVote = async (req, res) => {
    const { id, voteId } = req.params;
    const trip = await Trip.findById(id);
    if (!trip) {
        req.flash("error", "Trip not found.");
        return res.redirect("/trips");
    }

    const perms = getTripPermissions(trip, req.user._id);
    if (!perms.canView) {
        req.flash("error", "You must be a member of this trip to vote.");
        return res.redirect("/trips");
    }

    const voteOption = trip.votes.id(voteId);
    if (!voteOption) {
        req.flash("error", "Voting option not found.");
        return res.redirect(`/trips/plan/${id}`);
    }

    const voterIndex = voteOption.voters.findIndex(uId => uId.equals(req.user._id));
    if (voterIndex > -1) {
        voteOption.voters.splice(voterIndex, 1);
        req.flash("success", "Vote removed.");
    } else {
        voteOption.voters.push(req.user._id);
        req.flash("success", "Vote recorded!");
    }

    await trip.save();
    res.redirect(`/trips/plan/${id}#voting-section`);
};

// Add comment to group trip discussion (Any trip member)
module.exports.addComment = async (req, res) => {
    const { id } = req.params;
    const { text } = req.body;

    if (!text || text.trim() === "") {
        req.flash("error", "Comment cannot be empty.");
        return res.redirect(`/trips/plan/${id}#comments-section`);
    }

    const trip = await Trip.findById(id);
    if (!trip) {
        req.flash("error", "Trip not found.");
        return res.redirect("/trips");
    }

    const perms = getTripPermissions(trip, req.user._id);
    if (!perms.canView) {
        req.flash("error", "You must be a member of this trip to post comments.");
        return res.redirect("/trips");
    }

    trip.comments.push({
        user: req.user._id,
        text: text.trim()
    });

    await trip.save();
    req.flash("success", "Comment posted.");
    res.redirect(`/trips/plan/${id}#comments-section`);
};

// Delete trip plan (Only trip creator)
module.exports.destroy = async (req, res) => {
    const { id } = req.params;
    const trip = await Trip.findById(id);

    if (!trip) {
        req.flash("error", "Trip not found.");
        return res.redirect("/trips");
    }

    if (!trip.creator.equals(req.user._id)) {
        req.flash("error", "Only the trip creator can delete this trip plan.");
        return res.redirect("/trips");
    }

    await Trip.findByIdAndDelete(id);
    req.flash("success", "Trip plan deleted.");
    res.redirect("/trips");
};
