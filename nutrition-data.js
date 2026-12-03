(function () {
    'use strict';

    const healthKey = 'nutrition-health-records-v1';
    const shoppingKey = 'nutrition-shopping-list-v1';
    const profileKey = 'nutrition_profile_v1';
    const categories = new Set([
        'vegetables', 'fruit', 'grains', 'plant-protein', 'meat', 'dairy', 'seasoning', 'other'
    ]);
    const goalLabels = window.NutritionConfig.goals;
    const goalAliases = Object.freeze({
        lose: 'giam_can',
        maintain: 'duy_tri',
        gain: 'tang_can',
        'giảm cân': 'giam_can',
        'duy trì': 'duy_tri',
        'tăng cân': 'tang_can',
        'ăn cân bằng': 'can_bang',
        'cân bằng': 'can_bang',
        'ăn đủ chất': 'du_chat',
        'đủ chất': 'du_chat'
    });
    const allergenPatterns = Object.freeze({
        peanut: /đậu\s*phộng|lạc|bơ\s*đậu\s*phộng|dầu\s*lạc|sữa\s*hạt|hạt\s*điều|hỗn\s*hợp\s*hạt|peanut|groundnut|arachis|cashew/i,
        seafood: /(?:^|[^\p{L}])(?:cá|fish|tôm|shrimp|prawn|cua|crab|ghẹ|mực|squid|bạch\s*tuộc|octopus|nghêu|sò|ốc|hàu|oyster|hến|surimi)(?:$|[^\p{L}])|chả\s*cá|nước\s*mắm|mắm\s*(?:tôm|ruốc|cá)|fish\s*sauce|oyster\s*sauce|dầu\s*hào|nước\s*dùng\s*(?:cá|hải\s*sản)|rong\s*biển/iu,
        egg: /trứng|lòng\s*(trắng|đỏ)|mayonnaise|mayo\b|albumin|\begg\b|meringue|bánh\s*(flan|mì|quy)/i
    });
    const vegetarianPattern = /(?:^|[^\p{L}])(?:thịt|cá|fish|tôm|shrimp|prawn|cua|crab|ghẹ|mực|squid|bạch\s*tuộc|octopus|nghêu|sò|ốc|hàu|oyster|hến|trứng|egg)(?:$|[^\p{L}])|nước\s*mắm|mắm\s*(?:tôm|ruốc|cá)|fish\s*sauce|dầu\s*hào|nước\s*dùng\s*xương|nước\s*hầm\s*xương|bột\s*thịt|mỡ\s*(?:heo|lợn|gà)|gelatin|gelatine|lard|xôi\s*mặn/iu;
    const ambiguousSaucePattern = /sốt|nước\s*dùng|gia\s*vị|seasoning\s*mix/i;

    function normalizeGoal(goal) {
        const value = String(goal || '').trim().toLocaleLowerCase('vi');
        if (Object.prototype.hasOwnProperty.call(goalLabels, value)) return value;
        return Object.prototype.hasOwnProperty.call(goalAliases, value) ? goalAliases[value] : '';
    }

    function normalizeText(value) {
        return String(value || '').trim().toLocaleLowerCase('vi').replace(/\s+/g, ' ');
    }

    function readProfile() {
        let raw;
        try {
            raw = localStorage.getItem(profileKey);
        } catch (_) {
            throw new Error('Trình duyệt đang chặn bộ nhớ hồ sơ. Hãy bật quyền lưu dữ liệu cho trang.');
        }
        if (raw === null) return null;
        let profile;
        try {
            profile = JSON.parse(raw);
        } catch (_) {
            throw new Error('Hồ sơ đã lưu không hợp lệ; hãy xóa dữ liệu hồ sơ trước khi tiếp tục.');
        }
        if (!profile || !Number.isInteger(profile.age) || profile.age < 6 || profile.age > 80
            || !Number.isFinite(profile.weightKg) || profile.weightKg < 2 || profile.weightKg > 400
            || !Number.isFinite(profile.heightCm) || profile.heightCm < 50 || profile.heightCm > 250
            || !Number.isFinite(profile.activityFactor) || profile.activityFactor < 1 || profile.activityFactor > 2.5
            || !['male', 'female'].includes(profile.gender) || !normalizeGoal(profile.goal)
            || typeof profile.vegetarian !== 'boolean' || !Array.isArray(profile.allergies)
            || (profile.currentMeals !== undefined && (!Array.isArray(profile.currentMeals)
                || profile.currentMeals.length > 12
                || profile.currentMeals.some(meal => typeof meal !== 'string' || meal.length > 160)))
            || profile.allergies.some(value => !Object.prototype.hasOwnProperty.call(allergenPatterns, value))) {
            throw new Error('Hồ sơ đã lưu không đầy đủ; hãy nhập lại thông tin ở trang chính.');
        }
        return {
            ...profile,
            goal: normalizeGoal(profile.goal),
            allergies: profile.allergies.filter(value => Object.prototype.hasOwnProperty.call(allergenPatterns, value)),
            currentMeals: Array.isArray(profile.currentMeals) ? profile.currentMeals.slice() : []
        };
    }

    function saveProfile(profile) {
        if (!profile || typeof profile !== 'object') {
            throw new Error('Không thể lưu hồ sơ vì có thông tin không hợp lệ.');
        }
        const goal = normalizeGoal(profile.goal);
        if (!Number.isInteger(profile.age) || profile.age < 6 || profile.age > 80
            || !Number.isFinite(profile.weightKg) || profile.weightKg < 2 || profile.weightKg > 400
            || !Number.isFinite(profile.heightCm) || profile.heightCm < 50 || profile.heightCm > 250
            || !['male', 'female'].includes(profile.gender) || !goal
            || !Number.isFinite(profile.activityFactor) || profile.activityFactor < 1 || profile.activityFactor > 2.5
            || typeof profile.vegetarian !== 'boolean' || !Array.isArray(profile.allergies)
            || profile.allergies.some(value => !Object.prototype.hasOwnProperty.call(allergenPatterns, value))) {
            throw new Error('Không thể lưu hồ sơ vì có thông tin không hợp lệ.');
        }
        const currentMeals = profile.currentMeals === undefined ? [] : profile.currentMeals;
        if (!Array.isArray(currentMeals) || currentMeals.length > 12
            || currentMeals.some(meal => typeof meal !== 'string' || meal.length > 160)) {
            throw new Error('Không thể lưu thực đơn hiện tại vì dữ liệu không hợp lệ.');
        }
        const value = {
            age: profile.age,
            gender: profile.gender,
            weightKg: profile.weightKg,
            heightCm: profile.heightCm,
            activityFactor: profile.activityFactor,
            goal: profile.age < 18 ? 'duy_tri' : goal,
            vegetarian: profile.vegetarian,
            allergies: [...new Set(profile.allergies)],
            currentMeals: currentMeals.slice(),
            updatedAt: new Date().toISOString()
        };
        try {
            localStorage.setItem(profileKey, JSON.stringify(value));
        } catch (_) {
            throw new Error('Không thể lưu hồ sơ. Hãy kiểm tra dung lượng hoặc quyền lưu của trình duyệt.');
        }
        return value;
    }

    function clearProfile() {
        try {
            localStorage.removeItem(profileKey);
        } catch (_) {
            throw new Error('Không thể xóa hồ sơ do trình duyệt đang chặn bộ nhớ cục bộ.');
        }
    }

    function getGoalLabel(goal) {
        return goalLabels[normalizeGoal(goal)] || 'Cân bằng';
    }

    function mealIsAllowed(meal, restrictions) {
        const text = normalizeText([
            meal && meal.name,
            ...(Array.isArray(meal && meal.ingredients) ? meal.ingredients.map(item => item && item.name) : []),
            ...(Array.isArray(meal && meal.steps) ? meal.steps : [])
        ].join(' '));
        if (restrictions && restrictions.vegetarian && vegetarianPattern.test(text)) return false;
        const allergies = restrictions && Array.isArray(restrictions.allergies) ? restrictions.allergies : [];
        for (const allergy of allergies) {
            const pattern = allergenPatterns[allergy];
            if (pattern && pattern.test(text)) return false;
            if (pattern && ambiguousSaucePattern.test(text)) return false;
        }
        return true;
    }

    const mealCatalog = Object.freeze([
        {
            meal: 'Sáng',
            name: 'Yến mạch chuối',
            ingredients: [
                { name: 'Yến mạch', quantity: 50, unit: 'g', category: 'grains' },
                { name: 'Chuối', quantity: 1, unit: 'quả', category: 'fruit' },
                { name: 'Sữa hạt', quantity: 150, unit: 'ml', category: 'dairy' }
            ],
            steps: ['Nấu yến mạch với nước hoặc sữa hạt.', 'Thêm chuối đã cắt lát.'],
            prepMinutes: 10,
            nutritionEstimate: null
        },
        {
            meal: 'Sáng',
            name: 'Cháo yến mạch táo',
            ingredients: [
                { name: 'Yến mạch', quantity: 50, unit: 'g', category: 'grains' },
                { name: 'Táo', quantity: 1, unit: 'quả', category: 'fruit' }
            ],
            steps: ['Nấu yến mạch với nước đến khi mềm.', 'Rửa sạch, cắt táo và dùng cùng cháo.'],
            prepMinutes: 12,
            nutritionEstimate: null
        },
        {
            meal: 'Sáng',
            name: 'Bắp luộc và trái cây',
            ingredients: [
                { name: 'Bắp', quantity: 1, unit: 'trái', category: 'grains' },
                { name: 'Chuối', quantity: 1, unit: 'quả', category: 'fruit' }
            ],
            steps: ['Rửa sạch bắp và luộc chín.', 'Rửa sạch chuối trước khi dùng.'],
            prepMinutes: 20,
            nutritionEstimate: null
        },
        {
            meal: 'Sáng',
            name: 'Khoai lang và trứng luộc',
            ingredients: [
                { name: 'Khoai lang', quantity: 1, unit: 'củ', category: 'vegetables' },
                { name: 'Trứng gà', quantity: 1, unit: 'quả', category: 'plant-protein' }
            ],
            steps: ['Rửa sạch khoai và trứng.', 'Luộc chín kỹ, bóc trứng và dùng cùng khoai.'],
            prepMinutes: 20,
            nutritionEstimate: null
        },
        {
            meal: 'Sáng',
            name: 'Bánh mì trứng và rau',
            ingredients: [
                { name: 'Bánh mì', quantity: 1, unit: 'ổ', category: 'grains' },
                { name: 'Trứng gà', quantity: 1, unit: 'quả', category: 'plant-protein' },
                { name: 'Cà chua', quantity: 1, unit: 'quả', category: 'vegetables' }
            ],
            steps: ['Rửa sạch và cắt cà chua.', 'Nấu chín trứng và dùng cùng bánh mì, rau.'],
            prepMinutes: 15,
            nutritionEstimate: null
        },
        {
            meal: 'Sáng',
            name: 'Xôi đậu xanh',
            ingredients: [
                { name: 'Gạo nếp', quantity: 70, unit: 'g', category: 'grains' },
                { name: 'Đậu xanh', quantity: 30, unit: 'g', category: 'plant-protein' }
            ],
            steps: ['Ngâm gạo nếp và đậu xanh.', 'Hấp chín mềm; bảo đảm nguyên liệu được nấu chín kỹ.'],
            prepMinutes: 35,
            nutritionEstimate: null
        },
        {
            meal: 'Trưa',
            name: 'Cơm gạo lứt đậu hũ và rau',
            ingredients: [
                { name: 'Gạo lứt', quantity: 70, unit: 'g', category: 'grains' },
                { name: 'Đậu hũ', quantity: 100, unit: 'g', category: 'plant-protein' },
                { name: 'Cải thìa', quantity: 100, unit: 'g', category: 'vegetables' }
            ],
            steps: ['Nấu chín gạo lứt.', 'Rửa rau, nấu chín đậu hũ và rau; nêm muối vừa phải.'],
            prepMinutes: 30,
            nutritionEstimate: null
        },
        {
            meal: 'Trưa',
            name: 'Cơm đậu xanh và rau củ',
            ingredients: [
                { name: 'Gạo', quantity: 70, unit: 'g', category: 'grains' },
                { name: 'Đậu xanh', quantity: 40, unit: 'g', category: 'plant-protein' },
                { name: 'Bí đỏ', quantity: 100, unit: 'g', category: 'vegetables' }
            ],
            steps: ['Nấu chín cơm và đậu xanh.', 'Hấp hoặc luộc bí đỏ đến khi mềm.'],
            prepMinutes: 30,
            nutritionEstimate: null
        },
        {
            meal: 'Trưa',
            name: 'Cơm gà và rau luộc',
            ingredients: [
                { name: 'Gạo', quantity: 70, unit: 'g', category: 'grains' },
                { name: 'Thịt gà', quantity: 100, unit: 'g', category: 'meat' },
                { name: 'Bông cải xanh', quantity: 120, unit: 'g', category: 'vegetables' }
            ],
            steps: ['Nấu chín cơm.', 'Nấu chín kỹ thịt gà và rau; dùng nóng.'],
            prepMinutes: 30,
            nutritionEstimate: null
        },
        {
            meal: 'Trưa',
            name: 'Cơm cá và rau củ',
            ingredients: [
                { name: 'Gạo', quantity: 70, unit: 'g', category: 'grains' },
                { name: 'Cá hồi', quantity: 100, unit: 'g', category: 'meat' },
                { name: 'Cà rốt', quantity: 60, unit: 'g', category: 'vegetables' }
            ],
            steps: ['Nấu chín cơm.', 'Nấu cá chín kỹ và dùng cùng cà rốt đã nấu chín.'],
            prepMinutes: 25,
            nutritionEstimate: null
        },
        {
            meal: 'Tối',
            name: 'Canh rau củ đậu hũ',
            ingredients: [
                { name: 'Đậu hũ', quantity: 100, unit: 'g', category: 'plant-protein' },
                { name: 'Cà rốt', quantity: 60, unit: 'g', category: 'vegetables' },
                { name: 'Bắp cải', quantity: 100, unit: 'g', category: 'vegetables' }
            ],
            steps: ['Rửa sạch và cắt rau củ.', 'Nấu rau củ mềm, thêm đậu hũ và nấu chín.'],
            prepMinutes: 20,
            nutritionEstimate: null
        },
        {
            meal: 'Tối',
            name: 'Khoai lang và đậu hũ hấp',
            ingredients: [
                { name: 'Khoai lang', quantity: 1, unit: 'củ', category: 'vegetables' },
                { name: 'Đậu hũ', quantity: 100, unit: 'g', category: 'plant-protein' },
                { name: 'Bông cải xanh', quantity: 100, unit: 'g', category: 'vegetables' }
            ],
            steps: ['Rửa sạch và hấp khoai lang đến khi mềm.', 'Hấp chín đậu hũ và bông cải xanh.'],
            prepMinutes: 25,
            nutritionEstimate: null
        },
        {
            meal: 'Tối',
            name: 'Ức gà và rau củ hấp',
            ingredients: [
                { name: 'Ức gà', quantity: 100, unit: 'g', category: 'meat' },
                { name: 'Bí đỏ', quantity: 100, unit: 'g', category: 'vegetables' },
                { name: 'Bông cải xanh', quantity: 100, unit: 'g', category: 'vegetables' }
            ],
            steps: ['Rửa sạch và cắt rau củ.', 'Hấp hoặc nấu chín kỹ thịt gà và rau củ.'],
            prepMinutes: 25,
            nutritionEstimate: null
        },
        {
            meal: 'Tối',
            name: 'Đậu hũ sốt cà chua và cơm',
            ingredients: [
                { name: 'Đậu hũ', quantity: 100, unit: 'g', category: 'plant-protein' },
                { name: 'Cà chua', quantity: 100, unit: 'g', category: 'vegetables' },
                { name: 'Gạo', quantity: 60, unit: 'g', category: 'grains' }
            ],
            steps: ['Nấu chín cơm.', 'Nấu cà chua và đậu hũ chín kỹ; nêm gia vị phù hợp.'],
            prepMinutes: 25,
            nutritionEstimate: null
        },
        {
            meal: 'Bữa phụ',
            name: 'Sữa chua và trái cây',
            ingredients: [
                { name: 'Sữa chua', quantity: 1, unit: 'hộp', category: 'dairy' },
                { name: 'Táo', quantity: 1, unit: 'quả', category: 'fruit' }
            ],
            steps: ['Rửa sạch và cắt trái cây.', 'Dùng cùng sữa chua; kiểm tra nhãn nếu có dị ứng.'],
            prepMinutes: 5,
            nutritionEstimate: null
        },
        {
            meal: 'Bữa phụ',
            name: 'Chuối và hạt điều',
            ingredients: [
                { name: 'Chuối', quantity: 1, unit: 'quả', category: 'fruit' },
                { name: 'Hạt điều', quantity: 20, unit: 'g', category: 'other' }
            ],
            steps: ['Rửa sạch chuối.', 'Dùng cùng hạt điều; kiểm tra nhãn và nguy cơ nhiễm chéo.'],
            prepMinutes: 5,
            nutritionEstimate: null
        },
        {
            meal: 'Bữa phụ',
            name: 'Ổi tươi',
            ingredients: [
                { name: 'Ổi', quantity: 1, unit: 'quả', category: 'fruit' }
            ],
            steps: ['Rửa sạch ổi dưới vòi nước và cắt miếng trước khi dùng.'],
            prepMinutes: 5,
            nutritionEstimate: null
        }
    ]);

    function getMealSuggestions(preferences) {
        const count = Number(preferences && preferences.count);
        if (!Number.isInteger(count) || count < 1 || count > 6) {
            throw new Error('Số bữa cần là số nguyên từ 1 đến 6.');
        }
        const restrictions = {
            vegetarian: Boolean(preferences.vegetarian),
            allergies: Array.isArray(preferences.allergies) ? preferences.allergies : []
        };
        let candidates = mealCatalog.filter(meal => mealIsAllowed(meal, restrictions));
        const dislikes = normalizeText(preferences.dislikes);
        if (dislikes) {
            const terms = dislikes.split(/[,;،]/).map(normalizeText).filter(Boolean);
            candidates = candidates.filter(meal => !terms.some(term =>
                normalizeText(`${meal.name} ${meal.ingredients.map(item => item.name).join(' ')}`).includes(term)));
        }
        if (candidates.length < count) {
            throw new Error('Không đủ món phù hợp với các dị ứng và hạn chế đã chọn. Hãy giảm số bữa hoặc bỏ bớt bộ lọc.');
        }
        for (let index = candidates.length - 1; index > 0; index -= 1) {
            const swapIndex = Math.floor(Math.random() * (index + 1));
            [candidates[index], candidates[swapIndex]] = [candidates[swapIndex], candidates[index]];
        }
        const selected = [];
        for (const type of ['Sáng', 'Trưa', 'Tối', 'Bữa phụ']) {
            const meal = candidates.find(candidate => candidate.meal === type);
            if (meal && selected.length < count) selected.push(meal);
        }
        for (const meal of candidates) {
            if (selected.length >= count) break;
            if (!selected.includes(meal)) selected.push(meal);
        }
        return selected.map(meal => ({
            ...meal,
            ingredients: meal.ingredients.map(item => ({ ...item })),
            steps: [...meal.steps]
        }));
    }

    function readList(key, label) {
        let raw;
        try {
            raw = localStorage.getItem(key);
        } catch (_) {
            throw new Error('Trình duyệt đang chặn bộ nhớ cục bộ. Hãy bật quyền lưu dữ liệu cho trang.');
        }
        if (raw === null) return [];
        try {
            const value = JSON.parse(raw);
            if (!Array.isArray(value)) throw new Error();
            return value;
        } catch (_) {
            throw new Error(`Dữ liệu ${label} đã lưu không hợp lệ; hãy sao lưu hoặc xóa dữ liệu trang trước khi tiếp tục.`);
        }
    }

    function writeList(key, items) {
        try {
            localStorage.setItem(key, JSON.stringify(items));
        } catch (_) {
            throw new Error('Không thể lưu dữ liệu. Hãy kiểm tra dung lượng hoặc quyền lưu của trình duyệt.');
        }
    }

    function makeId() {
        return typeof crypto !== 'undefined' && crypto.randomUUID
            ? crypto.randomUUID()
            : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    }

    function readHealthRecords() {
        const records = readList(healthKey, 'theo dõi sức khỏe');
        if (records.some(record => !record || typeof record.date !== 'string')) {
            throw new Error('Dữ liệu theo dõi sức khỏe đã lưu không hợp lệ; không thể hiển thị lịch sử.');
        }
        return records;
    }

    function writeHealthRecords(records) {
        writeList(healthKey, records);
    }

    function readShoppingItems() {
        const items = readList(shoppingKey, 'danh sách đi chợ');
        if (items.some(item => !item || typeof item.id !== 'string' || typeof item.name !== 'string'
            || typeof item.quantity !== 'number' || typeof item.unit !== 'string'
            || typeof item.purchased !== 'boolean')) {
            throw new Error('Dữ liệu danh sách đi chợ đã lưu không hợp lệ; không thể hiển thị danh sách.');
        }
        return items.map(item => ({
            ...item,
            category: categories.has(item.category) ? item.category : 'other'
        }));
    }

    function writeShoppingItems(items) {
        writeList(shoppingKey, items);
    }

    function addShoppingIngredients(ingredients) {
        const items = readShoppingItems();
        for (const ingredient of ingredients) {
            const name = ingredient.name.trim();
            const unit = ingredient.unit.trim();
            const quantity = Number(ingredient.quantity);
            if (!name || name.length > 100 || !Number.isFinite(quantity) || quantity <= 0 || quantity > 10000) {
                throw new Error('AI trả về nguyên liệu không hợp lệ; danh sách chưa được cập nhật.');
            }
            const category = categories.has(ingredient.category) ? ingredient.category : 'other';
            const existing = items.find(item =>
                normalizeText(item.name) === normalizeText(name)
                && normalizeText(item.unit) === normalizeText(unit));
            if (existing) {
                existing.quantity = Math.round((existing.quantity + quantity) * 100) / 100;
                existing.purchased = false;
            } else {
                items.push({
                    id: makeId(),
                    name,
                    quantity,
                    unit,
                    category,
                    purchased: false
                });
            }
        }
        writeShoppingItems(items);
        return items;
    }

    window.NutritionStore = Object.freeze({
        makeId,
        goalLabels,
        normalizeGoal,
        getGoalLabel,
        readProfile,
        saveProfile,
        clearProfile,
        mealIsAllowed,
        getMealSuggestions,
        readHealthRecords,
        writeHealthRecords,
        readShoppingItems,
        writeShoppingItems,
        addShoppingIngredients
    });
}());
