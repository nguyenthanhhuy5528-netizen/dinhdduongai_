'use strict';

const nutritionConfig = Object.freeze({
    goals: Object.freeze({
        giam_can: 'Giảm cân',
        duy_tri: 'Duy trì',
        tang_can: 'Tăng cân',
        can_bang: 'Cân bằng',
        du_chat: 'Đủ chất'
    }),
    minimumCaloriesForWeightLoss: Object.freeze({
        female: 1200,
        male: 1500
    }),
    profileLimits: Object.freeze({
        minAge: 6,
        maxAge: 80,
        minWeightKg: 15,
        maxWeightKg: 250,
        minHeightCm: 100,
        maxHeightCm: 230
    })
});

if (typeof window !== 'undefined') window.NutritionConfig = nutritionConfig;
if (typeof module !== 'undefined' && module.exports) module.exports = nutritionConfig;
