const Joi = require("joi");

module.exports.listingSchema = Joi.object({
    listing: Joi.object({
        title: Joi.string().required().trim(),
        description: Joi.string().allow("", null),
        location: Joi.string().required().trim(),
        country: Joi.string().required().trim(),
        price: Joi.number().min(0).required(),
        image: Joi.string().allow("", null),
        category: Joi.string().allow("", null),
        guests: Joi.number().min(1).optional(),
        bedrooms: Joi.number().min(0).optional(),
        beds: Joi.number().min(1).optional(),
        bathrooms: Joi.number().min(0).optional(),
        amenities: Joi.alternatives().try(Joi.array().items(Joi.string()), Joi.string()).optional(),
        ecoScore: Joi.number().min(0).max(100).optional(),
        cancellationPolicy: Joi.string().optional(),
    }).required()
});

module.exports.reviewSchema = Joi.object({
    review: Joi.object({
        rating: Joi.number().min(1).max(5).required(),
        cleanliness: Joi.number().min(1).max(5).optional(),
        location: Joi.number().min(1).max(5).optional(),
        communication: Joi.number().min(1).max(5).optional(),
        value: Joi.number().min(1).max(5).optional(),
        accuracy: Joi.number().min(1).max(5).optional(),
        comment: Joi.string().required().trim(),
    }).required(),
});

module.exports.bookingSchema = Joi.object({
    booking: Joi.object({
        checkIn: Joi.date().iso().required(),
        checkOut: Joi.date().iso().greater(Joi.ref('checkIn')).required(),
        guests: Joi.number().min(1).required(),
        specialRequests: Joi.string().allow("", null).optional(),
    }).required()
});

module.exports.experienceSchema = Joi.object({
    experience: Joi.object({
        title: Joi.string().required().trim(),
        description: Joi.string().required().trim(),
        location: Joi.string().required().trim(),
        country: Joi.string().required().trim(),
        price: Joi.number().min(0).required(),
        duration: Joi.string().required().trim(),
        capacity: Joi.number().min(1).required(),
        category: Joi.string().required(),
        included: Joi.alternatives().try(Joi.array().items(Joi.string()), Joi.string()).optional(),
    }).required()
});