const Listing = require("../models/listing");
const Booking = require("../models/booking");
const Wishlist = require("../models/wishlist");
const mbxGeocoding = require('@mapbox/mapbox-sdk/services/geocoding');
const { responsiveImage } = require("../utils/images");
const mapToken = process.env.MAP_TOKEN;
const geocodingClient = mapToken ? mbxGeocoding({ accessToken: mapToken }) : null;

module.exports.index = async (req, res) => {
    const {
        category,
        search,
        where,
        guests,
        checkIn,
        checkOut,
        minPrice,
        maxPrice,
        amenities,
        ecoFriendly,
        minRating,
        sort
    } = req.query;

    let filter = { status: { $ne: "suspended" } };

    // Category filter
    if (category && category !== 'all') {
        filter.category = category;
    }

    // Search query (from navbar search or dedicated where input)
    const searchTerm = (search || where || '').trim();
    if (searchTerm !== '') {
        const regex = new RegExp(searchTerm, 'i');
        filter.$or = [
            { title: regex },
            { location: regex },
            { country: regex },
            { description: regex },
        ];
    }

    // Guests filter
    if (guests && Number(guests) > 0) {
        filter.guests = { $gte: Number(guests) };
    }

    // Price range filter
    if (minPrice || maxPrice) {
        filter.price = {};
        if (minPrice && !isNaN(Number(minPrice))) filter.price.$gte = Number(minPrice);
        if (maxPrice && !isNaN(Number(maxPrice))) filter.price.$lte = Number(maxPrice);
    }

    // Eco-friendly filter
    if (ecoFriendly === "true" || ecoFriendly === "on") {
        filter.ecoScore = { $gte: 75 };
    }

    // Amenities filter
    if (amenities) {
        const amenityList = Array.isArray(amenities) ? amenities : [amenities];
        filter.amenities = { $all: amenityList };
    }

    // Check availability against bookings if checkIn and checkOut are provided
    if (checkIn && checkOut) {
        const start = new Date(checkIn);
        const end = new Date(checkOut);
        if (!isNaN(start.getTime()) && !isNaN(end.getTime()) && start < end) {
            // Find listings that have conflicting confirmed bookings
            const conflictingBookings = await Booking.find({
                status: "confirmed",
                $or: [
                    { checkIn: { $lt: end, $gte: start } },
                    { checkOut: { $gt: start, $lte: end } },
                    { checkIn: { $lte: start }, checkOut: { $gte: end } }
                ]
            }).select("listing");

            const bookedListingIds = conflictingBookings.map(b => b.listing);
            if (bookedListingIds.length > 0) {
                filter._id = { $nin: bookedListingIds };
            }
        }
    }

    // Sorting
    let sortOption = { createdAt: -1 };
    if (sort === "price-low") sortOption = { price: 1 };
    else if (sort === "price-high") sortOption = { price: -1 };
    else if (sort === "eco") sortOption = { ecoScore: -1 };

    // Fetch listings and the visitor's wishlist in parallel. Only review ratings
    // are needed by the cards, and lean documents avoid Mongoose hydration cost.
    const [listingsResult, wishlists] = await Promise.all([
        Listing.find(filter)
            .populate({ path: "reviews", select: "rating" })
            .sort(sortOption)
            .lean(),
        req.user ? Wishlist.find({ user: req.user._id }).lean() : Promise.resolve([]),
    ]);

    let allListings = listingsResult;

    // Min rating filter in memory if specified
    if (minRating && Number(minRating) > 0) {
        allListings = allListings.filter(listing => {
            if (!listing.reviews || listing.reviews.length === 0) return false;
            const avg = listing.reviews.reduce((sum, r) => sum + (r.rating || 0), 0) / listing.reviews.length;
            return avg >= Number(minRating);
        });
    }

    // User's wishlisted listing IDs
    const userWishlistIds = [];
    wishlists.forEach(w => {
        (w.listings || []).forEach(lId => userWishlistIds.push(lId.toString()));
    });

    res.render("listings/index", {
        allListings,
        category: category || null,
        search: searchTerm,
        query: req.query,
        userWishlistIds,
    });
};

