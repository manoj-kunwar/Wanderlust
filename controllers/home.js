const Listing = require("../models/listing");
const Experience = require("../models/experience");
const Wishlist = require("../models/wishlist");
const { getRecommendations, getSustainableStays } = require("../services/recommendationService");

module.exports.renderHome = async (req, res) => {
    // Trending stays
    const trendingStays = await Listing.find({ status: "active" })
        .populate("reviews")
        .sort({ createdAt: -1 })
        .limit(8);

    // Recommended experiences
    const experiences = await Experience.find()
        .populate("host")
        .sort({ rating: -1 })
        .limit(4);

    // Sustainable eco-friendly stays
    const sustainableStays = await getSustainableStays();

    // Personalized recommendations
    const { recommendations, reason } = await getRecommendations(req.user);

    // User's wishlist IDs for reactive heart buttons
    let userWishlistIds = [];
    if (req.user) {
        const wishlists = await Wishlist.find({ user: req.user._id });
        wishlists.forEach(w => {
            w.listings.forEach(id => userWishlistIds.push(id.toString()));
        });
    }

    res.render("pages/home", {
        trendingStays,
        experiences,
        sustainableStays,
        recommendations,
        reason,
        userWishlistIds
    });
};

module.exports.renderDestinations = async (req, res) => {
    const popularDestinations = [
        { name: "Goa", country: "India", tagline: "Sun-drenched beaches & colonial Portuguese villas", image: "https://images.unsplash.com/photo-1512343879784-a960bf40e7f2?auto=format&fit=crop&w=800&q=80", count: await Listing.countDocuments({ location: /Goa/i }) },
        { name: "Manali", country: "India", tagline: "Himalayan pine valleys & alpine adventure", image: "https://images.unsplash.com/photo-1626621341517-bbf3d9990a23?auto=format&fit=crop&w=800&q=80", count: await Listing.countDocuments({ location: /Manali/i }) },
        { name: "Jaipur", country: "India", tagline: "The Royal Pink City, majestic forts & palaces", image: "https://images.unsplash.com/photo-1599661046289-e31897846e41?auto=format&fit=crop&w=800&q=80", count: await Listing.countDocuments({ location: /Jaipur/i }) },
        { name: "Malibu", country: "United States", tagline: "Pacific oceanfront cliffs & legendary surf", image: "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=800&q=80", count: await Listing.countDocuments({ location: /Malibu/i }) },
        { name: "Florence", country: "Italy", tagline: "Renaissance art, Tuscan hills & vineyards", image: "https://images.unsplash.com/photo-1529260830199-42c24126f198?auto=format&fit=crop&w=800&q=80", count: await Listing.countDocuments({ country: /Italy/i }) },
        { name: "Swiss Alps", country: "Switzerland", tagline: "Snow-capped peaks, azure lakes & alpine chalets", image: "https://images.unsplash.com/photo-1530122037265-a5f1f91d3b99?auto=format&fit=crop&w=800&q=80", count: await Listing.countDocuments({ country: /Switzerland/i }) }
    ];

    res.render("pages/destinations", { popularDestinations });
};

module.exports.renderTrustSafety = (req, res) => {
    res.render("pages/trust-safety");
};
