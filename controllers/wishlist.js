const Wishlist = require("../models/wishlist");
const Listing = require("../models/listing");

// View all user wishboards
module.exports.index = async (req, res) => {
    let wishlists = await Wishlist.find({ user: req.user._id })
        .populate({
            path: "listings",
            populate: { path: "reviews" }
        })
        .sort({ createdAt: -1 });

    // Auto-create default board if user has none
    if (wishlists.length === 0) {
        const defaultBoard = new Wishlist({
            user: req.user._id,
            name: "My Favorites",
            icon: "❤️",
            description: "Homes and experiences I love"
        });
        await defaultBoard.save();
        wishlists = [defaultBoard];
    }

    res.render("wishlists/index", { wishlists });
};

// View single wishboard
module.exports.show = async (req, res) => {
    const { id } = req.params;
    const wishlist = await Wishlist.findById(id).populate({
        path: "listings",
        populate: { path: "reviews" }
    });

    if (!wishlist) {
        req.flash("error", "Wishboard not found.");
        return res.redirect("/wishlists");
    }

    const isOwner = wishlist.user.equals(req.user ? req.user._id : null);
    if (!wishlist.isPublic && !isOwner) {
        req.flash("error", "This wishboard is private.");
        return res.redirect("/wishlists");
    }

    res.render("wishlists/show", { wishlist, isOwner });
};

// Create a new wishboard collection
module.exports.create = async (req, res) => {
    const { name, description, icon, isPublic } = req.body;
    if (!name || name.trim() === "") {
        req.flash("error", "Please provide a name for your wishboard.");
        return res.redirect("/wishlists");
    }

    const newWishlist = new Wishlist({
        user: req.user._id,
        name: name.trim(),
        description: description || "",
        icon: icon || "🏖️",
        isPublic: isPublic === "on" || isPublic === "true"
    });

    await newWishlist.save();
    req.flash("success", `Created wishboard "${newWishlist.name}"!`);
    res.redirect("/wishlists");
};

// Rename / update wishboard
module.exports.update = async (req, res) => {
    const { id } = req.params;
    const { name, description, icon, isPublic } = req.body;

    const wishlist = await Wishlist.findById(id);
    if (!wishlist || !wishlist.user.equals(req.user._id)) {
        req.flash("error", "Unauthorized or wishboard not found.");
        return res.redirect("/wishlists");
    }

    if (name) wishlist.name = name.trim();
    if (typeof description !== "undefined") wishlist.description = description;
    if (icon) wishlist.icon = icon;
    wishlist.isPublic = isPublic === "on" || isPublic === "true";

    await wishlist.save();
    req.flash("success", "Wishboard updated successfully!");
    res.redirect(`/wishlists/${id}`);
};

// Delete wishboard
module.exports.destroy = async (req, res) => {
    const { id } = req.params;
    const wishlist = await Wishlist.findById(id);

    if (!wishlist || !wishlist.user.equals(req.user._id)) {
        req.flash("error", "Unauthorized or wishboard not found.");
        return res.redirect("/wishlists");
    }

    await Wishlist.findByIdAndDelete(id);
    req.flash("success", "Wishboard deleted.");
    res.redirect("/wishlists");
};

// Toggle listing in wishboard (AJAX-friendly endpoint)
module.exports.toggleListing = async (req, res) => {
    if (!req.user) {
        return res.status(401).json({ error: "Please login first to save items to wishlist." });
    }

    const { listingId, wishlistId } = req.body;
    const listing = await Listing.findById(listingId);
    if (!listing) {
        return res.status(404).json({ error: "Listing not found." });
    }

    let targetWishlist;
    if (wishlistId) {
        targetWishlist = await Wishlist.findOne({ _id: wishlistId, user: req.user._id });
    } else {
        targetWishlist = await Wishlist.findOne({ user: req.user._id }).sort({ createdAt: 1 });
        if (!targetWishlist) {
            targetWishlist = new Wishlist({
                user: req.user._id,
                name: "My Favorites",
                icon: "❤️"
            });
            await targetWishlist.save();
        }
    }

    const existingIndex = targetWishlist.listings.findIndex(id => id.equals(listing._id));
    let saved = false;

    if (existingIndex > -1) {
        targetWishlist.listings.splice(existingIndex, 1);
        saved = false;
    } else {
        targetWishlist.listings.push(listing._id);
        saved = true;
    }

    await targetWishlist.save();

    return res.json({
        success: true,
        saved,
        wishlistName: targetWishlist.name,
        message: saved ? `Saved to "${targetWishlist.name}"` : `Removed from "${targetWishlist.name}"`
    });
};