module.exports.renderNewForm = (req, res) => {
    res.render("listings/new.ejs");
};

module.exports.showListing = async (req, res) => {
    let { id } = req.params;

    // One parallel round-trip for the listing + booking/review/wishlist context.
    const [listing, confirmedBookings, existingBooking, wishlistItem] = await Promise.all([
        Listing.findById(id)
            .populate({
                path: "reviews",
                populate: { path: "author" },
            })
            .populate("owner")
            .lean(),
        Booking.find({
            listing: id,
            status: "confirmed",
            checkOut: { $gte: new Date() }
        }).select("checkIn checkOut").lean(),
        req.user ? Booking.exists({
            user: req.user._id,
            listing: id,
            status: { $in: ["confirmed", "completed"] },
        }) : Promise.resolve(false),
        req.user ? Wishlist.exists({
            user: req.user._id,
            listings: id,
        }) : Promise.resolve(false),
    ]);

    if (!listing) {
        req.flash("error", "The listing you requested does not exist!");
        return res.redirect("/listings");
    }

    // Check if current user has a verified completed stay to allow verified review
    const hasCompletedStay = Boolean(existingBooking);
    const isWishlisted = Boolean(wishlistItem);

    // Calculate rating breakdown
    let ratingBreakdown = {
        overall: 0,
        cleanliness: 0,
        location: 0,
        communication: 0,
        value: 0,
        accuracy: 0,
        count: listing.reviews.length
    };

    if (listing.reviews.length > 0) {
        let validRatings = 0, sumRating = 0;
        let countClean = 0, sumClean = 0;
        let countLoc = 0, sumLoc = 0;
        let countComm = 0, sumComm = 0;
        let countVal = 0, sumVal = 0;
        let countAcc = 0, sumAcc = 0;

        listing.reviews.forEach(r => {
            if (r.rating != null && !isNaN(r.rating) && Number(r.rating) > 0) {
                sumRating += Number(r.rating);
                validRatings++;
            }
            if (r.cleanliness != null && !isNaN(r.cleanliness) && Number(r.cleanliness) > 0) {
                sumClean += Number(r.cleanliness);
                countClean++;
            } else if (r.rating != null && !isNaN(r.rating) && Number(r.rating) > 0) {
                sumClean += Number(r.rating);
                countClean++;
            }
            if (r.location != null && !isNaN(r.location) && Number(r.location) > 0) {
                sumLoc += Number(r.location);
                countLoc++;
            } else if (r.rating != null && !isNaN(r.rating) && Number(r.rating) > 0) {
                sumLoc += Number(r.rating);
                countLoc++;
            }
            if (r.communication != null && !isNaN(r.communication) && Number(r.communication) > 0) {
                sumComm += Number(r.communication);
                countComm++;
            } else if (r.rating != null && !isNaN(r.rating) && Number(r.rating) > 0) {
                sumComm += Number(r.rating);
                countComm++;
            }
            if (r.value != null && !isNaN(r.value) && Number(r.value) > 0) {
                sumVal += Number(r.value);
                countVal++;
            } else if (r.rating != null && !isNaN(r.rating) && Number(r.rating) > 0) {
                sumVal += Number(r.rating);
                countVal++;
            }
            if (r.accuracy != null && !isNaN(r.accuracy) && Number(r.accuracy) > 0) {
                sumAcc += Number(r.accuracy);
                countAcc++;
            } else if (r.rating != null && !isNaN(r.rating) && Number(r.rating) > 0) {
                sumAcc += Number(r.rating);
                countAcc++;
            }
        });

        ratingBreakdown.count = validRatings;
        ratingBreakdown.overall = validRatings > 0 ? (sumRating / validRatings).toFixed(1) : 0;
        ratingBreakdown.cleanliness = countClean > 0 ? (sumClean / countClean).toFixed(1) : 0;
        ratingBreakdown.location = countLoc > 0 ? (sumLoc / countLoc).toFixed(1) : 0;
        ratingBreakdown.communication = countComm > 0 ? (sumComm / countComm).toFixed(1) : 0;
        ratingBreakdown.value = countVal > 0 ? (sumVal / countVal).toFixed(1) : 0;
        ratingBreakdown.accuracy = countAcc > 0 ? (sumAcc / countAcc).toFixed(1) : 0;
    }

    const heroUrl = (listing.image && listing.image.url)
        ? listing.image.url
        : "https://images.unsplash.com/photo-1501785888041-af3ef285b470?auto=format&fit=crop&w=1600&q=80";
    res.locals.preloadImage = responsiveImage(heroUrl, {
        widths: [640, 960, 1400],
        sizes: "(max-width: 991px) 100vw, 960px",
        quality: 68,
    });

    res.render("listings/show", {
        listing,
        mapToken: process.env.MAP_TOKEN || "",
        hasCompletedStay,
        isWishlisted,
        confirmedBookings,
        ratingBreakdown,
        needsRatingCss: true
    });
};

