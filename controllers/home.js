const Listing = require("../models/listing");
const Experience = require("../models/experience");
const Wishlist = require("../models/wishlist");
const { getRecommendations, getSustainableStays } = require("../services/recommendationService");
const { responsiveImage } = require("../utils/images");

const HERO_IMAGE = "https://images.unsplash.com/photo-1512343879784-a960bf40e7f2?auto=format&fit=crop&w=1400&q=80";
const CARD_IMAGE_SIZES = "(max-width: 575px) 92vw, (max-width: 991px) 46vw, 380px";
const PUBLIC_STAY_FIELDS = "title location country price image guests bedrooms bathrooms beds category ecoScore isVerified amenities ecoFeatures createdAt reviews";

module.exports.renderHome = async (req, res) => {
    // Run every independent query in parallel — each Atlas round-trip is costly
    // from Render, so sequential awaits here used to add ~1.5s of TTFB.
    const [trendingStays, experiences, sustainableStays, recommendationResult, wishlists] = await Promise.all([
        Listing.find({ status: "active" })
            .select(PUBLIC_STAY_FIELDS)
            .populate({ path: "reviews", select: "rating" })
            .sort({ createdAt: -1 })
            .limit(8)
            .lean(),
        Experience.find()
            .sort({ rating: -1 })
            .limit(4)
            .lean(),
        getSustainableStays(),
        getRecommendations(req.user),
        req.user ? Wishlist.find({ user: req.user._id }).lean() : Promise.resolve([]),
    ]);

    const { recommendations, reason } = recommendationResult;

    // User's wishlist IDs for reactive heart buttons
    const userWishlistIds = [];
    wishlists.forEach(w => {
        (w.listings || []).forEach(id => userWishlistIds.push(id.toString()));
    });

    // Preload the hero image so it is discovered before the CSS finishes loading.
    res.locals.preloadImage = responsiveImage(HERO_IMAGE, {
        widths: [480, 800, 1200],
        sizes: "(max-width: 991px) 92vw, 46vw",
        quality: 64,
    });

    res.render("pages/home", {
        trendingStays,
        experiences,
        sustainableStays,
        recommendations,
        reason,
        userWishlistIds,
        cardImageSizes: CARD_IMAGE_SIZES,
    });
};

module.exports.renderDestinations = async (req, res) => {
    const destinationDefs = [
        { name: "Goa", country: "India", tagline: "Sun-drenched beaches & colonial Portuguese villas", image: "https://images.unsplash.com/photo-1512343879784-a960bf40e7f2?auto=format&fit=crop&w=800&q=80", filter: { location: /Goa/i } },
        { name: "Manali", country: "India", tagline: "Himalayan pine valleys & alpine adventure", image: "https://images.unsplash.com/photo-1626621341517-bbf3d9990a23?auto=format&fit=crop&w=800&q=80", filter: { location: /Manali/i } },
        { name: "Jaipur", country: "India", tagline: "The Royal Pink City, majestic forts & palaces", image: "https://images.unsplash.com/photo-1599661046289-e31897846e41?auto=format&fit=crop&w=800&q=80", filter: { location: /Jaipur/i } },
        { name: "Malibu", country: "United States", tagline: "Pacific oceanfront cliffs & legendary surf", image: "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=800&q=80", filter: { location: /Malibu/i } },
        { name: "Florence", country: "Italy", tagline: "Renaissance art, Tuscan hills & vineyards", image: "https://images.unsplash.com/photo-1529260830199-42c24126f198?auto=format&fit=crop&w=800&q=80", filter: { country: /Italy/i } },
        { name: "Swiss Alps", country: "Switzerland", tagline: "Snow-capped peaks, azure lakes & alpine chalets", image: "https://images.unsplash.com/photo-1530122037265-a5f1f91d3b99?auto=format&fit=crop&w=800&q=80", filter: { country: /Switzerland/i } }
    ];

    const counts = await Promise.all(
        destinationDefs.map(d => Listing.countDocuments(d.filter))
    );
    const popularDestinations = destinationDefs.map((d, i) => ({
        name: d.name,
        country: d.country,
        tagline: d.tagline,
        image: d.image,
        count: counts[i],
    }));

    res.render("pages/destinations", { popularDestinations });
};

module.exports.renderTrustSafety = (req, res) => {
    res.render("pages/trust-safety");
};
