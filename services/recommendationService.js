const Listing = require("../models/listing");
const Booking = require("../models/booking");
const Wishlist = require("../models/wishlist");

const personalityCategoryMap = {
    "Adventure": ["mountains", "camping", "adventure"],
    "Beach": ["beach", "boats", "amazing-pools"],
    "Luxury": ["castles", "amazing-pools", "luxury"],
    "Nature": ["farms", "arctic", "camping", "nature", "mountains"],
    "Food": ["iconic-cities", "rooms", "food"],
    "Culture": ["iconic-cities", "castles", "rooms"],
    "Family": ["farms", "rooms", "family", "amazing-pools"],
    "Couple": ["domes", "castles", "beach", "couples"],
    "Solo": ["rooms", "trending", "adventure", "solo"],
    "Budget": ["camping", "rooms", "budget"]
};

async function getRecommendations(user) {
    let recommendations = [];
    let reason = "Trending Across Wanderlust";

    if (user && user.travelPersonality && user.travelPersonality.length > 0) {
        // Collect target categories
        let targetCategories = [];
        user.travelPersonality.forEach(p => {
            if (personalityCategoryMap[p]) {
                targetCategories.push(...personalityCategoryMap[p]);
            }
        });
        targetCategories = Array.from(new Set(targetCategories));

        recommendations = await Listing.find({
            category: { $in: targetCategories },
            status: "active"
        })
            .populate({ path: "reviews", select: "rating" })
            .limit(8)
            .lean();

        reason = `Curated for your ${user.travelPersonality.join(" & ")} Travel Style`;
    }

    // Fallback or supplement with user's past booking locations
    if (user && recommendations.length < 4) {
        const pastBookings = await Booking.find({ user: user._id }).populate("listing").limit(3).lean();
        if (pastBookings.length > 0) {
            const locations = pastBookings.map(b => b.listing?.location).filter(Boolean);
            if (locations.length > 0) {
                const similarListings = await Listing.find({
                    location: { $in: locations },
                    status: "active"
                }).populate({ path: "reviews", select: "rating" }).limit(4).lean();

                recommendations = [...recommendations, ...similarListings];
                reason = `Because you previously booked stays in ${locations[0]}`;
            }
        }
    }

    // Default high-rated stays
    if (recommendations.length === 0) {
        recommendations = await Listing.find({ status: "active" })
            .populate({ path: "reviews", select: "rating" })
            .sort({ "reviews.length": -1, createdAt: -1 })
            .limit(8)
            .lean();
        reason = "Trending Stays Loved by Travelers";
    }

    // Remove duplicates
    const uniqueMap = new Map();
    recommendations.forEach(item => {
        if (item && item._id && !uniqueMap.has(item._id.toString())) {
            uniqueMap.set(item._id.toString(), item);
        }
    });

    return {
        recommendations: Array.from(uniqueMap.values()),
        reason
    };
}

async function getSustainableStays() {
    return await Listing.find({ ecoScore: { $gte: 75 }, status: "active" })
        .populate({ path: "reviews", select: "rating" })
        .sort({ ecoScore: -1 })
        .limit(6)
        .lean();
}

module.exports = {
    getRecommendations,
    getSustainableStays,
    personalityCategoryMap
};