module.exports.createListing = async (req, res) => {
    let geometry = { type: "Point", coordinates: [73.8567, 15.2993] };

    if (geocodingClient) {
        try {
            let response = await geocodingClient.forwardGeocode({
                query: `${req.body.listing.location}, ${req.body.listing.country}`,
                limit: 1
            }).send();
            if (response && response.body && response.body.features && response.body.features.length > 0) {
                geometry = response.body.features[0].geometry;
            }
        } catch (err) {
            console.log("Geocoding failed, using fallback coordinates:", err.message);
        }
    }

    let url = "https://images.unsplash.com/photo-1501785888041-af3ef285b470?auto=format&fit=crop&w=1200&q=80";
    let filename = "default_listing";

    if (typeof req.file !== "undefined") {
        url = req.file.path;
        filename = req.file.filename;
    } else if (req.body.listing.image && typeof req.body.listing.image === 'string' && req.body.listing.image.trim() !== '') {
        url = req.body.listing.image.trim();
    }

    const newListing = new Listing(req.body.listing);
    newListing.owner = req.user._id;
    newListing.image = { url, filename };
    newListing.geometry = geometry;

    // Handle amenities if passed as comma separated string or array
    if (typeof req.body.listing.amenities === "string") {
        newListing.amenities = req.body.listing.amenities.split(",").map(a => a.trim()).filter(Boolean);
    }

    await newListing.save();
    req.flash("success", "New Listing Created Successfully!");
    res.redirect(`/listings/${newListing._id}`);
};

module.exports.renderEditForm = async (req, res) => {
    let { id } = req.params;
    const listing = await Listing.findById(id);
    if (!listing) {
        req.flash("error", "Listing does not exist!");
        return res.redirect("/listings");
    }
    let originalImageUrl = listing.image.url;
    if (originalImageUrl.includes("/upload")) {
        originalImageUrl = originalImageUrl.replace("/upload", "/upload/w_250");
    }
    res.render("listings/edit.ejs", { listing, originalImageUrl });
};

module.exports.updateListing = async (req, res) => {
    let { id } = req.params;
    let listing = await Listing.findById(id);
    if (!listing) {
        req.flash("error", "Listing not found!");
        return res.redirect("/listings");
    }

    Object.assign(listing, req.body.listing);

    if (typeof req.file !== "undefined") {
        listing.image = { url: req.file.path, filename: req.file.filename };
    }

    if (typeof req.body.listing.amenities === "string") {
        listing.amenities = req.body.listing.amenities.split(",").map(a => a.trim()).filter(Boolean);
    }

    // Refresh geocoding if location changed
    if (geocodingClient && req.body.listing.location) {
        try {
            let response = await geocodingClient.forwardGeocode({
                query: `${req.body.listing.location}, ${req.body.listing.country || listing.country}`,
                limit: 1
            }).send();
            if (response && response.body && response.body.features && response.body.features.length > 0) {
                listing.geometry = response.body.features[0].geometry;
            }
        } catch (e) {
            console.log("Geocoding update error:", e.message);
        }
    }

    await listing.save();
    req.flash("success", "Listing Updated Successfully!");
    res.redirect(`/listings/${id}`);
};

module.exports.destroy = async (req, res) => {
    let { id } = req.params;
    await Listing.findByIdAndDelete(id);
    req.flash("success", "Listing Deleted!");
    res.redirect("/listings");
};