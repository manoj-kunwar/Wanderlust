const Listing = require("../models/listing");
const Experience = require("../models/experience");

/**
 * Helper to get jittered coordinates around base coords
 */
function getJitteredCoords(baseCoords, index = 0) {
    if (!baseCoords || baseCoords.length < 2) return null;
    const offsetLng = (Math.sin(index * 1.7) * 0.035);
    const offsetLat = (Math.cos(index * 1.7) * 0.035);
    return [
        Number((baseCoords[0] + offsetLng).toFixed(5)),
        Number((baseCoords[1] + offsetLat).toFixed(5))
    ];
}

/**
 * Generate Structured Itinerary via Gemini AI with real Wanderlust listings & experiences
 */
async function generatePlan({
    destination,
    startDate,
    endDate,
    days,
    travelers,
    budget,
    currency = "INR",
    travelStyle = "Balanced",
    interests = [],
    foodPreference = "Any",
    accommodationPreference = "Any",
    startingLocation = ""
}) {
    if (!destination || destination.trim() === "") {
        throw new Error("Destination is required");
    }

    // Determine number of days
    let numDays = Number(days) || 3;
    if (startDate && endDate) {
        const start = new Date(startDate);
        const end = new Date(endDate);
        if (!isNaN(start) && !isNaN(end) && end >= start) {
            numDays = Math.ceil((end - start) / (1000 * 60 * 60 * 24)) + 1;
        }
    }
    numDays = Math.min(Math.max(1, numDays), 14);
    const numTravelers = Math.max(1, Number(travelers) || 2);
    const totalBudget = Math.max(2000, Number(budget) || 30000);
    const style = travelStyle || "Balanced";
    const userInterests = Array.isArray(interests) ? interests : (interests ? [interests] : ["Sightseeing", "Local Food", "Culture"]);

    const destinationRegex = new RegExp(destination.trim(), "i");

    // 1. Fetch REAL Wanderlust Listing from MongoDB
    let matchingListing = await Listing.findOne({
        status: "active",
        $or: [
            { location: destinationRegex },
            { country: destinationRegex },
            { title: destinationRegex }
        ]
    }).populate("owner");

    if (!matchingListing) {
        matchingListing = await Listing.findOne({ status: "active" }).populate("owner");
    }

    // 2. Fetch REAL Wanderlust Experiences from MongoDB
    let matchingExperiences = await Experience.find({
        $or: [
            { location: destinationRegex },
            { country: destinationRegex },
            { title: destinationRegex }
        ]
    }).populate("host").limit(6);

    if (!matchingExperiences || matchingExperiences.length === 0) {
        matchingExperiences = await Experience.find({}).populate("host").limit(4);
    }

    // Base coordinates
    const baseCoords = (matchingListing && matchingListing.geometry && matchingListing.geometry.coordinates && matchingListing.geometry.coordinates.length === 2)
        ? matchingListing.geometry.coordinates
        : null;

    // Financial estimations
    const pricePerNight = matchingListing ? matchingListing.price : 0;
    const accommodationTotal = pricePerNight > 0 ? (pricePerNight * Math.max(1, numDays - 1)) : 0;
    const transportTotal = Math.round(totalBudget * 0.18);
    const foodTotal = Math.round(totalBudget * 0.22);
    const activitiesTotal = Math.round(totalBudget * 0.14);
    const miscTotal = Math.round(totalBudget * 0.06);

    const recommendedStay = {
        listing: matchingListing ? matchingListing._id : null,
        name: matchingListing ? matchingListing.title : "",
        pricePerNight,
        location: matchingListing ? matchingListing.location : destination,
        rating: (matchingListing && matchingListing.ratingAverage && matchingListing.ratingAverage > 0) ? matchingListing.ratingAverage : 0,
        imageUrl: (matchingListing && matchingListing.image && matchingListing.image.url) ? matchingListing.image.url : ""
    };

    // Check for AI API key (Gemini)
    const apiKey = process.env.AI_API_KEY || process.env.GEMINI_API_KEY;
    if (!apiKey) {
        throw new Error("Unable to generate your trip right now. Please try again.");
    }

    try {
        const prompt = `You are the lead travel architect for the Wanderlust travel marketplace.
Generate a high-end, structured JSON travel itinerary for:
Destination: ${destination}
Duration: ${numDays} days
Travelers: ${numTravelers}
Total Budget: ${currency} ${totalBudget}
Travel Style: ${style}
Interests: ${userInterests.join(", ")}
Food Preference: ${foodPreference}
Accommodation Preference: ${accommodationPreference}
Starting Location: ${startingLocation || "Home City"}

${recommendedStay.name ? `Available Real Stay on Wanderlust: "${recommendedStay.name}" in ${recommendedStay.location}` : ""}
${matchingExperiences.length > 0 ? `Available Real Experiences: ${matchingExperiences.map(e => `"${e.title}" (₹${e.price}, ${e.category})`).join(", ")}` : ""}

Requirements:
- Response MUST be a single valid JSON object without markdown or code fences.
- Days must have realistic time slots (09:00, 12:30, 15:00, 18:00, 20:30).
- Activity categories must be one of: "stay", "activity", "food", "attraction", "transport", "relaxation".
- Food recommendations must strictly respect food preference: ${foodPreference}.
- Costs must be realistic integers in ${currency}.

JSON schema:
{
  "title": "${numDays}-Day ${destination} ${style} Experience",
  "theme": "Captivating tagline",
  "dailyItinerary": [
    {
      "day": 1,
      "theme": "Day title",
      "activities": [
        {
          "time": "09:30",
          "title": "Title",
          "description": "Engaging description",
          "category": "activity",
          "location": "Location in ${destination}",
          "cost": 500,
          "notes": "Insider tip"
        }
      ]
    }
  ]
}`;

        const aiResponse = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${apiKey}`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                contents: [{ parts: [{ text: prompt }] }],
                generationConfig: { responseMimeType: "application/json" }
            })
        });

        if (!aiResponse.ok) {
            throw new Error(`AI API returned status ${aiResponse.status}`);
        }

        const data = await aiResponse.json();
        const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text;
        if (!rawText) {
            throw new Error("Empty response from AI API");
        }

        const parsed = JSON.parse(rawText.replace(/```json/g, "").replace(/```/g, "").trim());
        const rawDays = parsed.dailyItinerary || parsed.itinerary || [];

        if (!Array.isArray(rawDays) || rawDays.length === 0) {
            throw new Error("Invalid itinerary structure from AI API");
        }

        let globalActIdx = 0;
        const enrichedDays = rawDays.map((d, dIdx) => {
            const dayNum = d.day || (dIdx + 1);
            const activities = (d.activities || []).map((act, aIdx) => {
                globalActIdx++;
                const actCoords = baseCoords ? getJitteredCoords(baseCoords, globalActIdx) : null;
                let matchedExp = null;

                // Link real experience if category matches
                if (act.category === "activity" && matchingExperiences.length > 0) {
                    matchedExp = matchingExperiences[globalActIdx % matchingExperiences.length];
                }

                // Link real listing for stay
                const isStay = act.category === "stay" || (dIdx === 0 && aIdx === 0);

                return {
                    time: act.time || "10:00",
                    title: act.title,
                    description: act.description || "",
                    category: ["stay", "activity", "food", "attraction", "transport", "relaxation"].includes(act.category)
                        ? act.category : "activity",
                    location: act.location || (matchedExp ? matchedExp.location : destination),
                    coordinates: matchedExp?.geometry?.coordinates?.length === 2
                        ? matchedExp.geometry.coordinates
                        : (isStay ? baseCoords : actCoords),
                    cost: Number(act.cost) || (matchedExp ? matchedExp.price : 0),
                    notes: act.notes || "",
                    listing: isStay && matchingListing ? matchingListing._id : undefined,
                    experience: matchedExp ? matchedExp._id : undefined
                };
            });

            return {
                day: dayNum,
                theme: d.theme || `Day ${dayNum} Exploration`,
                activities
            };
        });

        // Calculate real sum of activity and food costs
        let actCostSum = 0;
        let foodCostSum = 0;
        enrichedDays.forEach(d => {
            d.activities.forEach(a => {
                if (a.category === "food") foodCostSum += (a.cost || 0);
                else if (a.category === "activity" || a.category === "attraction") actCostSum += (a.cost || 0);
            });
        });

        const finalFoodTotal = foodCostSum > 0 ? foodCostSum : foodTotal;
        const finalActivitiesTotal = actCostSum > 0 ? actCostSum : activitiesTotal;
        const computedEstimated = accommodationTotal + transportTotal + finalFoodTotal + finalActivitiesTotal + miscTotal;

        return {
            title: parsed.title || `${numDays}-Day ${destination} ${style} Escape`,
            destination,
            startDate: startDate ? new Date(startDate) : undefined,
            endDate: endDate ? new Date(endDate) : undefined,
            days: numDays,
            travelers: numTravelers,
            startingLocation,
            travelStyle: style,
            interests: userInterests,
            preferences: {
                foodPreference,
                accommodationPreference,
                activityPreference: style
            },
            budget: {
                total: totalBudget,
                currency,
                estimated: computedEstimated,
                remaining: totalBudget - computedEstimated,
                breakdown: {
                    accommodation: accommodationTotal,
                    transport: transportTotal,
                    food: finalFoodTotal,
                    activities: finalActivitiesTotal,
                    miscellaneous: miscTotal
                }
            },
            recommendedStay,
            itinerary: enrichedDays
        };
    } catch (aiErr) {
        console.error("AI Planner error:", aiErr.message);
        throw new Error("Unable to generate your trip right now. Please try again.");
    }
}

/**
 * Modify existing trip itinerary and budget with real Gemini AI
 */
async function modifyPlan({ trip, modificationPrompt }) {
    if (!modificationPrompt || modificationPrompt.trim() === "") {
        throw new Error("Modification prompt is required");
    }

    const apiKey = process.env.AI_API_KEY || process.env.GEMINI_API_KEY;
    if (!apiKey) {
        throw new Error("Unable to modify your trip right now. Please try again.");
    }

    const promptText = modificationPrompt.trim();

    try {
        const aiPrompt = `You are an AI travel specialist for Wanderlust.
The user wants to modify their existing trip itinerary.
Destination: ${trip.destination}
Duration: ${trip.days} days
Travelers: ${trip.travelers}
Total Budget: ${trip.budget?.currency || 'INR'} ${trip.budget?.total || 0}

Existing Itinerary JSON:
${JSON.stringify(trip.itinerary, null, 2)}

User's Modification Request:
"${promptText}"

Requirements:
- Preserve unchanged days whenever possible.
- Update only relevant activities/costs according to the prompt.
- Response MUST be valid JSON only without code fences:
{
  "updatedItinerary": [
    {
      "day": 1,
      "theme": "Theme",
      "activities": [
        {
          "time": "09:00",
          "title": "Title",
          "description": "Description",
          "category": "stay" | "activity" | "food" | "attraction" | "transport" | "relaxation",
          "location": "Location",
          "cost": 300,
          "notes": "Tip"
        }
      ]
    }
  ],
  "reasoning": "Brief 1-sentence note of what changed"
}`;

        const aiResponse = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${apiKey}`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                contents: [{ parts: [{ text: aiPrompt }] }],
                generationConfig: { responseMimeType: "application/json" }
            })
        });

        if (!aiResponse.ok) {
            throw new Error(`AI API returned status ${aiResponse.status}`);
        }

        const data = await aiResponse.json();
        const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text;
        if (!rawText) {
            throw new Error("Empty response from AI modification");
        }

        const parsed = JSON.parse(rawText.replace(/```json/g, "").replace(/```/g, "").trim());
        const newDays = parsed.updatedItinerary || parsed.dailyItinerary || [];

        if (!Array.isArray(newDays) || newDays.length === 0) {
            throw new Error("Invalid modified itinerary structure from AI API");
        }

        const baseCoords = trip.itinerary[0]?.activities[0]?.coordinates || null;
        let actCount = 0;

        const mergedItinerary = newDays.map((d, dIdx) => {
            const originalDay = trip.itinerary.find(od => od.day === d.day) || trip.itinerary[dIdx];
            return {
                day: d.day || (dIdx + 1),
                theme: d.theme || originalDay?.theme || `Day ${dIdx + 1}`,
                activities: (d.activities || []).map((act, aIdx) => {
                    actCount++;
                    const origAct = originalDay?.activities?.[aIdx];
                    return {
                        _id: origAct?._id,
                        time: act.time || origAct?.time || "10:00",
                        title: act.title,
                        description: act.description || "",
                        category: act.category || origAct?.category || "activity",
                        location: act.location || origAct?.location || trip.destination,
                        coordinates: origAct?.coordinates?.length === 2
                            ? origAct.coordinates
                            : (baseCoords ? getJitteredCoords(baseCoords, actCount) : null),
                        cost: Number(act.cost) || 0,
                        notes: act.notes || "",
                        listing: origAct?.listing,
                        experience: origAct?.experience,
                        votes: origAct?.votes || [],
                        comments: origAct?.comments || []
                    };
                })
            };
        });

        // Recalculate budget from real items
        let totalActCost = 0;
        let totalFoodCost = 0;
        mergedItinerary.forEach(d => {
            d.activities.forEach(a => {
                if (a.category === "food") totalFoodCost += (a.cost || 0);
                else if (a.category === "activity" || a.category === "attraction") totalActCost += (a.cost || 0);
            });
        });

        const accommodationCost = trip.budget.breakdown?.accommodation || 0;
        const transportCost = trip.budget.breakdown?.transport || 0;
        const miscCost = Math.round(trip.budget.total * 0.05);
        const newEstimated = accommodationCost + transportCost + totalFoodCost + totalActCost + miscCost;

        return {
            itinerary: mergedItinerary,
            budget: {
                total: trip.budget.total,
                currency: trip.budget.currency || "INR",
                estimated: newEstimated,
                remaining: trip.budget.total - newEstimated,
                breakdown: {
                    accommodation: accommodationCost,
                    transport: transportCost,
                    food: totalFoodCost,
                    activities: totalActCost,
                    miscellaneous: miscCost
                }
            },
            note: parsed.reasoning || "Itinerary modified successfully with AI."
        };
    } catch (aiErr) {
        console.error("AI modification error:", aiErr.message);
        throw new Error("Unable to modify your trip right now. Please try again.");
    }
}

module.exports = {
    generatePlan,
    modifyPlan
};
